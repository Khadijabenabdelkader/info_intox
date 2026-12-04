/**
 * Fiabilité documentaire : la formule unique (jumelle de backend/app/services/fiabilite.py, moteur 4).
 *
 * Le SERVEUR fait foi. Cette copie ne sert qu'à l'aperçu local, quand le serveur ne répond pas :
 * aucune source n'est alors consultée, l'analyse est « dégradée » et ne peut pas être « bien documentée ».
 *
 * Axe i ~ Beta(α_i, β_i), a priori Beta(1, 1) ; α_i = 1 + Σ poids « pour », β_i = 1 + Σ poids « contre ».
 * Score brut = Σ poids_i · α_i/(α_i+β_i) / Σ poids_i, borné à [0, 1] ; score = min(brut, plafond).
 * Mêmes règles qu'en Python : aucune observation tirée d'une absence (ne pas crier n'est pas une
 * preuve), méthode et portée sans objet pour certains types, une opinion n'entre dans aucun axe,
 * un même passage ne documente un critère qu'une fois, catégorie lue sur le pourcentage affiché,
 * fourchette calculée sur le score brut puis bornée par le plafond. Aucun minimum garanti.
 * La parité est vérifiée par backend/tests/test_parite.py.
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
import { detecter, TEXTES, ton } from "./regles.ts";
import { chevauche } from "./texte.ts";

const VERIF = methode.verification;
const SANS_METHODE_PORTEE = new Set<string>(VERIF.types_sans_methode_portee);
const NON_FACTUELS = new Set<string>(VERIF.types_non_factuels);

export function observations(
  texte: string,
  affirmations: Affirmation[],
  formulations: Formulation[],
  incoherences: Incoherence[],
  mode: ModeAnalyse,
): Record<CleAxe, Observation[]> {
  const d = detecter(texte);
  const obs = Object.fromEntries(methode.axes.map((a) => [a.cle, [] as Observation[]])) as Record<CleAxe, Observation[]>;

  const vus: Record<string, Set<string>> = { source: new Set(), methode: new Set(), portee: new Set() };
  for (const aff of affirmations) {
    const type = aff.type ?? "fait";
    if (NON_FACTUELS.has(type)) continue; // une opinion ne se documente pas : ni pour ni contre
    for (const c of aff.evaluation.criteres) {
      if (c.neutre) continue;
      if ((c.cle === "methode" || c.cle === "portee") && SANS_METHODE_PORTEE.has(type)) continue;
      // Un même passage ne documente un critère qu'une fois.
      if (c.documente && c.passage) {
        const cle = `${c.passage.debut}:${c.passage.fin}`;
        if (vus[c.cle].has(cle)) continue;
        vus[c.cle].add(cle);
      }
      obs[c.cle].push({ sens: c.documente ? "pour" : "contre", passage: c.passage, explication: c.explication, origine: mode, poids: 1 });
    }
  }

  const tonDetecte = ton(d);
  obs.ton = tonDetecte.map(([p, e]): Observation => ({ sens: "contre", passage: p, explication: e, origine: "regles", poids: 1 }));
  if (mode === "ia") {
    const deja: Passage[] = [...tonDetecte.map(([p]) => p), ...d.pression];
    for (const f of formulations) {
      if (f.type === "sensationnalisme" && !chevauche(f.passage, deja)) {
        deja.push(f.passage);
        obs.ton.push({ sens: "contre", passage: f.passage, explication: f.explication || TEXTES.ton_ia, origine: "ia", poids: 1 });
      }
    }
  }
  obs.pression = d.pression.map((p): Observation => ({ sens: "contre", passage: p, explication: TEXTES.pression_mot, origine: "regles", poids: 1 }));
  for (const inc of incoherences)
    obs.coherence.push({ sens: "contre", passage: inc.passages[0] ?? null, explication: inc.description, origine: mode, poids: 1 });
  return obs;
}

/** Arrondi au plus proche, demi vers le haut (identique à fiabilite.arrondi_pourcent). */
export const arrondiPourcent = (x: number) => Math.floor(x * 100 + 0.5);

const borne = (x: number) => Math.min(1, Math.max(0, x));

