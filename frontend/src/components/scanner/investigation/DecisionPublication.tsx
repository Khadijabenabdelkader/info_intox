import { useState } from "react";
import { ArrowRight, Check, FileText } from "lucide-react";
import type { AnalyzeResponse } from "../../../types";

const options = [
  {
    id: "A",
    debut: "La façade réduit la température de 8 °C ",
    portee: "dans toutes les classes",
    fin: ".",
    statut: "Portée non étayée",
    explication: "Le dossier décrit une seule classe. Il faudrait des mesures dans d’autres classes pour étendre le résultat.",
  },
  {
    id: "B",
    debut: "Lors d’un essai fictif ",
    portee: "dans une classe",
    fin: ", une baisse de 8 °C a été observée.",
    statut: "Portée conforme à l’essai fictif",
    explication: "La formulation garde le chiffre de 8 °C, situe l’observation dans le scénario fictif et précise où elle a été faite.",
  },
] as const;

type Formulation = (typeof options)[number];

function Phrase({ option }: { option: Formulation }) {
  return <>{option.debut}<mark className="bg-transparent text-inherit underline decoration-laiton decoration-2 underline-offset-4">{option.portee}</mark>{option.fin}</>;
}

export function concerneLaFacade(rapport: AnalyzeResponse) {
  return rapport.preuves?.some((preuve) => preuve.affirmation_reference_id === "facade-respirante-8c");
}

export function PieceFictive() {
  return (
    <aside className="mt-10 grid gap-5 border border-laiton/40 bg-laiton/5 p-6 sm:grid-cols-[auto_1fr_auto] sm:items-start sm:p-8">
      <FileText aria-hidden="true" className="text-laiton-clair" />
      <div>
        <p className="font-mono text-micro tracking-catalogue text-laiton-clair uppercase">Simulation du musée</p>
        <h3 className="mt-2 font-serif text-3xl text-os">Un essai dans une seule classe</h3>
        <p className="mt-3 max-w-xl text-os-2">
          Dans ce scénario fictif, les inventeurs observent une baisse de 8 °C dans une classe,
          un après-midi. Le dossier ne présente aucune mesure dans d’autres classes.
        </p>
      </div>
      <a href="#dossier-verdict" className="inline-flex items-center gap-2 text-laiton-clair underline underline-offset-4">
        Choisir la formulation <ArrowRight size={16} aria-hidden="true" />
      </a>
    </aside>
  );
}

export function DecisionPublication() {
  const [choix, setChoix] = useState<Formulation["id"] | null>(null);
  const selection = options.find((option) => option.id === choix);

  return (
    <section aria-labelledby="decision-publication" className="mt-16 border-t border-laiton/50 bg-laiton/5 px-4 py-7 sm:p-10">
      <h3 id="decision-publication" className="max-w-2xl font-serif text-4xl text-os sm:text-5xl">
        Quelle phrase publierais-tu dans le musée ?
      </h3>
      <p className="mt-4 max-w-2xl text-os-2">Choisis la formulation qui correspond au dossier d’essai.</p>
      <div role="group" aria-label="Formulations proposées" className="mt-7 grid gap-4 md:grid-cols-2">
        {options.map((option) => {
          const active = choix === option.id;
          return (
            <button key={option.id} type="button" aria-pressed={active} onClick={() => setChoix(option.id)}
              className={`flex h-full cursor-pointer items-start gap-4 border px-4 py-5 text-left font-serif text-xl/7 text-os transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-laiton-clair sm:px-5 ${active ? "border-laiton-clair bg-laiton/15" : "border-trait bg-onyx hover:border-laiton-clair"}`}>
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center border border-laiton/50 font-mono text-xs text-laiton-clair" aria-hidden="true">
                {active ? <Check size={16} /> : option.id}
              </span>
              <span><Phrase option={option} /></span>
            </button>
          );
        })}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {selection && (
          <figure className="mt-8 border border-laiton/55 bg-[#eee3ce] p-5 text-[#302419] shadow-[0_22px_55px_-32px_#000] sm:p-8">
            <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#96744e]/60 pb-3">
              <span className="font-mono text-micro tracking-catalogue text-[#614523] uppercase">Aperçu de la fiche fictive</span>
              <span className="font-serif text-xl italic">La façade qui respire</span>
            </figcaption>
            <blockquote className="my-5 font-serif text-[clamp(1.65rem,4vw,2.65rem)] leading-tight">
              « <Phrase option={selection} /> »
            </blockquote>
            <div className="border-t border-[#96744e]/60 pt-4">
              <p className={`font-semibold ${selection.id === "A" ? "text-[#7d2b24]" : "text-[#35523e]"}`}>{selection.statut}</p>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#564536] sm:text-base">{selection.explication}</p>
            </div>
          </figure>
        )}
      </div>
    </section>
  );
}
