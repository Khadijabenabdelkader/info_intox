/**
 * Vocabulaire de l'interface : les noms des salles et des modules, et les actions
 * principales, écrits une seule fois pour rester identiques sur toutes les pages.
 * Le français est l'unique langue de l'interface.
 */

export const NOMS = {
  site: "TIME VAULT 2046",
  coeur: "Le Cœur de l’Humanité",
  musee: "Le Musée",
  archives: "Archives",
  analyseur: "Analyseur de vérité",
  carte: "Carte des preuves",
  defi: "Défi",
} as const;

export const ACTIONS = {
  explorer: "Explorer le musée",
  examiner: "Examiner une affirmation",
  /** « … avec l’Analyseur de vérité » */
  avecAnalyseur: "avec l’Analyseur de vérité",
  ouvrirCarte: "Ouvrir la carte des preuves",
} as const;

/** Titre d'onglet du navigateur : « Page — TIME VAULT 2046 ». */
export const titrePage = (page?: string) => (page ? `${page} — ${NOMS.site}` : `${NOMS.coeur} — ${NOMS.site}`);
