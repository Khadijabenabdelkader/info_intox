import { BookMarked, Crosshair, FlaskConical } from "lucide-react";
import { useState } from "react";
import type { Affirmation, AnalyzeResponse, CleCritere } from "../../../types";
import Chapitre, { SelecteurPieces } from "./Chapitre";
import { numeroAff, phraseCriteres } from "./derive";

const ICONES = { source: BookMarked, methode: FlaskConical, portee: Crosshair } as const;

// Triangle de documentation : un axe par critère.
const CX = 170;
const CY = 178;
const R = 130;
const ANGLES: Record<CleCritere, number> = { source: -90, methode: 30, portee: 150 };
const point = (cle: CleCritere, r: number) => {
  const t = (ANGLES[cle] * Math.PI) / 180;
  return [CX + Math.cos(t) * R * r, CY + Math.sin(t) * R * r] as const;
};
const ORDRE: CleCritere[] = ["source", "methode", "portee"];
const polygone = (valeurs: Record<CleCritere, number>) => ORDRE.map((c) => point(c, valeurs[c]).join(",")).join(" ");
const valeursDe = (a: Affirmation) =>
  Object.fromEntries(a.evaluation.criteres.map((c) => [c.cle, c.documente ? 1 : 0.14])) as Record<CleCritere, number>;

interface Props {
  r: AnalyzeResponse;
  a: Affirmation | null;
  onChoisir: (id: number) => void;
}

