import type { Source } from "./evidence";

/** Affirmation d'une fiche ; ses sources la désignent par son id. */
export interface AffirmationFiche {
  id: string;
  texte: string;
  preuve_attendue: string[];
}

/** Fiche de la collection (data/fiches.json, unique source de vérité). */
export interface Fiche {
  id: string;
  titre: string;
  annee: number;
  promesse: string;
  affirmations: AffirmationFiche[];
  sources: Source[];
}

export interface Sante {
  ok: boolean;
  ia: boolean;
  modele?: string;
}

export type * from "./analysis";
export type * from "./evidence";
