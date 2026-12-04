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
export type CleAxe = "source" | "methode" | "portee" | "ton" | "pression" | "coherence" | "references" | "preuves";

/** Un indice qui met à jour un axe : « pour » (α + 1) ou « contre » (β + 1). */
export interface Observation {
  sens: "pour" | "contre";
  passage: Passage | null;
  explication: string;
  origine: ModeAnalyse;
  /** 1 par défaut ; ½ pour une confirmation partielle, 2 pour une valeur contredite (axe « preuves »). */
  poids?: number;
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

/** Fourchette du score : ce qui reste incertain, chiffré. */
export interface Incertitude {
  niveau: number;
  ecart_type: number;
  bas: number;
  haut: number;
  bas_pourcentage: number;
  haut_pourcentage: number;
  explication: string;
}

export interface Fiabilite {
  version: string;
  mode: ModeAnalyse;
  axes: Axe[];
  score: number;
  pourcentage: number;
  categorie: Categorie;
  categorie_libelle: string;
  avertissement: string;
  /** Absente des rapports archivés avant son ajout. */
  incertitude?: Incertitude;
  /** Plafond appliqué quand une affirmation est contredite par une source. */
  plafond?: number | null;
  /** Moteur 3.1 seulement (minimum de 50 %, supprimé au moteur 4) : présent dans d'anciennes analyses archivées. */
  plancher?: number | null;
  /** Principales raisons du score, en phrases simples (serveur). */
  raisons?: string[];
  /** Résultats structurés de la vérification (moteur 3) ; absents des anciennes analyses. */
  decomposition?: Decomposition | null;
}

export interface PlafondApplique {
  valeur: number;
  motif: string;
}

export interface Decomposition {
  references_confirmees: number;
  references_contredites: number;
  references_non_verifiees: number;
  scientifiques: number;
  scientifiques_confirmees: number;
  scientifiques_partielles: number;
  scientifiques_contredites: number;
  scientifiques_non_verifiees: number;
  couverture: number | null;
  centrales_non_verifiees: number;
  plafonds: PlafondApplique[];
  /** Moteur 3.1 seulement (supprimé au moteur 4) : présent dans d'anciennes analyses archivées. */
  plancher?: Plancher | null;
}

export interface Plancher {
  valeur: number;
  /** Une source réelle confirme au moins une affirmation sur le contenu, sans contradiction majeure. */
  remplie: boolean;
  /** Le score brut était plus bas et a été relevé. */
  applique: boolean;
  motif: string;
}

// --------------------------------------------------------------------------- confrontation aux sources

export type StatutVerification = "confirmee" | "partiellement_confirmee" | "contredite" | "non_verifiable" | "source_insuffisante";
export type TypeAffirmation =
  | "reference" | "date" | "nombre" | "identite" | "lieu" | "methode" | "resultat" | "fait"
  | "interpretation" | "extrapolation" | "opinion";
export type AspectVerifie =
  | "doi" | "annee_publication" | "revue" | "volume" | "numero" | "article" | "auteurs" | "titre"
  | "periode" | "date" | "pourcentage" | "temperature" | "duree" | "quantite" | "nombre" | "contenu" | "statut_publication";

export type OrigineSource = "crossref" | "editeur" | "europepmc" | "musee";

/** Passage d'une source consultée, recopié tel quel. */
export interface PreuveCitee {
  source_id: string;
  reference: string;
  url: string | null;
  champ: string | null;
  extrait: string | null;
  /** Provenance du passage (absente des anciennes analyses). */
  origine?: OrigineSource | null;
}

/** Un élément précis d'une affirmation (valeur, date, nom…) confronté aux sources. */
export interface PointVerifie {
  aspect: AspectVerifie;
  libelle: string;
  valeur_texte: string | null;
  passage: Passage | null;
  valeur_source: string | null;
  statut: StatutVerification;
  explication: string;
  preuve: PreuveCitee | null;
  /** « regles » : contrôle du serveur ; « ia » : jugement du modèle, vérifié par le serveur. */
  origine: ModeAnalyse;
}

export interface VerificationAffirmation {
  type: TypeAffirmation;
  statut: StatutVerification;
  statut_libelle: string;
  points: PointVerifie[];
  justification: string;
  sources: string[];
  /** Moteur 3 : référence et contenu scientifique jugés séparément. */
  portee?: "bibliographique" | "scientifique" | "mixte" | "non_factuelle" | null;
  statut_bibliographique?: StatutVerification | null;
  statut_scientifique?: StatutVerification | null;
  centrale?: boolean;
}

/** Référence citée dans le texte (DOI) et ce que le registre en dit. */
export interface ReferenceBiblio {
  doi: string;
  passage: Passage;
  statut: "resolue" | "introuvable" | "inaccessible" | "invalide" | "non_identifiee";
  origine: "crossref" | "catalogue" | null;
  /** Comment la source a été repérée : DOI écrit, adresse d'article, référence sans DOI (moteur 3.1). */
  detection?: "doi" | "adresse" | "reference";
  cite_comme?: string | null;
  identification?: string | null;
  message: string;
  titre: string | null;
  revue: string | null;
  volume: string | null;
  numero: string | null;
  article: string | null;
  date_publication: string | null;
  annee_publication: number | null;
  annees_publication?: number[];
  auteurs: string[];
  resume: string | null;
  extraits?: string[];
  url: string | null;
  editeur?: string | null;
  date_en_ligne?: string | null;
  date_papier?: string | null;
  url_article?: string | null;
  type_document?: string | null;
  licence?: string | null;
  mises_a_jour?: MiseAJour[];
  retractee?: boolean;
  contenus?: ContenuConsulte[];
  /** Le registre n'a pas répondu (panne passagère) : référence non vérifiée, jamais une erreur du texte (moteur 4). */
  transitoire?: boolean;
  /** L'article a établi (confirmé ou contredit) au moins une affirmation du texte ; false : DOI valide sans rapport (moteur 4). */
  pertinente?: boolean | null;
}

export interface MiseAJour {
  type: string;
  libelle: string;
  doi: string | null;
  date: string | null;
  source: string | null;
}

/** Une tentative de lecture du contenu de l'article (résumé, texte intégral). */
export interface ContenuConsulte {
  origine: "crossref" | "editeur" | "europepmc";
  nature: "resume" | "texte_integral";
  statut: "consulte" | "absent" | "inaccessible";
  libelle: string;
  url: string | null;
  message: string;
  caracteres: number;
  passages_retenus: number;
  /** Échec réseau passager : à retenter (moteur 4). */
  transitoire?: boolean;
}

export interface SyntheseVerification {
  confirmees: number;
  partielles: number;
  contredites: number;
  non_verifiables: number;
  insuffisantes: number;
  valeurs_contredites: number;
  sources_consultees: string[];
  libelle: string;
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
  /** Critère sans objet ici (ex. référence valide mais sans rapport) : ni pour ni contre (moteur 4). */
  neutre?: boolean;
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
  /** Absents des enquêtes archivées avant la confrontation aux sources. */
  type?: TypeAffirmation;
  verification?: VerificationAffirmation | null;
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
  /** Références citées (DOI) et bilan de la confrontation aux sources. */
  references?: ReferenceBiblio[];
  verification?: SyntheseVerification | null;
  /** Chaque source repérée et ce qu'elle a réellement permis de vérifier (moteur 3.1). */
  sources?: SourceIdentifiee[];
  modele: string;
  duree_ms: number;
  avertissement: string;
  /** Ajouts du moteur commun (absents d'un ancien serveur). */
  mode?: ModeAnalyse;
  repli?: Repli | null;
  fiabilite?: Fiabilite | null;
  /** Ajouté par le client : où le rapport a été calculé. */
  origine?: "serveur" | "navigateur";
  /** Archives MongoDB : identifiant de l'enquête archivée, ou message si l'archivage a échoué. */
  analyse_id?: string | null;
  archivage?: string | null;
  /** Vrai si ce titre et ce texte exacts avaient déjà été analysés : rapport archivé la première fois. */
  reutilise?: boolean;
  /** Moteur 4 (absents des anciennes analyses) : état de l'analyse et ce qui n'a pas pu être mené. */
  etat?: EtatAnalyse;
  degradations?: Degradation[];
  /** « Ce qui reste incertain », construit à partir des résultats réels de ce texte. */
  incertitudes?: PointIncertain[];
  /** Ce qui a été réellement confirmé ou contredit par une source. */
  verifie?: string[];
  /** L'extraction de l'IA a été relue dans le cache du serveur (même texte, même modèle, même moteur). */
  extraction_en_cache?: boolean;
}

export type EtatAnalyse = "complete" | "degradee" | "echouee";
export type ServiceExterne = "ia" | "ia_verification" | "crossref" | "europepmc" | "editeur" | "contenu" | "regles";

/** Une étape de l'analyse qui n'a pas pu être menée, et pourquoi. */
export interface Degradation {
  service: ServiceExterne;
  code: string;
  message: string;
  /** Panne passagère : l'analyse sera refaite à la prochaine demande. */
  transitoire: boolean;
}

export type CategorieIncertitude =
  | "non_verifiee" | "partielle" | "source_insuffisante" | "source_inaccessible" | "contenu_inaccessible"
  | "metadonnees_incompletes" | "reference_non_pertinente" | "reference_non_identifiee" | "panne_externe"
  | "mode_secours" | "plafond" | "opinion" | "extrapolation";

/** Ce qui reste incertain dans l'analyse de CE texte (jamais un avertissement générique). */
export interface PointIncertain {
  categorie: CategorieIncertitude;
  importance: "importante" | "secondaire";
  affirmation_id: number | null;
  affirmation: string | null;
  statut: string;
  raison: string;
  service: string | null;
  pour_verifier: string;
}

export interface AffirmationSource {
  affirmation_id: number;
  enonce: string;
  portee: "bibliographique" | "scientifique" | "mixte" | "non_factuelle" | null;
  statut: StatutVerification;
  preuves: string[];
  contradictions: string[];
}

export interface SourceIdentifiee {
  id: string;
  type: "doi" | "adresse" | "reference" | "musee";
  type_libelle: string;
  libelle: string;
  identifiant: string | null;
  url: string | null;
  statut: string;
  message: string;
  affirmations: AffirmationSource[];
  confirmees: number;
  contredites: number;
  pertinente: boolean;
  bilan: string;
}
