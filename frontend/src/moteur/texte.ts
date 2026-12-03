/**
 * Primitives de texte du moteur local : jumelles de backend/app/services/regles.py,
 * claim_extractor.py et math_engine.py. Chaque fonction reproduit son modèle Python
 * pas à pas ; backend/tests/test_parite.py vérifie que les résultats sont identiques.
 *
 * Les imports portent l'extension .ts pour que Node puisse exécuter ce module
 * directement (test de parité), sans compilation.
 */
import type { Passage } from "../types/analysis.ts";

export const ESPACES = " \t\n\r\u00a0\u202f\u2009";
export const TERMINAUX = ".!?…";
export const COUPURES = ",;:(";
const APOSTROPHES: Record<string, string> = { "’": "'", "‘": "'", "ʼ": "'" };

export const estEspace = (c: string) => ESPACES.includes(c) && c.length === 1;
export const estAlnum = (c: string) => /^[\p{L}\p{N}]$/u.test(c);
export const estLettre = (c: string) => /^\p{L}$/u.test(c);
export const estMajuscule = (c: string) => c !== c.toLowerCase() && c === c.toUpperCase();

/** Copie en minuscules, apostrophes unifiées, de même longueur que le texte. */
export function minuscules(texte: string): string {
  let sortie = "";
  for (let i = 0; i < texte.length; i++) {
    const c = APOSTROPHES[texte[i]] ?? texte[i];
    const b = c.toLowerCase();
    sortie += b.length === 1 ? b : c;
  }
  return sortie;
}

export const passage = (texte: string, a: number, b: number): Passage => ({ texte: texte.slice(a, b), debut: a, fin: b });

export const chevauche = (p: Passage, autres: Passage[]) => autres.some((a) => p.debut < a.fin && a.debut < p.fin);

function rogner(texte: string, a: number, b: number): [number, number] {
  while (a < b && estEspace(texte[a])) a++;
  while (b > a && estEspace(texte[b - 1])) b--;
  return [a, b];
}

/** Découpe en phrases : après . ! ? … suivis d'un espace, et à chaque retour à la ligne. */
export function phrases(texte: string): Passage[] {
  const res: Passage[] = [];
  const n = texte.length;
  let debut = 0;
  let i = 0;
  const ajouter = (a0: number, b0: number) => {
    const [a, b] = rogner(texte, a0, b0);
    if (b > a) res.push(passage(texte, a, b));
  };
  while (i < n) {
    const c = texte[i];
    if (c === "\n") {
      ajouter(debut, i);
      debut = i + 1;
      i++;
    } else if (TERMINAUX.includes(c)) {
      let j = i;
      while (j + 1 < n && TERMINAUX.includes(texte[j + 1])) j++;
      if (j + 1 === n || estEspace(texte[j + 1])) {
        ajouter(debut, j + 1);
        debut = j + 1;
      }
      i = j + 1;
    } else i++;
  }
  ajouter(debut, n);
  return res;
}

export function nombreDeMots(s: string): number {
  let mots = 0;
  let dansMot = false;
  let alnum = false;
  for (const c of s + " ") {
    if (estEspace(c)) {
      if (dansMot && alnum) mots++;
      dansMot = alnum = false;
    } else {
      dansMot = true;
      alnum = alnum || estAlnum(c);
    }
  }
  return mots;
}

/** Positions de `motif` (déjà en minuscules) dans lo[a:b], en mots entiers. */
export function occurrences(lo: string, motif: string, a = 0, b?: number, prefixe = false): [number, number][] {
  const borne = b ?? lo.length;
  const res: [number, number][] = [];
  let i = lo.indexOf(motif, a);
  while (i >= 0 && i + motif.length <= borne) {
    const f = i + motif.length;
    const avant = i === 0 || !estAlnum(lo[i - 1]) || !estAlnum(motif[0]);
    const apres = prefixe || f === lo.length || !estAlnum(lo[f]) || !estAlnum(motif[motif.length - 1]);
    if (avant && apres) res.push([i, f]);
    i = lo.indexOf(motif, i + 1);
  }
  return res;
}

/** Occurrence la plus à gauche ; à égalité, le motif listé en premier. */
export function premiere(lo: string, motifs: string[], a: number, b: number): [number, number] | null {
  let meilleure: [number, number] | null = null;
  for (const m of motifs) {
    const occ = occurrences(lo, m, a, b);
    if (occ.length && (meilleure === null || occ[0][0] < meilleure[0])) meilleure = occ[0];
  }
  return meilleure;
}

