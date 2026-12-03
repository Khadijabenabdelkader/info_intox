import { animate, AnimatePresence, m, useInView, useReducedMotion } from "framer-motion";
import { ArrowDown, FastForward } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AnalyzeResponse, Entite } from "../../../types";
import { horodatage, numeroAff, position, sansDoublons, statutAffirmation, TEINTE } from "./derive";

const doux = [0.2, 0.8, 0.2, 1] as const;

/** Les quatre temps de l'entrée en salle, révélés l'un après l'autre. */
const ETAPES = ["Texte analysé", "Affirmations isolées", "Informations extraites", "Résumé général"] as const;
const DUREES = [1900, 1500, 1500, 1200];

/** Compteur qui monte jusqu'au nombre réel renvoyé par le serveur. */
function Compteur({ valeur, actif }: { valeur: number; actif: boolean }) {
  const [vu, setVu] = useState(0);
  useEffect(() => {
    if (!actif) return;
    const c = animate(0, valeur, { duration: 1.1, ease: doux, onUpdate: (v) => setVu(Math.round(v)) });
    return () => c.stop();
  }, [actif, valeur]);
  return <>{actif ? vu : 0}</>;
}

/** Texte soumis : les passages des affirmations s'allument à leur position réelle. */
function TexteAllume({ r, allume }: { r: AnalyzeResponse; allume: boolean }) {
  const morceaux: ReactNode[] = [];
  let i = 0;
  [...r.affirmations]
    .sort((a, b) => a.passage.debut - b.passage.debut)
    .forEach((a, rang) => {
      if (a.passage.debut < i) return;
      morceaux.push(r.texte.slice(i, a.passage.debut));
      morceaux.push(
        <mark
          key={a.id}
          className={`relative bg-transparent text-inherit transition-[background-color,box-shadow,color] duration-700 ${
            allume ? "bg-laiton/20 text-os shadow-[inset_0_-2px_0_#d6ad5f]" : ""
          }`}
          style={{ transitionDelay: `${400 + rang * 280}ms` }}
        >
          {r.texte.slice(a.passage.debut, a.passage.fin)}
          <sup className={`ml-0.5 font-mono text-[0.6rem] text-laiton transition-opacity duration-500 ${allume ? "opacity-100" : "opacity-0"}`}>
            A{numeroAff(a)}
          </sup>
        </mark>,
      );
      i = a.passage.fin;
    });
  morceaux.push(r.texte.slice(i));
  return <>{morceaux}</>;
}

