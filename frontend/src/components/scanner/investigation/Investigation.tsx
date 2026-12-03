import { useEffect, useState } from "react";
import type { AnalyzeResponse } from "../../../types";
import CartePreuves from "./CartePreuves";
import Dissection from "./Dissection";
import Evaluation from "./Evaluation";
import { useDossiers } from "./dossiers";
import Pieces from "./Pieces";
import SalleExamen from "./SalleExamen";
import Verdict from "./Verdict";
import Vides from "./Vides";
import { numeroAff, statutAffirmation, TEINTE } from "./derive";

const CHAPITRES = [
  { id: "dossier-ouverture", n: "01", nom: "Salle d’examen" },
  { id: "dossier-pieces", n: "02", nom: "Pièces" },
  { id: "dossier-dissection", n: "03", nom: "Dissection" },
  { id: "dossier-preuves", n: "04", nom: "Enquête visuelle" },
  { id: "dossier-evaluation", n: "05", nom: "Niveau de preuve" },
  { id: "dossier-vides", n: "06", nom: "À vérifier" },
  { id: "dossier-verdict", n: "07", nom: "Mémoire" },
];

/**
 * Rapport d'investigation : sept chapitres, de l'entrée dans la salle d'examen à la
 * mémoire de l'enquête. Toutes les données viennent de POST /api/analyze.
 */
export default function Investigation({
  rapport: r,
  affirmationInitiale,
  onNouvelle,
}: {
  rapport: AnalyzeResponse;
  /** Affirmation à ouvrir d'emblée (analyse rouverte) ; sinon la première. */
  affirmationInitiale?: number | null;
  /** Identifiant de l'analyse rouverte : sert de clé côté Scanner, pas encore affiché ici. */
  archiveId?: string;
  onNouvelle: () => void;
}) {
  const [choisie, setChoisie] = useState<number | null>(
    r.affirmations.some((x) => x.id === affirmationInitiale) ? affirmationInitiale! : (r.affirmations[0]?.id ?? null),
  );
  const [chapitre, setChapitre] = useState(CHAPITRES[0].id);
  const a = r.affirmations.find((x) => x.id === choisie) ?? null;
  const rang = CHAPITRES.findIndex((c) => c.id === chapitre);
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

  const aller = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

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
        <SalleExamen r={r} choisie={choisie} onChoisir={setChoisie} />
        <Pieces r={r} dossierDe={dossierDe} onChoisir={setChoisie} />
        <Dissection r={r} a={a} onChoisir={setChoisie} />
        <CartePreuves r={r} a={a} dossierDe={dossierDe} onChoisir={setChoisie} />
        <Evaluation r={r} a={a} dossierDe={dossierDe} onChoisir={setChoisie} />
        <Vides r={r} dossierDe={dossierDe} />
        <Verdict r={r} dossierDe={dossierDe} onNouvelle={onNouvelle} />
      </div>
    </section>
  );
}
