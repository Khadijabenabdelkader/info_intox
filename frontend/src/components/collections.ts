import type { StatutPreuve } from "../types";

/**
 * Les trois collections du musée. Une pièce y entre selon le statut de preuve calculé
 * par le backend (GET /api/evidence) — jamais selon ce qu'elle promet.
 */
export type CleCollection = "verified" | "uncertain" | "contested";

export interface Collection {
  cle: CleCollection;
  titre: string;
  sous: string;
  definition: string;
  statuts: StatutPreuve[];
  /** Classes Tailwind complètes (détectables à la compilation). */
  teinte: string;
  trait: string;
  fond: string;
  lueur: string;
}

export const COLLECTIONS: Collection[] = [
  {
    cle: "verified",
    titre: "Découvertes vérifiées",
    sous: "Preuves directes réunies",
    definition: "Des mesures directes, avec source, méthode et portée, établissent le résultat.",
    statuts: ["etayee"],
    teinte: "text-laiton-clair",
    trait: "border-laiton/50",
    fond: "bg-laiton/10",
    lueur: "rgb(214 173 95 / 0.28)",
  },
  {
    cle: "uncertain",
    titre: "Mémoires incertaines",
    sous: "Encore à prouver",
    definition: "Promesses sans mesure directe, ou partiellement étayées : elles restent à prouver.",
    statuts: ["non_verifiee", "partiellement_etayee"],
    teinte: "text-cyan-pale",
    trait: "border-cyan/45",
    fond: "bg-cyan/10",
    lueur: "rgb(95 227 255 / 0.25)",
  },
  {
    cle: "contested",
    titre: "Archives contestées",
    sous: "Mesures en désaccord",
    definition: "Des mesures directes contredisent l’affirmation, ou se contredisent entre elles.",
    statuts: ["contredite", "contestee"],
    teinte: "text-vermillon",
    trait: "border-vermillon/45",
    fond: "bg-vermillon/10",
    lueur: "rgb(255 92 61 / 0.22)",
  },
];

export const collectionDe = (statut: StatutPreuve | undefined) =>
  statut ? COLLECTIONS.find((c) => c.statuts.includes(statut)) : undefined;
