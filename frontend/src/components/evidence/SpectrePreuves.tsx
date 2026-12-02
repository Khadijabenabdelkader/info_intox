import { ExternalLink } from "lucide-react";
import type { EvidenceMap, Source, TypeSource } from "../../types";
import { TYPES } from "./visuel";

const ZONES: { cle: string; titre: string; sous: string; types: TypeSource[] }[] = [
  { cle: "principe", titre: "Explique le principe", sous: "Sources de contexte", types: ["context"] },
  { cle: "sujet", titre: "Touche le sujet", sous: "Preuves insuffisantes", types: ["insufficient"] },
  { cle: "resultat", titre: "Mesure le résultat", sous: "Preuves directes", types: ["support", "contradiction"] },
];

/** Fiche d'archive d'une source, reliée à l'affirmation par un fil. */
function Feuillet({ s, actif, onChoisir }: { s: Source; actif: boolean; onChoisir: () => void }) {
  const t = TYPES[s.type];
  const directe = s.type === "support" || s.type === "contradiction";
  return (
    <li className="relative pt-14">
      {/* Le fil : il n'atteint l'affirmation que pour une mesure directe. */}
      <span
        className={`absolute left-6 w-px border-l ${t.fil} ${directe ? "top-0 h-14" : "top-6 h-8 border-dashed"}`}
        aria-hidden="true"
      />
      {!directe && (
        <span className="absolute top-1 left-3 font-mono text-[0.6rem] tracking-catalogue text-os-3 uppercase" aria-hidden="true">
          ✕ n’atteint pas le résultat
        </span>
      )}
      <article
        className={`group relative border bg-onyx-2/80 p-5 transition-[border-color,translate,background-color] duration-500 ease-doux ${
          actif ? `${t.bordure} -translate-y-1 bg-onyx-3` : "border-trait hover:-translate-y-1 hover:border-os-3"
        }`}
      >
        <p className={`font-mono text-micro tracking-catalogue uppercase ${t.texte}`}>
          {t.nom} <span className="text-os-3">· {t.code}</span>
        </p>
        <h4 className="mt-3 font-serif text-[1.3rem]/[1.15] text-balance">{s.titre}</h4>
        <p className="mt-2 font-mono text-[0.68rem] tracking-widest text-os-3">{s.editeur}</p>
        <blockquote className="mt-4 border-l border-laiton/50 pl-3 font-serif text-[1.02rem]/snug text-os-2 italic">
          « {s.extraits[0]} »
        </blockquote>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onChoisir}
            aria-pressed={actif}
            className="cursor-pointer border-b border-os-3 pb-0.5 font-mono text-micro tracking-catalogue uppercase transition-colors hover:border-laiton hover:text-laiton-clair"
          >
            {actif ? "Dossier ouvert ↓" : "Ouvrir le dossier"}
          </button>
          <a
            href={s.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-mono text-micro tracking-catalogue text-os-3 uppercase transition-colors hover:text-os"
          >
            Document original <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </article>
    </li>
  );
}

interface Props {
  carte: EvidenceMap;
  choisie: string | null;
  onChoisir: (id: string) => void;
}

export default function SpectrePreuves({ carte, choisie, onChoisir }: Props) {
  const directes = carte.sources.filter((s) => s.type === "support" || s.type === "contradiction");
  return (
    <figure aria-label="Spectre de la preuve">
      {/* L'axe : de l'explication à la mesure */}
      <div className="hidden items-center gap-4 font-mono text-micro tracking-catalogue text-os-3 uppercase lg:flex">
        <span>Loin du résultat</span>
        <span className="h-px flex-1 bg-[linear-gradient(to_right,rgb(236_230_216/0.12),var(--color-laiton-clair))]" aria-hidden="true" />
        <span className="text-laiton-clair">Preuve du résultat</span>
      </div>

      {/* La cible : l'affirmation, que seuls les fils directs atteignent */}
      <div className="mt-6 border-y border-os py-3 text-center font-mono text-micro tracking-catalogue text-os-2 uppercase">
        Affirmation examinée · « {carte.affirmation.enonce} »
      </div>

      <div className="grid gap-x-6 lg:grid-cols-[1fr_1fr_1.15fr]">
        {ZONES.map((z) => {
          const sources = carte.sources.filter((s) => z.types.includes(s.type));
          const resultat = z.cle === "resultat";
          return (
            <section key={z.cle} className={`pt-2 ${resultat ? "lg:border-l lg:border-dashed lg:border-laiton/30 lg:pl-6" : ""}`} aria-label={z.titre}>
              <header className="mt-6 lg:mt-4">
                <p className={`font-serif text-[1.5rem]/none ${resultat ? "text-laiton-clair" : ""}`}>{z.titre}</p>
                <p className="mt-1 font-mono text-micro tracking-catalogue text-os-3 uppercase">
                  {z.sous} · {sources.length}
                </p>
              </header>
              {sources.length > 0 ? (
                <ol>
                  {sources.map((s) => (
                    <Feuillet key={s.id} s={s} actif={choisie === s.id} onChoisir={() => onChoisir(s.id)} />
                  ))}
                </ol>
              ) : resultat ? (
                /* Le vide central de la démonstration : aucune mesure directe. */
                <div className="relative mt-14 border border-dashed border-vermillon/50 bg-[repeating-linear-gradient(135deg,transparent_0_10px,rgb(228_81_47/0.04)_10px_20px)] p-6">
                  <p className="font-mono text-micro tracking-catalogue text-vermillon uppercase">Aucune mesure directe disponible</p>
                  <p className="mt-3 font-serif text-[1.35rem]/snug">
                    Aucune source du dossier ne mesure directement ce résultat.
                  </p>
                  {carte.affirmation.preuve_attendue.length > 0 && (
                    <>
                      <p className="mt-5 font-mono text-micro tracking-catalogue text-os-3 uppercase">Ce qu’il faudrait pour la prouver</p>
                      <ol className="mt-2 grid gap-2">
                        {carte.affirmation.preuve_attendue.map((p, i) => (
                          <li key={i} className="grid grid-cols-[1.5rem_1fr] text-[0.9rem]/relaxed text-os-2">
                            <span className="font-mono text-micro text-laiton">{i + 1}.</span>
                            {p}
                          </li>
                        ))}
                      </ol>
                      <p className="mt-4 text-[0.8rem] text-os-3 italic">Protocole rédigé par le musée — ce n’est pas une source.</p>
                    </>
                  )}
                </div>
              ) : (
                <p className="mt-14 border border-dashed border-trait p-5 text-[0.9rem] text-os-3 italic">Aucune source dans cette zone.</p>
              )}
            </section>
          );
        })}
      </div>
      {directes.length === 0 && (
        <figcaption className="mt-8 max-w-2xl text-[0.92rem]/relaxed text-os-2">
          Les fils en pointillés s’arrêtent avant l’affirmation : expliquer un principe ou mesurer un autre
          cas ne prouve pas <em>ce</em> résultat, à <em>cet</em> endroit, dans <em>ces</em> conditions.
        </figcaption>
      )}
    </figure>
  );
}