/** Carottage : le texte réduit à une bande, chaque affirmation à sa position réelle. */
function Carottage({ r, choisie, onChoisir }: { r: AnalyzeResponse; choisie: number | null; onChoisir: (id: number) => void }) {
  const L = Math.max(1, r.texte.length);
  const pct = (n: number) => `${(n / L) * 100}%`;
  return (
    <figure className="mt-14">
      <figcaption className="flex justify-between font-mono text-micro tracking-catalogue text-os-3 uppercase">
        <span>Carottage du texte · position des affirmations</span>
        <span className="tabular-nums">{r.texte.length} caractères</span>
      </figcaption>
      <div className="relative mt-3 h-14 border-y border-trait bg-[repeating-linear-gradient(90deg,rgb(231_237_246/0.07)_0_1px,transparent_1px_12px)]">
        {/* Un même passage peut être à la fois nombre et date (« 2041 ») : un seul repère par position. */}
        {sansDoublons(r.entites.nombres.concat(r.entites.dates, r.entites.lieux, r.entites.noms_propres)).map((e) => (
          <span key={`repere-${position(e.passage)}`} className="absolute top-0 h-2 w-px bg-os-2" style={{ left: pct(e.passage.debut) }} aria-hidden="true" />
        ))}
        {r.affirmations.map((a) => {
          const st = statutAffirmation(a);
          const actif = choisie === a.id;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onChoisir(a.id)}
              aria-pressed={actif}
              aria-label={`Affirmation ${numeroAff(a)}, caractères ${a.passage.debut} à ${a.passage.fin}`}
              className={`group absolute inset-y-2 min-w-1.5 cursor-pointer border-x transition-colors duration-500 ${TEINTE[st].bordure} ${
                actif ? "bg-laiton/35" : "bg-laiton/12 hover:bg-laiton/25"
              }`}
              style={{ left: pct(a.passage.debut), width: pct(a.passage.fin - a.passage.debut) }}
            >
              <span className={`absolute -top-6 left-0 font-mono text-micro ${actif ? "text-laiton-clair" : "text-os-3"}`}>A{numeroAff(a)}</span>
            </button>
          );
        })}
        {sansDoublons(r.formulations).map((f) => (
          <span
            key={`formulation-${position(f.passage)}`}
            className="absolute bottom-0 h-1 bg-vermillon"
            style={{ left: pct(f.passage.debut), width: pct(f.passage.fin - f.passage.debut) }}
            aria-hidden="true"
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-mono text-micro tracking-catalogue text-os-3 uppercase" aria-hidden="true">
        <li className="flex items-center gap-2">
          <span className="h-2.5 w-4 border-x border-laiton-clair bg-laiton/20" /> Affirmation
        </li>
        <li className="flex items-center gap-2">
          <span className="h-1 w-4 bg-vermillon" /> Formulation à surveiller
        </li>
        <li className="flex items-center gap-2">
          <span className="h-2 w-px bg-os-2" /> Repère (nombre, date, lieu, nom)
        </li>
      </ul>
    </figure>
  );
}

function Etape({ n, titre, visible, children }: { n: number; titre: string; visible: boolean; children: ReactNode }) {
  return (
    <AnimatePresence>
      {visible && (
        <m.section
          initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.8, ease: doux }}
          className="relative border-t border-cyan/25 pt-4"
          aria-label={titre}
        >
          <m.span
            className="absolute top-0 left-0 h-px w-full origin-left bg-cyan"
            initial={{ scaleX: 0, opacity: 1 }}
            animate={{ scaleX: 1, opacity: 0 }}
            transition={{ duration: 1.2, ease: doux }}
            aria-hidden="true"
          />
          <p className="flex items-baseline gap-3 font-mono text-micro tracking-catalogue uppercase">
            <span className="text-cyan">{String(n).padStart(2, "0")}</span>
            <span className="text-os-3">{titre}</span>
          </p>
          <div className="mt-4">{children}</div>
        </m.section>
      )}
    </AnimatePresence>
  );
}

const CATEGORIES: { cle: keyof AnalyzeResponse["entites"]; nom: string }[] = [
  { cle: "nombres", nom: "Valeurs chiffrées" },
  { cle: "dates", nom: "Dates" },
  { cle: "lieux", nom: "Lieux" },
  { cle: "noms_propres", nom: "Noms propres" },
];

const uniques = (l: Entite[]) => [...new Set(l.map((e) => e.valeur))];

interface Props {
  r: AnalyzeResponse;
  choisie: number | null;
  onChoisir: (id: number) => void;
}

/**
 * Entrée dans la SALLE D'EXAMEN DES VÉRITÉS : le texte analysé, le nombre
 * d'affirmations, les informations extraites puis le résumé apparaissent tour à tour.
 * Tout vient de la réponse réelle du serveur ; la mise en scène ne simule rien
 * (l'analyse est déjà terminée) et peut être passée.
 */
