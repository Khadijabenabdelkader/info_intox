import { m } from "framer-motion";
import { useState, type CSSProperties } from "react";
import type { AnalyzeResponse } from "../../../types";
import Chapitre from "./Chapitre";
import { horodatage, numeroAff, statutAffirmation, statutGlobal, STATUTS, TEINTE } from "./derive";

/** L'affirmation apparaît mot à mot, comme sous la lampe du laboratoire. */
function Revelation({ texte }: { texte: string }) {
  return (
    <>
      {texte.split(/(\s+)/).map((m, i) =>
        /^\s+$/.test(m) ? (
          m
        ) : (
          <span key={i} className="inline-block animate-mot" style={{ animationDelay: `${300 + i * 45}ms` } as CSSProperties}>
            {m}
          </span>
        ),
      )}
    </>
  );
}

/**
 * Carottage : le texte réduit à une bande, chaque affirmation placée à sa position
 * réelle (en caractères). Cliquer une affirmation la sélectionne pour la suite.
 */
function Carottage({ r, choisie, onChoisir }: { r: AnalyzeResponse; choisie: number | null; onChoisir: (id: number) => void }) {
  const L = Math.max(1, r.texte.length);
  const pct = (n: number) => `${(n / L) * 100}%`;
  return (
    <figure className="mt-16">
      <figcaption className="flex justify-between font-mono text-micro tracking-catalogue text-os-3 uppercase">
        <span>Carottage du texte · position des affirmations</span>
        <span className="tabular-nums">{r.texte.length} caractères</span>
      </figcaption>
      <div className="relative mt-3 h-14 border-y border-trait bg-[repeating-linear-gradient(90deg,rgb(231_237_246/0.07)_0_1px,transparent_1px_12px)]">
        {r.entites.nombres.concat(r.entites.dates, r.entites.lieux, r.entites.noms_propres).map((e) => (
          <span
            key={`e${e.passage.debut}`}
            className="absolute top-0 h-2 w-px bg-os-2"
            style={{ left: pct(e.passage.debut) }}
            aria-hidden="true"
          />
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
              <span className={`absolute -top-6 left-0 font-mono text-micro ${actif ? "text-laiton-clair" : "text-os-3"}`}>
                A{numeroAff(a)}
              </span>
            </button>
          );
        })}
        {r.formulations.map((f) => (
          <span
            key={`f${f.passage.debut}`}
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

interface Props {
  r: AnalyzeResponse;
  choisie: number | null;
  onChoisir: (id: number) => void;
}

export default function Ouverture({ r, choisie, onChoisir }: Props) {
  const [heure] = useState(() => horodatage());
  const statut = statutGlobal(r);
  const n = r.affirmations.length;
  const principale = n === 1 ? r.affirmations[0] : null;

  return (
    <Chapitre
      id="dossier-ouverture"
      numero="01"
      code="Vue d’ensemble de l’enquête"
      titre={
        <>
          Ouverture du <em className="text-laiton-clair">dossier</em>
        </>
      }
    >
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-8">
          <p className="font-mono text-etiquette tracking-etiquette text-os-3 uppercase">
            Pièce examinée · {r.titre ?? "Texte sans titre"}
          </p>
          {principale ? (
            <blockquote className="mt-6 font-serif text-[clamp(2rem,4.4vw,4.2rem)]/[1.08] tracking-[-0.02em] text-balance">
              <span className="text-laiton" aria-hidden="true">
                «&nbsp;
              </span>
              <Revelation texte={principale.passage.texte} />
              <span className="text-laiton" aria-hidden="true">
                &nbsp;»
              </span>
            </blockquote>
          ) : n > 1 ? (
            <>
              <p className="mt-6 font-serif text-[clamp(2rem,4.4vw,4.2rem)]/[1.08] tracking-[-0.02em]">
                <Revelation texte={`${n} affirmations isolées dans le texte.`} />
              </p>
              <ol className="mt-8 grid gap-3">
                {/* Les affirmations extraites par le serveur apparaissent l’une après l’autre. */}
                {r.affirmations.map((a, i) => (
                  <m.li
                    key={a.id}
                    className="grid grid-cols-[3rem_1fr] items-baseline"
                    initial={{ opacity: 0, x: -18 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.6 + i * 0.22, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
                  >
                    <span className="font-mono text-xs text-laiton tabular-nums">A{numeroAff(a)}</span>
                    <span className="font-serif text-[1.35rem]/snug text-os-2">{a.enonce}</span>
                  </m.li>
                ))}
              </ol>
            </>
          ) : (
            <p className="mt-6 font-serif text-[clamp(2rem,4.4vw,4.2rem)]/[1.08] text-os-2">
              <Revelation texte="Aucune affirmation vérifiable n’a pu être isolée." />
            </p>
          )}
        </div>

        {/* Statut et procès-verbal de l'examen */}
        <aside className="flex flex-col gap-8 lg:col-span-4 lg:border-l lg:border-trait lg:pl-8">
          <div className="animate-tamponner">
            <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Statut de la pièce</p>
            <p
              className={`mt-3 inline-block -rotate-2 border-2 px-4 py-3 font-serif text-[1.9rem]/[1.05] italic outline outline-offset-4 ${
                statut ? `${TEINTE[statut].texte} ${TEINTE[statut].bordure} outline-current/40` : "border-os-3 text-os-2 outline-os-3/40"
              }`}
            >
              {statut ? (n > 1 ? STATUTS[statut].pluriel : STATUTS[statut].singulier) : "Rien à instruire"}
            </p>
            <p className="mt-4 text-[0.95rem]/relaxed text-os-2">
              {n > 0 ? `${r.synthese.libelle} : un point par élément prouvé dans le texte.` : r.synthese.libelle}
            </p>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 border-t border-trait pt-5 font-mono text-[0.68rem] tracking-widest uppercase">
            <dt className="text-os-3">Examen</dt>
            <dd className="text-os tabular-nums">{heure}</dd>
            <dt className="text-os-3">Moteur</dt>
            <dd className="text-os normal-case">{r.modele}</dd>
            <dt className="text-os-3">Durée</dt>
            <dd className="text-os tabular-nums">{(r.duree_ms / 1000).toFixed(1)} s</dd>
            <dt className="text-os-3">Contrôle</dt>
            <dd className={r.controle.extraits_rejetes ? "text-vermillon" : "text-os"}>
              {r.controle.extraits_rejetes === 0
                ? "Extraits tous retrouvés"
                : `${r.controle.extraits_rejetes} extrait${r.controle.extraits_rejetes > 1 ? "s" : ""} écarté${r.controle.extraits_rejetes > 1 ? "s" : ""}`}
            </dd>
          </dl>
        </aside>
      </div>

      {n > 0 && <Carottage r={r} choisie={choisie} onChoisir={onChoisir} />}
    </Chapitre>
  );
}
