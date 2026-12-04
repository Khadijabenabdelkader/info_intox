/** Miroir de backend/app/schemas/archives.py : Archives des enquêtes (MongoDB). */
import type { AnalyzeResponse } from "./analysis";

export type OrigineAnalyse = "musee" | "libre";

export interface ResumeAnalyse {
  id: string;
  cree_le: string;
  titre: string | null;
  extrait: string;
  origine: OrigineAnalyse;
  fiche_id: string | null;
  nb_affirmations: number;
  synthese: string;
  references: number;
  /** Lus dans le rapport enregistré ; null pour les enquêtes archivées avant leur ajout. */
  fiabilite?: number | null;
  verdict?: string | null;
  mode?: string | null;
  nb_sources: number;
  /** Moteur 4 : « complete » ou « degradee » ; null pour les enquêtes plus anciennes. */
  etat?: string | null;
  /** Analyse dégradée refaite depuis : identifiant de l'analyse complète qui la remplace. */
  remplacee_par?: string | null;
}

export interface ReferenceCatalogue {
  affirmation_extraite_id: number;
  enonce_extrait: string;
  fiche_id: string;
  affirmation_id: string;
  statut: string;
  sources: { id: string; titre: string; type: string; directe: boolean; url: string }[];
}

export interface AnalyseArchivee extends ResumeAnalyse {
  texte: string;
  modele: string;
  proprietaire: string | null;
  references_catalogue: ReferenceCatalogue[];
  rapport: AnalyzeResponse;
}

export interface ListeAnalyses {
  analyses: ResumeAnalyse[];
  total: number;
}
