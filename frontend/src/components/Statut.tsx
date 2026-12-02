import type { Source } from "../types";

const base =
  "inline-flex items-center gap-[0.6rem] font-mono text-etiquette uppercase tracking-[0.12em]";

/**
 * État du dossier d'une fiche. Seules les mesures directes comptent comme preuves :
 * des sources de contexte ne suffisent pas à lever le « à prouver ».
 */
export default function Statut({ sources }: { sources: Source[] }) {
  const n = sources.length;
  const directes = sources.filter((s) => s.directe).length;
  if (directes > 0)
    return (
      <p className={`${base} text-os-2`}>
        <span className="size-1.75 rounded-full bg-laiton-clair" aria-hidden="true" />
        {directes} mesure{directes > 1 ? "s" : ""} directe{directes > 1 ? "s" : ""} au dossier
      </p>
    );
  return (
    <p className={`${base} text-vermillon`}>
      <span className="size-1.75 rounded-full border border-vermillon" aria-hidden="true" />
      {n === 0 ? "Aucune source — promesse à prouver" : `${n} source${n > 1 ? "s" : ""}, aucune mesure directe — à prouver`}
    </p>
  );
}
