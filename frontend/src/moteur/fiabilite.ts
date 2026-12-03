/**
 * Fiabilité documentaire : la formule unique (jumelle de backend/app/services/fiabilite.py).
 *
 * Axe i ~ Beta(α_i, β_i), a priori Beta(1, 1) ; α_i = 1 + #pour, β_i = 1 + #contre.
 * Score = Σ poids_i · α_i/(α_i+β_i) / Σ poids_i. Mêmes opérations, même ordre qu'en Python.
 */
import type {
  Affirmation,
  Axe,
  Categorie,
  CleAxe,
  Fiabilite,
  Formulation,
  Incertitude,
  Incoherence,
  ModeAnalyse,
  Observation,
  Passage,
} from "../types/analysis.ts";
import methode from "./methode.json" with { type: "json" };
import { detecter, REGLES, TEXTES, ton, type Detections } from "./regles.ts";
import { chevauche, nombreDeMots } from "./texte.ts";

function absences(d: Detections, explication: string): Observation[] {
  return d.phrases
    .filter((p) => nombreDeMots(p.texte) >= REGLES.phrase_mots_min)
    .slice(0, REGLES.absence_max)
    .map((p) => ({ sens: "pour", passage: p, explication, origine: "regles" }));
}

export function observations(
  texte: string,
  affirmations: Affirmation[],
  formulations: Formulation[],
  incoherences: Incoherence[],
  mode: ModeAnalyse,
): Record<CleAxe, Observation[]> {
  const d = detecter(texte);
  const obs = Object.fromEntries(methode.axes.map((a) => [a.cle, [] as Observation[]])) as Record<CleAxe, Observation[]>;

  for (const aff of affirmations)
    for (const c of aff.evaluation.criteres)
      obs[c.cle].push({ sens: c.documente ? "pour" : "contre", passage: c.passage, explication: c.explication, origine: mode });

  const tonDetecte = ton(d);
  obs.ton = tonDetecte.map(([p, e]) => ({ sens: "contre", passage: p, explication: e, origine: "regles" }));
  if (mode === "ia") {
    const deja: Passage[] = [...tonDetecte.map(([p]) => p), ...d.pression];
    for (const f of formulations) {
      if (f.type === "sensationnalisme" && !chevauche(f.passage, deja)) {
        deja.push(f.passage);
        obs.ton.push({ sens: "contre", passage: f.passage, explication: f.explication || TEXTES.ton_ia, origine: "ia" });
      }
    }
  }
  if (!obs.ton.length) obs.ton = absences(d, TEXTES.ton_absence);

  obs.pression = d.pression.map((p): Observation => ({ sens: "contre", passage: p, explication: TEXTES.pression_mot, origine: "regles" }));
  if (!obs.pression.length) obs.pression = absences(d, TEXTES.pression_absence);

  for (const inc of incoherences)
    obs.coherence.push({ sens: "contre", passage: inc.passages[0] ?? null, explication: inc.description, origine: mode });
  if (mode === "ia" && affirmations.length && !incoherences.length)
    obs.coherence.push({ sens: "pour", passage: null, explication: TEXTES.coherence_ia_absence, origine: "ia" });
  return obs;
}

/** Arrondi au plus proche, demi vers le haut (identique à fiabilite.arrondi_pourcent). */
export const arrondiPourcent = (x: number) => Math.floor(x * 100 + 0.5);

export function categorie(score: number): Categorie {
  if (score >= methode.seuils.bien_documente) return "bien_documente";
  if (score <= methode.seuils.peu_documente) return "peu_documente";
  return "a_verifier";
}

/**
 * Fourchette du score (jumelle de fiabilite.incertitude) :
 * Var(score) = Σ (poids_i / Σ poids)² · αβ / ((α+β)² (α+β+1)), axes supposés indépendants.
 */
export function incertitude(axes: Axe[], score: number, poids: number): Incertitude {
  const conf = methode.incertitude;
  let variance = 0;
  for (const a of axes) {
    const n = a.alpha + a.beta;
    const w = poids ? a.poids / poids : 0;
    variance += w * w * ((a.alpha * a.beta) / (n * n * (n + 1)));
  }
  const ecart = Math.sqrt(variance);
  const bas = Math.max(0, score - conf.z * ecart);
  const haut = Math.min(1, score + conf.z * ecart);
  return {
    niveau: conf.niveau,
    ecart_type: ecart,
    bas,
    haut,
    bas_pourcentage: arrondiPourcent(bas),
    haut_pourcentage: arrondiPourcent(haut),
    explication: conf.explication,
  };
}

/** Combine des axes (éventuellement avec d'autres poids) en un score. */
export function combiner(axes: Axe[], mode: ModeAnalyse): Fiabilite {
  let total = 0;
  let poids = 0;
  for (const a of axes) {
    total += a.poids * a.moyenne;
    poids += a.poids;
  }
  const score = poids ? total / poids : 0;
  const cat = categorie(score);
  return {
    version: methode.version,
    mode,
    axes,
    score,
    pourcentage: arrondiPourcent(score),
    categorie: cat,
    categorie_libelle: methode.categories[cat],
    avertissement: methode.avertissement,
    incertitude: incertitude(axes, score, poids),
  };
}

export function evaluerFiabilite(
  texte: string,
  affirmations: Affirmation[],
  formulations: Formulation[],
  incoherences: Incoherence[],
  mode: ModeAnalyse,
): Fiabilite {
  const obs = observations(texte, affirmations, formulations, incoherences, mode);
  const a0 = methode.a_priori.alpha;
  const b0 = methode.a_priori.beta;
  const axes: Axe[] = methode.axes.map((def) => {
    const liste = obs[def.cle as CleAxe];
    const alpha = a0 + liste.filter((o) => o.sens === "pour").length;
    const beta = b0 + liste.filter((o) => o.sens === "contre").length;
    return {
      cle: def.cle as CleAxe,
      libelle: def.libelle,
      question: def.question,
      poids: def.poids,
      alpha,
      beta,
      moyenne: alpha / (alpha + beta),
      observations: liste,
      note: def.cle === "coherence" && mode === "regles" ? TEXTES.coherence_non_evaluee : null,
    };
  });
  return combiner(axes, mode);
}