import { AnimatePresence, m } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { revele } from "../../../styles";

interface Props {
  id: string;
  numero: string;
  code: string;
  titre: ReactNode;
  chapo?: ReactNode;
  /** Le visiteur peut réduire puis développer le détail du chapitre. */
  repliable?: boolean;
  /** État initial d'un chapitre repliable : développé par défaut. */
  ouvertAuDepart?: boolean;
  children: ReactNode;
}

/** Un chapitre du rapport : numéro d'archive, code de laboratoire, titre éditorial. */
export default function Chapitre({ id, numero, code, titre, chapo, repliable = false, ouvertAuDepart = true, children }: Props) {
  // Un chapitre non repliable est toujours ouvert.
  const [ouvert, setOuvert] = useState(!repliable || ouvertAuDepart);
  return (
    <section id={id} className="scroll-mt-28 pt-[14vh] first:pt-0" aria-labelledby={`${id}-titre`}>
      <header className={`grid gap-x-6 gap-y-4 border-t border-os pt-5 lg:grid-cols-12 ${revele}`} data-reveal>
        <div className="flex flex-wrap items-baseline justify-between gap-3 lg:col-span-3 lg:flex-col lg:justify-start">
          <p className="flex items-baseline gap-3 font-mono text-etiquette tracking-etiquette uppercase">
            <span className="text-laiton-clair">{numero}</span>
            <span className="text-os-3">{code}</span>
          </p>
          {repliable && (
            <button
              type="button"
              onClick={() => setOuvert((o) => !o)}
              aria-expanded={ouvert}
              aria-controls={`${id}-contenu`}
              className="group inline-flex cursor-pointer items-center gap-1.5 font-mono text-micro tracking-catalogue text-os-3 uppercase transition-colors hover:text-cyan-pale"
            >
              <ChevronDown size={13} className={`transition-transform duration-500 ease-doux ${ouvert ? "rotate-180" : ""}`} aria-hidden="true" />
              {ouvert ? "Réduire le détail" : "Développer le détail"}
            </button>
          )}
        </div>
        <h2 id={`${id}-titre`} className="font-serif text-aile lg:col-span-9">
          {titre}
        </h2>
        {chapo && <p className="max-w-xl text-os-2 lg:col-span-6 lg:col-start-4">{chapo}</p>}
      </header>
      <AnimatePresence initial={false}>
        {ouvert && (
          <m.div
            id={`${id}-contenu`}
            key="contenu"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-12">{children}</div>
          </m.div>
        )}
      </AnimatePresence>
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
