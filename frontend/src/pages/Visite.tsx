import { ArrowLeft, ArrowRight, ScanSearch } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { autresDomaines, domaines as domainesCatalogue, sallesPerso, toutesSalles } from "../data/domaineMusee";
import { etapesVisite } from "../data/visite";
import { titreExposition } from "../services/analysesSauvegardees";
import { api } from "../services/api";
import { useAnalysesSauvegardees } from "../services/useAnalysesSauvegardees";
import { titrePage } from "../textes";
import type { Fiche } from "../types";

const bouton = "inline-flex min-h-11 items-center justify-center gap-2 border border-trait px-4 py-2 text-sm text-os hover:border-laiton focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-laiton";
const lien = (id: string) => `/musee/visite/${encodeURIComponent(id)}`;

export default function Visite() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [catalogue, setCatalogue] = useState<Fiche[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const analyses = useAnalysesSauvegardees();
  const domaines = [...toutesSalles, ...sallesPerso(analyses)];
  const pieces = [
    ...etapesVisite.map((etape) => ({ id: etape.id, titre: catalogue?.find((fiche) => fiche.id === etape.id)?.titre ?? etape.titre, annee: catalogue?.find((fiche) => fiche.id === etape.id)?.annee ?? etape.annee })),
    ...(catalogue ?? []).filter((fiche) => !etapesVisite.some((etape) => etape.id === fiche.id)),
    ...analyses.filter((analyse) => analyse.expositionPersonnelle && !catalogue?.some((fiche) => fiche.id === `exposition-${analyse.id}`))
      .map((analyse) => ({ id: `exposition-${analyse.id}`, titre: titreExposition(analyse), annee: null })),
  ];
  const index = pieces.findIndex((piece) => piece.id === id);
  const piece = pieces[index];
  const recit = etapesVisite.find((etape) => etape.id === id);
  const fiche = catalogue?.find((item) => item.id === id);
  const personnel = analyses.find((analyse) => analyse.expositionPersonnelle && `exposition-${analyse.id}` === id);
  const domaine = domaines.find((salle) => salle.id === (fiche?.domaine ?? personnel?.exposition?.domaine))
    ?? domainesCatalogue.find((salle) => fiche && salle.fiches.includes(fiche.id));
  const titrePiece = recit?.titre ?? piece?.titre;
  const titre = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let actif = true;
    api.fiches().then((fiches) => { if (actif) setCatalogue(fiches); }).catch(() => { if (actif) setErreur(true); });
    return () => { actif = false; };
  }, []);

  useEffect(() => {
    if (!titrePiece) return;
    document.title = titrePage(titrePiece);
    titre.current?.focus({ preventScroll: true });
  }, [titrePiece]);

  if (!id) return <Navigate replace to={lien(etapesVisite[0].id)} />;
  if (!piece) return (
    <main id="contenu" className="relative z-1 mx-auto max-w-6xl px-marge pt-26 pb-20">
      <h1 className="text-3xl">{catalogue || erreur ? "Pièce indisponible" : "Chargement de la pièce…"}</h1>
      <Link to="/musee/visite" className={`${bouton} mt-5`}>Reprendre la visite guidée</Link>
    </main>
  );
  const parcours = recit ? etapesVisite : pieces;
  const position = parcours.findIndex((item) => item.id === id);
  const precedente = parcours[position - 1];
  const suivante = parcours[position + 1];
  const aVerifier = fiche?.affirmations.flatMap((affirmation) => affirmation.preuve_attendue) ?? [];
  const lienFiche = personnel && !fiche ? `/musee/exposition/${encodeURIComponent(personnel.id)}` : `/salle/${encodeURIComponent(piece.id)}`;

  return (
    <main id="contenu" className="relative z-1 mx-auto max-w-[96rem] px-marge pt-22 pb-20">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to={`/musee/visite?annee=${encodeURIComponent(params.get("annee") ?? String(piece.annee ?? 2046))}`} className={bouton}><ArrowLeft size={16} aria-hidden="true" /> Reprendre la visite</Link>
        <label className="min-w-0 max-w-full text-sm text-os">
          <span className="sr-only">Choisir une pièce du musée</span>
          <select value={piece.id} onChange={(event) => navigate(lien(event.target.value))} className="w-full max-w-sm truncate border border-trait bg-onyx-2 px-3 py-2.5 text-os focus-visible:outline-2 focus-visible:outline-laiton">
            {pieces.map((item) => <option key={item.id} value={item.id}>{item.annee ? `${item.annee} · ` : ""}{item.titre}</option>)}
          </select>
        </label>
      </div>
      <nav aria-label="Étapes de la visite" className="my-5">
        <ol className="grid gap-2 sm:grid-cols-3">
          {etapesVisite.map((etape) => (
            <li key={etape.id}>
              <Link to={lien(etape.id)} aria-current={etape.id === piece.id ? "step" : undefined}
                className={`${bouton} w-full justify-start! aria-[current=step]:border-laiton aria-[current=step]:bg-laiton/10`}>
                <span className="font-mono text-laiton-clair">{etape.annee}</span>{etape.domaine}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      {erreur && <p className="mb-4 text-sm text-os-2" role="status">Le catalogue est indisponible. Les étapes de la visite guidée restent accessibles.</p>}

      <article className="border border-trait bg-onyx-2/90 p-5 sm:p-9">
        <header className="border-b border-trait pb-6">
          <p className="text-sm text-laiton-clair">{recit ? `Pièce ${position + 1} sur ${parcours.length} · ${recit.statut}` : domaine?.titre ?? autresDomaines.titre}</p>
          <h1 ref={titre} tabIndex={-1} className="mt-3 text-[clamp(2rem,6vw,4rem)]/[1.04] text-os wrap-anywhere">{titrePiece}</h1>
          <p className="mt-4 text-lg leading-relaxed text-os-2 wrap-anywhere">{recit?.enjeu ?? fiche?.promesse ?? personnel?.exposition?.phrase ?? personnel?.rapport.resume}</p>
        </header>
        {recit && <details className="mt-5 border-b border-trait pb-4">
          <summary className="cursor-pointer text-laiton-clair">Découvrir l’histoire de la pièce</summary>
          <div className="grid gap-6 py-4 sm:grid-cols-2">
          <section>
            <h2 className="text-xl text-laiton-clair">Qui agit ?</h2>
            <p className="mt-2 leading-relaxed text-os-2">{recit.acteurs}</p>
          </section>
          <section>
            <h2 className="text-xl text-laiton-clair">Qu’est-ce qui change ?</h2>
            <p className="mt-2 leading-relaxed text-os-2">{recit.quotidien}</p>
          </section>
          </div>
        </details>}
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to={lienFiche} className={bouton}>Ouvrir la fiche de la pièce</Link>
          {(fiche || recit) && (
            <Link to={`/scanner?fiche=${encodeURIComponent(piece.id)}&depuis=visite`} className={`${bouton} border-laiton text-laiton-clair`}>
              <ScanSearch size={16} aria-hidden="true" /> Examiner l’affirmation
            </Link>
          )}
          {personnel && !fiche && <Link to={`/scanner?analyse=${encodeURIComponent(personnel.id)}&depuis=visite&piece=${encodeURIComponent(piece.id)}`} className={bouton}>Relire l’analyse</Link>}
        </div>
        <section className="mt-7 border-l-2 border-laiton bg-laiton/5 p-4">
          <h2 className="text-xl text-laiton-clair">À toi d’agir</h2>
          <p className="mt-2 text-os">{recit?.question ?? "Quelle preuve chercherais-tu pour vérifier l’affirmation de cette pièce ?"}</p>
          {aVerifier.length > 0 && <details className="mt-3 text-sm text-os-2">
            <summary className="cursor-pointer text-laiton-clair">Voir les preuves à rechercher</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">{aVerifier.map((preuve, i) => <li key={i}>{preuve}</li>)}</ul>
          </details>}
        </section>
      </article>
      <nav aria-label="Continuer la visite" className="mt-5 flex flex-wrap justify-between gap-3">
        {precedente && <Link to={lien(precedente.id)} className={bouton}><ArrowLeft size={16} aria-hidden="true" /> Pièce précédente</Link>}
        <Link to={suivante ? lien(suivante.id) : "/musee#collection"} className={`${bouton} ml-auto border-laiton bg-laiton font-semibold text-onyx hover:bg-laiton-clair`}>
          {suivante ? "Pièce suivante" : "Explorer les autres pièces"} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </nav>
    </main>
  );
}