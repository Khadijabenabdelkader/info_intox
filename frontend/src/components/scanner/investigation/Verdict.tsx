import { m } from "framer-motion";
import { Brain, RotateCcw, Waypoints } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { Affirmation, AnalyzeResponse, Source } from "../../../types";
import { revele } from "../../../styles";
import { TYPES } from "../../evidence/visuel";
import SceauStatut from "../../verite/SceauStatut";
import Chapitre from "./Chapitre";
import type { DossierDe } from "./dossiers";
import { ETATS, etatPiece, memoireDe, numeroAff, statutGlobal, TEINTE, verdictDe, type Element } from "./derive";

/** Sources principales : les mesures directes d'abord, puis le reste du dossier. */
const principales = (sources: Source[]) => [...sources].sort((x, y) => Number(y.directe) - Number(x.directe)).slice(0, 3);

function Liste({ titre, teinte, vide, items }: { titre: string; teinte: string; vide: string; items: (Element | string)[] }) {
  return (
    <div>
      <dt className={`font-mono text-micro tracking-catalogue uppercase ${teinte}`}>
        {titre} · {items.length}
      </dt>
      <dd className="mt-2">
        {items.length === 0 ? (
          <p className="text-[0.88rem] text-os-3 italic">{vide}</p>
        ) : (
          <ul className="grid gap-2">
            {items.map((it, i) => (
              <li key={i} className="text-[0.9rem]/relaxed text-os-2">
                {typeof it === "string" ? (
                  it
                ) : (
                  <>
                    <span className="text-os">{it.texte}</span>
                    <span className="block text-[0.75rem] text-os-3">{it.origine}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </dd>
    </div>
  );
}

/** La fiche mémoire d'une affirmation : tout ce que l'enquête en a retenu. */
function FicheMemoire({ a, r, dossierDe }: { a: Affirmation; r: AnalyzeResponse; dossierDe: DossierDe }) {
  const etat = etatPiece(a, r);
  const e = ETATS[etat.statut];
  const dossier = dossierDe(a.id);
  const carte = dossier?.carte ?? null;
  const mem = memoireDe(a, r, carte);

  return (
    <m.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-8%" }}
      transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
      className={`relative border-l-2 bg-[linear-gradient(90deg,rgb(17_27_51/0.6),transparent)] p-6 sm:p-8 ${e.bordure}`}
      aria-labelledby={`memoire-${a.id}`}
    >
      <header className="grid gap-6 lg:grid-cols-12 lg:gap-x-8">
        <div className="lg:col-span-8">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Affirmation A{numeroAff(a)}</p>
          <p id={`memoire-${a.id}`} className="mt-2 font-serif text-[clamp(1.5rem,2.6vw,2.2rem)]/[1.15] text-balance">
            « {a.enonce} »
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-4 lg:col-span-4">
          <div>
            <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Statut</dt>
            <dd className="mt-2 flex items-center gap-2">
              <SceauStatut statut={etat.statut} taille={30} />
              <span className={`font-serif text-[1.1rem]/tight italic ${e.texte}`}>{e.nom}</span>
            </dd>
          </div>
          <div>
            <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Niveau de preuve</dt>
            <dd className="mt-2 font-serif text-[1.6rem]/none tabular-nums">
              {a.evaluation.score}
              <span className="text-os-3">/{a.evaluation.total}</span>
              <span className="block font-mono text-[0.6rem] tracking-catalogue text-os-3 uppercase">dans le texte</span>
              {carte && (
                <span className="mt-1 block font-mono text-[0.6rem] tracking-catalogue text-os-3 uppercase">
                  {carte.evaluation.score}/{carte.evaluation.total} d’après les sources
                </span>
              )}
            </dd>
          </div>
        </dl>
      </header>

      <dl className="mt-8 grid gap-8 border-t border-trait pt-6 md:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="font-mono text-micro tracking-catalogue text-laiton uppercase">Sources principales</dt>
          <dd className="mt-2">
            {!dossier ? (
              <p className="text-[0.88rem] text-os-3 italic">Aucune source extérieure consultée.</p>
            ) : !carte ? (
              <p className="text-[0.88rem] text-os-3 italic">{dossier.etat === "charge" ? "Chargement du dossier…" : "Dossier indisponible."}</p>
            ) : carte.sources.length === 0 ? (
              <p className="text-[0.88rem] text-os-3 italic">Le dossier ne contient encore aucune source.</p>
            ) : (
              <ul className="grid gap-2">
                {principales(carte.sources).map((s) => (
                  <li key={s.id} className="text-[0.9rem]/snug">
                    <span className={`block font-mono text-[0.6rem] tracking-catalogue uppercase ${TYPES[s.type].texte}`}>{TYPES[s.type].nom}</span>
                    <span className="text-os">{s.titre}</span>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <Liste titre="Ce qui la soutient" teinte="text-laiton-clair" vide="Aucun élément ne la documente." items={mem.soutiens} />
        <Liste
          titre="Ce qui la contredit"
          teinte="text-vermillon"
          vide="Aucun élément contraire relevé — ce qui ne prouve pas qu’elle est vraie."
          items={mem.contradictions}
        />
        <Liste titre="Limites" teinte="text-os-2" vide="Aucune limite particulière relevée." items={mem.limites} />
        <div className="md:col-span-2">
          <Liste titre="Ce qu’il reste à vérifier" teinte="text-cyan-pale" vide="Rien de plus n’a été identifié." items={mem.reste} />
        </div>
      </dl>
    </m.article>
  );
}

/**
 * Mémoire de l'enquête : la synthèse finale. Le constat général, puis une fiche par
 * affirmation ; tout est recomposé à partir des données réelles de l'analyse.
 */
export default function Verdict({ r, dossierDe, onNouvelle }: { r: AnalyzeResponse; dossierDe: DossierDe; onNouvelle: () => void }) {
  const v = verdictDe(r);
  const statut = statutGlobal(r);
  const [nonAffirme, setNonAffirme] = useState(false);
  const lien = r.preuves?.[0];

  return (
    <Chapitre
      id="dossier-verdict"
      numero="07"
      code="Mémoire de l’enquête"
      titre={
        <>
          Ce que l’enquête <em className="text-laiton-clair">retient</em>
        </>
      }
    >
      <div className={revele} data-reveal>
        <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Documentation dans le texte</p>
        <p className={`mt-3 font-serif text-[clamp(2.8rem,8vw,7.5rem)]/[0.92] tracking-[-0.035em] italic ${statut ? TEINTE[statut].texte : "text-os-2"}`}>
          {v.titre}.
        </p>
        <p className="mt-6 max-w-2xl font-serif text-[1.4rem]/[1.35] text-os">{v.constat}</p>
      </div>

      {r.affirmations.length > 0 && (
        <div className="mt-14 grid gap-6">
          {r.affirmations.map((a) => (
            <FicheMemoire key={a.id} a={a} r={r} dossierDe={dossierDe} />
          ))}
        </div>
      )}

      {/* Ce que l'analyse permet, ou non, d'affirmer */}
      <div className="mt-16 grid gap-12 lg:grid-cols-2 lg:gap-x-12">
        <section className={revele} data-reveal aria-labelledby="verdict-oui">
          <h3 id="verdict-oui" className="border-b border-os pb-3 font-mono text-etiquette tracking-etiquette text-laiton-clair uppercase">
            Ce que l’analyse permet d’affirmer
          </h3>
          <ol className="mt-2">
            {v.affirmer.map((p, i) => (
              <li key={i} className="grid grid-cols-[2.25rem_1fr] border-b border-trait py-4">
                <span className="pt-1 font-mono text-micro text-os-3 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-[1rem]/relaxed text-os">{p}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className={revele} data-reveal style={{ transitionDelay: "150ms" }} aria-labelledby="verdict-non">
          <h3 id="verdict-non" className="border-b border-os pb-3 font-mono text-etiquette tracking-etiquette text-vermillon uppercase">
            Ce qu’elle ne permet pas d’affirmer
          </h3>
          <ol className="mt-2">
            {(nonAffirme ? v.nePasAffirmer : v.nePasAffirmer.slice(0, 3)).map((p, i) => (
              <li key={i} className="grid grid-cols-[2.25rem_1fr] border-b border-trait py-4">
                <span className="pt-1 font-mono text-micro text-os-3" aria-hidden="true">
                  ✕
                </span>
                <span className="text-[1rem]/relaxed text-os-2">{p}</span>
              </li>
            ))}
          </ol>
          {v.nePasAffirmer.length > 3 && (
            <button
              type="button"
              onClick={() => setNonAffirme((x) => !x)}
              className="mt-3 cursor-pointer font-mono text-micro tracking-catalogue text-os-3 uppercase hover:text-os"
            >
              {nonAffirme ? "Réduire" : `Voir les ${v.nePasAffirmer.length - 3} autres`}
            </button>
          )}
        </section>
      </div>

      {/* Les deux suites de l'enquête */}
      <footer className="mt-20 grid gap-6 border-t border-trait pt-8 lg:grid-cols-12 lg:items-end lg:gap-x-6">
        <p className="max-w-xl font-mono text-[0.66rem] tracking-widest text-os-3 uppercase lg:col-span-5">{r.avertissement}</p>
        <div className="flex flex-col gap-3 sm:flex-row lg:col-span-7 lg:justify-end">
          {lien ? (
            <Link
              to={`/preuves/${encodeURIComponent(lien.affirmation_reference_id)}`}
              viewTransition
              className="group inline-flex items-center justify-center gap-3 border border-cyan/60 px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette text-cyan-pale uppercase transition-[background-color,box-shadow] duration-500 hover:bg-cyan/10 hover:shadow-[0_0_30px_rgb(95_227_255/0.25)]"
            >
              <Waypoints size={14} aria-hidden="true" /> Explorer les preuves
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => document.getElementById("dossier-preuves")?.scrollIntoView({ behavior: "smooth" })}
              className="group inline-flex cursor-pointer items-center justify-center gap-3 border border-cyan/60 px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette text-cyan-pale uppercase transition-[background-color,box-shadow] duration-500 hover:bg-cyan/10 hover:shadow-[0_0_30px_rgb(95_227_255/0.25)]"
            >
              <Waypoints size={14} aria-hidden="true" /> Explorer les preuves
            </button>
          )}
          {lien && (
            <Link
              to={`/defi?fiche=${encodeURIComponent(lien.reference_id)}&affirmation=${encodeURIComponent(lien.affirmation_reference_id)}`}
              viewTransition
              className="inline-flex items-center justify-center gap-3 border border-laiton/70 px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette text-laiton-clair uppercase transition-colors duration-300 hover:bg-laiton/10"
            >
              <Brain size={14} aria-hidden="true" /> Relever le défi
            </Link>
          )}
          <button
            type="button"
            onClick={onNouvelle}
            className="inline-flex cursor-pointer items-center justify-center gap-3 border border-os px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette uppercase transition-colors duration-300 hover:bg-os hover:text-onyx"
          >
            <RotateCcw size={14} aria-hidden="true" />
            Examiner une autre affirmation
          </button>
        </div>
      </footer>
    </Chapitre>
  );
}
