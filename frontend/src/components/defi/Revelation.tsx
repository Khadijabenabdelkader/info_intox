import { m, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, X } from "lucide-react";
import { Fragment, useEffect, useRef } from "react";
import { conclusionDe, evaluer, type Investigation, type Placements, type Zone } from "./architecte";

const doux = [0.2, 0.8, 0.2, 1] as const;

type Statut = "etayee" | "contredite" | "contradictoires" | "insuffisant";

/**
 * Même règle que conclusionDe (architecte.ts) : seules les mesures directes, pour (A) ou
 * contre (C), permettent de conclure. Appliquée aux zones attendues, elle donne le verdict du
 * dossier ; appliquée aux zones choisies, elle donne le verdict auquel menait l'architecture
 * du visiteur.
 */
function statutDe(zones: (Zone | null | undefined)[]): Statut {
  const pour = zones.some((z) => z === "soutient");
  const contre = zones.some((z) => z === "contredit");
  if (pour && contre) return "contradictoires";
  if (pour) return "etayee";
  if (contre) return "contredite";
  return "insuffisant";
}

/** Mise en scène de chaque verdict. L'absence de preuve n'est jamais présentée comme un mensonge. */
const VERDICTS: Record<Statut, { mot: string; sous: string; phrase: string; couleur: string; lueur: string }> = {
  etayee: {
    mot: "Vérité",
    sous: "Affirmation étayée par le dossier",
    phrase: "Les mesures directes confirment ce que le musée expose.",
    couleur: "#f1d08c",
    lueur: "rgb(241 208 140 / 0.55)",
  },
  contredite: {
    mot: "Mensonge",
    sous: "Affirmation contredite par le dossier",
    phrase: "Les mesures directes démentent ce que l’affirmation promettait.",
    couleur: "#ff5c3d",
    lueur: "rgb(255 92 61 / 0.5)",
  },
  contradictoires: {
    mot: "Controversée",
    sous: "Sources contradictoires",
    phrase: "Les archives se contredisent : la vérité reste en suspens.",
    couleur: "#e7edf6",
    lueur: "rgb(231 237 246 / 0.4)",
  },
  insuffisant: {
    mot: "Non prouvée",
    sous: "Dossier insuffisant pour conclure",
    phrase: "Aucune mesure ne la confirme, aucune ne la dément : elle reste une promesse.",
    couleur: "#5fe3ff",
    lueur: "rgb(95 227 255 / 0.5)",
  },
};

interface Props {
  inv: Investigation;
  placements: Placements;
  onRapport: () => void;
}

