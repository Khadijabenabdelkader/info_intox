import { m } from "framer-motion";
import { ArrowLeft, Check, RotateCcw, Scale, Sparkles, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { VarianteDefi } from "../../types/defi";
import { conclusionDe, evaluer, NIVEAUX, ZONES, type Investigation, type Placements } from "./architecte";

interface Props {
  inv: Investigation;
  placements: Placements;
  /** Lien vers l'épreuve bonus THE EVIDENCE TRIAL, si la fiche permet de la construire. */
  bonus: string | null;
  onRejouer: () => void;
  /** Variante narrative jouée (null : défi classique). */
  variante: VarianteDefi | null;
  /** Demander une autre variante générée (absent si le générateur n'est pas utilisé). */
  onAutreVariante?: () => void;
}

/** PHASE 6 — VOTRE RAPPORT D'ENQUÊTE. Le score mesure le classement, pas la vérité. */
export default function Rapport({ inv, placements, bonus, onRejouer, variante, onAutreVariante }: Props) {
  const ev = evaluer(inv, placements);
  const conclusion = conclusionDe(inv);
  const rang = NIVEAUX.findIndex((n) => n.nom === ev.niveau.nom);

  return (
    <section className="pointer-events-auto relative w-full max-w-3xl" aria-labelledby="rapport-titre">
      <m.article
        initial={{ opacity: 0, rotateX: 20, y: 40 }}
        animate={{ opacity: 1, rotateX: 0, y: 0 }}
        transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative overflow-hidden border border-laiton/60 bg-[radial-gradient(80%_60%_at_100%_0%,rgb(95_227_255/0.14),transparent_60%),linear-gradient(160deg,rgb(17_27_51/0.97),rgb(5_7_13/0.97))] p-7 shadow-[0_0_100px_-20px_rgb(214_173_95/0.45)] sm:p-10"
      >
        <span className="pointer-events-none absolute -inset-1/2 animate-reflet bg-[linear-gradient(115deg,transparent_40%,rgb(241_208_140/0.08)_50%,transparent_60%)]" aria-hidden="true" />
        <header className="relative">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">TIME VAULT 2046 · L’Architecte de la vérité</p>
          <h1 id="rapport-titre" className="mt-3 font-serif text-[clamp(2rem,5vw,3rem)]/[1]">
            Votre rapport <em className="text-laiton-clair">d’enquête</em>
          </h1>
        </header>

        {/* Niveau d'investigateur */}
        <div className="relative mt-8 grid items-center gap-6 border-y border-trait py-6 sm:grid-cols-[auto_1fr]">
          <m.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.5, type: "spring", stiffness: 200, damping: 14 }}
            className="mx-auto grid size-32 place-items-center rounded-full border-2 border-laiton-clair text-center shadow-[0_0_50px_rgb(241_208_140/0.3)]"
          >
            <span>
              <span className="block font-serif text-[2.6rem]/none tabular-nums">
                {ev.justes}
                <span className="text-os-3">/{ev.total}</span>
              </span>
              <span className="mt-1 block font-mono text-[0.55rem] tracking-catalogue text-os-3 uppercase">bien classées</span>
            </span>
          </m.div>
          <div>
            <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Niveau d’investigateur</p>
            <p className="mt-1 font-mono text-[1.15rem] tracking-[0.2em] text-laiton-clair">{ev.niveau.nom}</p>
            <p className="mt-2 text-[0.92rem]/relaxed text-os-2">{ev.niveau.phrase}</p>
            <ol className="mt-3 flex gap-1.5" aria-label="Échelle des niveaux">
              {[...NIVEAUX].reverse().map((n, i) => (
                <li
                  key={n.nom}
                  title={n.nom}
                  className={`h-1.5 flex-1 ${NIVEAUX.length - 1 - i >= rang ? "bg-laiton-clair" : "bg-os/12"}`}
                />
              ))}
            </ol>
          </div>
        </div>

        {variante && (
          <div className="relative mt-6 border-l-2 border-cyan/50 pl-4">
            <p className="font-mono text-micro tracking-catalogue text-cyan-pale uppercase">
              {variante.scenario_libelle} · {variante.difficulte_libelle}
            </p>
            <p className="mt-2 text-[0.95rem]/relaxed text-os-2 italic">{variante.message_final}</p>
          </div>
        )}

        <dl className="relative mt-2 grid">
          {(
            [
              ["Invention", inv.fiche.titre],
              ["Enquête", variante ? `${variante.titre} — scénario rédigé par l’IA (${variante.modele}), vérifié par le laboratoire` : "Défi classique, construit à partir de la fiche"],
              ["Affirmation examinée", `« ${inv.affirmation.texte} »`],
              ["Score de classification", `${ev.justes} / ${ev.total} — ${ev.justes} preuve${ev.justes > 1 ? "s" : ""} bien classée${ev.justes > 1 ? "s" : ""}, ${ev.erreurs} erreur${ev.erreurs > 1 ? "s" : ""}`],
              ["Conclusion du dossier", `${conclusion.titre}. ${conclusion.texte}`],
            ] as const
          ).map(([cle, valeur]) => (
            <div key={cle} className="grid gap-1 border-b border-trait py-4 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">{cle}</dt>
              <dd className="text-[0.95rem]/relaxed text-os">{valeur}</dd>
            </div>
          ))}
        </dl>

        <section className="relative mt-6" aria-labelledby="rapport-lecons">
          <h2 id="rapport-lecons" className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
            Explications
          </h2>
          <ul className="mt-3 grid gap-3">
            {ev.lignes.map((l) => (
              <li key={l.source.id} className="grid grid-cols-[1.25rem_1fr] gap-2 text-[0.9rem]/relaxed">
                {l.juste ? <Check size={16} className="mt-0.5 text-laiton-clair" aria-label="bien classée" /> : <X size={16} className="mt-0.5 text-cyan-pale" aria-label="à revoir" />}
                <span className="text-os-2">
                  <span lang={l.source.langue} className="text-os">{l.source.titre}</span> → zone {ZONES[l.attendue].code}. {l.regle}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <p className="relative mt-6 flex items-start gap-2 border-t border-trait pt-4 text-[0.8rem]/relaxed text-os-3">
          <Scale size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          Ce score mesure la qualité de votre classement des preuves, pas la vérité de l’affirmation.
        </p>
      </m.article>

      <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={onRejouer}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-3 border border-cyan/60 px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette text-cyan-pale uppercase transition-colors hover:bg-cyan/10 sm:w-auto"
        >
          <RotateCcw size={14} aria-hidden="true" /> Rejouer l’enquête
        </button>
        {onAutreVariante && (
          <button
            type="button"
            onClick={onAutreVariante}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-3 border border-laiton/70 px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette text-laiton-clair uppercase transition-colors hover:bg-laiton/10 sm:w-auto"
          >
            <Sparkles size={14} aria-hidden="true" /> Nouvelle enquête
          </button>
        )}
        <Link
          to="/defi"
          className="inline-flex w-full items-center justify-center gap-3 border border-os px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette uppercase transition-colors hover:bg-os hover:text-onyx sm:w-auto"
        >
          <ArrowLeft size={14} aria-hidden="true" /> Retour au catalogue des défis
        </Link>
      </div>
      {bonus && (
        <p className="mt-6 text-center text-[0.85rem] text-os-3">
          Épreuve bonus :{" "}
          <Link to={bonus} className="text-laiton-clair underline-offset-4 hover:underline">
            L’Épreuve des preuves — quelle pièce vérifierait vraiment cette affirmation ?
          </Link>
        </p>
      )}
    </section>
  );
}
