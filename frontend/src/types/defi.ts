/** Miroir de backend/app/schemas/defi.py : variantes narratives de L'Architecte de la vérité. */

export type Difficulte = "debutant" | "intermediaire" | "expert";
export type ScenarioDefi =
  | "enquete_scientifique"
  | "mission_archives"
  | "investigation_historique"
  | "affirmation_controversee"
  | "defi_expert"
  | "enquete_chronometree";

export interface FragmentVariante {
  source_id: string;
  formulation: string;
  indice: string;
}

/** Variante validée par le serveur. Elle ne contient aucune donnée scientifique propre. */
export interface VarianteDefi {
  id: string;
  fiche_id: string;
  affirmation_id: string;
  scenario: ScenarioDefi;
  scenario_libelle: string;
  difficulte: Difficulte;
  difficulte_libelle: string;
  titre: string;
  contexte: string;
  question: string;
  consigne: string;
  indices: string[];
  fragments: FragmentVariante[];
  message_intro: string;
  message_final: string;
  limites_donnees: string;
  source_ids: string[];
  /** Calculée par le moteur déterministe du serveur ; le jeu la recoupe avec la sienne. */
  classification_attendue: Record<string, "A" | "B" | "C">;
  modele: string;
  generee_le: string;
  origine: "generation" | "cache";
}
