/** Miroir de backend/app/schemas/evidence.py. */

export type TypeSource = "support" | "contradiction" | "context" | "insufficient";
export type StatutPreuve = "non_verifiee" | "partiellement_etayee" | "etayee" | "contredite" | "contestee";

export interface AffirmationReference {
  id: string;
  fiche_id: string;
  enonce: string;
  reperes: { nombres: string[]; mots: string[] };
  preuve_attendue: string[];
}

export interface Source {
  id: string;
  affirmation_id: string;
  type: TypeSource;
  titre: string;
  editeur: string;
  url: string;
  date_publication: string | null;
  langue: string;
  extraits: string[];
  etablit: string;
  n_etablit_pas: string;
  directe: boolean;
  methode: string | null;
  portee: string | null;
  consulte_le: string | null;
}

export interface CriterePreuve {
  cle: "source" | "methode" | "portee";
  libelle: string;
  documente: boolean;
  source_id: string | null;
  extrait: string | null;
  explication: string;
}

export interface EvaluationPreuves {
  score: number;
  total: number;
  libelle: string;
  criteres: CriterePreuve[];
  statut: StatutPreuve;
  statut_libelle: string;
  sources_directes: number;
  sources_ecartees: number;
}

export type Repartition = Record<TypeSource, number>;

export interface EvidenceMap {
  affirmation: AffirmationReference;
  sources: Source[];
  repartition: Repartition;
  evaluation: EvaluationPreuves;
  synthese: { etabli: string[]; a_verifier: string[]; limites: string[] };
  consulte_le: string;
}

export interface ResumeEvidence {
  id: string;
  fiche_id: string;
  enonce: string;
  repartition: Repartition;
  statut: StatutPreuve;
  statut_libelle: string;
  libelle: string;
}

/** Affirmation du Truth Scanner reliée à un dossier de sources. */
export interface Rattachement {
  affirmation_id: number;
  /** Identifiant de la fiche : /preuves/{reference_id} */
  reference_id: string;
  affirmation_reference_id: string;
  raison: string;
  statut: StatutPreuve;
  statut_libelle: string;
  libelle: string;
  repartition: Repartition;
}
