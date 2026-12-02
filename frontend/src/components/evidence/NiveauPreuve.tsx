import { BookMarked, Crosshair, FlaskConical } from "lucide-react";
import type { EvaluationPreuves, Source } from "../../types";

const ICONES = { source: BookMarked, methode: FlaskConical, portee: Crosshair } as const;

/** Les trois critères du Mathematical Truth Engine, évalués d'après les sources. */
export default function NiveauPreuve({ ev, sources }: { ev: EvaluationPreuves; sources: Source[] }) {
  const titre = (id: string | null) => sources.find((s) => s.id === id)?.titre;
  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-x-6">
      <div className="lg:col-span-5">
        <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Le calcul, d’après les sources</p>
        <p className="mt-4 flex flex-wrap items-baseline gap-x-3 font-serif text-[clamp(2.2rem,4.4vw,3.6rem)]/none tabular-nums">
          {ev.criteres.map((c, i) => (
            <span key={c.cle} className="inline-flex items-baseline gap-3">
              <span className={c.documente ? "text-laiton-clair" : "text-vermillon"}>{c.documente ? 1 : 0}</span>
              {i < ev.criteres.length - 1 && <span className="text-os-3">+</span>}
            </span>
          ))}
          <span className="text-os-3">=</span>
          <span>
            {ev.score}
            <span className="text-os-3">/{ev.total}</span>
          </span>
        </p>
        <p className="mt-6 font-serif text-[1.35rem]/[1.35] text-os-2">
          {ev.sources_directes === 0
            ? "Aucune source directe : aucun des trois critères ne peut être rempli."
            : `${ev.sources_directes} source${ev.sources_directes > 1 ? "s" : ""} directe${ev.sources_directes > 1 ? "s" : ""} prise${ev.sources_directes > 1 ? "s" : ""} en compte.`}
        </p>
        {ev.sources_ecartees > 0 && (
          <p className="mt-4 border-l-2 border-vermillon/60 pl-4 text-[0.92rem]/relaxed text-os-2">
            <span className="font-mono text-micro tracking-catalogue text-vermillon uppercase">
              {ev.sources_ecartees} source{ev.sources_ecartees > 1 ? "s" : ""} écartée{ev.sources_ecartees > 1 ? "s" : ""} du calcul ·{" "}
            </span>
            le contexte et les preuves insuffisantes éclairent le sujet, mais ne prouvent pas le résultat chiffré.
          </p>
        )}
      </div>

      <ol className="lg:col-span-7">
        {ev.criteres.map((c) => {
          const Icone = ICONES[c.cle];
          return (
            <li key={c.cle} className="grid grid-cols-[2.5rem_1fr] gap-x-4 border-t border-trait py-5">
              <span
                className={`grid size-10 place-items-center rounded-full border ${
                  c.documente ? "border-laiton bg-laiton text-onyx" : "border-vermillon/60 text-vermillon"
                }`}
                aria-hidden="true"
              >
                <Icone size={16} strokeWidth={1.6} />
              </span>
              <div>
                <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-serif text-[1.4rem]/tight">{c.libelle}</span>
                  <span className={`font-mono text-micro tracking-catalogue uppercase ${c.documente ? "text-laiton-clair" : "text-vermillon"}`}>
                    {c.documente ? "Documenté · 1" : "Non documenté · 0"}
                  </span>
                </p>
                {c.extrait && (
                  <p className="mt-2 border-l border-laiton/60 pl-3 font-serif text-[1.05rem] text-os italic">
                    « {c.extrait} » {titre(c.source_id) && <span className="not-italic text-os-3">— {titre(c.source_id)}</span>}
                  </p>
                )}
                <p className="mt-2 text-[0.92rem]/relaxed text-os-2">{c.explication}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