export default function SalleExamen({ r, choisie, onChoisir }: Props) {
  const ref = useRef<HTMLElement>(null);
  const vu = useInView(ref, { once: true, amount: 0.25 });
  const reduit = useReducedMotion();
  const [etape, setEtape] = useState(reduit ? ETAPES.length : 0);
  const [heure] = useState(() => horodatage());
  const n = r.affirmations.length;
  const extraits = CATEGORIES.map((c) => ({ ...c, valeurs: uniques(r.entites[c.cle]) })).filter((c) => c.valeurs.length);

  // Chaque temps s'ouvre après le précédent, une fois la salle à l'écran.
  useEffect(() => {
    if (!vu || etape >= ETAPES.length) return;
    const t = window.setTimeout(() => setEtape((e) => e + 1), etape === 0 ? 500 : DUREES[etape - 1]);
    return () => window.clearTimeout(t);
  }, [vu, etape]);

  const fini = etape >= ETAPES.length;

  return (
    <section
      ref={ref}
      id="dossier-ouverture"
      className="relative scroll-mt-28 overflow-hidden border border-cyan/20 bg-[radial-gradient(80%_60%_at_50%_0%,rgb(95_227_255/0.09),transparent_70%),linear-gradient(to_bottom,rgb(10_17_34/0.85),rgb(5_7_13/0.6))] px-5 py-10 shadow-[inset_0_0_80px_rgb(95_227_255/0.05)] sm:px-10 sm:py-14"
      aria-labelledby="salle-examen-titre"
    >
      {/* Trame holographique et ligne de balayage */}
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgb(95_227_255/0.04)_1px,transparent_1px),linear-gradient(90deg,rgb(95_227_255/0.04)_1px,transparent_1px)] bg-size-[48px_48px] mask-[radial-gradient(70%_70%_at_50%_30%,black,transparent)]"
        aria-hidden="true"
      />
      {!fini && (
        <span className="pointer-events-none absolute inset-x-0 top-0 h-24 animate-balayage bg-[linear-gradient(to_bottom,transparent,rgb(95_227_255/0.1),transparent)] motion-reduce:hidden" aria-hidden="true" />
      )}

      <header className="relative flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="flex items-center gap-3 font-mono text-etiquette tracking-etiquette text-cyan uppercase">
            <span className="size-1.5 animate-pouls rounded-full bg-cyan" aria-hidden="true" /> 01 · Entrée en salle
          </p>
          <h2 id="salle-examen-titre" className="mt-4 font-serif text-[clamp(2.2rem,5.4vw,4.8rem)]/[1] tracking-[-0.02em]">
            {"Salle d’examen".split("").map((c, i) => (
              <m.span
                key={i}
                className="inline-block whitespace-pre"
                initial={reduit ? false : { opacity: 0, y: 18 }}
                animate={vu ? { opacity: 1, y: 0 } : undefined}
                transition={{ delay: i * 0.035, duration: 0.5, ease: doux }}
              >
                {c}
              </m.span>
            ))}
            <br />
            <em className="text-laiton-clair">des vérités</em>
          </h2>
          <p className="mt-4 font-mono text-micro tracking-catalogue text-os-3 uppercase">
            Pièce · {r.titre ?? "Texte sans titre"}
          </p>
        </div>
        {!fini && (
          <button
            type="button"
            onClick={() => setEtape(ETAPES.length)}
            className="inline-flex cursor-pointer items-center gap-2 border border-trait px-3 py-2 font-mono text-micro tracking-catalogue text-os-3 uppercase transition-colors hover:border-cyan/60 hover:text-cyan-pale"
          >
            <FastForward size={12} aria-hidden="true" /> Tout afficher
          </button>
        )}
      </header>

      {/* Progression des quatre temps */}
      <ol className="relative mt-8 grid grid-cols-4 gap-2" aria-label="Progression de l’entrée en salle">
        {ETAPES.map((e, i) => (
          <li key={e} className="min-w-0">
            <span className="block h-0.5 overflow-hidden bg-os/10">
              <span
                className={`block h-full origin-left bg-cyan transition-transform duration-700 ease-doux ${etape > i ? "scale-x-100" : "scale-x-0"}`}
              />
            </span>
            <span className={`mt-2 block truncate font-mono text-[0.6rem] tracking-catalogue uppercase ${etape > i ? "text-cyan-pale" : "text-os-3"}`}>
              {e}
            </span>
          </li>
        ))}
      </ol>

      <div className="relative mt-10 grid gap-10 lg:grid-cols-12 lg:gap-x-10" aria-live="polite">
        <div className="grid content-start gap-10 lg:col-span-7">
          <Etape n={1} titre="Texte analysé" visible={etape >= 1}>
            <div className="max-h-72 overflow-y-auto border-l border-laiton/40 pr-3 pl-5 font-serif text-[1.1rem]/[1.65] whitespace-pre-line text-os-2">
              <TexteAllume r={r} allume={etape >= 2} />
            </div>
            <p className="mt-3 font-mono text-micro tracking-catalogue text-os-3 uppercase tabular-nums">
              {r.texte.length} caractères · examinés en {(r.duree_ms / 1000).toFixed(1)} s
            </p>
          </Etape>

          <Etape n={4} titre="Résumé général" visible={etape >= 4}>
            {r.resume ? (
              <p className="font-serif text-[1.35rem]/[1.4] text-os italic">{r.resume}</p>
            ) : (
              <p className="text-os-3 italic">Le modèle n’a pas rédigé de résumé pour ce texte.</p>
            )}
            <p className="mt-3 text-[0.95rem] text-os-2">{n > 0 ? `${r.synthese.libelle}.` : r.synthese.libelle}</p>
            <p className="mt-2 font-mono text-micro tracking-catalogue text-os-3 uppercase">Résumé rédigé par le modèle d’analyse</p>
          </Etape>
        </div>

        <div className="grid content-start gap-10 lg:col-span-5">
          <Etape n={2} titre="Affirmations isolées" visible={etape >= 2}>
            <p className="flex items-baseline gap-4">
              <span className="font-serif text-[clamp(4rem,9vw,7rem)]/none text-laiton-clair tabular-nums">
                <Compteur valeur={n} actif={etape >= 2} />
              </span>
              <span className="max-w-48 text-[0.95rem]/snug text-os-2">
                {n === 0
                  ? "Aucune affirmation vérifiable n’a pu être isolée et retrouvée mot pour mot."
                  : `affirmation${n > 1 ? "s" : ""} factuelle${n > 1 ? "s" : ""}, retrouvée${n > 1 ? "s" : ""} mot pour mot dans le texte`}
              </span>
            </p>
            {n > 0 && (
              <ol className="mt-5 grid gap-2">
                {r.affirmations.map((a, i) => (
                  <m.li
                    key={a.id}
                    initial={{ opacity: 0, x: -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3 + i * 0.15, duration: 0.5, ease: doux }}
                    className="grid grid-cols-[2.6rem_1fr] items-baseline"
                  >
                    <span className="font-mono text-xs text-laiton tabular-nums">A{numeroAff(a)}</span>
                    <span className="font-serif text-[1.1rem]/snug text-os-2">{a.enonce}</span>
                  </m.li>
                ))}
              </ol>
            )}
          </Etape>

          <Etape n={3} titre="Informations extraites" visible={etape >= 3}>
            {extraits.length === 0 && r.formulations.length === 0 && r.incoherences.length === 0 ? (
              <p className="text-os-3 italic">Aucun repère (chiffre, date, lieu, nom) n’a été extrait.</p>
            ) : (
              <dl className="grid gap-4">
                {extraits.map((c, i) => (
                  <m.div key={c.cle} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.15 }}>
                    <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
                      {c.nom} · {c.valeurs.length}
                    </dt>
                    <dd className="mt-1.5 flex flex-wrap gap-1.5">
                      {c.valeurs.map((v) => (
                        <span key={v} className="border border-cyan/30 bg-cyan/5 px-2 py-0.5 text-[0.85rem] text-cyan-pale">
                          {v}
                        </span>
                      ))}
                    </dd>
                  </m.div>
                ))}
                {(r.formulations.length > 0 || r.incoherences.length > 0) && (
                  <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-trait pt-3 font-mono text-micro tracking-catalogue uppercase">
                    <span className={r.formulations.length ? "text-vermillon" : "text-os-3"}>
                      Formulations à surveiller · {r.formulations.length}
                    </span>
                    <span className={r.incoherences.length ? "text-vermillon" : "text-os-3"}>
                      Incohérences · {r.incoherences.length}
                    </span>
                  </div>
                )}
              </dl>
            )}
          </Etape>

          {fini && (
            <m.dl
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 border-t border-trait pt-5 font-mono text-[0.66rem] tracking-widest uppercase"
            >
              <dt className="text-os-3">Examen</dt>
              <dd className="text-os tabular-nums">{heure}</dd>
              <dt className="text-os-3">Moteur</dt>
              <dd className="text-os normal-case">{r.modele}</dd>
              <dt className="text-os-3">Contrôle</dt>
              <dd className={r.controle.extraits_rejetes ? "text-vermillon" : "text-os"}>
                {r.controle.extraits_rejetes === 0
                  ? "Extraits tous retrouvés"
                  : `${r.controle.extraits_rejetes} extrait${r.controle.extraits_rejetes > 1 ? "s" : ""} écarté${r.controle.extraits_rejetes > 1 ? "s" : ""}`}
              </dd>
            </m.dl>
          )}
        </div>
      </div>

      {fini && n > 0 && (
        <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.7, ease: doux }}>
          <Carottage r={r} choisie={choisie} onChoisir={onChoisir} />
          <button
            type="button"
            onClick={() => document.getElementById("dossier-pieces")?.scrollIntoView({ behavior: "smooth" })}
            className="group mt-10 inline-flex cursor-pointer items-center gap-3 border border-cyan/60 px-6 py-3.5 font-mono text-[0.72rem] font-medium tracking-etiquette text-cyan-pale uppercase transition-[background-color,box-shadow] duration-500 hover:bg-cyan/10 hover:shadow-[0_0_30px_rgb(95_227_255/0.25)]"
          >
            Examiner les pièces
            <ArrowDown size={14} className="transition-transform group-hover:translate-y-0.5" aria-hidden="true" />
          </button>
        </m.div>
      )}
    </section>
  );
}
