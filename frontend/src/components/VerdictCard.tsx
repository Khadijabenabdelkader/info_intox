import Title from "./Title";
import { m, useReducedMotion } from "framer-motion";
import { Archive } from "lucide-react";
import { Link } from "react-router-dom";
import type { AnalyzeResponse, Categorie, Fiabilite } from "../types";

const COULEUR: Record<Categorie, string> = { bien_documente: "#e0bf73", a_verifier: "#e3ad63", peu_documente: "#e78484" };

/** Contribution d'un axe par rapport à l'a priori (50 %) : ce qui tire le score vers le haut ou le bas. */
const contributions = (f: Fiabilite) => f.axes.map((a) => ({ libelle: a.libelle, valeur: a.poids * (a.moyenne - 0.5) }));

/**
 * Fiabilité documentaire estimée d'un texte soumis par un visiteur.
 * Ce n'est pas une fiche du musée : l'enquête est conservée dans les Archives des enquêtes
 * (MongoDB), jamais ajoutée au catalogue des preuves.
 */
export default function VerdictCard({ rapport, fiabilite: f, onOuvrirArchive }: {
  rapport: AnalyzeResponse;
  fiabilite: Fiabilite;
  /** Appelé avant de suivre le lien vers l'archive (pour fermer le dialogue, par exemple). */
  onOuvrirArchive?: () => void;
}) {
  const reduced = useReducedMotion();
  const c = contributions(f);
  const positif = c.filter((x) => x.valeur > 0).sort((a, b) => b.valeur - a.valeur)[0];
  const negatif = c.filter((x) => x.valeur < 0).sort((a, b) => a.valeur - b.valeur)[0];
  const accent = COULEUR[f.categorie];
  const inconnus = f.axes.filter((a) => a.observations.length === 0).length;

  return (
    <section className="grid gap-7 border border-gold/60 bg-[#181510] p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-9">
      <div className="min-w-0">
        <p className="font-display text-xl italic">Fiabilité documentaire estimée</p>
        <Title as="h2" className="mt-2 font-display text-[clamp(3rem,9vw,6.5rem)] leading-[.9]" style={{ color: accent }}>
          {f.categorie_libelle}
        </Title>
        <p className="mt-5 max-w-md text-[#e7dac4]">
          {positif && <span>L’axe « {positif.libelle} » soutient le plus le score. </span>}
          {negatif && <span>L’axe « {negatif.libelle} » le réduit le plus.</span>}
          {!positif && !negatif && "Aucun axe ne s’écarte de sa valeur neutre de départ : le texte donne trop peu d’indices."}
        </p>
        {inconnus > 0 && (
          <p className="mt-2 max-w-md text-sm text-[#e7dac4]">
            {inconnus === 1 ? "Un axe reste inconnu" : `${inconnus} axes restent inconnus`} faute d’indice : {inconnus === 1 ? "il compte" : "ils comptent"} pour 50 %,
            une valeur neutre et non une mesure.
          </p>
        )}
        <p className="mt-2 max-w-md text-sm text-[#e7dac4] italic">{f.avertissement}</p>
        {rapport.analyse_id ? (
          <Link
            to={`/archives/${encodeURIComponent(rapport.analyse_id)}`}
            onClick={onOuvrirArchive}
            className="mt-5 inline-flex items-center gap-2 border border-gold px-4 py-2 hover:bg-gold/15"
          >
            <Archive size={17} aria-hidden="true" /> Enquête archivée · la consulter dans les Archives
          </Link>
        ) : (
          <p role="status" className="mt-5 inline-flex items-center gap-2 text-sm text-[#e78484]">
            <Archive size={17} aria-hidden="true" /> {rapport.archivage ?? "Cette enquête n’a pas été archivée."}
          </p>
        )}
      </div>
      <div className="grid w-36 place-items-center">
        <svg className="col-start-1 row-start-1 w-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" fill="none" stroke="#3e3425" strokeWidth="5" />
          <m.circle cx="60" cy="60" r="52" fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round"
            initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: f.score }} />
        </svg>
        <p className="col-start-1 row-start-1 text-center font-mono text-2xl">
          {f.pourcentage} %<span className="block text-[.65rem] text-[#e7dac4]">fiabilité documentaire</span>
        </p>
      </div>
    </section>
  );
}
