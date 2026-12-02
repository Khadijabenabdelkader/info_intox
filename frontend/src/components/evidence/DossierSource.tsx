import { ExternalLink } from "lucide-react";
import type { Source } from "../../types";
import { dateLisible, langue, TYPES } from "./visuel";

/** Le dossier d'une source : extraits mot pour mot, ce qu'elle établit, et ce qu'elle n'établit pas. */
export default function DossierSource({ s, consulteLe }: { s: Source; consulteLe: string }) {
  const t = TYPES[s.type];
  return (
    <article key={s.id} className="animate-apparaitre-vite border-t border-os pt-6" aria-labelledby={`src-${s.id}`}>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6">
        <header className="lg:col-span-4">
          <p className={`font-mono text-micro tracking-catalogue uppercase ${t.texte}`}>{t.nom}</p>
          <h3 id={`src-${s.id}`} className="mt-3 font-serif text-[1.9rem]/[1.1] text-balance">
            {s.titre}
          </h3>
          <dl className="mt-5 grid gap-1.5 font-mono text-[0.68rem] tracking-widest text-os-2">
            <dt className="sr-only">Auteurs ou éditeur</dt>
            <dd>{s.editeur}</dd>
            <dt className="sr-only">Date</dt>
            <dd className="text-os-3">{dateLisible(s.date_publication)}</dd>
            <dt className="sr-only">Consultation</dt>
            <dd className="text-os-3">Consultée et vérifiée le {new Date(consulteLe).toLocaleDateString("fr-FR")}</dd>
          </dl>
          <a
            href={s.url}
            target="_blank"
            rel="noreferrer"
            className="group mt-6 inline-flex items-center gap-2 border border-os px-4 py-2.5 font-mono text-[0.7rem] font-medium tracking-etiquette uppercase transition-colors duration-300 hover:bg-os hover:text-onyx"
          >
            Consulter le document original
            <ExternalLink size={13} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
          </a>
          <p className="mt-2 font-mono text-[0.62rem] break-all text-os-3">{s.url}</p>
        </header>

        <div className="lg:col-span-8">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
            Extraits cités mot pour mot · langue originale : {langue(s.langue)}
          </p>
          <ol className="mt-3 grid gap-4">
            {s.extraits.map((e, i) => (
              <li key={i} lang={s.langue} className="border-l-2 border-laiton pl-5 font-serif text-[1.35rem]/[1.35] text-os italic">
                « {e} »
              </li>
            ))}
          </ol>

          <div className="mt-10 grid gap-8 sm:grid-cols-2">
            <section>
              <p className="font-mono text-micro tracking-catalogue text-laiton-clair uppercase">Ce que la source établit</p>
              <p className="mt-2 text-[0.98rem]/relaxed text-os">{s.etablit}</p>
            </section>
            <section>
              <p className="font-mono text-micro tracking-catalogue text-vermillon uppercase">Ce qu’elle n’établit pas</p>
              <p className="mt-2 text-[0.98rem]/relaxed text-os">{s.n_etablit_pas}</p>
            </section>
          </div>
          <p className="mt-6 text-[0.8rem] text-os-3 italic">
            Ces deux notes sont rédigées par le musée ; seuls les extraits sont des citations de la source.
          </p>
        </div>
      </div>
    </article>
  );
}
