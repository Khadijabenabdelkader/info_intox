import type { Source } from "./evidence";

/** Affirmation d'une fiche ; ses sources la désignent par son id. */
export interface AffirmationFiche {
  id: string;
  texte: string;
  preuve_attendue: string[];
}

/**
 * Fiche de la collection du musée (MongoDB, collection « fiches »).
 * Les champs facultatifs sont transmis tels qu'ils figurent dans la fiche, quand elle les a.
 */
export interface Fiche {
  domaine: string;
  /** Domaine du Musée : identifiant d'un document de la collection MongoDB « domaines ». */
  domaine_id?: string | null;
  id: string;
  titre: string;
  annee: number;
  promesse: string;
  affirmations: AffirmationFiche[];
  sources: Source[];
  lieu?: string;
  inventaire?: string;
  themes?: string[];
  resume?: string;
  illustration?: unknown;
  fictif?: boolean;
  invention_2046?: unknown;
  existe_deja?: unknown;
  objet?: unknown;
}

export interface Sante {
  ok: boolean;
  ia: boolean;
  modele?: string;
  base?: { ok: boolean; base?: string; fiches?: number; message?: string };
}

export type * from "./analysis";
export type * from "./evidence";
