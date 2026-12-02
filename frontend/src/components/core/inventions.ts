/**
 * Contenu des miniatures de la sphère et des étiquettes flottantes du Cœur de l'Humanité.
 *
 * Les textes restent volontairement généraux : un musée de la preuve n'affiche pas,
 * dans sa vitrine d'accueil, de date ou de chiffre qu'il ne source pas. Une invention
 * n'est reliée à une fiche (et donc à des preuves) que si cette fiche existe vraiment
 * dans backend/data/fiches.json : aujourd'hui, aucune ne l'est.
 */

export type IdInvention = "fusee" | "architecture" | "microscope" | "satellite" | "ordinateur";

export interface Invention {
  id: IdInvention;
  nom: string;
  /** Catégorie affichée dans le panneau holographique. */
  domaine: string;
  /** Ce qu'est l'invention, en termes généraux. */
  description: string;
  /** Pourquoi elle compte pour l'Humanité (énoncé général, non chiffré). */
  importance: string;
  /** Identifiant d'une fiche de la collection, uniquement si elle existe. */
  ficheId?: string;
}

export const INVENTIONS: Record<IdInvention, Invention> = {
  fusee: {
    id: "fusee",
    nom: "La fusée",
    domaine: "Exploration · Propulsion",
    description:
      "Un véhicule qui emporte son propre carburant et son comburant : il avance en éjectant de la matière, même dans le vide.",
    importance: "C’est ce principe qui a ouvert la route de l’espace, des satellites aux sondes d’exploration.",
  },
  architecture: {
    id: "architecture",
    nom: "L’architecture",
    domaine: "Construction · Habitat",
    description: "Colonnes, linteaux, voûtes : l’art de faire tenir des volumes en répartissant les charges.",
    importance:
      "Chaque édifice est une expérience de matériaux et de calcul, transmise et améliorée de génération en génération.",
  },
  microscope: {
    id: "microscope",
    nom: "Le microscope",
    domaine: "Optique · Biologie",
    description: "Des lentilles associées pour grossir l’invisible.",
    importance:
      "Il a rendu observables les cellules et les micro-organismes, et changé la façon dont on étudie le vivant.",
  },
  satellite: {
    id: "satellite",
    nom: "Le satellite",
    domaine: "Espace · Communication",
    description: "Un objet placé en orbite, qui tombe sans cesse autour de la Terre sans jamais l’atteindre.",
    importance: "Il relaie des signaux, observe le climat et aide à se repérer à la surface du globe.",
  },
  ordinateur: {
    id: "ordinateur",
    nom: "L’ordinateur",
    domaine: "Calcul · Information",
    description: "Une machine qui exécute des instructions sur des données codées en binaire.",
    importance:
      "De la simulation scientifique à ce musée lui-même, il prolonge la mémoire et le raisonnement humains.",
  },
};

export interface Etiquette {
  id: string;
  titre: string;
  legende: string;
  /** Courte description affichée au survol. */
  description: string;
  vers: string;
  position: [number, number, number];
}

/** Les quatre mots qui gravitent autour de la sculpture ; chacun mène à une vraie salle. */
export const ETIQUETTES: Etiquette[] = [
  {
    id: "knowledge",
    titre: "Connaissance",
    legende: "Les savoirs exposés",
    description: "Les pièces du musée et leurs cartels : ce que l’on sait, et comment on le sait.",
    vers: "/musee",
    position: [-0.45, 3.45, 0],
  },
  {
    id: "innovation",
    titre: "Innovation",
    legende: "Examiner une promesse",
    description: "Soumettez une promesse à l’Analyseur de vérité : il en extrait chaque affirmation.",
    vers: "/scanner",
    position: [1.85, 3.0, -0.3],
  },
  {
    id: "discovery",
    titre: "Découverte",
    legende: "Parcourir la collection",
    description: "L’inventaire général : toutes les pièces, classées dans le temps.",
    vers: "/musee#inventaire",
    position: [2.25, 1.55, 0.3],
  },
  {
    id: "memoire",
    titre: "Mémoire vérifiée",
    legende: "Les archives de preuves",
    description: "Les sources réunies par l’équipe, et ce qu’elles démontrent réellement.",
    vers: "/preuves",
    position: [2.05, 0.05, 0.5],
  },
];
