import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CeQuiResteIncertain from "./CeQuiResteIncertain";
import EtatAnalyse from "./EtatAnalyse";
import FiabiliteTexte from "./FiabiliteTexte";
import SourcesIdentifiees from "./SourcesIdentifiees";
import ResumeEnquete from "./ResumeEnquete";
import type { AnalyzeResponse } from "../../../types";
import CartePreuves from "./CartePreuves";
import Dissection from "./Dissection";
import { useDossiers } from "./dossiers";
import EnregistrerAnalyse from "./EnregistrerAnalyse";
import Evaluation from "./Evaluation";
import Ouverture from "./Ouverture";
import Verdict from "./Verdict";
import Vides from "./Vides";
import { numeroAff, ouvrirChapitre, statutAffirmation, TEINTE } from "./derive";

const CHAPITRES = [
  { id: "dossier-ouverture", n: "01", nom: "Ouverture" },
  { id: "dossier-dissection", n: "02", nom: "Dissection" },
  { id: "dossier-preuves", n: "03", nom: "Preuves" },
  { id: "dossier-evaluation", n: "04", nom: "Évaluation" },
  { id: "dossier-vides", n: "05", nom: "Les vides" },
  { id: "dossier-verdict", n: "06", nom: "Verdict" },
];

/**
 * Rapport d'investigation : six chapitres qui racontent l'analyse, de l'ouverture du
 * dossier au verdict. Toutes les données viennent de POST /api/analyze.
 */
export default function Investigation({
  rapport: r,
  affirmationInitiale,
  archiveId,
  onNouvelle,
}: {
  rapport: AnalyzeResponse;
  affirmationInitiale?: number | null;
  /** Clé de l'analyse rouverte depuis Mes analyses (/scanner?analyse=…) : un nouvel enregistrement la met à jour. */
  archiveId?: string;
  onNouvelle: () => void;
}) {
  const [choisie, setChoisie] = useState<number | null>(affirmationInitiale ?? r.affirmations[0]?.id ?? null);
  const [chapitre, setChapitre] = useState(CHAPITRES[0].id);
  const a = r.affirmations.find((x) => x.id === choisie) ?? null;
  const rang = CHAPITRES.findIndex((c) => c.id === chapitre);
  // Dossiers de sources du musée rattachés aux affirmations (lus par le Verdict).
  const dossierDe = useDossiers(r.preuves);

  // Le chapitre lu est celui qui traverse le milieu de l'écran.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entrees) => entrees.forEach((e) => e.isIntersecting && setChapitre(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    CHAPITRES.forEach((c) => {
      const el = document.getElementById(c.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  const aller = (id: string) => {
    ouvrirChapitre(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section id="rapport" className="mt-[14vh] scroll-mt-24 lg:grid lg:grid-cols-[9.5rem_1fr] lg:gap-x-12" aria-label="Rapport d’enquête">
      {/* Rail des chapitres */}
      <nav className="hidden lg:block" aria-label="Chapitres du rapport">
        <div className="sticky top-28">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Rapport</p>
          <div className="relative mt-5 pl-5">
            <span className="absolute top-1 bottom-1 left-0 w-px bg-trait" aria-hidden="true" />
            <span
              className="absolute top-1 left-0 w-px bg-laiton-clair transition-[height] duration-700 ease-doux"
              style={{ height: `calc(${((rang + 1) / CHAPITRES.length) * 100}% - 0.5rem)` }}
              aria-hidden="true"
            />
            <ol className="grid gap-3">
              {CHAPITRES.map((c, i) => (
                <li key={c.id}>
                  <a
                    href={`#${c.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      aller(c.id);
                    }}
                    aria-current={c.id === chapitre ? "step" : undefined}
                    className={`flex items-baseline gap-2 font-mono text-micro tracking-catalogue uppercase transition-colors duration-300 ${
                      c.id === chapitre ? "text-os" : i < rang ? "text-os-2" : "text-os-3 hover:text-os-2"
                    }`}
                  >
                    <span className={c.id === chapitre ? "text-laiton-clair" : ""}>{c.n}</span>
                    {c.nom}
                  </a>
                </li>
              ))}
            </ol>
          </div>

          {r.affirmations.length > 1 && (
            <div className="mt-10">
              <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Pièce examinée</p>
              <ul className="mt-3 grid gap-1.5">
                {r.affirmations.map((x) => (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => setChoisie(x.id)}
                      aria-pressed={x.id === choisie}
                      className={`flex w-full cursor-pointer items-center gap-2 font-mono text-xs tabular-nums transition-colors ${
                        x.id === choisie ? "text-os" : "text-os-3 hover:text-os-2"
                      }`}
                    >
                      <span className={`size-1.5 rounded-full ${TEINTE[statutAffirmation(x)].fond}`} aria-hidden="true" />A{numeroAff(x)}
                      <span className="ml-auto">{x.evaluation.score}/3</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </nav>

      <div className="min-w-0">
        <EtatAnalyse r={r} />
        {r.fiabilite && <FiabiliteTexte fiabilite={r.fiabilite} />}
        <CeQuiResteIncertain r={r} onChoisir={setChoisie} />
        <SourcesIdentifiees r={r} onChoisir={setChoisie} />
        <ResumeEnquete affirmation={a} />
        <Ouverture r={r} choisie={choisie} onChoisir={setChoisie} />
        <Dissection r={r} a={a} onChoisir={setChoisie} />
        <CartePreuves r={r} a={a} onChoisir={setChoisie} />
        <Evaluation r={r} a={a} onChoisir={setChoisie} />
        <Vides r={r} />
        <Verdict r={r} dossierDe={dossierDe} onNouvelle={onNouvelle} />
        <EnregistrerAnalyse r={r} archiveId={archiveId} affirmation={a} />

        {/* Après l'analyse, l'entraînement : trier soi-même des sources réelles. */}
        <aside className="mt-16 flex flex-col gap-5 border border-cyan/30 bg-cyan/5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <p className="font-mono text-micro tracking-catalogue text-cyan-pale uppercase">Exercer son esprit critique</p>
            <p className="mt-2 font-serif text-2xl text-os">À votre tour de trier les preuves.</p>
            <p className="mt-1 max-w-xl text-os-2">
              Dans le Défi, classez de vraies sources : lesquelles soutiennent une affirmation, lesquelles ne prouvent rien, lesquelles la contredisent ?
            </p>
          </div>
          <Link
            to="/defi"
            viewTransition
            className="group inline-flex shrink-0 items-center gap-2 border border-cyan/60 px-5 py-3 font-serif text-xl font-semibold text-cyan-pale transition-colors hover:bg-cyan/10"
          >
            Relever le Défi
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </aside>
      </div>
    </section>
  );
}