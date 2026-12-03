import { m } from "framer-motion";
import { ExternalLink, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Source } from "../../types";
import { dateLisible, langue } from "../evidence/visuel";
import { NATURES, natureDe } from "./architecte";

/**
 * Fiche détaillée d'un fragment de preuve. Tout vient de la source réelle ; son « type »
 * et son caractère direct ne sont jamais montrés : ce serait donner la réponse avant
 * que le visiteur ait construit son architecture.
 */
export default function PanneauPreuve({ source: s, numero, onFermer }: { source: Source; numero: number; onFermer: () => void }) {
  const fermer = useRef<HTMLButtonElement>(null);
  const nature = NATURES[natureDe(s)];
  useEffect(() => {
    fermer.current?.focus();
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onFermer]);

  return (
    <m.aside
      role="dialog"
      aria-modal="false"
      aria-labelledby={`preuve-titre-${s.id}`}
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
      className="pointer-events-auto fixed inset-x-3 bottom-3 z-60 max-h-[78svh] overflow-y-auto border border-cyan/50 bg-[radial-gradient(70%_40%_at_0%_0%,rgb(95_227_255/0.12),transparent_70%),linear-gradient(to_bottom,rgb(17_27_51/0.97),rgb(5_7_13/0.97))] p-6 shadow-[0_0_80px_-20px_rgb(95_227_255/0.5)] backdrop-blur-md sm:p-8 lg:inset-x-auto lg:top-24 lg:right-6 lg:bottom-6 lg:max-h-none lg:w-[29rem]"
    >
      <header className="flex items-start justify-between gap-4">
        <p className="font-mono text-micro tracking-catalogue uppercase">
          <span className="text-cyan-pale">Fragment {String(numero).padStart(2, "0")}</span>
          <span className="text-os-3"> · {nature.nom}</span>
        </p>
        <button
          ref={fermer}
          type="button"
          onClick={onFermer}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 border border-trait px-2.5 py-1.5 font-mono text-micro tracking-catalogue text-os-2 uppercase transition-colors hover:border-cyan hover:text-os"
        >
          <X size={12} aria-hidden="true" /> Fermer
        </button>
      </header>
      <h2 id={`preuve-titre-${s.id}`} lang={s.langue} className="mt-4 font-serif text-[1.7rem]/[1.1]">
        {s.titre}
      </h2>
      <p lang={s.langue} className="mt-2 text-[0.82rem] text-os-3">{s.editeur}</p>
      <p className="mt-1 font-mono text-[0.62rem] tracking-catalogue text-os-3 uppercase">
        {dateLisible(s.date_publication)} · en {langue(s.langue)}
      </p>

      <section className="mt-6">
        <h3 className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Extraits de la source</h3>
        <ul className="mt-2 grid gap-2">
          {s.extraits.map((x, i) => (
            <li key={i} lang={s.langue} className="border-l border-laiton/60 pl-3 font-serif text-[1.02rem]/snug text-os italic">
              « {x} »
            </li>
          ))}
        </ul>
      </section>

      <dl className="mt-6 grid gap-4 text-[0.92rem]/relaxed">
        <div>
          <dt className="font-mono text-micro tracking-catalogue text-laiton-clair uppercase">Ce que la source établit</dt>
          <dd className="mt-1 text-os-2">{s.etablit}</dd>
        </div>
        <div>
          <dt className="font-mono text-micro tracking-catalogue text-vermillon uppercase">Ce qu’elle n’établit pas</dt>
          <dd className="mt-1 text-os-2">{s.n_etablit_pas}</dd>
        </div>
        {s.methode && (
          <div>
            <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Méthode</dt>
            <dd className="mt-1 text-os-2">{s.methode}</dd>
          </div>
        )}
        {s.portee && (
          <div>
            <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Portée</dt>
            <dd className="mt-1 text-os-2">{s.portee}</dd>
          </div>
        )}
      </dl>
      <p className="mt-4 text-[0.75rem] text-os-3 italic">Les deux notes ci-dessus sont rédigées par le musée ; seuls les extraits citent la source.</p>
      <a
        href={s.url}
        target="_blank"
        rel="noreferrer"
        className="mt-5 inline-flex items-center gap-1.5 font-mono text-micro tracking-catalogue text-cyan-pale uppercase hover:underline"
      >
        Document original <ExternalLink size={11} aria-hidden="true" />
      </a>
    </m.aside>
  );
}
