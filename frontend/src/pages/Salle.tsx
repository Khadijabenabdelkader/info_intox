import { ExternalLink, ScanSearch, Waypoints } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, ErreurApi, MESSAGE_HORS_LIGNE } from "../services/api";
import { lireAnalyses, type AnalyseSauvegardee } from "../services/analysesSauvegardees";
import Artefact from "../components/Artefact";
import Avis from "../components/Avis";
import Pagination, { usePagination } from "../components/Pagination";
import Statut from "../components/Statut";
import { numero, romain, typo, vt } from "../outils";
import { cartelInv, chargement, retour, revele, surtitre } from "../styles";
import type { Fiche, ResumeEvidence, Source } from "../types";
import { evidenceApi } from "../services/evidenceApi";
import { TEINTE_STATUT, TYPES } from "../components/evidence/visuel";
import Perdu from "./Perdu";

const page = "relative z-1 px-marge pt-26 pb-16";
const coin = "absolute z-2 size-[18px] border-laiton";
const suite = "group grid max-w-sm gap-[0.6rem]";
const suiteTitre =
  "font-serif text-suite transition-[color,translate] duration-[0.4s,0.6s] ease-doux group-hover:text-laiton-clair";

/** Nombre de sources affichées par page dans le dossier de preuves. */
const PAR_PAGE = 6;
/** Clé d'adresse propre à cette liste (?preuvesPage=2), distincte des autres paginations. */
const CLE_PAGE = "preuvesPage";
/** Liste vide stable tant que la fiche n'est pas chargée. */
const AUCUNE_SOURCE: Source[] = [];

export default function SalleRoute() {
  const { id = "" } = useParams();
  return <Salle key={id} id={id} />;
}

type Etat = { t: "charge" } | { t: "ok"; fiche: Fiche } | { t: "absente" } | { t: "erreur" };

