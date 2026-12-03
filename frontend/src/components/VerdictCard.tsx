import Title from "./Title";
import { useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { Archive } from "lucide-react";
import type { AnalyzeResponse, Categorie, Fiabilite } from "../types";

const COULEUR: Record<Categorie, string> = { bien_documente: "#e0bf73", a_verifier: "#e3ad63", peu_documente: "#e78484" };
const CLE_STOCKAGE = "timevault_exposed";

function inventaire(text: string) {
  let hash = 0;
  for (const char of text) hash = (Math.imul(31, hash) + char.charCodeAt(0)) | 0;
  return "INV-2046-" + (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

/** Contribution d'un axe par rapport à l'a priori (50 %) : ce qui tire le score vers le haut ou le bas. */
const contributions = (f: Fiabilite) => f.axes.map((a) => ({ libelle: a.libelle, valeur: a.poids * (a.moyenne - 0.5) }));

export default function VerdictCard({ rapport }: { rapport: AnalyzeResponse & { fiabilite: Fiabilite } }) {
  const [notice, setNotice] = useState("");
  const reduced = useReducedMotion();
  const f = rapport.fiabilite;
  const c = contributions(f);
  const positif = c.filter((x) => x.valeur > 0).sort((a, b) => b.valeur - a.valeur)[0];
  const negatif = c.filter((x) => x.valeur < 0).sort((a, b) => a.valeur - b.valeur)[0];
  const accent = COULEUR[f.categorie];
  const id = inventaire(rapport.texte);

  function exposer() {
    try {
      const brut = localStorage.getItem(CLE_STOCKAGE);
      let stocke: unknown;
      try {
        stocke = brut ? JSON.parse(brut) : [];
      } catch {
        stocke = [];
      }
      const entrees: unknown[] = Array.isArray(stocke) ? stocke : [];
      if (!entrees.some((e) => typeof e === "object" && e !== null && "id" in e && e.id === id)) {
        localStorage.setItem(
          CLE_STOCKAGE,
          JSON.stringify([...entrees, { id, enregistre_le: new Date().toISOString(), rapport }]),
        );
      }
      setNotice("Fiche enregistrée dans ce navigateur.");
    } catch {
      setNotice("Le navigateur n’a pas pu enregistrer la fiche.");
    }
  }

  return (
    <section className="grid gap-7 border border-gold/60 bg-[#181510] p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-9">
      <div className="min-w-0">
        <p className="font-mono text-xs tracking-widest text-[#dbc48e]">{id}</p>
        <p className="mt-3 font-display text-xl italic">FIABILITÉ DOCUMENTAIRE ESTIMÉE</p>
        <Title as="h2" className="mt-2 font-display text-[clamp(3rem,9vw,6.5rem)] leading-[.9]" style={{ color: accent }}>
          {f.categorie_libelle}
        </Title>
        <p className="mt-5 max-w-md text-[#e7dac4]">
          {positif && <span>L’axe « {positif.libelle} » soutient le plus le score. </span>}
          {negatif && <span>L’axe « {negatif.libelle} » le réduit le plus.</span>}
          {!positif && !negatif && "Aucun axe ne s’écarte de l’a priori : le texte donne trop peu d’indices."}
        </p>
        <p className="mt-2 max-w-md text-sm text-[#e7dac4] italic">{f.avertissement}</p>
        <button type="button" onClick={exposer} className="mt-5 inline-flex items-center gap-2 border border-gold px-4 py-2 hover:bg-gold/15">
          <Archive size={17} aria-hidden="true" /> Exposer au musée
        </button>
        <p role="status" className="mt-2 min-h-5 text-sm text-[#e6ca88]">{notice}</p>
      </div>
      <div className="grid w-36 place-items-center">
        <svg className="col-start-1 row-start-1 w-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" fill="none" stroke="#3e3425" strokeWidth="5" />
          <m.circle cx="60" cy="60" r="52" fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round"
            initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: f.score }} />
        </svg>
        <p className="col-start-1 row-start-1 text-center font-mono text-2xl">
          {f.pourcentage} %<span className="block text-[.65rem] text-[#e7dac4]">fiabilité estimée</span>
        </p>
      </div>
    </section>
  );
}
