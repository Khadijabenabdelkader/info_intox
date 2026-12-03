import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { ArrowRight, CircleDashed, Eye, FileSearch, Undo2 } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import type { Source } from "../../types";
import { NATURES, natureDe, ORDRE_ZONES, ZONES, type Investigation, type Placements, type Zone } from "./architecte";

/*
 * PHASE 4 — LA TABLE D'INVESTIGATION.
 *
 * Au centre, l'affirmation. Autour, trois secteurs : A (soutient), B (insuffisante),
 * C (contredit). Les fragments attendent sur l'orbite extérieure ; chaque décision du
 * visiteur les fait descendre dans un secteur et trace leur relation avec l'affirmation.
 * Aux coins, les pièces que la fiche exige pour démontrer l'affirmation (preuve_attendue).
 *
 * La position d'un fragment ne dépend QUE du choix du visiteur : la nature réelle des
 * sources (type, directe) n'est jamais utilisée avant la validation.
 */

// ------------------------------------------------------------------ géométrie (repère 0–100)

const CENTRE = 50;
const R_NOYAU = 15.5; // bord de l'affirmation
const R_SECTEUR = [18, 38] as const; // anneau des trois secteurs
const R_PLACE = 30; // fragments classés
const R_ORBITE = 44; // fragments en attente
const SECTEURS: Record<Zone, number> = { soutient: 210, insuffisant: 90, contredit: 330 }; // angle central, 120° chacun
const COINS = [
  { x: 9, y: 91 },
  { x: 91, y: 91 },
  { x: 9, y: 9 },
  { x: 91, y: 9 },
];

const rad = (deg: number) => (deg * Math.PI) / 180;
const pol = (r: number, deg: number) => ({ x: CENTRE + r * Math.cos(rad(deg)), y: CENTRE + r * Math.sin(rad(deg)) });
const angleDe = (x: number, y: number) => ((Math.atan2(y - CENTRE, x - CENTRE) * 180) / Math.PI + 360) % 360;

function zoneDeAngle(deg: number): Zone {
  if (deg >= 150 && deg < 270) return "soutient";
  if (deg >= 30 && deg < 150) return "insuffisant";
  return "contredit";
}

/** Anneau d'un secteur (chemin SVG), de a1 à a2 degrés. */
function secteur(a1: number, a2: number, r1: number, r2: number) {
  const p = (r: number, a: number) => `${pol(r, a).x.toFixed(2)} ${pol(r, a).y.toFixed(2)}`;
  return `M ${p(r2, a1)} A ${r2} ${r2} 0 0 1 ${p(r2, a2)} L ${p(r1, a2)} A ${r1} ${r1} 0 0 0 ${p(r1, a1)} Z`;
}

type Cible = Zone | "plateau" | null;

/** Où tombe le pointeur sur la table : un secteur, l'orbite (retirer), ou rien (le noyau). */
function cibleSous(table: HTMLElement | null, cx: number, cy: number): Cible | undefined {
  if (!table) return undefined;
  const r = table.getBoundingClientRect();
  const x = ((cx - r.left) / r.width) * 100;
  const y = ((cy - r.top) / r.height) * 100;
  if (x < 0 || x > 100 || y < 0 || y > 100) return undefined;
  const d = Math.hypot(x - CENTRE, y - CENTRE);
  if (d < R_SECTEUR[0] - 2) return undefined;
  if (d > R_SECTEUR[1] + 2) return "plateau";
  return zoneDeAngle(angleDe(x, y));
}

/** Position de chaque fragment : dans son secteur s'il est classé, sur l'orbite sinon. */
function positions(sources: Source[], placements: Placements) {
  const pos: Record<string, { x: number; y: number; angle: number }> = {};
  for (const z of ORDRE_ZONES) {
    const ici = sources.filter((s) => placements[s.id] === z);
    const pas = Math.min(26, 100 / Math.max(ici.length, 1));
    ici.forEach((s, i) => {
      const angle = SECTEURS[z] + (i - (ici.length - 1) / 2) * pas;
      const r = ici.length > 4 ? (i % 2 ? R_PLACE + 4 : R_PLACE - 3) : R_PLACE;
      pos[s.id] = { ...pol(r, angle), angle };
    });
  }
  const libres = sources.filter((s) => !placements[s.id]);
  libres.forEach((s, i) => {
    const angle = -90 + (i * 360) / libres.length + (libres.length % 2 ? 0 : 180 / libres.length);
    pos[s.id] = { ...pol(R_ORBITE, angle), angle };
  });
  return pos;
}