/** De `a` jusqu'à la première coupure (, ; : () après `apres`, sans dépasser la phrase. */
export function clause(texte: string, a: number, apres: number, fin: number, maxi: number): Passage {
  let b = apres;
  while (b < fin && !COUPURES.includes(texte[b])) b++;
  while (b > a && (estEspace(texte[b - 1]) || TERMINAUX.includes(texte[b - 1]))) b--;
  if (b - a > maxi) {
    const k = texte.slice(a, a + maxi).lastIndexOf(" ");
    b = a + (k > 0 ? k : maxi);
    while (b > a && estEspace(texte[b - 1])) b--;
  }
  return passage(texte, a, b);
}

export function sansChevauchement(candidats: Passage[], deja: Passage[]): Passage[] {
  const garde = [...deja];
  const res: Passage[] = [];
  for (const p of candidats) {
    if (!chevauche(p, garde)) {
      garde.push(p);
      res.push(p);
    }
  }
  return res;
}

export const tries = (ps: Passage[]) =>
  [...ps].sort((x, y) => x.debut - y.debut || (y.fin - y.debut) - (x.fin - x.debut));

// --------------------------------------------------------------------------- expressions de claim_extractor.py

/** Jumelle de _ANNEE. */
export const ANNEE = /(?<![0-9])(1[89][0-9]{2}|20[0-9]{2}|21[0-9]{2})(?![0-9])/gu;
export const estAnnee = (s: string) => /^(1[89][0-9]{2}|20[0-9]{2}|21[0-9]{2})$/u.test(s);
/** Jumelle de _NOMBRE (\w et \d de Python rendus explicites). */
export const NOMBRE =
  /(?<![\p{L}\p{N}_,.])[0-9]+(?:[.,][0-9]+)?(?:[ \u00a0\u202f]?(?:%|°\s?C|°|€|\$|km\/h|km|kg|m²|ans|an|heures|h|fois)(?![A-Za-zÀ-ÿ]))?/gu;
/** Jumelle de math_engine._UNIVERSEL. */
export const UNIVERSEL =
  /(?<![\p{L}\p{N}_])(tout|toute|tous|toutes|chaque|partout|toujours|jamais|aucune?|n'importe)(?![\p{L}\p{N}_])|100\s?%/giu;

export const trouverTous = (re: RegExp, s: string) => [...s.matchAll(new RegExp(re.source, re.flags))];

/** Jumelle de math_engine.generalisation. */
export function generalisation(texte: string): string | null {
  const m = new RegExp(UNIVERSEL.source, "iu").exec(texte.replaceAll("’", "'"));
  if (m && !/\d/u.test(texte.split(m[0]).join(""))) return m[0];
  return null;
}

// --------------------------------------------------------------------------- localiser (claim_extractor.py)

const EQUIVALENTS: Record<string, string> = {
  "’": "'", "‘": "'", "ʼ": "'", "`": "'",
  "«": '"', "»": '"', "“": '"', "”": '"', "„": '"',
  "\u00a0": " ", "\u202f": " ", "\u2009": " ",
  "–": "-", "—": "-", "‑": "-",
  "…": "...",
};
const HABILLAGE = " \t\n\"'«»“”‘’";

function enlever(s: string, jeu: string, gauche: boolean, droite: boolean): string {
  let a = 0;
  let b = s.length;
  if (gauche) while (a < b && jeu.includes(s[a])) a++;
  if (droite) while (b > a && jeu.includes(s[b - 1])) b--;
  return s.slice(a, b);
}

function normaliser(s: string): [string, number[]] {
  let sortie = "";
  const origine: number[] = [];
  let espacePrecedent = false;
  for (let i = 0; i < s.length; i++) {
    const c = EQUIVALENTS[s[i]] ?? s[i];
    for (let car of c) {
      if (/^\s$/u.test(car)) {
        if (espacePrecedent) continue;
        car = " ";
        espacePrecedent = true;
      } else espacePrecedent = false;
      // Comme en Python : une seule position d'origine par caractère, même si sa
      // minuscule en compte deux (cas rarissime, identique des deux côtés).
      sortie += car.toLowerCase();
      origine.push(i);
    }
  }
  return [sortie, origine];
}

/** Retrouve `extrait` dans `texte` et renvoie sa position exacte, sinon null. */
export function localiser(extrait: string | null | undefined, texte: string): Passage | null {
  if (!extrait) return null;
  const candidats = [extrait.trim(), enlever(extrait, HABILLAGE, true, true)];
  candidats.push(enlever(candidats[candidats.length - 1], " .;,:!?…", false, true));
  for (const cand of [...new Set(candidats.filter((c) => c.length >= 2))]) {
    const i = texte.indexOf(cand);
    if (i >= 0) return { texte: cand, debut: i, fin: i + cand.length };
    const [normTexte, origine] = normaliser(texte);
    const [normCand] = normaliser(cand);
    const j = normTexte.indexOf(normCand);
    if (j >= 0 && normCand.trim()) {
      const debut = origine[j];
      const fin = origine[j + normCand.length - 1] + 1;
      return { texte: texte.slice(debut, fin), debut, fin };
    }
  }
  return null;
}