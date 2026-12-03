/** Miroir des schémas Pydantic de backend/app/schemas/analysis.py. */
import type { Rattachement } from "./evidence.ts";

export type CleCritere = "source" | "methode" | "portee";
export type TypeFormulation = "sensationnalisme" | "generalisation";

export interface AnalyzeRequest {
  titre?: string | null;
  texte: string;
  fiche_id?: string | null;
  /** Analyser par les seules règles locales, sans appeler l'IA. */
  forcer_regles?: boolean;
}

export type ModeAnalyse = "ia" | "regles";
export type CleAxe = "source" | "methode" | "portee" | "ton" | "pression" | "coherence";

/** Un indice qui met à jour un axe : « pour » (α + 1) ou « contre » (β + 1). */
export interface Observation {
  sens: "pour" | "contre";
  passage: Passage | null;
  explication: string;
  origine: ModeAnalyse;
}

export interface Axe {
  cle: CleAxe;
  libelle: string;
  question: string;
  poids: number;
  alpha: number;
  beta: number;
  moyenne: number;
  observations: Observation[];
  note: string | null;
}

export type Categorie = "bien_documente" | "a_verifier" | "peu_documente";

export interface Fiabilite {
  version: string;
  mode: ModeAnalyse;
  axes: Axe[];
  score: number;
  pourcentage: number;
  categorie: Categorie;
  categorie_libelle: string;
  avertissement: string;
}

export interface Repli {
  code: string;
  message: string;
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
  /** Mode réellement utilisé par le serveur, raison du repli éventuel, fiabilité documentaire.
   *  Facultatifs : une enquête archivée avant leur ajout n'en a pas. */
  mode?: ModeAnalyse;
  repli?: Repli | null;
  fiabilite?: Fiabilite | null;
  /** Archives des enquêtes (MongoDB) : identifiant de l'analyse archivée, ou message si
   *  l'archivage a échoué (l'analyse est affichée, mais pas conservée). */
  analyse_id?: string | null;
  archivage?: string | null;
  /** Où le rapport a été calculé : par le serveur, ou par le moteur local du navigateur
   *  (src/moteur, jamais archivé dans MongoDB). Absent : rapport du serveur. */
  origine?: "serveur" | "navigateur";
}