const deux = (n: number) => String(n).padStart(2, "0");
const court = (t: string, n = 26) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

// ------------------------------------------------------------------ composant

interface Props {
  inv: Investigation;
  placements: Placements;
  onPlacer: (id: string, z: Zone | null) => void;
  /** Ouvre le dossier complet de la source (panneau latéral). */
  onExaminer: (id: string) => void;
  onValider: () => void;
  /** Consigne de la variante générée et validée, s'il y en a une. */
  consigne?: string;
  /** Fragments déjà examinés (découverte ou console). */
  vus?: string[];
  /** Marque un fragment comme examiné, sans ouvrir le panneau. */
  onVu?: (id: string) => void;
  /** Formulation narrative de chaque fragment (variante validée), par identifiant de source. */
  formulations?: Record<string, string>;
}

export default function Construction({ inv, placements, onPlacer, onExaminer, onValider, consigne, vus = [], onVu, formulations = {} }: Props) {
  const reduit = useReducedMotion();
  const table = useRef<HTMLDivElement>(null);
  const glisse = useRef(false);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [manqueChoisi, setManqueChoisi] = useState<number | null>(null);
  const [cible, setCible] = useState<Cible | undefined>(undefined);
  const [enGlisse, setEnGlisse] = useState<string | null>(null);
  const [survole, setSurvole] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState("");

  const total = inv.sources.length;
  const places = inv.sources.filter((s) => placements[s.id]).length;
  const examines = inv.sources.filter((s) => vus.includes(s.id)).length;
  const complet = places === total;
  const pos = positions(inv.sources, placements);
  const numero = (id: string) => inv.sources.findIndex((s) => s.id === id) + 1;
  const source = inv.sources.find((s) => s.id === choisi) ?? null;
  const manques = inv.manque;
  const ressort = reduit ? { duration: 0 } : { type: "spring" as const, stiffness: 170, damping: 24 };

  const choisir = (id: string | null) => {
    setManqueChoisi(null);
    setChoisi((c) => (c === id ? null : id));
    if (id && !vus.includes(id)) onVu?.(id);
  };

  const deposer = (id: string, z: Zone | null) => {
    if ((placements[id] ?? null) === z) return;
    onPlacer(id, z);
    const apres = places + (z && !placements[id] ? 1 : !z && placements[id] ? -1 : 0);
    setAnnonce(
      `Fragment ${deux(numero(id))} ${z ? `placé en ${ZONES[z].code} — ${ZONES[z].titre}` : "remis en attente sur l’orbite"}. ${apres} sur ${total} classés.`,
    );
  };

  const touche = (e: KeyboardEvent, id: string) => {
    const k = e.key.toLowerCase();
    const z = k === "a" ? "soutient" : k === "b" ? "insuffisant" : k === "c" ? "contredit" : null;
    if (z) {
      e.preventDefault();
      deposer(id, z);
    } else if (k === "delete" || k === "backspace") {
      e.preventDefault();
      deposer(id, null);
    } else if (k === "escape") setChoisi(null);
  };

  const surligne = (z: Zone) => cible === z || (!enGlisse && !!choisi && placements[choisi] !== z);

  return (
    <section className="pointer-events-auto relative w-full max-w-[92rem]" aria-labelledby="construction-titre">
      <header className="text-center">
        <p className="font-mono text-micro tracking-catalogue text-cyan uppercase">Phase 4 · Table d’investigation</p>
        <h1 id="construction-titre" className="mx-auto mt-3 max-w-3xl font-serif text-[clamp(1.9rem,4vw,3rem)]/[1.08] text-balance">
          Construisez l’architecture de la preuve
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-[0.88rem] text-os-3">
          Faites glisser chaque fragment de l’orbite vers un secteur, ou sélectionnez-le et décidez dans la console. Rien n’est définitif
          avant la validation.
        </p>
      </header>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)_minmax(0,22rem)] xl:gap-8">
        {/* ------------------------------------------------ dossier : affirmation, progression, exigences */}
        <aside className="order-2 grid gap-5 lg:order-1" aria-label="Dossier d’enquête">
          <div className="border border-laiton/40 bg-onyx/70 p-5 backdrop-blur-md">
            <p className="font-mono text-micro tracking-catalogue text-laiton-clair uppercase">Affirmation examinée · n° {inv.numero}</p>
            <p className="mt-2 font-serif text-[1.15rem]/snug text-os italic">« {inv.affirmation.texte} »</p>
            {consigne && <p className="mt-3 border-l-2 border-cyan/50 pl-3 text-[0.86rem]/relaxed text-os-2">{consigne}</p>}
          </div>

          <ol className="grid gap-2 border border-trait bg-onyx/60 p-5 backdrop-blur-md" aria-label="Progression de l’enquête">
            {[
              { nom: "Examiner les fragments", n: examines, fait: examines === total },
              { nom: "Classer chaque fragment", n: places, fait: complet },
            ].map((e, i) => (
              <li key={e.nom} className="grid grid-cols-[1.6rem_1fr_auto] items-center gap-2">
                <span
                  className={`grid size-6 place-items-center rounded-full border font-mono text-[0.62rem] ${e.fait ? "border-laiton-clair bg-laiton/20 text-laiton-clair" : "border-trait text-os-3"}`}
                  aria-hidden="true"
                >
                  {e.fait ? "✓" : i + 1}
                </span>
                <span className="text-[0.88rem] text-os-2">{e.nom}</span>
                <span className="font-mono text-[0.7rem] text-os-3 tabular-nums">
                  {e.n}/{total}
                </span>
                <span className="col-span-2 col-start-2 h-0.5 overflow-hidden bg-os/10" aria-hidden="true">
                  <m.span
                    className={`block h-full origin-left ${e.fait ? "bg-laiton-clair" : "bg-cyan"}`}
                    animate={{ scaleX: total ? e.n / total : 0 }}
                    transition={{ duration: reduit ? 0 : 0.5 }}
                  />
                </span>
              </li>
            ))}
            <li className="grid grid-cols-[1.6rem_1fr] items-center gap-2">
              <span className="grid size-6 place-items-center rounded-full border border-trait font-mono text-[0.62rem] text-os-3" aria-hidden="true">
                3
              </span>
              <span className={`text-[0.88rem] ${complet ? "text-os" : "text-os-3"}`}>Valider l’architecture</span>
            </li>
          </ol>

          {manques.length > 0 && (
            <div className="border border-dashed border-os/25 bg-onyx/60 p-5 backdrop-blur-md">
              <p className="flex items-center gap-2 font-mono text-micro tracking-catalogue text-os-2 uppercase">
                <CircleDashed size={12} aria-hidden="true" /> Exigences de preuve · {manques.length}
              </p>
              <p className="mt-1 text-[0.78rem] text-os-3">Selon la fiche, voici ce qu’il faudrait pour démontrer l’affirmation. Comparez chaque fragment à ces exigences.</p>
              <ul className="mt-3 grid gap-1.5">
                {manques.map((x, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => {
                        setChoisi(null);
                        setManqueChoisi((c) => (c === i ? null : i));
                      }}
                      aria-pressed={manqueChoisi === i}
                      className={`flex w-full cursor-pointer gap-2 text-left text-[0.84rem]/snug transition-colors ${manqueChoisi === i ? "text-os" : "text-os-2 hover:text-os"}`}
                    >
                      <span className="font-mono text-[0.62rem] text-os-3">?{i + 1}</span> {x}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        {/* ------------------------------------------------ la table holographique */}
        <div className="order-1 lg:order-2">
          <p className="mx-auto mb-4 max-w-xl border-l border-laiton/60 pl-3 font-serif text-[1.05rem]/snug text-os italic lg:hidden">
            « {inv.affirmation.texte} »
          </p>
          <div
            ref={table}
            className="relative mx-auto aspect-square w-full max-w-[46rem] select-none"
            role="group"
            aria-label={`Table d’investigation : ${places} fragment${places > 1 ? "s" : ""} classé${places > 1 ? "s" : ""} sur ${total}`}
          >
            {/* Halo de la table */}
            <div
              className="pointer-events-none absolute inset-[1%] rounded-full bg-[radial-gradient(circle,rgb(17_27_51/0.97),rgb(5_7_13/0.95)_62%,rgb(5_7_13/0.55)_72%,transparent_76%)] shadow-[0_0_120px_-30px_rgb(95_227_255/0.35)]"
              aria-hidden="true"
            />
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
              <defs>
                <filter id="lueur-table" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="0.6" />
                </filter>
              </defs>
              {/* Orbite d'attente */}
              <circle
                cx={CENTRE}
                cy={CENTRE}
                r={R_ORBITE}
                fill="none"
                stroke={cible === "plateau" ? "#5fe3ff" : "rgb(231 237 246 / 0.16)"}
                strokeWidth={cible === "plateau" ? 0.5 : 0.25}
                strokeDasharray="0.6 1.2"
              />
              <circle cx={CENTRE} cy={CENTRE} r={49} fill="none" stroke="rgb(214 173 95 / 0.18)" strokeWidth="0.15" />
              {/* Les trois secteurs */}
              {ORDRE_ZONES.map((z) => {
                const Z = ZONES[z];
                const a = SECTEURS[z];
                const actif = surligne(z);
                return (
                  <g key={z}>
                    <path
                      d={secteur(a - 58, a + 58, R_SECTEUR[0], R_SECTEUR[1])}
                      fill={Z.trait}
                      fillOpacity={cible === z ? 0.2 : actif ? 0.11 : 0.05}
                      stroke={Z.trait}
                      strokeOpacity={cible === z ? 0.9 : actif ? 0.55 : 0.25}
                      strokeWidth={cible === z ? 0.45 : 0.2}
                      className={choisi && !enGlisse ? "cursor-pointer" : undefined}
                      onClick={() => choisi && deposer(choisi, z)}
                      style={{ pointerEvents: choisi && !enGlisse ? "auto" : "none", transition: "fill-opacity .3s, stroke-opacity .3s" }}
                    />
                    <text
                      {...pol(R_SECTEUR[0] + 4.5, a - 49)}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={Z.trait}
                      fillOpacity={0.85}
                      style={{ font: "500 3.2px var(--font-mono)", letterSpacing: "0.2px" }}
                    >
                      {Z.code} · {inv.sources.filter((s) => placements[s.id] === z).length}
                    </text>
                  </g>
                );
              })}
              {/* Exigences de preuve (coins) reliées à l'affirmation */}
              {manques.slice(0, COINS.length).map((_, i) => {
                const c = COINS[i];
                const fin = pol(R_NOYAU + 0.5, angleDe(c.x, c.y));
                return (
                  <line
                    key={`m${i}`}
                    x1={c.x}
                    y1={c.y}
                    x2={fin.x}
                    y2={fin.y}
                    stroke="rgb(231 237 246 / 0.28)"
                    strokeWidth={manqueChoisi === i ? 0.35 : 0.18}
                    strokeDasharray="0.4 1.4"
                  />
                );
              })}
              {/* Relations fragment → affirmation, dessinées selon la décision du visiteur */}
              {inv.sources.map((s) => {
                const p = pos[s.id];
                const z = placements[s.id] ?? null;
                const fin = pol(R_NOYAU + 0.4, p.angle);
                const choisiIci = choisi === s.id;
                if (!z)
                  return (
                    <m.line
                      key={`l-${s.id}-attente`}
                      initial={false}
                      animate={{ x1: p.x, y1: p.y, x2: fin.x, y2: fin.y }}
                      transition={ressort}
                      stroke={choisiIci ? "#5fe3ff" : "rgb(231 237 246 / 0.2)"}
                      strokeWidth={choisiIci ? 0.35 : 0.15}
                      strokeDasharray="0.5 1"
                    />
                  );
                const Z = ZONES[z];
                const milieu = { x: (p.x + fin.x) / 2, y: (p.y + fin.y) / 2 };
                return (
                  <g key={`l-${s.id}-${z}`}>
                    {!reduit && (
                      <m.line
                        x1={fin.x}
                        y1={fin.y}
                        x2={p.x}
                        y2={p.y}
                        stroke={Z.trait}
                        strokeWidth={1.4}
                        strokeOpacity={0.35}
                        filter="url(#lueur-table)"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.7, ease: "easeOut" }}
                      />
                    )}
                    <m.line
                      x1={fin.x}
                      y1={fin.y}
                      x2={p.x}
                      y2={p.y}
                      stroke={Z.trait}
                      strokeWidth={choisiIci ? 0.55 : 0.35}
                      strokeDasharray={z === "insuffisant" ? "0.6 0.9" : undefined}
                      initial={reduit ? false : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: reduit ? 0 : 0.7, ease: "easeOut" }}
                    />
                    {z === "contredit" && (
                      <path
                        d={`M ${milieu.x - 1.1} ${milieu.y - 1.1} L ${milieu.x + 1.1} ${milieu.y + 1.1} M ${milieu.x + 1.1} ${milieu.y - 1.1} L ${milieu.x - 1.1} ${milieu.y + 1.1}`}
                        stroke={Z.trait}
                        strokeWidth={0.4}
                      />
                    )}
                  </g>
                );
              })}
              {/* Anneau de progression autour de l'affirmation */}
              <circle cx={CENTRE} cy={CENTRE} r={R_NOYAU + 1.3} fill="none" stroke="rgb(231 237 246 / 0.1)" strokeWidth="0.5" />
              <m.circle
                cx={CENTRE}
                cy={CENTRE}
                r={R_NOYAU + 1.3}
                fill="none"
                stroke="#f1d08c"
                strokeWidth="0.6"
                strokeOpacity={places ? 1 : 0}
                strokeLinecap="round"
                transform={`rotate(-90 ${CENTRE} ${CENTRE})`}
                initial={false}
                animate={{ pathLength: total ? places / total : 0 }}
                transition={{ duration: reduit ? 0 : 0.6 }}
              />
            </svg>

            {/* L'affirmation, au cœur de la table */}
            <m.div
              className="absolute top-1/2 left-1/2 grid size-[31%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-laiton/60 bg-[radial-gradient(circle_at_50%_35%,rgb(214_173_95/0.22),rgb(10_17_34/0.94)_70%)] p-[4%] text-center backdrop-blur-sm"
              animate={
                complet && !reduit
                  ? { boxShadow: ["0 0 30px -8px rgb(241 208 140 / 0.4)", "0 0 70px -4px rgb(241 208 140 / 0.75)", "0 0 40px -8px rgb(241 208 140 / 0.5)"] }
                  : { boxShadow: "0 0 30px -10px rgb(95 227 255 / 0.35)" }
              }
              transition={{ duration: 1.6 }}
            >
              <div className="min-w-0">
                <p className="font-mono text-[clamp(0.5rem,1.1vw,0.6rem)] tracking-catalogue text-laiton-clair uppercase">
                  {complet ? "Architecture complète" : "Affirmation"}
                </p>
                <p className="mt-1 hidden font-serif text-[0.86rem]/[1.2] text-os italic xl:line-clamp-5 xl:block">« {inv.affirmation.texte} »</p>
                <p className="mt-0.5 font-serif text-[clamp(1.3rem,3.6vw,1.9rem)]/none text-os tabular-nums xl:hidden">
                  {places}
                  <span className="text-os-3">/{total}</span>
                </p>
                <p className="font-mono text-[0.55rem] tracking-catalogue text-os-3 uppercase xl:hidden">classés</p>
              </div>
            </m.div>

            {/* Exigences de preuve : nœuds « pièce manquante » */}
            {manques.slice(0, COINS.length).map((x, i) => (
              <button
                key={`manque-${i}`}
                type="button"
                onClick={() => {
                  setChoisi(null);
                  setManqueChoisi((c) => (c === i ? null : i));
                }}
                aria-pressed={manqueChoisi === i}
                aria-label={`Exigence de preuve ${i + 1} : ${x}`}
                title={x}
                className={`absolute grid size-9 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-dashed font-mono text-[0.7rem] transition-[border-color,color,box-shadow] lg:size-11 ${
                  manqueChoisi === i ? "border-os bg-onyx text-os shadow-[0_0_24px_-4px_rgb(231_237_246/0.5)]" : "border-os/35 bg-onyx/70 text-os-3 hover:border-os/70 hover:text-os-2"
                }`}
                style={{ left: `${COINS[i].x}%`, top: `${COINS[i].y}%` }}
              >
                ?{i + 1}
              </button>
            ))}

            {/* Les fragments */}
            {inv.sources.map((s) => {
              const p = pos[s.id];
              const z = placements[s.id] ?? null;
              const n = numero(s.id);
              const nature = NATURES[natureDe(s)];
              const vu = vus.includes(s.id);
              const estChoisi = choisi === s.id;
              const couleur = z ? ZONES[z].trait : nature.couleur;
              return (
                <m.div
                  key={s.id}
                  className="absolute size-0"
                  initial={false}
                  animate={{ left: `${p.x}%`, top: `${p.y}%` }}
                  transition={ressort}
                  style={{ zIndex: estChoisi || enGlisse === s.id ? 30 : 10 }}
                >
                  <m.button
                    type="button"
                    drag
                    dragSnapToOrigin
                    dragMomentum={false}
                    dragElastic={1}
                    whileDrag={{ scale: 1.15 }}
                    whileHover={reduit ? undefined : { scale: 1.08 }}
                    onDragStart={() => {
                      glisse.current = true;
                      setEnGlisse(s.id);
                    }}
                    onDrag={(_, info) => setCible(cibleSous(table.current, info.point.x - window.scrollX, info.point.y - window.scrollY))}
                    onDragEnd={(_, info) => {
                      const c = cibleSous(table.current, info.point.x - window.scrollX, info.point.y - window.scrollY);
                      if (c !== undefined) deposer(s.id, c === "plateau" ? null : c);
                      setCible(undefined);
                      setEnGlisse(null);
                      window.setTimeout(() => (glisse.current = false), 0);
                    }}
                    onClick={() => !glisse.current && choisir(s.id)}
                    onHoverStart={() => setSurvole(s.id)}
                    onHoverEnd={() => setSurvole((v) => (v === s.id ? null : v))}
                    onFocus={() => setSurvole(s.id)}
                    onBlur={() => setSurvole((v) => (v === s.id ? null : v))}
                    onKeyDown={(e) => touche(e, s.id)}
                    aria-pressed={estChoisi}
                    aria-label={`Fragment ${deux(n)} : ${s.titre}. ${vu ? "Examiné" : "Pas encore examiné"}. ${
                      z ? `Classé en ${ZONES[z].code}, ${ZONES[z].titre}.` : "En attente sur l’orbite."
                    } Entrée pour l’examiner ; touches A, B ou C pour le classer, Suppr pour le remettre en attente.`}
                    className={`absolute -top-5.5 -left-5.5 grid size-11 cursor-grab touch-none place-items-center rounded-full bg-onyx/90 font-mono text-[0.72rem] backdrop-blur-sm active:cursor-grabbing lg:-top-7 lg:-left-7 lg:size-14 lg:text-[0.8rem] ${
                      vu ? "border-[1.5px]" : "border-[1.5px] border-dashed"
                    }`}
                    style={{
                      borderColor: couleur,
                      color: couleur,
                      boxShadow: estChoisi ? `0 0 0 3px rgb(5 7 13), 0 0 0 4.5px #5fe3ff, 0 0 34px ${couleur}` : z ? `0 0 22px -6px ${couleur}` : undefined,
                    }}
                  >
                    {deux(n)}
                    {!vu && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-cyan shadow-[0_0_8px_#5fe3ff]" aria-hidden="true" />}
                    {/* Onde lors d'un classement */}
                    <AnimatePresence>
                      {z && !reduit && (
                        <m.span
                          key={z}
                          className="pointer-events-none absolute inset-0 rounded-full border"
                          style={{ borderColor: couleur }}
                          initial={{ scale: 1, opacity: 0.9 }}
                          animate={{ scale: 2.1, opacity: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.9, ease: "easeOut" }}
                          aria-hidden="true"
                        />
                      )}
                    </AnimatePresence>
                  </m.button>
                  <span
                    lang={s.langue}
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-8 left-0 w-40 -translate-x-1/2 bg-onyx/80 px-1.5 py-0.5 text-center text-[0.7rem]/tight text-os transition-opacity duration-200 lg:top-10 ${
                      estChoisi || survole === s.id || enGlisse === s.id ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    {court(s.titre)}
                  </span>
                </m.div>
              );
            })}
          </div>

          {/* Légende des relations */}
          <ul className="mx-auto mt-4 flex max-w-[46rem] flex-wrap justify-center gap-x-5 gap-y-1.5 font-mono text-[0.6rem] tracking-catalogue text-os-3 uppercase" aria-label="Légende">
            <li className="flex items-center gap-1.5">
              <span className="h-px w-5 bg-laiton-clair" aria-hidden="true" /> Soutient
            </li>
            <li className="flex items-center gap-1.5">
              <span className="w-5 border-t border-dashed border-cyan" aria-hidden="true" /> Insuffisante
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-px w-5 bg-vermillon" aria-hidden="true" /> Contredit (×)
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border border-dashed border-os/60" aria-hidden="true" /> Non examiné
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border border-dashed border-os/35" aria-hidden="true" /> Exigence de preuve
            </li>
          </ul>

          <div className="mt-6 flex flex-col items-center gap-2">
            <m.button
              type="button"
              onClick={onValider}
              disabled={!complet}
              animate={complet && !reduit ? { boxShadow: ["0 0 0 0 rgb(95 227 255 / 0)", "0 0 40px 2px rgb(95 227 255 / 0.45)", "0 0 22px 0 rgb(95 227 255 / 0.25)"] } : {}}
              transition={{ duration: 1.4 }}
              className="group inline-flex cursor-pointer items-center justify-center gap-3 border border-cyan/60 px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette text-cyan-pale uppercase transition-colors duration-500 hover:bg-cyan/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Valider mon architecture
              <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </m.button>
            {!complet && (
              <p className="text-center text-[0.8rem] text-os-3">
                Encore {total - places} fragment{total - places > 1 ? "s" : ""} à classer.
              </p>
            )}
          </div>
        </div>

        {/* ------------------------------------------------ console d'examen */}
        <aside className="order-3 lg:sticky lg:top-24" aria-label="Console d’examen">
          <div className="relative overflow-hidden border border-cyan/35 bg-[radial-gradient(80%_50%_at_100%_0%,rgb(95_227_255/0.1),transparent_70%),linear-gradient(to_bottom,rgb(17_27_51/0.9),rgb(5_7_13/0.92))] p-5 shadow-[0_0_60px_-24px_rgb(95_227_255/0.6)] backdrop-blur-md">
            <AnimatePresence mode="wait" initial={false}>
              {source ? (
                <m.div
                  key={source.id}
                  initial={reduit ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: reduit ? 0 : 0.25 }}
                >
                  <Console
                    s={source}
                    numero={numero(source.id)}
                    zone={placements[source.id] ?? null}
                    formulation={formulations[source.id]}
                    onPlacer={(z) => deposer(source.id, z)}
                    onExaminer={() => onExaminer(source.id)}
                    onFermer={() => setChoisi(null)}
                  />
                </m.div>
              ) : manqueChoisi !== null && manques[manqueChoisi] ? (
                <m.div key={`m${manqueChoisi}`} initial={reduit ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                  <p className="flex items-center gap-2 font-mono text-micro tracking-catalogue text-os-2 uppercase">
                    <CircleDashed size={12} aria-hidden="true" /> Exigence de preuve ?{manqueChoisi + 1}
                  </p>
                  <p className="mt-3 font-serif text-[1.25rem]/snug text-os">{manques[manqueChoisi]}</p>
                  <p className="mt-3 text-[0.84rem]/relaxed text-os-2">
                    La fiche indique qu’il faudrait cette preuve pour démontrer l’affirmation. Pour chaque fragment, demandez-vous s’il la
                    fournit vraiment — dans les conditions où le résultat est annoncé.
                  </p>
                </m.div>
              ) : (
                <m.div key="vide" initial={reduit ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <p className="font-mono text-micro tracking-catalogue text-cyan uppercase">Console d’examen</p>
                  <p className="mt-2 text-[0.88rem]/relaxed text-os-2">
                    Sélectionnez un fragment sur la table pour l’examiner et décider de sa place. Les fragments marqués d’un point cyan n’ont pas
                    encore été examinés.
                  </p>
                  <ul className="mt-4 grid gap-1.5" aria-label="Fragments du dossier">
                    {inv.sources.map((s, i) => {
                      const z = placements[s.id] ?? null;
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => choisir(s.id)}
                            className="grid w-full cursor-pointer grid-cols-[1.8rem_1fr_auto] items-center gap-2 border border-transparent px-1.5 py-1 text-left transition-colors hover:border-cyan/30 hover:bg-cyan/5"
                          >
                            <span className="font-mono text-[0.68rem] text-os-3">{deux(i + 1)}</span>
                            <span lang={s.langue} className="truncate text-[0.84rem] text-os-2">
                              {s.titre}
                            </span>
                            <span className={`font-mono text-[0.62rem] uppercase ${z ? ZONES[z].texte : vus.includes(s.id) ? "text-os-3" : "text-cyan"}`}>
                              {z ? ZONES[z].code : vus.includes(s.id) ? "—" : "●"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </m.div>
              )}
            </AnimatePresence>
          </div>

        </aside>
      </div>

      <p className="sr-only" aria-live="polite">
        {annonce}
      </p>
    </section>
  );
}

// ------------------------------------------------------------------ console : examen et décision

interface PropsConsole {
  s: Source;
  numero: number;
  zone: Zone | null;
  formulation?: string;
  onPlacer: (z: Zone | null) => void;
  onExaminer: () => void;
  onFermer: () => void;
}

function Console({ s, numero, zone, formulation, onPlacer, onExaminer, onFermer }: PropsConsole) {
  const nature = NATURES[natureDe(s)];
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-micro tracking-catalogue uppercase">
          <span className="text-cyan-pale">Fragment {deux(numero)}</span>
          <span style={{ color: nature.couleur }}> · {nature.nom}</span>
        </p>
        <button type="button" onClick={onFermer} className="cursor-pointer font-mono text-micro tracking-catalogue text-os-3 uppercase hover:text-os">
          Fermer
        </button>
      </div>
      <h2 lang={s.langue} className="mt-2 font-serif text-[1.35rem]/[1.12] text-os">
        {s.titre}
      </h2>
      <p lang={s.langue} className="mt-1 text-[0.78rem] text-os-3">
        {s.editeur}
      </p>
      {formulation && <p className="mt-3 border-l-2 border-cyan/40 pl-3 text-[0.84rem]/snug text-os-2">{formulation}</p>}
      {s.extraits[0] && (
        <p lang={s.langue} className="mt-3 border-l border-laiton/60 pl-3 font-serif text-[0.95rem]/snug text-os italic">
          « {s.extraits[0]} »
        </p>
      )}
      <dl className="mt-4 grid gap-3 text-[0.84rem]/relaxed">
        <div>
          <dt className="font-mono text-[0.6rem] tracking-catalogue text-laiton-clair uppercase">Ce que la source établit</dt>
          <dd className="mt-0.5 text-os-2">{s.etablit}</dd>
        </div>
        <div>
          <dt className="font-mono text-[0.6rem] tracking-catalogue text-vermillon uppercase">Ce qu’elle n’établit pas</dt>
          <dd className="mt-0.5 text-os-2">{s.n_etablit_pas}</dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={onExaminer}
        className="mt-3 inline-flex cursor-pointer items-center gap-1.5 font-mono text-micro tracking-catalogue text-cyan-pale uppercase hover:underline"
      >
        <FileSearch size={12} aria-hidden="true" /> Dossier complet de la source
      </button>

      <fieldset className="mt-5 border-t border-trait pt-4">
        <legend className="sr-only">Décision pour le fragment {deux(numero)}</legend>
        <p className="font-mono text-micro tracking-catalogue text-os-2 uppercase" aria-hidden="true">
          Votre décision
        </p>
        <div className="mt-2 grid gap-2">
          {ORDRE_ZONES.map((z) => {
            const Z = ZONES[z];
            const actif = zone === z;
            return (
              <button
                key={z}
                type="button"
                onClick={() => onPlacer(z)}
                aria-pressed={actif}
                className={`grid cursor-pointer grid-cols-[2rem_1fr] items-center gap-2 border px-3 py-2 text-left transition-[background-color,border-color,box-shadow] duration-300 ${
                  actif ? `${Z.bordure} ${Z.fond} shadow-[0_0_24px_-8px_currentColor] ${Z.texte}` : "border-trait text-os-2 hover:border-os/30 hover:bg-os/5"
                }`}
              >
                <span className={`font-serif text-[1.5rem]/none ${Z.texte}`}>{Z.code}</span>
                <span>
                  <span className="block text-[0.86rem] text-os">{Z.titre}</span>
                  <span className="block text-[0.72rem]/snug text-os-3">{Z.sous}</span>
                </span>
              </button>
            );
          })}
          {zone && (
            <button
              type="button"
              onClick={() => onPlacer(null)}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 py-1.5 font-mono text-micro tracking-catalogue text-os-3 uppercase hover:text-cyan-pale"
            >
              <Undo2 size={12} aria-hidden="true" /> Remettre en attente
            </button>
          )}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[0.7rem] text-os-3">
          <Eye size={11} aria-hidden="true" /> Raccourcis : sur un fragment, touches A, B, C ou Suppr.
        </p>
      </fieldset>
    </div>
  );
}
