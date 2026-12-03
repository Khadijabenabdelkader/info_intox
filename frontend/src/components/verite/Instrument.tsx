import { m } from "framer-motion";
import { BookMarked, Crosshair, FlaskConical, Info } from "lucide-react";
import { useState } from "react";
import type { CleCritere } from "../../types";
import type { Mesure, Niveau } from "../scanner/investigation/derive";

const ICONES = { source: BookMarked, methode: FlaskConical, portee: Crosshair } as const;

/** Ce que chaque critère demande, expliqué au visiteur (infobulles). */
const DEFINITIONS: Record<CleCritere, string> = {
  source:
    "Nomme-t-on qui a établi le résultat — une étude, un organisme, une publication ? Sans origine identifiable, impossible de remonter à la mesure.",
  methode:
    "Dit-on comment le résultat a été obtenu — instrument, protocole, durée, comparaison ? Sans méthode, impossible de refaire la mesure.",
  portee:
    "Délimite-t-on où, quand et sur combien de cas le résultat vaut ? « Toutes les classes » généralise ; « 12 classes exposées au sud » délimite.",
};

const NIVEAUX: Record<Niveau, { nom: string; texte: string; barre: string; trait: string }> = {
  documente: { nom: "Documenté · 1 point", texte: "text-laiton-clair", barre: "bg-laiton-clair", trait: "#f1d08c" },
  signale: { nom: "Signalé, introuvable · 0 point", texte: "text-cyan-pale", barre: "bg-cyan/50", trait: "#bff4ff" },
  absent: { nom: "Non documenté · 0 point", texte: "text-vermillon", barre: "bg-vermillon", trait: "#ff5c3d" },
};