function Salle({ id }: { id: string }) {
  const [etat, setEtat] = useState<Etat>({ t: "charge" });
  const [toutes, setToutes] = useState<Fiche[]>([]);
  // Pagination du dossier de preuves : appelée avant les retours anticipés (règle des hooks).
  const {
    visibles: sourcesVisibles,
    page: pageCourante,
    pages: nbPages,
    allerA,
  } = usePagination(etat.t === "ok" ? etat.fiche.sources : AUCUNE_SOURCE, PAR_PAGE, CLE_PAGE);
  const { hash } = useLocation();

  // Lien « Voir dans la salle » de Mes analyses : /salle/:id#analyses-liees.
  useEffect(() => {
    if (etat.t === "ok" && hash === "#analyses-liees") document.getElementById("analyses-liees")?.scrollIntoView();
  }, [etat.t, hash]);

  useEffect(() => {
    api
      .fiche(id)
      .then((fiche) => {
        setEtat({ t: "ok", fiche });
        document.title = `${fiche.titre} — TIME VAULT 2046`;
      })
      .catch((e) => setEtat(e instanceof ErreurApi && e.status === 404 ? { t: "absente" } : { t: "erreur" }));
    api
      .fiches()
      .then(setToutes)
      .catch(() => {});
  }, [id]);

  if (etat.t === "absente") return <Perdu />;
  if (etat.t !== "ok")
    return (
      <main id="contenu" className={`${page} min-h-svh`}>
        <Link to="/" viewTransition className={retour}>
          ← Retour au hall
        </Link>
        {etat.t === "charge" ? (
          <p className={chargement}>Ouverture de la vitrine…</p>
        ) : (
          <Avis texte={MESSAGE_HORS_LIGNE} />
        )}
      </main>
    );

  const f = etat.fiche;
  // Analyses du visiteur reliées à cette salle (enregistrées dans ce navigateur, pas des preuves du musée).
  let analysesLiees: AnalyseSauvegardee[];
  try {
    analysesLiees = lireAnalyses().filter((analyse) => analyse.ficheId === f.id);
  } catch {
    analysesLiees = [];
  }
  const rang = toutes.findIndex((x) => x.id === f.id);
  const precedente = rang > 0 ? toutes[rang - 1] : null;
  const suivante = rang >= 0 && rang < toutes.length - 1 ? toutes[rang + 1] : null;

  // Numéro global de la première source de la page (01, 02… continuent d'une page à l'autre).
  const debut = (pageCourante - 1) * PAR_PAGE;

  return (
    <main id="contenu" className={page}>
      <nav
        className="flex justify-between gap-4 border-b border-trait pb-4 font-mono text-[0.68rem] tracking-catalogue text-os-3 uppercase"
        aria-label="Fil d’Ariane"
      >
        <Link to="/" viewTransition className={retour}>
          ← Retour au hall
        </Link>
        <span className="hidden sm:inline">
          Coffre / Aile I / Salle {rang >= 0 ? romain(rang + 1) : "—"}
        </span>
      </nav>

      <div className="grid grid-cols-1 gap-[clamp(2rem,5vw,6rem)] pt-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="relative self-start lg:sticky lg:top-24">
          {/* Vitrine : verre teinté, cornières de laiton, reflet qui glisse */}
          <div
            className="relative grid aspect-4/5 max-h-[calc(100svh-9rem)] place-items-center overflow-hidden border border-trait bg-[radial-gradient(70%_55%_at_50%_62%,rgb(214_173_95/0.12),transparent_70%),linear-gradient(to_bottom,rgb(17_27_51/0.6),rgb(5_7_13/0.2))]"
            style={{ viewTransitionName: vt("art", f.id) }}
          >
            <span className={`${coin} top-2.5 left-2.5 border-t border-l`} />
            <span className={`${coin} top-2.5 right-2.5 border-t border-r`} />
            <span className={`${coin} bottom-2.5 left-2.5 border-b border-l`} />
            <span className={`${coin} right-2.5 bottom-2.5 border-r border-b`} />
            <span
              className="pointer-events-none absolute -inset-1/2 z-2 animate-reflet bg-[linear-gradient(115deg,transparent_44%,rgb(231_237_246/0.06)_49%,transparent_54%)]"
              aria-hidden="true"
            />
            <Artefact id={f.id} taille="vitrine" manipulable />
          </div>
          <p className="mt-4 text-center font-mono text-micro tracking-catalogue text-os-3 uppercase">
            Saisissez la pièce pour la faire pivoter
          </p>
        </div>

        <div className="grid content-start gap-18">
          <p className={cartelInv}>
            <span>Inv. TV-{rang >= 0 ? numero(rang + 1) : "—"}</span>
            <span>Mise en service {f.annee}</span>
          </p>
          <h1
            className="-mt-6 font-serif text-salle text-balance lg:mt-[-2.6rem]"
            style={{ viewTransitionName: vt("titre", f.id) }}
          >
            {typo(f.titre)}
          </h1>

          <section className={revele} data-reveal aria-labelledby="t-promesse">
            <h2 id="t-promesse" className={surtitre}>
              La promesse
            </h2>
            <blockquote className="mt-5 indent-[-0.45em] font-serif text-inscription italic before:text-laiton before:content-['«_'] after:text-laiton after:content-['_»']">
              {typo(f.promesse)}
            </blockquote>
          </section>

          <section id="dossier" className={`${revele} scroll-mt-28`} data-reveal aria-labelledby="t-dossier">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-trait pb-4">
              <h2 id="t-dossier" className={surtitre}>
                Dossier de preuves
              </h2>
              <Statut sources={f.sources} />
            </div>

            {f.sources.length > 0 && (
              <>
                <p className="mt-3 text-[0.85rem] text-os-3" aria-live="polite">
                  {f.sources.length} source{f.sources.length > 1 ? "s" : ""}
                  {nbPages > 1 && ` · page ${pageCourante} sur ${nbPages}`}
                </p>
                <ol>
                  {sourcesVisibles.map((s, i) => (
                    <li key={s.id} className="grid grid-cols-[2rem_1fr] gap-x-3 border-b border-trait py-4 wrap-anywhere">
                      <span className="pt-1 font-mono text-etiquette text-laiton">
                        {String(debut + i + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <p className={`font-mono text-micro tracking-catalogue uppercase ${TYPES[s.type].texte}`}>
                          {TYPES[s.type].nom}
                        </p>
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-baseline gap-1.5 font-serif text-[1.2rem]/snug transition-colors hover:text-laiton-clair"
                        >
                          {s.titre}
                          <ExternalLink size={12} className="shrink-0 text-os-3" aria-label="(document original)" />
                        </a>
                        <p className="mt-0.5 font-mono text-[0.66rem] tracking-widest text-os-3">{s.editeur}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <Pagination page={pageCourante} pages={nbPages} onChange={allerA} cible="dossier" />
              </>
            )}

            {!f.sources.some((s) => s.directe) && (
              <div className="grid grid-cols-1 items-center justify-items-start gap-8 pt-8 sm:grid-cols-[auto_1fr] sm:justify-items-stretch">
                {/* Tampon d'archives : frappé quand le dossier entre dans le champ */}
                <span
                  className="inline-block -rotate-7 border-[1.5px] border-vermillon px-4 py-[0.7rem] font-mono text-[0.8rem] font-medium tracking-[0.22em] text-vermillon uppercase opacity-92 outline outline-offset-3 outline-vermillon in-[.is-in]:animate-tamponner"
                  aria-hidden="true"
                >
                  À prouver
                </span>
                <p className="max-w-md text-os-2">
                  {f.sources.length === 0
                    ? "Aucune source n’a encore été versée au dossier."
                    : "Aucune mesure directe : les sources versées expliquent le principe ou touchent le sujet, sans établir ce résultat."}{" "}
                  Le musée expose cette promesse
                  <em className="text-os"> sous réserve</em>, en attendant qu’elle soit attestée.
                </p>
              </div>
            )}
          </section>

          {analysesLiees.length > 0 && (
            <section id="analyses-liees" aria-labelledby="titre-analyses-liees" className="scroll-mt-24 border border-trait bg-onyx-2 p-5 sm:p-7">
              <h2 id="titre-analyses-liees" className="font-serif text-3xl text-laiton-clair">Mes analyses liées</h2>
              <p className="mt-2 text-sm text-os-2">Vos lectures enregistrées dans ce navigateur. Elles ne font pas partie du dossier de preuves du musée.</p>
              <ul className="mt-4 divide-y divide-trait">
                {analysesLiees.map((analyse) => (
                  <li key={analyse.id}>
                    <Link className="block py-3 text-os transition-colors hover:text-laiton-clair wrap-anywhere" to={`/scanner?analyse=${encodeURIComponent(analyse.id)}`}>
                      {analyse.titre}
                      <span className="mt-1 block text-sm text-laiton-clair underline underline-offset-4">Relire mon analyse</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Laboratoire fiche={f} />
        </div>
      </div>

      <nav
        className="mt-[12vh] flex flex-col justify-between gap-8 border-t border-trait pt-6 sm:flex-row"
        aria-label="Autres salles"
      >
        {precedente ? (
          <Link to={`/salle/${encodeURIComponent(precedente.id)}`} viewTransition className={suite}>
            <span className={surtitre}>← Salle précédente</span>
            <span className={`${suiteTitre} group-hover:-translate-x-2`}>{precedente.titre}</span>
          </Link>
        ) : (
          <span />
        )}
        {suivante ? (
          <Link
            to={`/salle/${encodeURIComponent(suivante.id)}`}
            viewTransition
            className={`${suite} justify-items-end text-right`}
          >
            <span className={surtitre}>Salle suivante →</span>
            <span className={`${suiteTitre} group-hover:translate-x-2`}>{suivante.titre}</span>
          </Link>
        ) : (
          <Link to="/musee#inventaire" viewTransition className={`${suite} justify-items-end text-right`}>
            <span className={surtitre}>Fin de l’aile →</span>
            <span className={`${suiteTitre} group-hover:translate-x-2`}>Retour à l’inventaire</span>
          </Link>
        )}
      </nav>
    </main>
  );
}

/** Passage vers le Truth Scanner, la promesse de la pièce déjà en place. */
function Laboratoire({ fiche }: { fiche: Fiche }) {
  const [dossier, setDossier] = useState<ResumeEvidence | null>(null);
  useEffect(() => {
    evidenceApi
      .liste()
      .then((l) => setDossier(l.find((d) => d.fiche_id === fiche.id) ?? null))
      .catch(() => {});
  }, [fiche.id]);
  return (
    <section className={revele} data-reveal aria-labelledby="t-labo">
      <h2 id="t-labo" className={surtitre}>
        Laboratoire d’analyse
      </h2>
      <p className="mt-4 max-w-lg text-os-2">
        Cette promesse est-elle documentée ? Examinez-la avec l’Analyseur de vérité : vous pourrez la
        modifier, la compléter, puis lancer l’analyse.
      </p>
      <Link
        to={`/scanner?fiche=${encodeURIComponent(fiche.id)}`}
        viewTransition
        className="group mt-6 flex items-center justify-between gap-6 border border-laiton/50 bg-laiton/5 p-5 transition-colors duration-500 hover:border-laiton hover:bg-laiton/10"
      >
        <span className="flex items-center gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-full border border-laiton/60 text-laiton-clair transition-transform duration-500 ease-doux group-hover:rotate-12">
            <ScanSearch size={18} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <span>
            <span className="block font-mono text-etiquette font-medium tracking-etiquette text-laiton-clair uppercase">
              Examiner cette promesse
            </span>
            <span className="mt-1 block font-serif text-[1.15rem]/snug text-os-2">« {typo(fiche.promesse)} »</span>
          </span>
        </span>
        <span className="text-xl transition-transform duration-500 ease-doux group-hover:translate-x-1" aria-hidden="true">
          →
        </span>
      </Link>
      {dossier && (
        <Link
          to={`/preuves/${encodeURIComponent(dossier.id)}`}
          viewTransition
          className="group mt-3 flex items-center justify-between gap-6 border border-trait p-5 transition-colors duration-500 hover:border-os-3 hover:bg-onyx-3/60"
        >
          <span className="flex items-center gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full border border-os-3 text-os-2 transition-transform duration-500 ease-doux group-hover:rotate-12">
              <Waypoints size={18} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span>
              <span className="block font-mono text-etiquette font-medium tracking-etiquette text-os uppercase">
                Ouvrir le dossier de sources · Carte des preuves
              </span>
              <span className="mt-1 block text-[0.92rem] text-os-2">
                {dossier.repartition.context + dossier.repartition.insufficient + dossier.repartition.support + dossier.repartition.contradiction}{" "}
                sources vérifiées · <span className={TEINTE_STATUT[dossier.statut].split(" ")[0]}>{dossier.statut_libelle}</span>
              </span>
            </span>
          </span>
          <span className="text-xl transition-transform duration-500 ease-doux group-hover:translate-x-1" aria-hidden="true">
            →
          </span>
        </Link>
      )}
    </section>
  );
}