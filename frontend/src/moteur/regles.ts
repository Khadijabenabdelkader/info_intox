/**
 * Analyse par règles locales : jumelle de backend/app/services/regles.py.
 * Mêmes listes (methode.json), même ordre de parcours, mêmes extraits.
 */
import type { Passage } from "../types/analysis.ts";
import methode from "./methode.json" with { type: "json" };
import {
  ANNEE,
  clause,
  ESPACES,
  estAnnee,
  estLettre,
  estMajuscule,
  generalisation,
  minuscules,
  NOMBRE,
  nombreDeMots,
  occurrences,
  passage,
  phrases,
  premiere,
  sansChevauchement,
  TERMINAUX,
  tries,
  trouverTous,
  UNIVERSEL,
} from "./texte.ts";

export const REGLES = methode.regles;
export const TEXTES: Record<string, string> = methode.textes;

/** Remplit « {cle} » sans interpréter les motifs spéciaux de String.replace. */
export function remplir(modele: string, valeurs: Record<string, string | number>): string {
  let s = modele;
  for (const [cle, v] of Object.entries(valeurs)) s = s.replaceAll(`{${cle}}`, () => String(v));
  return s;
}

/** Forme d'une réponse de Groq (AnalyseLlm) : le reste du pipeline la traite à l'identique. */
export interface IndiceBrut {
  present: boolean;
  extrait: string | null;
  explication: string;
  remarque: string;
}
export interface AnalyseBrute {
  resume: string;
  affirmations: { enonce: string; extrait: string; source: IndiceBrut; methode: IndiceBrut; portee: IndiceBrut }[];
  entites: { dates: string[]; nombres: string[]; lieux: string[]; noms_propres: string[] };
  formulations: { extrait: string; type: "sensationnalisme" | "generalisation"; explication: string }[];
  incoherences: { description: string; extraits: string[] }[];
  a_verifier: { element: string; raison: string }[];
}

const indice = (i: Partial<IndiceBrut> = {}): IndiceBrut => ({
  present: false,
  extrait: null,
  explication: "",
  remarque: "",
  ...i,
});

// --------------------------------------------------------------------------- détections de forme

export interface Detections {
  tonMots: Passage[];
  tonPonctuation: Passage[];
  tonMajuscules: Passage[];
  pression: Passage[];
  generalisations: [Passage, string][];
  phrases: Passage[];
}

export function ton(d: Detections): [Passage, string][] {
  return [
    ...d.tonMots.map((p): [Passage, string] => [p, TEXTES.ton_mot]),
    ...d.tonPonctuation.map((p): [Passage, string] => [p, TEXTES.ton_ponctuation]),
    ...d.tonMajuscules.map((p): [Passage, string] => [p, TEXTES.ton_majuscules]),
  ].sort((x, y) => x[0].debut - y[0].debut || x[0].fin - y[0].fin);
}

export function generalisationLocale(texte: string, lo: string, p: Passage): [Passage, string] | null {
  const fenetre = REGLES.universel_chiffre_fenetre;
  for (const m of trouverTous(UNIVERSEL, lo.slice(p.debut, p.fin))) {
    const s = p.debut + m.index;
    const e = s + m[0].length;
    if (REGLES.frequences.some((f) => lo.startsWith(f, s))) continue;
    if (/[0-9]/u.test(lo.slice(e, Math.min(e + fenetre, p.fin)))) continue;
    return [passage(texte, s, e), texte.slice(s, e)];
  }
  return null;
}

export function detecter(texte: string): Detections {
  const lo = minuscules(texte);
  const d: Detections = {
    tonMots: [],
    tonPonctuation: [],
    tonMajuscules: [],
    pression: [],
    generalisations: [],
    phrases: phrases(texte),
  };

  const mots = REGLES.sensationnel.flatMap((m) => occurrences(lo, m).map(([a, f]) => passage(texte, a, f)));
  d.tonMots = sansChevauchement(tries(mots), []);

  const runs: Passage[] = [];
  let i = 0;
  while (i < texte.length) {
    if (texte[i] === "!") {
      let j = i;
      while (j < texte.length && texte[j] === "!") j++;
      if (j - i >= 2) runs.push(passage(texte, i, j));
      i = j;
    } else i++;
  }
  d.tonPonctuation = sansChevauchement(runs, d.tonMots);

  const criardes: Passage[] = [];
  for (const p of d.phrases) {
    const lettres = [...p.texte].filter(estLettre);
    const maj = lettres.filter(estMajuscule);
    if (lettres.length >= REGLES.majuscules_lettres_min && maj.length >= REGLES.majuscules_ratio * lettres.length)
      criardes.push(p);
  }
  d.tonMajuscules = sansChevauchement(criardes, [...d.tonMots, ...d.tonPonctuation]);

  const pressions = REGLES.pression.flatMap((m) => occurrences(lo, m).map(([a, f]) => passage(texte, a, f)));
  d.pression = sansChevauchement(tries(pressions), []);

  for (const p of d.phrases) {
    const g = generalisationLocale(texte, lo, p);
    if (g) d.generalisations.push(g);
  }
  return d;
}

// --------------------------------------------------------------------------- affirmations

