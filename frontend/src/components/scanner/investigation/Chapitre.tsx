import type { ReactNode } from "react";
import { revele } from "../../../styles";

interface Props {
  id: string;
  numero: string;
  code: string;
  titre: ReactNode;
  chapo?: ReactNode;
  children: ReactNode;
}

/** Un chapitre du rapport : numéro d'archive, code de laboratoire, titre éditorial. */
export default function Chapitre({ id, numero, code, titre, chapo, children }: Props) {
  return (
    <section id={id} className="scroll-mt-28 pt-[14vh] first:pt-0" aria-labelledby={`${id}-titre`}>
      <header className={`grid gap-x-6 gap-y-4 border-t border-os pt-5 lg:grid-cols-12 ${revele}`} data-reveal>
        <p className="flex items-baseline gap-3 font-mono text-etiquette tracking-etiquette uppercase lg:col-span-3">
          <span className="text-laiton-clair">{numero}</span>
          <span className="text-os-3">{code}</span>
        </p>
        <h2 id={`${id}-titre`} className="font-serif text-aile lg:col-span-9">
          {titre}
        </h2>
        {chapo && <p className="max-w-xl text-os-2 lg:col-span-6 lg:col-start-4">{chapo}</p>}
      </header>
      <div className="mt-12">{children}</div>
    </section>
  );
}

/** Choix de la pièce examinée quand le texte contient plusieurs affirmations. */
export function SelecteurPieces({
  ids,
  choisie,
  onChoisir,
  libelle = "Pièce examinée",
}: {
  ids: number[];
  choisie: number | null;
  onChoisir: (id: number) => void;
  libelle?: string;
}) {
  if (ids.length < 2) return null;
  return (
    <div className="mb-8 flex flex-wrap items-center gap-3" role="group" aria-label={libelle}>
      <span className="font-mono text-micro tracking-catalogue text-os-3 uppercase">{libelle}</span>
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => onChoisir(id)}
          aria-pressed={choisie === id}
          className={`cursor-pointer border px-3 py-1 font-mono text-xs tabular-nums transition-colors duration-300 ${
            choisie === id ? "border-laiton-clair bg-laiton-clair text-onyx" : "border-trait text-os-2 hover:border-os-3 hover:text-os"
          }`}
        >
          A{String(id).padStart(2, "0")}
        </button>
      ))}
    </div>
  );
}
