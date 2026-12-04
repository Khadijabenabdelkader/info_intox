import { BookOpen, ExternalLink, Landmark, Link2 } from "lucide-react";
import type { AnalyzeResponse, SourceIdentifiee, StatutVerification } from "../../../types";

const STATUT_AFF: Record<StatutVerification, { nom: string; classe: string }> = {
  confirmee: { nom: "confirmée", classe: "text-laiton-clair" },
  partiellement_confirmee: { nom: "partiellement confirmée", classe: "text-cyan-pale" },
  contredite: { nom: "contredite", classe: "text-vermillon" },
  non_verifiable: { nom: "non vérifiable", classe: "text-os-3" },
  source_insuffisante: { nom: "source insuffisante", classe: "text-vermillon/80" },
};

const ETAT: Record<string, string> = {
  resolue: "publication identifiée",
  musee: "dossier archivé par le musée",
  introuvable: "DOI inexistant",
  invalide: "DOI invalide",
  inaccessible: "non consultée",
  non_identifiee: "publication non identifiée",
};

function Icone({ type }: { type: SourceIdentifiee["type"] }) {
  const props = { size: 13, className: "text-laiton-clair", "aria-hidden": true } as const;
  if (type === "adresse") return <Link2 {...props} />;
  if (type === "musee") return <Landmark {...props} />;
  return <BookOpen {...props} />;
}

/**
 * Les sources repérées dans le texte (DOI, adresse d'article, référence sans DOI) ou rattachées
 * par le musée, et ce que chacune a réellement permis de vérifier. Une source présente n'est
 * jamais présentée comme une confirmation du texte : seules les affirmations qu'elle établit le sont.
 * Tout vient du serveur (backend/app/services/sources.py).
 */
export default function SourcesIdentifiees({ r, onChoisir }: { r: AnalyzeResponse; onChoisir: (id: number) => void }) {
  const liste = r.sources ?? [];
  if (!liste.length) return null;
  const numero = new Map(r.affirmations.map((a, i) => [a.id, i + 1]));
  return (
    <section aria-labelledby="sources-titre" className="mb-12 border border-trait bg-onyx/60 p-6 sm:p-9">
      <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Sources</p>
      <h2 id="sources-titre" className="mt-2 font-serif text-3xl text-os">
        {liste.length} source{liste.length > 1 ? "s" : ""} identifiée{liste.length > 1 ? "s" : ""}
      </h2>
      <p className="mt-2 max-w-3xl text-[0.95rem] text-os-2">
        Une source n’établit que les affirmations qu’elle confirme réellement, passage à l’appui. Sa simple présence ne valide pas le reste du texte.
      </p>
      <ul className="mt-6 grid gap-5">
        {liste.map((s) => (
          <li key={s.id} className={`border p-5 ${s.pertinente ? "border-laiton/50" : "border-dashed border-os-3/50"}`}>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-micro tracking-catalogue uppercase">
              <Icone type={s.type} />
              <span className="text-laiton-clair">{s.type_libelle}</span>
              <span className={s.statut === "resolue" || s.statut === "musee" ? "text-os-2" : "text-vermillon"}>· {ETAT[s.statut] ?? s.statut}</span>
            </p>
            <p className="mt-3 font-serif text-[1.2rem]/snug text-os">{s.libelle}</p>
            {s.identifiant && s.type !== "musee" && (
              <p className="mt-1 font-mono text-[0.78rem] break-all text-os-3">
                {s.statut === "resolue" ? `doi:${s.identifiant}` : s.identifiant}
              </p>
            )}
            {s.message && <p className="mt-2 text-[0.88rem] text-os-3">{s.message}</p>}
            {s.url && (
              <a className="mt-2 inline-flex items-center gap-1.5 text-sm text-os-2 underline underline-offset-4 hover:text-os" href={s.url} target="_blank" rel="noreferrer noopener">
                Ouvrir la source <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}

            <p className={`mt-4 border-l-2 pl-3 text-[0.95rem] ${s.pertinente ? "border-laiton-clair text-os" : "border-os-3 text-os-2"}`}>{s.bilan}</p>

            {s.affirmations.length > 0 && (
              <ul className="mt-4 grid gap-3">
                {s.affirmations.map((x) => (
                  <li key={x.affirmation_id} className="text-[0.9rem]/snug">
                    <button type="button" onClick={() => onChoisir(x.affirmation_id)} className="cursor-pointer text-left hover:underline">
                      <span className="font-mono text-[0.7rem] text-os-3">A{numero.get(x.affirmation_id) ?? x.affirmation_id} · </span>
                      <span className="text-os">{x.enonce}</span>
                    </button>{" "}
                    <span className={`font-mono text-[0.68rem] uppercase ${STATUT_AFF[x.statut].classe}`}>{STATUT_AFF[x.statut].nom}</span>
                    {x.portee === "bibliographique" && <span className="font-mono text-[0.68rem] text-os-3"> · référence</span>}
                    {x.preuves.slice(0, 2).map((p) => (
                      <q key={p} className="mt-1 block border-l border-laiton/40 pl-3 font-serif text-os-2 italic">{p}</q>
                    ))}
                    {x.contradictions.map((c) => (
                      <span key={c} className="mt-1 block text-vermillon">{c}</span>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