function estAffirmation(lo: string, p: Passage): boolean {
  if (p.texte.endsWith("?") || nombreDeMots(p.texte) < 3) return false;
  if (trouverTous(NOMBRE, p.texte).length) return true;
  return REGLES.verbes_affirmation.some((v) => occurrences(lo, v, p.debut, p.fin, true).length > 0);
}

function source(texte: string, lo: string, zones: Passage[]): IndiceBrut {
  for (const z of zones) {
    const occ = premiere(lo, REGLES.marqueurs_source, z.debut, z.fin);
    if (!occ) continue;
    const [a, f] = occ;
    const c = clause(texte, a, f, z.fin, REGLES.extrait_max);
    const suite = texte.slice(f, c.fin);
    const cLo = lo.slice(c.debut, c.fin);
    const nommee =
      [...suite].some(estMajuscule) || trouverTous(ANNEE, c.texte).length > 0 || cLo.includes("http") || cLo.includes("www.");
    if (nommee) return indice({ present: true, extrait: c.texte, explication: remplir(TEXTES.source_trouvee, { extrait: c.texte }) });
    return indice({ remarque: remplir(TEXTES.source_vague, { extrait: c.texte }) });
  }
  return indice();
}

function methodeDe(texte: string, lo: string, p: Passage): IndiceBrut {
  const occ = premiere(lo, REGLES.marqueurs_methode, p.debut, p.fin);
  if (!occ) return indice();
  const c = clause(texte, occ[0], occ[1], p.fin, REGLES.extrait_max);
  return indice({ present: true, extrait: c.texte, explication: remplir(TEXTES.methode_trouvee, { extrait: c.texte }) });
}

function portee(texte: string, lo: string, p: Passage): IndiceBrut {
  const g = generalisationLocale(texte, lo, p);
  if (g) {
    if (generalisation(p.texte)) return indice();
    return indice({ remarque: remplir(TEXTES.generalisation, { mot: g[1] }) });
  }
  const candidats: Passage[] = [];
  for (const m of trouverTous(ANNEE, p.texte))
    candidats.push(passage(texte, p.debut + m.index, p.debut + m.index + m[0].length));
  for (const m of trouverTous(NOMBRE, p.texte)) {
    const brut = m[0];
    if (!"0123456789".includes(brut.slice(-1)) || estAnnee(brut)) continue;
    const k = p.debut + m.index + brut.length;
    if (k + 1 < p.fin && " \u00a0\u202f".includes(texte[k]) && estLettre(texte[k + 1])) {
      let j = k + 1;
      while (j < p.fin && (estLettre(texte[j]) || "'’-".includes(texte[j]))) j++;
      candidats.push(passage(texte, p.debut + m.index, j));
    }
  }
  for (const liste of [REGLES.mois, REGLES.marqueurs_portee])
    for (const motif of liste)
      for (const [a, f] of occurrences(lo, motif, p.debut, p.fin)) candidats.push(clause(texte, a, f, p.fin, REGLES.extrait_max));
  if (!candidats.length) return indice();
  // min() de Python : le premier des candidats les plus à gauche.
  const c = candidats.reduce((m, x) => (x.debut < m.debut ? x : m));
  return indice({ present: true, extrait: c.texte, explication: remplir(TEXTES.portee_trouvee, { extrait: c.texte }) });
}

/** Produit, sans IA, une analyse au format de Groq. */
export function analyserParRegles(texte: string): AnalyseBrute {
  const lo = minuscules(texte);
  const d = detecter(texte);
  const affirmations: AnalyseBrute["affirmations"] = [];
  d.phrases.forEach((p, i) => {
    if (affirmations.length >= REGLES.affirmations_max || !estAffirmation(lo, p)) return;
    let b = p.fin;
    while (b > p.debut && (TERMINAUX + ESPACES).includes(texte[b - 1])) b--;
    const coeur = passage(texte, p.debut, b);
    const zones = i > 0 ? [p, d.phrases[i - 1]] : [p];
    affirmations.push({
      enonce: coeur.texte,
      extrait: coeur.texte,
      source: source(texte, lo, zones),
      methode: methodeDe(texte, lo, p),
      portee: portee(texte, lo, p),
    });
  });

  const n = affirmations.length;
  const s = n > 1 ? "s" : "";
  const sens = (ps: Passage[], explication: string) =>
    ps.map((p) => ({ extrait: p.texte, type: "sensationnalisme" as const, explication }));
  return {
    resume: remplir(TEXTES.resume_regles, { n, s }),
    affirmations,
    entites: { dates: [], nombres: [], lieux: [], noms_propres: [] },
    formulations: [
      ...sens(d.tonMots, TEXTES.ton_mot),
      ...sens(d.tonPonctuation, TEXTES.ton_ponctuation),
      ...sens(d.pression, TEXTES.pression_mot),
      ...d.generalisations.map(([p, mot]) => ({
        extrait: p.texte,
        type: "generalisation" as const,
        explication: remplir(TEXTES.generalisation, { mot }),
      })),
      ...sens(d.tonMajuscules, TEXTES.ton_majuscules),
    ],
    incoherences: [],
    a_verifier: n ? [{ element: TEXTES.a_verifier_element, raison: TEXTES.a_verifier_raison }] : [],
  };
}