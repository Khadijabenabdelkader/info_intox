import { m } from "framer-motion";
import { BookMarked, Crosshair, FlaskConical, Info } from "lucide-react";
import { useState } from "react";
import type { Affirmation, AnalyzeResponse, CleCritere } from "../../../types";
import Chapitre, { SelecteurPieces } from "./Chapitre";
import { numeroAff, phraseCriteres } from "./derive";

const ICONES = { source: BookMarked, methode: FlaskConical, portee: Crosshair } as const;

/** Ce que chaque critère demande, expliqué au visiteur (infobulles). */
const DEFINITIONS: Record<CleCritere, string> = {
  source: "Le texte nomme-t-il qui a établi le résultat — une étude, un organisme, une publication ? Sans origine identifiable, impossible de remonter à la mesure.",
  methode: "Le texte dit-il comment le résultat a été obtenu — instrument, protocole, durée, comparaison ? Sans méthode, impossible de refaire la mesure.",
  portee: "Le texte délimite-t-il où, quand et sur combien de cas le résultat vaut ? « Toutes les classes » généralise ; « 12 classes exposées au sud » délimite.",
};

/** Infobulle accessible : au survol comme au focus clavier. */
function Infobulle({ id, texte }: { id: string; texte: string }) {
  return (
    <span className="group/info relative inline-flex">
      <button type="button" aria-describedby={id} aria-label="Ce que demande ce critère" className="cursor-help text-os-3 transition-colors hover:text-cyan-pale focus-visible:text-cyan-pale">
        <Info size={14} aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-72 -translate-x-1/2 translate-y-1 border border-cyan/50 bg-onyx/95 p-3 font-sans text-[0.82rem]/snug tracking-normal text-os-2 normal-case opacity-0 shadow-[0_0_30px_rgb(95_227_255/0.2)] backdrop-blur-md transition-[opacity,translate] duration-300 group-focus-within/info:translate-y-0 group-focus-within/info:opacity-100 group-hover/info:translate-y-0 group-hover/info:opacity-100"
      >
        {texte}
      </span>
    </span>
  );
}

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
      repliable
      code="Évaluation scientifique"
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
                  <m.span
                    key={c.cle}
                    className="inline-flex items-baseline gap-3"
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.2 + i * 0.25, duration: 0.5 }}
                  >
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
                  </m.span>
                ))}
                <span className="text-os-3">=</span>
                <m.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 1, duration: 0.6 }}
                >
                  {a.evaluation.score}
                  <span className="text-os-3">/{a.evaluation.total}</span>
                </m.span>
              </p>
              <p className="mt-10 max-w-xl font-serif text-[1.4rem]/[1.35] text-os-2">
                L’affirmation {numeroAff(a)} {phraseCriteres(a)}.
              </p>

              <ol className="mt-10">
                {a.evaluation.criteres.map((c, i) => {
                  const Icone = ICONES[c.cle];
                  return (
                    <m.li
                      key={c.cle}
                      initial={{ opacity: 0, x: -16 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, margin: "-10%" }}
                      transition={{ delay: i * 0.18, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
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
                          <span className="inline-flex items-center gap-2">
                            <span className="font-serif text-[1.45rem]/tight">{c.libelle}</span>
                            <Infobulle id={`def-${a.id}-${c.cle}`} texte={DEFINITIONS[c.cle]} />
                          </span>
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
                    </m.li>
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