export default function Evaluation({ r, a, onChoisir }: Props) {
  const [survol, setSurvol] = useState<CleCritere | null>(null);

  return (
    <Chapitre
      id="dossier-evaluation"
      numero="04"
      code="Scientific Evaluation"
      titre={
        <>
          Évaluation <em className="text-laiton-clair">documentaire</em>
        </>
      }
      chapo="Trois questions, trois axes. Un sommet n’atteint le bord que si le texte en apporte la preuve, retrouvée mot pour mot ; sinon il s’effondre vers le centre."
    >
      {!a ? (
        <p className="font-serif text-avis text-os-2">Aucune affirmation à évaluer.</p>
      ) : (
        <>
          <SelecteurPieces ids={r.affirmations.map((x) => x.id)} choisie={a.id} onChoisir={onChoisir} />
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-x-6">
            {/* Le triangle */}
            <figure className="mx-auto w-full max-w-md lg:col-span-5">
              <svg viewBox="0 0 340 330" className="w-full overflow-visible" role="img" aria-label={`Triangle de documentation de l’affirmation ${numeroAff(a)} : ${a.evaluation.libelle}`}>
                <polygon points={polygone({ source: 1, methode: 1, portee: 1 })} fill="none" stroke="currentColor" className="text-os-3" />
                <polygon points={polygone({ source: 0.5, methode: 0.5, portee: 0.5 })} fill="none" stroke="currentColor" strokeDasharray="2 5" className="text-trait" />
                {ORDRE.map((c) => {
                  const [x, y] = point(c, 1);
                  return <line key={c} x1={CX} y1={CY} x2={x} y2={y} stroke="currentColor" className="text-trait" />;
                })}
                {/* Les autres affirmations, en filigrane */}
                {r.affirmations
                  .filter((x) => x.id !== a.id)
                  .map((x) => (
                    <polygon key={x.id} points={polygone(valeursDe(x))} fill="none" stroke="currentColor" strokeDasharray="1 4" className="text-os-3/60" />
                  ))}
                <polygon
                  key={a.id}
                  points={polygone(valeursDe(a))}
                  pathLength={1}
                  fill="currentColor"
                  stroke="currentColor"
                  className="animate-tracer fill-laiton/15 text-laiton-clair [stroke-dasharray:1] [stroke-dashoffset:1]"
                />
                {a.evaluation.criteres.map((c) => {
                  const [x, y] = point(c.cle, c.documente ? 1 : 0.14);
                  const [lx, ly] = point(c.cle, 1.24);
                  const eclaire = survol === c.cle;
                  return (
                    <g key={c.cle}>
                      <circle
                        cx={x}
                        cy={y}
                        r={eclaire ? 9 : 6}
                        className={`transition-all duration-300 ${c.documente ? "fill-laiton-clair" : "fill-onyx stroke-vermillon"}`}
                        strokeWidth={1.5}
                      />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        className={`font-mono text-[10px] tracking-[0.14em] uppercase ${c.documente ? "fill-laiton-clair" : "fill-vermillon"}`}
                      >
                        {c.libelle.split(" ")[0]} · {c.documente ? "1" : "0"}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <figcaption className="mt-2 text-center font-mono text-micro tracking-catalogue text-os-3 uppercase">
                Bord = prouvé · centre = absent
              </figcaption>
            </figure>

            {/* Le calcul, puis chaque critère */}
            <div className="lg:col-span-7">
              <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Le calcul, sans boîte noire</p>
              <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-2 font-serif text-[clamp(2rem,4vw,3.4rem)]/none tabular-nums">
                {a.evaluation.criteres.map((c, i) => (
                  <span key={c.cle} className="inline-flex items-baseline gap-3">
                    <span
                      onMouseEnter={() => setSurvol(c.cle)}
                      onMouseLeave={() => setSurvol(null)}
                      className={`relative cursor-default ${c.documente ? "text-laiton-clair" : "text-vermillon"}`}
                    >
                      {c.documente ? 1 : 0}
                      <span className="absolute top-full left-1/2 mt-1 -translate-x-1/2 font-mono text-[0.55rem] tracking-catalogue whitespace-nowrap text-os-3 uppercase">
                        {c.libelle.split(" ")[0]}
                      </span>
                    </span>
                    {i < a.evaluation.criteres.length - 1 && <span className="text-os-3">+</span>}
                  </span>
                ))}
                <span className="text-os-3">=</span>
                <span>
                  {a.evaluation.score}
                  <span className="text-os-3">/{a.evaluation.total}</span>
                </span>
              </p>
              <p className="mt-10 max-w-xl font-serif text-[1.4rem]/[1.35] text-os-2">
                L’affirmation {numeroAff(a)} {phraseCriteres(a)}.
              </p>

              <ol className="mt-10">
                {a.evaluation.criteres.map((c) => {
                  const Icone = ICONES[c.cle];
                  return (
                    <li
                      key={c.cle}
                      onMouseEnter={() => setSurvol(c.cle)}
                      onMouseLeave={() => setSurvol(null)}
                      className={`grid grid-cols-[2.5rem_1fr] gap-x-4 border-t py-5 transition-colors duration-300 ${
                        survol === c.cle ? "border-laiton-clair" : "border-trait"
                      }`}
                    >
                      <span
                        className={`grid size-10 place-items-center rounded-full border ${
                          c.documente ? "border-laiton bg-laiton text-onyx" : c.non_verifie ? "border-dashed border-os-3 text-os-3" : "border-vermillon/60 text-vermillon"
                        }`}
                        aria-hidden="true"
                      >
                        <Icone size={16} strokeWidth={1.6} />
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <span className="font-serif text-[1.45rem]/tight">{c.libelle}</span>
                          <span
                            className={`font-mono text-micro tracking-catalogue uppercase ${
                              c.documente ? "text-laiton-clair" : c.non_verifie ? "text-os-3" : "text-vermillon"
                            }`}
                          >
                            {c.documente ? "Prouvée · 1 point" : c.non_verifie ? "Signalée, introuvable · 0" : "Absente · 0 point"}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[0.88rem] text-os-3 italic">{c.question}</p>
                        {c.passage && (
                          <p className="mt-3 border-l border-laiton/60 pl-3 font-serif text-[1.1rem] text-os">« {c.passage.texte} »</p>
                        )}
                        <p className="mt-2 text-[0.92rem]/relaxed text-os-2">{c.explication}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </>
      )}
    </Chapitre>
  );
}
