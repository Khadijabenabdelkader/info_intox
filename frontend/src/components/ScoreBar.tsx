import { m, useReducedMotion } from "framer-motion";
import type { Axe } from "../types";

/**
 * Un axe de fiabilité : sa moyenne Beta, ses paramètres et les indices qui l'ont mis à jour.
 * Sans aucun indice, l'axe reste à l'a priori Beta(1, 1) : la valeur 50 % n'est alors pas une
 * mesure mais l'absence d'information ; l'axe est affiché « inconnu ».
 */
export default function ScoreBar({ axe }: { axe: Axe }) {
  const reduced = useReducedMotion();
  const percent = Math.round(axe.moyenne * 100);
  const pour = axe.observations.filter((o) => o.sens === "pour").length;
  const contre = axe.observations.length - pour;
  const inconnu = axe.observations.length === 0;
  const valeur = inconnu ? "inconnu" : `${percent} %`;
  return (
    <details className="border-b border-gold/25 py-4">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_3.5rem] items-center gap-3">
          <span>{axe.libelle}</span>
          <span
            className="relative h-[3px] bg-ivory/10"
            role="img"
            aria-label={
              inconnu
                ? `${axe.libelle} : inconnu, aucun indice dans le texte (valeur neutre de départ, 50 %)`
                : `${axe.libelle} : ${percent} %, ${pour} indice${pour > 1 ? "s" : ""} pour, ${contre} contre`
            }
          >
            <span className="absolute inset-y-[-3px] left-1/2 w-px bg-ivory/50" aria-hidden="true" />
            <m.span
              initial={reduced ? false : { width: 0 }}
              animate={{ width: `${percent}%` }}
              className={`absolute inset-y-0 left-0 ${inconnu ? "bg-ivory/25" : axe.moyenne < 0.5 ? "bg-[#e78484]" : "bg-gold"}`}
            />
          </span>
          <span className={`text-right font-mono text-sm ${inconnu ? "text-[#e7dac4] italic" : ""}`}>{valeur}</span>
        </span>
        <span className="mt-1 inline-block text-xs text-[#dbc48e]">
          {inconnu ? "Aucun indice" : `Voir les indices · ${pour} pour, ${contre} contre`} · Beta({axe.alpha}, {axe.beta}) · poids{" "}
          {Math.round(axe.poids * 100)} %
        </span>
      </summary>
      {axe.note && <p className="mt-3 text-sm text-[#e7dac4] italic">{axe.note}</p>}
      {axe.observations.length ? (
        <ul className="mt-3 space-y-2 text-[#e7dac4]">
          {axe.observations.map((o, i) => (
            <li key={i} className="grid grid-cols-[4.5rem_1fr] gap-3">
              <span className={`font-mono text-xs uppercase ${o.sens === "pour" ? "text-gold" : "text-[#e78484]"}`}>
                {o.sens === "pour" ? "+ pour" : "− contre"}
              </span>
              <span>
                {o.passage && <q className="text-ivory">{o.passage.texte}</q>} {o.explication}{" "}
                <span className="font-mono text-[0.7rem] text-[#dbc48e]">({o.origine === "ia" ? "IA" : "règles"})</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        !axe.note && (
          <p className="mt-3 text-sm text-[#e7dac4]">
            Aucun indice dans le texte : cet axe reste inconnu. Il compte dans le score pour sa valeur neutre de départ
            (50 %), qui n’est pas une mesure.
          </p>
        )
      )}
    </details>
  );
}