/** Infobulle accessible : au survol comme au focus clavier. */
export function Infobulle({ id, texte }: { id: string; texte: string }) {
  return (
    <span className="group/info relative inline-flex">
      <button
        type="button"
        aria-describedby={id}
        aria-label="Ce que demande ce critère"
        className="cursor-help text-os-3 transition-colors hover:text-cyan-pale focus-visible:text-cyan-pale"
      >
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

// ------------------------------------------------------------------ géométrie du cadran
const C = 180;
const DEBUT = 135; // le cadran couvre 270°, de bas-gauche à bas-droite
const AMPLITUDE = 270;
const RAYONS: Record<CleCritere, number> = { source: 138, methode: 112, portee: 86 };
const pt = (r: number, deg: number) => [C + r * Math.cos((deg * Math.PI) / 180), C + r * Math.sin((deg * Math.PI) / 180)] as const;
const arc = (r: number, de: number, a: number) => {
  const [x1, y1] = pt(r, de);
  const [x2, y2] = pt(r, a);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${a - de > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

interface Props {
  mesures: Mesure[];
  score: number;
  total: number;
  /** « dans le texte » ou « d'après les sources » */
  contexte: "texte" | "sources";
  idBase: string;
}

/**
 * Instrument de mesure du niveau de preuve : un cadran à trois canaux (un par critère),
 * une aiguille qui se pose sur le score réel, et un relevé détaillé par canal.
 * Il n'affiche que ce que le serveur a évalué ; il mesure une documentation, il ne
 * rend pas de verdict.
 */
export default function Instrument({ mesures, score, total, contexte, idBase }: Props) {
  const [actif, setActif] = useState<CleCritere | null>(null);
  const angle = DEBUT + (AMPLITUDE * score) / Math.max(1, total);
  const ou = contexte === "texte" ? "dans le texte" : "d’après les sources";

  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-x-8">
      {/* Le cadran */}
      <figure className="mx-auto w-full max-w-md lg:col-span-5">
        <div className="relative">
          <svg
            viewBox="0 0 360 360"
            className="w-full overflow-visible"
            role="img"
            aria-label={`Instrument de mesure : ${score} critère${score > 1 ? "s" : ""} sur ${total} documenté${score > 1 ? "s" : ""} ${ou}.`}
          >
            <defs>
              <radialGradient id={`${idBase}-fond`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgb(95 227 255 / 0.12)" />
                <stop offset="70%" stopColor="rgb(10 17 34 / 0.6)" />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>
              <linearGradient id={`${idBase}-balai`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="rgb(95 227 255 / 0)" />
                <stop offset="100%" stopColor="rgb(95 227 255 / 0.1)" />
              </linearGradient>
            </defs>
            <circle cx={C} cy={C} r={176} fill={`url(#${idBase}-fond)`} />
            <circle cx={C} cy={C} r={176} fill="none" stroke="rgb(214 173 95 / 0.35)" />
            <circle cx={C} cy={C} r={160} fill="none" stroke="rgb(231 237 246 / 0.1)" strokeDasharray="1 5" />

            {/* Graduations de l'échelle 0 → total */}
            {Array.from({ length: 31 }, (_, i) => {
              const deg = DEBUT + (AMPLITUDE * i) / 30;
              const majeure = i % (30 / Math.max(1, total)) === 0;
              const [x1, y1] = pt(majeure ? 160 : 165, deg);
              const [x2, y2] = pt(172, deg);
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={majeure ? "#d6ad5f" : "rgb(231 237 246 / 0.25)"} strokeWidth={majeure ? 1.6 : 1} />;
            })}
            {Array.from({ length: total + 1 }, (_, i) => {
              const [x, y] = pt(150, DEBUT + (AMPLITUDE * i) / Math.max(1, total));
              return (
                <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-os-3 font-mono text-[10px]">
                  {i}
                </text>
              );
            })}

            {/* Balayage du scanner */}
            <g className="origin-center animate-tourner-lent [transform-box:view-box] motion-reduce:hidden" aria-hidden="true">
              <path d={`M${C} ${C} L${C + 176} ${C} A176 176 0 0 0 ${pt(176, -28)[0]} ${pt(176, -28)[1]} Z`} fill={`url(#${idBase}-balai)`} />
            </g>

            {/* Un canal par critère */}
            {mesures.map((ms, i) => {
              const r = RAYONS[ms.cle];
              const eclaire = actif === ms.cle;
              const [lx, ly] = pt(r, DEBUT);
              return (
                <g
                  key={ms.cle}
                  onMouseEnter={() => setActif(ms.cle)}
                  onMouseLeave={() => setActif(null)}
                  opacity={actif && !eclaire ? 0.35 : 1}
                  className="transition-opacity duration-300"
                >
                  <path d={arc(r, DEBUT, DEBUT + AMPLITUDE)} fill="none" stroke="rgb(231 237 246 / 0.09)" strokeWidth={14} strokeLinecap="round" />
                  {ms.niveau === "documente" && (
                    <>
                      <m.path
                        d={arc(r, DEBUT, DEBUT + AMPLITUDE)}
                        fill="none"
                        stroke="#f1d08c"
                        strokeWidth={eclaire ? 14 : 10}
                        strokeLinecap="round"
                        initial={{ pathLength: 0 }}
                        whileInView={{ pathLength: 1 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.3 + i * 0.35, duration: 1.4, ease: [0.2, 0.8, 0.2, 1] }}
                        style={{ filter: "drop-shadow(0 0 6px rgb(241 208 140 / 0.55))" }}
                      />
                    </>
                  )}
                  {ms.niveau === "signale" && (
                    <path d={arc(r, DEBUT, DEBUT + AMPLITUDE)} fill="none" stroke="#5fe3ff" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="3 8" />
                  )}
                  {/* Plot de départ : la mesure reste à zéro si le critère n'est pas documenté */}
                  <circle
                    cx={pt(r, DEBUT)[0]}
                    cy={pt(r, DEBUT)[1]}
                    r={eclaire ? 7 : 5}
                    fill={ms.niveau === "documente" ? "#f1d08c" : "#05070d"}
                    stroke={ms.niveau === "documente" ? "#f1d08c" : ms.niveau === "signale" ? "#5fe3ff" : "#ff5c3d"}
                    strokeWidth={1.6}
                    className="transition-all duration-300"
                  />
                  <text x={lx + 13} y={ly + 3.5} textAnchor="start" fill={NIVEAUX[ms.niveau].trait} className="font-mono text-[9px] tracking-[0.14em] uppercase">
                    {ms.libelle.split(" ")[0].slice(0, 6)}
                  </text>
                </g>
              );
            })}

            {/* Aiguille : elle se pose sur le score réel */}
            <m.g
              initial={{ rotate: DEBUT }}
              whileInView={{ rotate: angle }}
              viewport={{ once: true }}
              transition={{ delay: 0.4, duration: 2, type: "spring", bounce: 0.25 }}
              aria-hidden="true"
            >
              <circle cx={C} cy={C} r={150} fill="none" stroke="none" />
              <line x1={C} y1={C} x2={C + 150} y2={C} stroke="#bff4ff" strokeWidth={1.6} />
              <circle cx={C + 150} cy={C} r={3} fill="#bff4ff" />
            </m.g>
            <circle cx={C} cy={C} r={52} fill="#05070d" stroke="rgb(214 173 95 / 0.5)" />
            <text x={C} y={C + 6} textAnchor="middle" className="fill-os font-serif text-[40px] tabular-nums">
              {score}
              <tspan className="fill-os-3 text-[22px]">/{total}</tspan>
            </text>
            <text x={C} y={C + 28} textAnchor="middle" className="fill-os-3 font-mono text-[8px] tracking-[0.2em] uppercase">
              critères
            </text>
          </svg>
        </div>
        <figcaption className="mt-3 text-center font-mono text-micro tracking-catalogue text-os-3 uppercase">
          Niveau de documentation {ou} · pas un verdict
        </figcaption>
      </figure>

      {/* Le relevé, canal par canal */}
      <ol className="lg:col-span-7">
        {mesures.map((ms, i) => {
          const Icone = ICONES[ms.cle];
          const nv = NIVEAUX[ms.niveau];
          return (
            <m.li
              key={ms.cle}
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-10%" }}
              transition={{ delay: i * 0.18, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
              onMouseEnter={() => setActif(ms.cle)}
              onMouseLeave={() => setActif(null)}
              onFocus={() => setActif(ms.cle)}
              onBlur={() => setActif(null)}
              className={`grid grid-cols-[2.5rem_1fr] gap-x-4 border-t py-5 transition-colors duration-300 ${actif === ms.cle ? "border-cyan/70" : "border-trait"}`}
            >
              <span
                className={`grid size-10 place-items-center rounded-full border ${
                  ms.niveau === "documente"
                    ? "border-laiton bg-laiton text-onyx"
                    : ms.niveau === "signale"
                      ? "border-dashed border-cyan/60 text-cyan-pale"
                      : "border-vermillon/60 text-vermillon"
                }`}
                aria-hidden="true"
              >
                <Icone size={16} strokeWidth={1.6} />
              </span>
              <div className="min-w-0">
                <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="inline-flex items-center gap-2">
                    <span className="font-serif text-[1.45rem]/tight">{ms.libelle}</span>
                    <Infobulle id={`${idBase}-def-${ms.cle}`} texte={DEFINITIONS[ms.cle]} />
                  </span>
                  <span className={`font-mono text-micro tracking-catalogue uppercase ${nv.texte}`}>{nv.nom}</span>
                </p>
                {ms.question && <p className="mt-0.5 text-[0.88rem] text-os-3 italic">{ms.question}</p>}

                {/* Jauge du canal : pleine ou vide, rien entre les deux */}
                <div className="relative mt-3 h-1.5 overflow-hidden bg-os/8" aria-hidden="true">
                  {ms.niveau === "documente" && (
                    <m.span
                      className={`absolute inset-y-0 left-0 w-full origin-left ${nv.barre}`}
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.3 + i * 0.2, duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
                    />
                  )}
                  {ms.niveau === "signale" && (
                    <span className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgb(95_227_255/0.35)_0_4px,transparent_4px_10px)]" />
                  )}
                </div>

                <dl className="mt-4 grid gap-3 text-[0.92rem]/relaxed">
                  <div>
                    <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Ce qui le justifie</dt>
                    <dd className="mt-1">
                      {ms.justification ? (
                        <>
                          <span className="block border-l border-laiton/60 pl-3 font-serif text-[1.08rem] text-os">« {ms.justification} »</span>
                          {ms.origine && <span className="mt-1 block pl-3 text-[0.8rem] text-os-3">{ms.origine}</span>}
                        </>
                      ) : (
                        <span className="text-os-3 italic">Aucun élément retrouvé {ou}.</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Explication</dt>
                    <dd className="mt-1 text-os-2">{ms.explication}</dd>
                  </div>
                  {ms.manque && (
                    <div>
                      <dt className="font-mono text-micro tracking-catalogue text-vermillon/90 uppercase">Ce qui manque</dt>
                      <dd className="mt-1 text-os-2">{ms.manque}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </m.li>
          );
        })}
        <li className="border-t border-trait pt-5 text-[0.85rem]/relaxed text-os-3">
          Ce niveau compte les éléments de documentation présents {ou}. Il ne dit pas si l’affirmation est vraie ou fausse :
          un critère à zéro signifie « non étayé », jamais « faux ».
        </li>
      </ol>
    </div>
  );
}
