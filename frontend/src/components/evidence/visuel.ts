import type { StatutPreuve, TypeSource } from "../../types";

/** Présentation de chaque type de source (classes Tailwind complètes, détectables). */
export const TYPES: Record<
  TypeSource,
  { nom: string; code: string; role: string; texte: string; bordure: string; fil: string }
> = {
  context: {
    nom: "Contexte",
    code: "context",
    role: "Explique le principe, sans mesurer le résultat.",
    texte: "text-os-2",
    bordure: "border-os-3",
    fil: "border-os-3",
  },
  insufficient: {
    nom: "Preuve insuffisante",
    code: "insufficient",
    role: "Touche le sujet, mais n’établit pas ce résultat.",
    texte: "text-vermillon",
    bordure: "border-vermillon/60",
    fil: "border-vermillon/60",
  },
  support: {
    nom: "Mesure favorable",
    code: "support",
    role: "Mesure directe du résultat, qui va dans son sens.",
    texte: "text-laiton-clair",
    bordure: "border-laiton-clair",
    fil: "border-laiton-clair",
  },
  contradiction: {
    nom: "Mesure contraire",
    code: "contradiction",
    role: "Mesure directe du résultat, qui le dément.",
    texte: "text-vermillon",
    bordure: "border-vermillon",
    fil: "border-vermillon",
  },
};

export const TEINTE_STATUT: Record<StatutPreuve, string> = {
  non_verifiee: "text-vermillon border-vermillon",
  partiellement_etayee: "text-os border-os-2",
  etayee: "text-laiton-clair border-laiton-clair",
  contredite: "text-vermillon border-vermillon",
  contestee: "text-os border-os-2",
};

export const langue = (code: string) =>
  ({ en: "anglais", fr: "français", de: "allemand", es: "espagnol" })[code] ?? code;

export function dateLisible(iso: string | null) {
  if (!iso) return "Date de publication non indiquée";
  const [a, m, j] = iso.split("-").map(Number);
  if (!m) return `Publié en ${a}`;
  const d = new Date(a, m - 1, j || 1);
  return `Publié le ${d.toLocaleDateString("fr-FR", { day: j ? "numeric" : undefined, month: "long", year: "numeric" })}`;
}
