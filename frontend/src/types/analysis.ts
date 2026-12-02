/** Miroir des schémas Pydantic de backend/app/schemas/analysis.py. */
import type { Rattachement } from "./evidence";

export type CleCritere = "source" | "methode" | "portee";
export type TypeFormulation = "sensationnalisme" | "generalisation";

export interface AnalyzeRequest {
  titre?: string | null;
  texte: string;
  fiche_id?: string | null;
}

/** Extrait retrouvé mot pour mot dans le texte soumis. */
export interface Passage {
  texte: string;
  debut: number;
  fin: number;
}

export interface Critere {
  cle: CleCritere;
  libelle: string;
  question: string;
  documente: boolean;
  passage: Passage | null;
  explication: string;
  non_verifie: boolean;
}

export interface EvaluationDocumentaire {
  score: number;
  total: number;
  libelle: string;
  criteres: Critere[];
  manquants: string[];
}

export interface Affirmation {
  id: number;
  enonce: string;
  passage: Passage;
  evaluation: EvaluationDocumentaire;
}

export interface Entite {
  valeur: string;
  passage: Passage;
}

export interface Entites {
  dates: Entite[];
  nombres: Entite[];
  lieux: Entite[];
  noms_propres: Entite[];
}

export interface Formulation {
  type: TypeFormulation;
  passage: Passage;
  explication: string;
}

export interface Incoherence {
  description: string;
  passages: Passage[];
}

export interface AVerifier {
  element: string;
  raison: string;
}

export interface Synthese {
  affirmations: number;
  elements_documentes: number;
  elements_possibles: number;
  libelle: string;
}

export interface AnalyzeResponse {
  titre: string | null;
  texte: string;
  resume: string;
  affirmations: Affirmation[];
  entites: Entites;
  formulations: Formulation[];
  incoherences: Incoherence[];
  a_verifier: AVerifier[];
  synthese: Synthese;
  controle: { extraits_rejetes: number; details: string[] };
  /** Evidence Map : affirmations reliées à un dossier de sources vérifiées. */
  preuves?: Rattachement[];
  modele: string;
  duree_ms: number;
  avertissement: string;
}
