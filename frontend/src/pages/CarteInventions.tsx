import { ArrowLeft, ArrowRight, ArrowUpRight, Diamond, MapPin, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { autresDomaines, domaines, sallesPerso, toutesSalles } from "../data/domaineMusee.ts";
import { etapesVisite } from "../data/visite";
import { api } from "../services/api";
import { titreExposition } from "../services/analysesSauvegardees";
import { useAnalysesSauvegardees } from "../services/useAnalysesSauvegardees.ts";
import { titrePage } from "../textes";
import type { Fiche } from "../types";

const CarteTemps3D = lazy(() => import("../components/core/CarteTemps3D.tsx"));
const annees = Array.from({ length: 41 }, (_, i) => 2006 + i);
const bouton = "inline-flex min-h-11 items-center justify-center gap-2 border border-trait px-3 py-2 text-sm text-os hover:border-cyan-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-pale disabled:opacity-40";

function accepteWebgl() {
  try {
    const contexte = document.createElement("canvas").getContext("webgl2");
    contexte?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(contexte);
  } catch {
    return false;
  }
}

class GardeCarte extends Component<{ children: ReactNode }, { erreur: boolean }> {
  state = { erreur: false };
  static getDerivedStateFromError() { return { erreur: true }; }
  render() { return this.state.erreur ? <p className="p-4 text-sm text-os-2">Explore la visite avec la frise des années.</p> : this.props.children; }
}

export default function CarteInventions() {
  const [params, setParams] = useSearchParams();
  const demande = Number(params.get("annee"));
  const ouverte = annees.includes(demande);
  const [derniere, setDerniere] = useState(2006);
  const annee = ouverte ? demande : derniere;
  const [webgl] = useState(accepteWebgl);
  const animationReduite = useReducedMotion();
  const [catalogue, setCatalogue] = useState<Fiche[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const analyses = useAnalysesSauvegardees();
  const salles = [...toutesSalles, ...sallesPerso(analyses)];
  const titreAnnee = useRef<HTMLHeadingElement>(null);
  const frise = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = titrePage("Visite dans le temps");
    let actif = true;
    api.fiches().then((fiches) => { if (actif) setCatalogue(fiches); }).catch(() => { if (actif) setErreur(true); });
    return () => { actif = false; };
  }, []);

  useEffect(() => {
    if (ouverte) titreAnnee.current?.focus({ preventScroll: window.matchMedia("(min-width: 1024px)").matches });
  }, [ouverte]);

  const fiches = catalogue ? catalogue.map((fiche) => ({
    id: fiche.id,
    titre: fiche.titre,
    annee: fiche.annee,
    resume: fiche.promesse,
    domaine: salles.find((salle) => salle.id === fiche.domaine)?.id
      ?? domaines.find((salle) => salle.fiches.includes(fiche.id))?.id ?? autresDomaines.id,
  })) : etapesVisite.map((piece) => ({ ...piece, resume: piece.enjeu, domaine: domaines.find((salle) => salle.titre === piece.domaine)?.id ?? autresDomaines.id }));
  const pieces = [...fiches, ...analyses.filter((analyse) => analyse.expositionPersonnelle && !fiches.some((fiche) => fiche.id === `exposition-${analyse.id}`))
    .map((analyse) => ({ id: `exposition-${analyse.id}`, titre: titreExposition(analyse), annee: 2046, domaine: analyse.exposition?.domaine ?? autresDomaines.id, resume: analyse.exposition?.phrase ?? analyse.rapport.resume }))];
  const archives = new Set(pieces.map((piece) => piece.annee));
  const memoires = pieces.filter((piece) => piece.annee === annee);

  function choisir(valeur: number) {
    if (!annees.includes(valeur)) return;
    setDerniere(valeur);
    setParams({ annee: String(valeur) });
  }

  function fermer() {
    setDerniere(annee);
    setParams({});
    frise.current?.querySelector<HTMLButtonElement>(`[data-annee="${annee}"]`)?.focus({ preventScroll: true });
  }

  return (
    <main id="contenu" className="relative z-1 mx-auto max-w-[98rem] px-marge pt-24 pb-16">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#53668d]/35 pb-5">
        <div>
          <Link to="/musee" className="mb-4 inline-flex items-center gap-2 text-sm text-laiton-clair hover:underline"><ArrowLeft size={15} aria-hidden="true" /> Musée</Link>
          <h1 className="font-sans text-[clamp(2rem,4.2vw,3.75rem)]/[1.08] font-medium tracking-[-0.035em] text-os">
            Visite dans le <span className="font-semibold text-cyan-pale">temps</span>
          </h1>
        </div>
        <p className="flex w-fit items-center gap-3 rounded-full border border-[#52678d]/65 bg-[#10192e] px-4 py-2 font-sans text-sm font-semibold tabular-nums shadow-[inset_0_1px_0_#c3def51a]">
          <span className="text-os-2">2006</span>
          <span className="relative h-px w-9 bg-linear-to-r from-[#7181a4] to-cyan after:absolute after:top-1/2 after:right-0 after:size-1.5 after:-translate-y-1/2 after:rounded-full after:bg-cyan after:shadow-[0_0_8px_#5fe3ff]" aria-hidden="true" />
          <span className="sr-only">à</span>
          <span className="text-cyan-pale">2046</span>
        </p>
      </header>

      <div className={`relative isolate grid border border-[#53668d]/55 bg-[radial-gradient(ellipse_at_top_right,#2a2051_0%,#0c1329_46%,#080d1c_85%)] shadow-[0_24px_70px_#030615] ${ouverte ? "lg:grid-cols-[minmax(0,1fr)_clamp(19rem,28vw,25rem)]" : ""}`}>
        <section aria-label="Carte 3D des années" className="relative min-w-0 overflow-hidden">
          {webgl ? <GardeCarte><Suspense fallback={<p role="status" className="p-4 text-sm text-os-2">Chargement de la carte…</p>}>
            <div className="h-[52svh] min-h-72 max-h-[44rem] sm:h-[64svh]">
              <CarteTemps3D annee={annee} ouverte={ouverte} archives={archives} choisir={choisir} />
            </div>
          </Suspense></GardeCarte> : <p className="p-4 text-sm text-os-2">Choisis une année dans la frise pour explorer les souvenirs.</p>}
          {webgl && <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2 sm:inset-x-5 sm:top-5">
            <p className="flex items-center gap-2 bg-[#0a1224]/90 px-3 py-2 text-sm text-cyan-pale"><MapPin size={15} aria-hidden="true" /> {ouverte ? annee : "Choisis une année"}</p>
            <p className="flex items-center gap-2 bg-[#0a1224]/90 px-3 py-2 text-sm text-laiton-clair"><Diamond size={13} aria-hidden="true" /> Souvenirs disponibles</p>
          </div>}
        </section>

        {ouverte && <motion.section aria-labelledby="annee-visitee" onKeyDown={(event) => { if (event.key === "Escape") fermer(); }}
          initial={animationReduite ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }}
          className="relative z-1 m-3 flex min-w-0 flex-col self-start rounded-2xl border border-[#768cc4]/55 bg-linear-to-br from-[#26355b]/90 via-[#151d38]/95 to-[#16142c]/95 p-5 shadow-[inset_0_1px_0_#d6edff33,0_18px_60px_#050816b0] backdrop-blur-xl sm:p-6 lg:m-4">
          <header className="flex items-start justify-between gap-3 border-b border-trait pb-4">
            <h2 id="annee-visitee" ref={titreAnnee} tabIndex={-1} className="font-mono text-5xl tracking-tight text-cyan-pale" aria-live="polite">
              <motion.span key={annee} className="inline-block" initial={animationReduite ? false : { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>{annee}</motion.span>
            </h2>
            <button type="button" className={bouton} onClick={fermer} aria-label="Fermer le panneau"><X size={18} aria-hidden="true" /></button>
          </header>

          <div className="my-4 flex-1">
            {memoires.length ? <ul className="space-y-3">
              {memoires.map((piece) => (
                <li key={piece.id} className="rounded-lg border border-[#526a96]/55 bg-linear-to-br from-[#233357] to-[#11192e] p-4 transition-colors hover:border-cyan-pale/75">
                  <p className="mb-2 text-xs text-cyan-pale">{salles.find((salle) => salle.id === piece.domaine)?.titre ?? autresDomaines.titre}</p>
                  <Link to={`/musee/visite/${encodeURIComponent(piece.id)}?annee=${annee}`} className="flex items-start justify-between gap-3 font-semibold text-os hover:text-cyan-pale">
                    <span className="wrap-anywhere">{piece.titre}</span><ArrowUpRight size={17} className="shrink-0" aria-hidden="true" />
                  </Link>
                  {piece.resume && <details className="mt-3 text-sm text-os-2"><summary className="cursor-pointer hover:text-os">Voir le souvenir</summary><p className="mt-2 wrap-anywhere">{piece.resume}</p></details>}
                </li>
              ))}
            </ul> : <p className="rounded-lg border border-[#526e98]/50 bg-[#0a1226]/70 p-5 text-sm text-os-2" role="status">{!catalogue && !erreur ? "Chargement des souvenirs…" : "Aucun souvenir conservé pour cette année."}</p>}
            {erreur && <p role="status" className="mt-3 text-xs text-os-2">Catalogue indisponible. Les pièces de la visite guidée restent accessibles.</p>}
          </div>

          <nav aria-label="Changer d’année" className="flex flex-wrap justify-between gap-2 border-t border-trait pt-4">
            <button type="button" className={bouton} disabled={annee === 2006} onClick={() => choisir(annee - 1)}><ArrowLeft size={15} aria-hidden="true" /> Précédente</button>
            <button type="button" className={bouton} disabled={annee === 2046} onClick={() => choisir(annee + 1)}>Suivante <ArrowRight size={15} aria-hidden="true" /></button>
          </nav>
        </motion.section>}
      </div>

      <nav ref={frise} aria-label="Frise des années de 2006 à 2046" className="mt-3 flex gap-2 overflow-x-auto border border-[#394e73] bg-[#0d1428]/90 p-3 lg:flex-wrap">
        {annees.map((valeur) => <button key={valeur} data-annee={valeur} type="button" aria-pressed={ouverte && valeur === annee}
          aria-label={archives.has(valeur) ? `${valeur}, souvenirs disponibles` : String(valeur)}
          className={`${bouton} relative min-w-14 shrink-0 cursor-pointer font-mono tabular-nums aria-pressed:border-cyan-pale aria-pressed:bg-cyan/10 ${archives.has(valeur) ? "border-[#80663e] bg-[#322714] text-laiton-clair" : "text-os-2"}`}
          onClick={() => choisir(valeur)}>{archives.has(valeur) && <Diamond size={8} aria-hidden="true" />}{valeur}</button>)}
      </nav>
    </main>
  );
}