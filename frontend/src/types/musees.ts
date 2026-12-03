/** Miroir de backend/app/schemas/musees.py : domaines et musées créés depuis une archive. */
import type { OrigineAnalyse } from "./archives";

export interface Domaine {
  id: string;
  titre: string;
  /** Clé d'icône (sante, environnement…), traduite en pictogramme par components/domaines.ts. */
  icone: string;
  ordre: number;
  /** Facultative : les domaines d'origine n'en ont pas. */
  description?: string | null;
}

export interface DomaineResume extends Domaine {
  /** Nombre de salles officielles (fiches) et de musées du domaine. */
  fiches: number;
  musees: number;
}

export interface ApercuArchive {
  titre: string | null;
  extrait: string;
  synthese: string;
  nb_affirmations: number;
  origine: OrigineAnalyse;
  fiche_id: string | null;
  archive_cree_le: string;
  fiabilite: number | null;
}

export interface Musee {
  id: string;
  nom: string;
  description: string;
  domaine_id: string;
  archive_id: string;
  cree_le: string;
  affichage: ApercuArchive;
  proprietaire: string | null;
}

export interface MuseeDetail extends Musee {
  domaine: Domaine;
  archive_disponible: boolean;
}

/** Entrée de la liste prédéfinie (backend/app/config/domaines_proposes.json). */
export interface DomainePropose {
  titre: string;
  icone: string;
  existe: boolean;
  domaine_id: string | null;
}

export interface DemandeDomaine {
  titre: string;
}

/** Réponse d'un ajout : le domaine créé, ou déjà présent (cree = false). */
export interface AjoutDomaine {
  domaine: DomaineResume;
  cree: boolean;
}

export interface DemandeMusee {
  archive_id: string;
  domaine_id: string;
  nom: string;
  description: string;
}