/** PHASE 5 — RÉVÉLER LA VÉRITÉ : l'archive s'ouvre sur le verdict du dossier, puis le résultat du visiteur. */
export default function Revelation({ inv, placements, onRapport }: Props) {
  const reduit = useReducedMotion();
  const titre = useRef<HTMLHeadingElement>(null);
  const ev = evaluer(inv, placements);
  const conclusion = conclusionDe(inv);
  const dossier = statutDe(inv.sources.map((s) => inv.attentes[s.id].zone));
  const visiteur = statutDe(inv.sources.map((s) => placements[s.id]));
  const V = VERDICTS[dossier];
  const trouve = dossier === visiteur;
  // Le verdict s'écrit après l'ouverture de l'archive (instantané en mouvement réduit).
  const t = (s: number) => (reduit ? 0 : s);

  useEffect(() => {
    const id = window.setTimeout(() => titre.current?.focus({ preventScroll: true }), reduit ? 0 : 1600);
    return () => window.clearTimeout(id);
  }, [reduit]);

  return (
    <section className="pointer-events-auto relative grid w-full max-w-5xl place-items-center text-center" aria-labelledby="revelation-titre">
      <m.p
        className="font-mono text-micro tracking-catalogue text-cyan uppercase"
        initial={reduit ? false : { opacity: 0, letterSpacing: "0.6em" }}
        animate={{ opacity: 1, letterSpacing: "0.2em" }}
        transition={{ duration: t(1), ease: doux }}
      >
        Phase 5 · Révéler la vérité
      </m.p>

      {/* L'archive : anneaux qui se déverrouillent, puis éclat de lumière à la couleur du verdict */}
      <div className="relative mt-4 grid aspect-square w-[min(88vw,34rem)] place-items-center">
        <m.div
          className="pointer-events-none absolute inset-[-25%] rounded-full"
          style={{ background: `radial-gradient(circle, ${V.lueur}, transparent 62%)` }}
          initial={reduit ? false : { opacity: 0, scale: 0.3 }}
          animate={{ opacity: [0, 1, 0.45], scale: [0.3, 1.15, 1] }}
          transition={{ delay: t(1), duration: t(1.4), ease: "easeOut" }}
          aria-hidden="true"
        />
        <svg viewBox="0 0 200 200" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
          {[96, 82, 68].map((r, i) => (
            <m.g
              key={r}
              style={{ originX: "100px", originY: "100px" }}
              initial={reduit ? false : { rotate: i % 2 ? 140 : -140, opacity: 0.25 }}
              animate={{ rotate: 0, opacity: 1 }}
              transition={{ duration: t(1.2), delay: t(i * 0.12), ease: doux }}
            >
              <circle cx="100" cy="100" r={r} fill="none" stroke={V.couleur} strokeOpacity={0.5 - i * 0.12} strokeWidth="0.5" strokeDasharray={i === 1 ? "2 3" : undefined} />
              {[0, 90, 180, 270].map((a) => (
                <rect
                  key={a}
                  x="99"
                  y={100 - r - 2}
                  width="2"
                  height="4"
                  fill={V.couleur}
                  fillOpacity={0.7 - i * 0.15}
                  transform={`rotate(${a + i * 30} 100 100)`}
                />
              ))}
            </m.g>
          ))}
          {/* Balayage de lecture de l'archive */}
          {!reduit && (
            <m.line
              x1="20"
              x2="180"
              stroke={V.couleur}
              strokeWidth="0.6"
              initial={{ y1: 20, y2: 20, opacity: 0 }}
              animate={{ y1: [20, 180, 100], y2: [20, 180, 100], opacity: [0, 0.9, 0] }}
              transition={{ duration: 1.1, ease: "easeInOut" }}
            />
          )}
        </svg>

        {/* Socle sombre : le verdict reste lisible devant la chambre 3D */}
        <div className="pointer-events-none absolute inset-[12%] rounded-full bg-[radial-gradient(circle,rgb(5_7_13/0.92)_35%,rgb(5_7_13/0.6)_60%,transparent_72%)]" aria-hidden="true" />

        {/* Le verdict, en lettres holographiques */}
        <div className="relative grid place-items-center px-6">
          <m.p
            className="font-mono text-[0.62rem] tracking-catalogue text-os-3 uppercase"
            initial={reduit ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: t(1.1), duration: t(0.5) }}
          >
            Verdict des archives
          </m.p>
          <h1 id="revelation-titre" ref={titre} tabIndex={-1} className="mt-2 outline-none">
            <span className="sr-only">Verdict : </span>
            <span
              className={`relative block font-serif tracking-[-0.02em] uppercase ${
                V.mot.length > 9 ? "text-[clamp(2.4rem,8vw,4.8rem)]/[0.95]" : "text-[clamp(3rem,11vw,6.6rem)]/[0.9]"
              }`}
              style={{ color: V.couleur, textShadow: `0 0 28px ${V.lueur}, 0 0 70px ${V.lueur}` }}
              aria-label={V.mot}
            >
              {V.mot.split(" ").map((mot, im, mots) => {
                const avant = mots.slice(0, im).join(" ").length + im; // rang de la première lettre
                return (
                  <Fragment key={im}>
                    {im > 0 && " "}
                    <span className="inline-block whitespace-nowrap" aria-hidden="true">
                    {mot.split("").map((c, i) => (
                      <m.span
                        key={i}
                        className="inline-block"
                        initial={reduit ? false : { opacity: 0, y: 14, filter: "blur(10px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        transition={{ delay: t(1.15 + (avant + i) * 0.05), duration: t(0.6), ease: doux }}
                      >
                        {c}
                      </m.span>
                    ))}
                    </span>
                  </Fragment>
                );
              })}
              {/* Lignes de balayage de l'hologramme */}
              <span
                className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_3px,rgb(5_7_13/0.35)_3px,rgb(5_7_13/0.35)_4px)] mix-blend-multiply"
                aria-hidden="true"
              />
            </span>
          </h1>
          <m.p
            className="mt-3 font-mono text-micro tracking-catalogue uppercase"
            style={{ color: V.couleur }}
            initial={reduit ? false : { opacity: 0 }}
            animate={{ opacity: 0.9 }}
            transition={{ delay: t(1.7), duration: t(0.6) }}
          >
            {V.sous}
          </m.p>
        </div>
      </div>

      <m.p
        className="mx-auto mt-2 max-w-xl font-serif text-[clamp(1.3rem,2.6vw,1.75rem)]/snug text-os italic"
        initial={reduit ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: t(2), duration: t(0.8), ease: doux }}
      >
        {V.phrase}
      </m.p>
      <m.p
        className="mx-auto mt-3 max-w-2xl text-[0.86rem] text-os-3"
        initial={reduit ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: t(2.2), duration: t(0.6) }}
      >
        « {inv.affirmation.texte} »
      </m.p>

      {/* Le résultat du visiteur, sans l'explication (elle est dans le rapport) */}
      <m.div
        className={`mt-8 grid w-full max-w-xl gap-4 border p-5 backdrop-blur-md sm:grid-cols-[auto_1fr] sm:items-center sm:text-left ${
          trouve ? "border-laiton/50 bg-laiton/8" : "border-cyan/40 bg-onyx/70"
        }`}
        initial={reduit ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: t(2.5), duration: t(0.7), ease: doux }}
        role="status"
      >
        <span
          className={`mx-auto grid size-14 place-items-center rounded-full border-2 ${trouve ? "border-laiton-clair text-laiton-clair shadow-[0_0_30px_rgb(241_208_140/0.4)]" : "border-cyan-pale text-cyan-pale"}`}
          aria-hidden="true"
        >
          {trouve ? <Check size={26} /> : <X size={26} />}
        </span>
        <div>
          <p className="font-serif text-[1.35rem]/tight text-os">{trouve ? "Vous avez trouvé le verdict." : "Votre enquête menait à un autre verdict."}</p>
          <p className="mt-1 text-[0.88rem] text-os-2">
            Votre architecture conduisait à : <span className="text-os">« {VERDICTS[visiteur].sous} »</span>
          </p>
          <p className="mt-2 font-mono text-micro tracking-catalogue text-os-3 uppercase tabular-nums">
            {ev.justes} / {ev.total} preuve{ev.total > 1 ? "s" : ""} bien classée{ev.justes > 1 ? "s" : ""} · {ev.niveau.nom}
          </p>
        </div>
      </m.div>

      <m.div
        className="mt-10"
        initial={reduit ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: t(2.9), duration: t(0.6) }}
      >
        <button
          type="button"
          onClick={onRapport}
          className="group relative inline-flex cursor-pointer items-center gap-3 overflow-hidden border border-laiton/70 bg-onyx/60 px-8 py-5 font-mono text-[0.74rem] font-medium tracking-etiquette text-laiton-clair uppercase backdrop-blur-sm transition-[background-color,box-shadow] duration-500 hover:bg-laiton/10 hover:shadow-[0_0_40px_rgb(241_208_140/0.35)]"
        >
          <span
            className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(110deg,transparent_30%,rgb(241_208_140/0.18)_50%,transparent_70%)] transition-transform duration-1000 group-hover:translate-x-full"
            aria-hidden="true"
          />
          Consulter le rapport d’enquête
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>
        <p className="mt-3 text-[0.78rem] text-os-3">Le rapport détaille chaque preuve et la conclusion du dossier.</p>
      </m.div>

      <p className="sr-only">{conclusion.texte}</p>
    </section>
  );
}
