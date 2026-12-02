import { RotateCcw } from "lucide-react";
import type { AnalyzeResponse } from "../../../types";
import { revele } from "../../../styles";
import Chapitre from "./Chapitre";
import { statutGlobal, TEINTE, verdictDe } from "./derive";

export default function Verdict({ r, onNouvelle }: { r: AnalyzeResponse; onNouvelle: () => void }) {
  const v = verdictDe(r);
  const statut = statutGlobal(r);

  return (
    <Chapitre
      id="dossier-verdict"
      numero="06"
      code="Final Verdict"
      titre={
        <>
          Conclusions du <em className="text-laiton-clair">laboratoire</em>
        </>
      }
    >
      <div className={revele} data-reveal>
        <p
          className={`font-serif text-[clamp(3.2rem,9vw,8.5rem)]/[0.92] tracking-[-0.035em] italic ${
            statut ? TEINTE[statut].texte : "text-os-2"
          }`}
        >
          {v.titre}.
        </p>
        <p className="mt-6 max-w-2xl font-serif text-[1.5rem]/[1.35] text-os">{v.constat}</p>
      </div>

      <div className="mt-16 grid gap-12 lg:grid-cols-2 lg:gap-x-12">
        <section className={revele} data-reveal aria-labelledby="verdict-oui">
          <h3 id="verdict-oui" className="border-b border-os pb-3 font-mono text-etiquette tracking-etiquette text-laiton-clair uppercase">
            Ce que l’analyse permet d’affirmer
          </h3>
          <ol className="mt-2">
            {v.affirmer.map((p, i) => (
              <li key={i} className="grid grid-cols-[2.25rem_1fr] border-b border-trait py-4">
                <span className="pt-1 font-mono text-micro text-os-3 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-[1rem]/relaxed text-os">{p}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className={revele} data-reveal style={{ transitionDelay: "150ms" }} aria-labelledby="verdict-non">
          <h3 id="verdict-non" className="border-b border-os pb-3 font-mono text-etiquette tracking-etiquette text-vermillon uppercase">
            Ce qu’elle ne permet pas d’affirmer
          </h3>
          <ol className="mt-2">
            {v.nePasAffirmer.map((p, i) => (
              <li key={i} className="grid grid-cols-[2.25rem_1fr] border-b border-trait py-4">
                <span className="pt-1 font-mono text-micro text-os-3" aria-hidden="true">
                  ✕
                </span>
                <span className="text-[1rem]/relaxed text-os-2">{p}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {r.resume && (
        <blockquote className={`mt-16 max-w-3xl border-l-2 border-laiton pl-6 ${revele}`} data-reveal>
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Résumé rédigé par le modèle d’analyse</p>
          <p className="mt-3 font-serif text-[1.4rem]/[1.4] text-os-2 italic">{r.resume}</p>
        </blockquote>
      )}

      <footer className="mt-20 flex flex-col gap-6 border-t border-trait pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl font-mono text-[0.68rem] tracking-widest text-os-3 uppercase">
          {r.avertissement}
        </p>
        <button
          type="button"
          onClick={onNouvelle}
          className="inline-flex shrink-0 cursor-pointer items-center gap-3 self-start border border-os px-5 py-3 font-mono text-[0.72rem] font-medium tracking-etiquette uppercase transition-colors duration-300 hover:bg-os hover:text-onyx"
        >
          <RotateCcw size={14} aria-hidden="true" />
          Ouvrir une nouvelle enquête
        </button>
      </footer>
    </Chapitre>
  );
}
