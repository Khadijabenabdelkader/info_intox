import { AnimatePresence, m, MotionConfig } from "framer-motion";
import { ArrowRight, Eye, Landmark, Microscope, Monitor, Rocket, Satellite, ScanSearch, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ETIQUETTES, INVENTIONS, type IdInvention } from "../components/core/inventions";
import { COLLECTIONS } from "../components/collections";
import Scene from "../components/core/Scene";
import Embleme from "../components/Embleme";
import Protocole from "../components/scanner/Protocole";
import { useProgression } from "../hooks";
import { mouvementReduit } from "../outils";
import { api } from "../services/api";
import { evidenceApi } from "../services/evidenceApi";
import { entrer, entrerFleche, entrerTexte, pointAllume, pointEteint, revele, surtitre } from "../styles";
import type { ResumeEvidence, Sante } from "../types";
import { ACTIONS, titrePage } from "../textes";

const doux = [0.2, 0.8, 0.2, 1] as const;

export default function Home() {
  const [selection, setSelection] = useState<IdInvention | null>(null);
  const [inspection, setInspection] = useState<IdInvention | null>(null);
  const choisir = (id: IdInvention | null) => {
    setSelection(id);
    setInspection(null);
  };
  const [calme] = useState(mouvementReduit);
  const [compact, setCompact] = useState(() => !window.matchMedia("(min-width: 60rem)").matches);
  // Première visite : la porte du coffre s'ouvre d'abord, le titre arrive ensuite.
  const [delai] = useState(() => (sessionStorage.getItem("tv2046-entree") || mouvementReduit() ? 0.15 : 3.2));

  useEffect(() => {
    document.title = titrePage();
    const mq = window.matchMedia("(min-width: 60rem)");
    const maj = () => setCompact(!mq.matches);
    mq.addEventListener("change", maj);
    return () => mq.removeEventListener("change", maj);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <main id="contenu" className="museum-home relative z-1">
        <Coeur
          selection={selection}
          inspection={inspection}
          onChoisir={choisir}
          onInspecter={(id) => setInspection(id)}
          calme={calme}
          compact={compact}
          delai={delai}
        />
        <nav aria-label="Explorer les collections" className="px-marge">
          <ul className="flex w-fit max-w-full flex-wrap gap-x-7 gap-y-3 border border-laiton/40 px-4 py-3 sm:px-5">
            {ETIQUETTES.map((lien) => (
              <li key={lien.id}>
                <Link to={lien.vers} viewTransition
                  className="inline-flex min-h-10 items-center gap-2 font-serif text-xl font-semibold text-os-2 underline-offset-4 hover:text-laiton-clair hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-laiton">
                  {lien.titre}
                  <ArrowRight size={13} className="text-laiton" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <section aria-label="Enquête à la une" className="relative px-marge pt-8">
          <Link to="/salle/facade-respirante" viewTransition
            className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-laiton/45 border-l-2 border-l-laiton bg-onyx-2/90 px-4 py-3 transition-colors hover:border-laiton hover:bg-onyx-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-laiton sm:px-5">
            <span className="min-w-0">
              <span className="block font-mono text-micro tracking-catalogue text-laiton-clair uppercase">Enquête à la une</span>
              <span className="mt-1 block font-serif text-2xl leading-none text-os">La façade qui respire</span>
              <span className="mt-2 block text-sm text-os-2">Une baisse de 8 °C dans toutes les classes ?</span>
            </span>
            <ArrowRight size={18} aria-hidden="true" className="text-laiton transition-transform motion-safe:group-hover:translate-x-1" />
          </Link>
        </section>
        <Collections />
        <Manifeste />
        <Laboratoire />
        <Sortie />
      </main>
    </MotionConfig>
  );
}

const ICONES: Record<IdInvention, typeof Rocket> = {
  fusee: Rocket,
  architecture: Landmark,
  microscope: Microscope,
  satellite: Satellite,
  ordinateur: Monitor,
};

function IconeInvention({ id }: { id: IdInvention }) {
  const Icone = ICONES[id];
  return <Icone size={24} strokeWidth={1.4} aria-hidden="true" />;
}

/** Le Cœur de l’Humanité : titre, appels à l'action, scène 3D et fiche de l'invention choisie. */
function Coeur({
  selection,
  inspection,
  onChoisir,
  onInspecter,
  calme,
  compact,
  delai,
}: {
  selection: IdInvention | null;
  inspection: IdInvention | null;
  onChoisir: (id: IdInvention | null) => void;
  onInspecter: (id: IdInvention | null) => void;
  calme: boolean;
  compact: boolean;
  delai: number;
}) {
  const apparition = (i: number) => ({
    initial: { opacity: 0, y: 28, filter: "blur(8px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { duration: 1.1, delay: delai + i * 0.12, ease: doux },
  });
  const inv = selection ? INVENTIONS[selection] : null;

  return (
    <section className="relative min-h-[max(118svh,54rem)] overflow-hidden lg:min-h-svh" aria-labelledby="titre-core">
      {/* Halo central et horizon holographique */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute top-[42%] left-1/2 size-[70vmin] -translate-1/2 rounded-full bg-[radial-gradient(circle,rgb(95_227_255/0.16),transparent_65%)] lg:left-[62%]" />
        <div className="absolute inset-x-0 bottom-0 h-[38%] mask-[linear-gradient(to_bottom,transparent,#000_45%,#000_72%,transparent)] bg-[linear-gradient(rgb(95_227_255/0.07)_1px,transparent_1px),linear-gradient(90deg,rgb(95_227_255/0.07)_1px,transparent_1px)] bg-size-[64px_64px] transform-[perspective(700px)_rotateX(62deg)] origin-bottom" />
      </div>

      {/* La scène 3D */}
      <div className="absolute inset-x-0 top-[max(30rem,52svh)] bottom-0 lg:inset-y-0 lg:top-0 lg:right-0 lg:left-[30%]">
        <Scene
          selection={selection}
          inspection={inspection}
          onChoisir={onChoisir}
          onReinitialiser={() => onChoisir(null)}
          calme={calme}
          compact={compact}
        />
      </div>

      {/* Le titre */}
      <div className="pointer-events-none relative z-10 flex flex-col px-marge pt-28 pb-6 lg:min-h-svh lg:w-[52%] lg:justify-center lg:pt-24">
        <h1 id="titre-core" className="mt-6 font-serif text-[clamp(2.9rem,7vw,7.25rem)]/[0.92] font-medium tracking-[-0.045em]">
          <m.span {...apparition(1)} className="block">
            Le Cœur de
          </m.span>
          <m.span
            {...apparition(2)}
            className="block bg-[linear-gradient(100deg,#f8e2ad_10%,#d6ad5f_45%,#8a6a2f_60%,#f1d08c_80%)] bg-clip-text pl-[0.15em] text-transparent italic sm:pl-[0.35em]"
          >
            l’Humanité
          </m.span>
        </h1>
        <m.p {...apparition(3)} className="mt-7 max-w-md font-serif text-[clamp(1.3rem,2vw,1.75rem)]/[1.3] text-os-2">
          Découvrez les inventions de 2046 et décidez ce que les preuves permettent d’affirmer.
        </m.p>
        <m.div {...apparition(4)} className="pointer-events-auto mt-7 flex flex-wrap gap-3">
          <Link
            to="/musee"
            viewTransition
            className="group inline-flex items-center gap-3 bg-[linear-gradient(100deg,#f8e2ad,#d6ad5f)] px-6 py-4 font-serif text-xl font-semibold leading-tight text-onyx normal-case shadow-[0_0_40px_rgb(214_173_95/0.3)] transition-[box-shadow,translate] duration-500 ease-doux hover:-translate-y-0.5 hover:shadow-[0_0_60px_rgb(214_173_95/0.5)]"
          >
            {ACTIONS.explorer}
            <ArrowRight size={15} className="transition-transform duration-500 group-hover:translate-x-1" aria-hidden="true" />
          </Link>
          <Link
            to="/scanner"
            viewTransition
            className="group inline-flex items-center gap-3 border border-cyan/60 bg-onyx/40 px-6 py-4 font-serif text-xl font-semibold leading-tight text-cyan-pale normal-case backdrop-blur-sm transition-[background-color,border-color,box-shadow] duration-500 hover:border-cyan hover:bg-cyan/10 hover:shadow-[0_0_40px_rgb(95_227_255/0.25)]"
          >
            <ScanSearch size={15} className="transition-transform duration-500 group-hover:rotate-12" aria-hidden="true" />
            {ACTIONS.examiner}
          </Link>
        </m.div>
      </div>

      {/* Fiche holographique de l'invention choisie */}
      <AnimatePresence>
        {inv && (
          <m.aside
            key={inv.id}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.5, ease: doux }}
            className="absolute right-marge bottom-8 z-20 w-[min(26rem,calc(100%-2.5rem))] border border-cyan/50 bg-onyx/80 p-6 shadow-[0_0_60px_rgb(95_227_255/0.2)] backdrop-blur-md"
            aria-live="polite"
          >
            <button
              type="button"
              onClick={() => onChoisir(null)}
              className="absolute top-4 right-4 cursor-pointer text-os-3 transition-colors hover:text-os"
              aria-label="Fermer la fiche"
            >
              <X size={16} />
            </button>
            <div className="flex items-start gap-4 pr-6">
              {/* Illustration : l'emblème de l'invention (sa miniature 3D est cadrée dans la sphère) */}
              <span className="grid size-14 shrink-0 place-items-center rounded-full border border-cyan/50 bg-cyan/10 text-cyan-pale shadow-[0_0_30px_rgb(95_227_255/0.3)]">
                <IconeInvention id={inv.id} />
              </span>
              <div>
                <p className="font-mono text-micro tracking-catalogue text-cyan uppercase">{inv.domaine}</p>
                <h2 className="mt-1 font-serif text-[2rem]/none">{inv.nom}</h2>
              </div>
            </div>
            <dl className="mt-5 grid gap-3 text-[0.93rem]/relaxed">
              <div>
                <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Description</dt>
                <dd className="mt-0.5 text-os-2">{inv.description}</dd>
              </div>
              <div>
                <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Son importance pour l’Humanité</dt>
                <dd className="mt-0.5 text-os-2">{inv.importance}</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onInspecter(inspection === inv.id ? null : inv.id)}
                aria-pressed={inspection === inv.id}
                className="group inline-flex cursor-pointer items-center gap-2 border border-cyan/60 bg-cyan/10 px-4 py-2.5 font-mono text-micro font-medium tracking-catalogue text-cyan-pale uppercase transition-[background-color,box-shadow] duration-300 hover:bg-cyan/20 hover:shadow-[0_0_24px_rgb(95_227_255/0.35)]"
              >
                <Eye size={13} className="transition-transform duration-300 group-hover:scale-110" aria-hidden="true" />
                {inspection === inv.id ? "Revenir à la sphère" : "Découvrir cette invention"}
              </button>
              {inv.ficheId && (
                <Link
                  to={`/preuves/${encodeURIComponent(inv.ficheId)}`}
                  viewTransition
                  className="inline-flex items-center gap-2 border border-laiton/60 px-4 py-2.5 font-mono text-micro font-medium tracking-catalogue text-laiton-clair uppercase transition-colors hover:bg-laiton/10"
                >
                  Examiner les preuves →
                </Link>
              )}
            </div>
            {!inv.ficheId && (
              <p className="mt-4 border-l border-cyan/40 pl-3 text-[0.8rem] text-os-3 italic">
                Aucune affirmation de la collection n’est encore associée à cette invention : il n’y a pas de preuves à
                examiner. Pour vérifier un texte à son sujet, soumettez-le à l’Analyseur de vérité.
              </p>
            )}
          </m.aside>
        )}
      </AnimatePresence>
    </section>
  );
}

// --------------------------------------------------------------------------- les trois collections

function Collections() {
  const [resumes, setResumes] = useState<ResumeEvidence[] | null>(null);
  const [erreur, setErreur] = useState(false);
  useEffect(() => {
    evidenceApi.liste().then(setResumes).catch(() => setErreur(true));
  }, []);

  return (
    <section className="relative px-marge pt-[12vh] pb-[6vh]" aria-labelledby="collections-titre">
      <header className={`grid gap-6 border-b border-trait pb-10 lg:grid-cols-12 ${revele}`} data-reveal>
        <p className={`${surtitre} lg:col-span-12`}>Les collections du Cœur</p>
        <h2 id="collections-titre" className="font-serif text-aile lg:col-span-7">
          Trois mémoires, <em className="text-laiton-clair">un seul critère</em>
        </h2>
        <p className="self-end text-os-2 lg:col-span-5">
          Chaque pièce rejoint une collection selon ce que ses sources démontrent réellement — jamais selon ce qu’elle
          promet.
        </p>
      </header>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        {COLLECTIONS.map((c, i) => {
          const pieces = resumes?.filter((r) => c.statuts.includes(r.statut)) ?? [];
          return (
            <m.article
              key={c.cle}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-10%" }}
              transition={{ duration: 0.9, delay: i * 0.12, ease: doux }}
              whileHover={{ y: -6 }}
              className={`group relative flex min-h-[26rem] flex-col overflow-hidden border bg-[linear-gradient(to_bottom,rgb(17_27_51/0.75),rgb(5_7_13/0.6))] p-7 backdrop-blur-sm ${c.trait}`}
              style={{ "--lueur": c.lueur } as CSSProperties}
              aria-labelledby={`col-${c.cle}`}
            >
              {/* Faisceau de vitrine */}
              <span
                className="pointer-events-none absolute -top-20 left-1/2 h-64 w-3/4 -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse,var(--lueur),transparent_70%)] opacity-60 transition-opacity duration-700 group-hover:opacity-100"
                aria-hidden="true"
              />
              <div className={`relative flex items-start justify-between ${c.teinte}`}>
                <Embleme cle={c.cle} />
                <span className="font-mono text-micro tracking-catalogue text-os-3">0{i + 1} / 03</span>
              </div>
              <p className="relative mt-6 font-mono text-micro tracking-catalogue text-os-3 uppercase">{c.sous}</p>
              <h3 id={`col-${c.cle}`} className={`relative mt-1 font-serif text-[2.1rem]/none ${c.teinte}`}>
                {c.titre}
              </h3>
              <p className="relative mt-4 text-[0.95rem]/relaxed text-os-2">{c.definition}</p>

              <div className="relative mt-auto pt-8">
                <p className="border-t border-trait pt-4 font-mono text-micro tracking-catalogue text-os-3 uppercase">
                  {resumes === null && !erreur
                    ? "Inventaire en cours…"
                    : erreur
                      ? "Archives injoignables"
                      : `${pieces.length} pièce${pieces.length > 1 ? "s" : ""}`}
                </p>
                {resumes && pieces.length === 0 && (
                  <p className="mt-3 text-[0.9rem] text-os-3 italic">Aucune pièce dans cette collection pour l’instant.</p>
                )}
                <ul className="mt-2 grid gap-1">
                  {pieces.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={`/preuves/${encodeURIComponent(p.id)}`}
                        viewTransition
                        className="group/l flex items-baseline justify-between gap-3 py-1.5 font-serif text-[1.15rem]/snug text-os transition-colors hover:text-cyan-pale"
                      >
                        « {p.enonce} »
                        <ArrowRight size={14} className="shrink-0 transition-transform group-hover/l:translate-x-1" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </m.article>
          );
        })}
      </div>
    </section>
  );
}

const MANIFESTE =
  "Ici reposent les réussites que l’humanité a rêvées, construites, puis tenues. Chaque promesse exposée porte son dossier de preuves : car en 2046, une merveille sans source n’est qu’une rumeur.";

function Manifeste() {
  const ref = useRef<HTMLElement>(null);
  useProgression(ref, "epingle");
  const mots = MANIFESTE.split(" ");
  return (
    <section
      ref={ref}
      className="relative h-[220vh] [--p:0] lg:h-[260vh] motion-reduce:h-auto"
      aria-label="Manifeste du musée"
    >
      <div className="sticky top-0 grid h-svh max-w-328 content-center gap-8 px-marge motion-reduce:relative motion-reduce:h-auto motion-reduce:py-[20vh]">
        <p className={surtitre}>Manifeste</p>
        <p
          className="font-serif text-manifeste text-pretty"
          style={{ "--n": mots.length } as CSSProperties}
        >
          {/* Chaque mot s'allume à mesure que la progression --p avance */}
          {mots.map((m, i) => (
            <span
              key={i}
              className="opacity-[clamp(0.13,calc(var(--p)*(var(--n)+8)-var(--i)),1)] motion-reduce:opacity-100"
              style={{ "--i": i } as CSSProperties}
            >
              {m}{" "}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}

/** Le laboratoire du musée : présentation du Truth Scanner et de ses trois critères. */
function Laboratoire() {
  return (
    <section className="relative px-marge pt-[14vh] pb-[6vh]" aria-labelledby="labo-titre">
      <div className={`grid gap-10 lg:grid-cols-12 lg:gap-x-6 ${revele}`} data-reveal>
        <div className="lg:col-span-5">
          <p className={surtitre}>Laboratoire · Niveau −2</p>
          <h2 id="labo-titre" className="mt-5 font-serif text-aile">
            Analyseur <em className="text-laiton-clair">de vérité</em>
          </h2>
          <p className="mt-6 max-w-md text-os-2">
            Avant d’entrer dans les salles, apprenez à lire une promesse. L’analyseur extrait chaque
            affirmation d’un texte, retrouve ses passages exacts, et compte ce qui est réellement
            documenté — sans jamais inventer de preuve.
          </p>
          <Link to="/scanner" viewTransition className={`${entrer} max-w-sm`}>
            <span className={entrerTexte}>Ouvrir le laboratoire</span>
            <span className={entrerFleche} aria-hidden="true">
              →
            </span>
          </Link>
        </div>
        <div className="lg:col-span-7 lg:self-end">
          <Protocole />
          <p className="mt-4 font-mono text-micro tracking-catalogue text-os-3 uppercase">
            Le score mesure la documentation, pas la vérité.
          </p>
        </div>
      </div>
    </section>
  );
}

function Sortie() {
  const [sante, setSante] = useState<Sante | null | "hors-ligne">(null);
  useEffect(() => {
    api
      .sante()
      .then(setSante)
      .catch(() => setSante("hors-ligne"));
  }, []);
  return (
    <footer className="relative z-1 px-marge pt-[14vh] pb-8">
      <p className={`font-serif text-sortie ${revele}`} data-reveal>
        La prochaine salle
        <br />
        reste <em className="text-laiton-clair">à inventer.</em>
      </p>
      <div className="mt-[10vh] flex flex-wrap justify-between gap-6 border-t border-trait pt-5 font-mono text-micro tracking-catalogue text-os-3 uppercase">
        <p>VériFutur 2046 · Musée des réussites extraordinaires de l’Humanité</p>
        <p>
          {sante === null && "Liaison avec le coffre…"}
          {sante === "hors-ligne" && (
            <>
              <span className={pointEteint} aria-hidden="true" />
              Coffre hors ligne
            </>
          )}
          {sante && sante !== "hors-ligne" && (
            <>
              <span className={pointAllume} aria-hidden="true" />
              Coffre connecté · Analyse IA {sante.ia ? "active" : "en veille"}
            </>
          )}
        </p>
        <p>Nuit de l’Info</p>
      </div>
    </footer>
  );
}