/** Catégorie du pourcentage affiché (jumelle de fiabilite.categorie_pourcent). */
export function categoriePourcent(pourcentage: number): Categorie {
  if (pourcentage >= arrondiPourcent(methode.seuils.bien_documente)) return "bien_documente";
  if (pourcentage <= arrondiPourcent(methode.seuils.peu_documente)) return "peu_documente";
  return "a_verifier";
}

export const categorie = (score: number): Categorie => categoriePourcent(arrondiPourcent(score));

function scoreBrut(axes: Axe[]): [number, number] {
  let total = 0;
  let poids = 0;
  for (const a of axes) {
    total += a.poids * a.moyenne;
    poids += a.poids;
  }
  return [poids ? borne(total / poids) : 0, poids];
}

/**
 * Fourchette à 90 % (jumelle de fiabilite.incertitude) : variances des lois Beta combinées avec les
 * poids du score, autour du score brut, puis bornée par le plafond appliqué.
 */
export function incertitude(axes: Axe[], brut: number, plafond: number | null = null): Incertitude {
  const conf = methode.incertitude;
  const [, poids] = scoreBrut(axes);
  let variance = 0;
  for (const a of axes) {
    const n = a.alpha + a.beta;
    const w = poids ? a.poids / poids : 0;
    variance += w * w * ((a.alpha * a.beta) / (n * n * (n + 1)));
  }
  const ecart = Math.sqrt(variance);
  let bas = borne(brut - conf.z * ecart);
  let haut = borne(brut + conf.z * ecart);
  if (plafond !== null) {
    bas = Math.min(bas, plafond);
    haut = Math.min(haut, plafond);
  }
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

/** Combine des axes en un score, plafonné si besoin (jumelle de fiabilite.combiner). */
export function combiner(axes: Axe[], mode: ModeAnalyse, plafond: number | null = null, raisons: string[] = []): Fiabilite {
  const [brut] = scoreBrut(axes);
  let score = brut;
  let applique: number | null = plafond;
  if (plafond !== null && score > plafond) score = plafond;
  else applique = null; // le score était déjà sous le plafond : rien n'a été coupé
  const pourcentage = arrondiPourcent(score);
  const cat = categoriePourcent(pourcentage);
  return {
    version: methode.version,
    mode,
    axes,
    score,
    pourcentage,
    categorie: cat,
    categorie_libelle: methode.categories[cat],
    avertissement: methode.avertissement,
    plafond: applique,
    raisons,
    decomposition: null,
    incertitude: axes.length ? incertitude(axes, brut, applique) : undefined,
  };
}

/**
 * Aperçu local (navigateur) : seuls les six axes documentaires, aucune source consultée. Les deux
 * plafonds du serveur qui s'appliquent alors valent tous deux 64 % : aucune affirmation confirmée
 * par une source, analyse dégradée (mode de secours).
 */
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
  const somme = (l: Observation[], sens: Observation["sens"]) =>
    l.filter((o) => o.sens === sens).reduce((s, o) => s + (o.poids ?? 1), 0);
  const axes: Axe[] = methode.axes.map((def) => {
    const liste = obs[def.cle as CleAxe];
    const alpha = a0 + somme(liste, "pour");
    const beta = b0 + somme(liste, "contre");
    let note: string | null = null;
    if (def.cle === "coherence" && mode === "regles") note = TEXTES.coherence_non_evaluee;
    else if (!liste.length) note = TEXTES.axe_sans_indice;
    return {
      cle: def.cle as CleAxe,
      libelle: def.libelle,
      question: def.question,
      poids: def.poids,
      alpha,
      beta,
      moyenne: alpha / (alpha + beta),
      observations: liste,
      note,
    };
  });
  const plafond = Math.min(VERIF.plafond_non_verifie, VERIF.plafond_degradee);
  const [brut] = scoreBrut(axes);
  const raisons = ["Analyse locale du navigateur : aucune source n’a été consultée, le score ne reflète que la documentation et la forme du texte."];
  if (brut > plafond)
    raisons.unshift(
      `Score plafonné à ${arrondiPourcent(plafond)} % : aucune affirmation scientifique n’a été confirmée par une source, et l’analyse est en mode de secours.`,
    );
  return combiner(axes, mode, plafond, raisons);
}
