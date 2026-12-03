/**
 * L'ARCHITECTE DE LA VÉRITÉ — moteur de classification déterministe.
 *
 * Le visiteur range chaque source d'une affirmation dans l'une des trois zones :
 *   A · SOUTIENT L'AFFIRMATION  — mesure directe du résultat, qui va dans son sens ;
 *   B · PREUVE INSUFFISANTE     — pertinente, mais ne démontre pas ce résultat ;
 *   C · CONTREDIT L'AFFIRMATION — mesure directe du résultat, qui le dément.
 *
 * La zone attendue découle uniquement des champs vérifiés de la fiche (type, directe) :
 * aucune IA, aucune valeur inventée. Règles scientifiques appliquées :
 * - une source pertinente ne prouve pas automatiquement l'affirmation ;
 * - une source indirecte ne devient jamais une preuve directe (elle va en B) ;
 * - une source insuffisante n'est jamais contradictoire ;
 * - l'absence de preuve ne rend pas l'affirmation fausse : sans mesure directe,
 *   le dossier est « insuffisant pour conclure ».
 */
import type { AffirmationFiche, Fiche, Source } from "../../types";
import type { VarianteDefi } from "../../types/defi";

export type Zone = "soutient" | "insuffisant" | "contredit";
export const ORDRE_ZONES: Zone[] = ["soutient", "insuffisant", "contredit"];

export const ZONES: Record<Zone, { code: "A" | "B" | "C"; titre: string; sous: string; texte: string; bordure: string; fond: string; trait: string }> = {
  soutient: {
    code: "A",
    titre: "Soutient l’affirmation",
    sous: "Mesure directe qui va dans le sens de l’affirmation",
    texte: "text-laiton-clair",
    bordure: "border-laiton-clair/60",
    fond: "bg-laiton/8",
    trait: "#f1d08c",
  },
  insuffisant: {
    code: "B",
    titre: "Preuve insuffisante",
    sous: "Pertinente, mais ne démontre pas ce résultat",
    texte: "text-cyan-pale",
    bordure: "border-cyan/50",
    fond: "bg-cyan/6",
    trait: "#5fe3ff",
  },
  contredit: {
    code: "C",
    titre: "Contredit l’affirmation",
    sous: "Mesure directe qui va contre l’affirmation",
    texte: "text-vermillon",
    bordure: "border-vermillon/60",
    fond: "bg-vermillon/6",
    trait: "#ff5c3d",
  },
};

// ------------------------------------------------------------------ nature du document

export type Nature = "etude" | "encyclopedie" | "institution" | "presse" | "document";

export const NATURES: Record<Nature, { nom: string; couleur: string }> = {
  etude: { nom: "Étude scientifique", couleur: "#f1d08c" },
  encyclopedie: { nom: "Article encyclopédique", couleur: "#5fe3ff" },
  institution: { nom: "Document institutionnel", couleur: "#bff4ff" },
  presse: { nom: "Article de presse", couleur: "#e7edf6" },
  document: { nom: "Document", couleur: "#e7edf6" },
};

/**
 * Nature du document, déduite de ses seules métadonnées réelles (adresse, éditeur).
 * Elle ne dit rien de la zone attendue : le champ « type » n'est jamais montré avant la révélation.
 */
export function natureDe(s: Source): Nature {
  const meta = `${s.url} ${s.editeur}`.toLowerCase();
  if (/doi\.org|doi:|mdpi|springer|elsevier|wiley|sciencedirect|nature\.com|arxiv|pubmed|plos|frontiersin|\bjournal of\b/.test(meta)) return "etude";
  if (/wikipedia|wikipédia/.test(meta)) return "encyclopedie";
  if (/\.gov\b|\.gov\/|\.gouv\.|europa\.eu|department|ministère|ministry|agence|agency|institut national/.test(meta)) return "institution";
  if (/lemonde|liberation|lefigaro|nytimes|theguardian|bbc\.|reuters|afp\.|presse/.test(meta)) return "presse";
  return "document";
}

// ------------------------------------------------------------------ zone attendue

export interface Attente {
  zone: Zone;
  /** Pourquoi cette zone, d'après les champs type et directe de la fiche. */
  regle: string;
}

export function zoneAttendue(s: Source): Attente {
  if (s.directe && s.type === "support")
    return { zone: "soutient", regle: "C’est une mesure directe du résultat annoncé, et elle va dans son sens." };
  if (s.directe && s.type === "contradiction")
    return { zone: "contredit", regle: "C’est une mesure directe du résultat annoncé, et elle le dément." };
  if (s.type === "support")
    return { zone: "insuffisant", regle: "Elle va dans le sens de l’idée générale, mais ne mesure pas directement ce résultat : une source indirecte ne devient pas une preuve directe." };
  if (s.type === "contradiction")
    return { zone: "insuffisant", regle: "Elle va contre l’idée générale, mais sans mesure directe de ce résultat : ce n’est pas une contradiction établie." };
  if (s.type === "context")
    return { zone: "insuffisant", regle: "Elle explique un principe ou un contexte, sans mesurer le résultat annoncé : être pertinente ne suffit pas à prouver." };
  return { zone: "insuffisant", regle: "Elle touche le sujet, mais n’établit pas ce résultat : une preuve insuffisante ne prouve rien, ni pour ni contre." };
}

// ------------------------------------------------------------------ investigation

export interface Investigation {
  fiche: Fiche;
  affirmation: AffirmationFiche;
  numero: number;
  /** Seules les sources de CETTE affirmation (même affirmation_id). */
  sources: Source[];
  attentes: Record<string, Attente>;
  /** Ce qui manque encore, d'après la fiche (preuve_attendue). */
  manque: string[];
}

export type ResultatInvestigation =
  | { pret: true; investigation: Investigation }
  | { pret: false; fiche: Fiche; affirmation: AffirmationFiche | null; raison: string };

export function construireInvestigation(fiche: Fiche, affirmationId?: string | null): ResultatInvestigation {
  const affirmation = (affirmationId && fiche.affirmations.find((a) => a.id === affirmationId)) || (affirmationId ? null : fiche.affirmations[0]) || null;
  if (!affirmation)
    return {
      pret: false,
      fiche,
      affirmation: null,
      raison: affirmationId ? "Cette affirmation n’appartient pas à la fiche choisie." : "La fiche ne contient aucune affirmation à examiner.",
    };
  const sources = fiche.sources.filter((s) => s.affirmation_id === affirmation.id);
  if (sources.length === 0)
    return {
      pret: false,
      fiche,
      affirmation,
      raison: "Aucune source n’est encore rattachée à cette affirmation : il n’y a aucune preuve à examiner ni à classer.",
    };
  return {
    pret: true,
    investigation: {
      fiche,
      affirmation,
      numero: fiche.affirmations.indexOf(affirmation) + 1,
      sources,
      attentes: Object.fromEntries(sources.map((s) => [s.id, zoneAttendue(s)])),
      manque: (affirmation.preuve_attendue ?? []).map((p) => p.trim()).filter(Boolean),
    },
  };
}

/** Investigations d'une fiche, une par affirmation (ou une seule « non prête » si la fiche est vide). */
export const investigationsDe = (f: Fiche): ResultatInvestigation[] =>
  f.affirmations.length === 0 ? [construireInvestigation(f)] : f.affirmations.map((a) => construireInvestigation(f, a.id));

// ------------------------------------------------------------------ évaluation

export type Placements = Record<string, Zone | null>;

export interface Ligne {
  source: Source;
  attendue: Zone;
  choisie: Zone | null;
  juste: boolean;
  /** Pourquoi le classement est correct ou non. */
  verdict: string;
  regle: string;
}

export const NIVEAUX = [
  { seuil: 1, nom: "ARCHITECTE DE LA VÉRITÉ", phrase: "Chaque preuve est à sa juste place : votre architecture tient debout." },
  { seuil: 2 / 3, nom: "ESPRIT CRITIQUE", phrase: "Votre lecture est solide ; une ou deux pièces méritent un second regard." },
  { seuil: 1 / 3, nom: "EXPLORATEUR DE PREUVES", phrase: "Vous avez repéré des pièces clés ; la frontière entre pertinent et probant reste à affiner." },
  { seuil: 0, nom: "OBSERVATEUR NOVICE", phrase: "Chaque enquêteur commence ici : relisez ce que chaque source établit — et ce qu’elle n’établit pas." },
] as const;

export function niveauDe(justes: number, total: number) {
  const r = total ? justes / total : 0;
  return NIVEAUX.find((n) => r >= n.seuil - 1e-9) ?? NIVEAUX[NIVEAUX.length - 1];
}

function verdictDe(attendue: Zone, choisie: Zone | null): string {
  if (choisie === attendue) return `Bien placée en ${ZONES[attendue].code}.`;
  if (choisie === null) return "Pièce non classée.";
  if (attendue === "insuffisant" && choisie === "soutient")
    return "Placée en A, mais elle ne mesure pas directement le résultat annoncé : pertinente ne veut pas dire probante.";
  if (attendue === "insuffisant" && choisie === "contredit")
    return "Placée en C, mais une source insuffisante ne contredit pas l’affirmation : elle ne démontre ni pour, ni contre.";
  if (attendue === "soutient")
    return `Placée en ${ZONES[choisie].code}, alors qu’elle mesure directement le résultat et va dans son sens : elle le soutient.`;
  return `Placée en ${ZONES[choisie].code}, alors qu’elle mesure directement le résultat et le dément : elle le contredit.`;
}

export function evaluer(inv: Investigation, placements: Placements) {
  const lignes: Ligne[] = inv.sources.map((s) => {
    const { zone: attendue, regle } = inv.attentes[s.id];
    const choisie = placements[s.id] ?? null;
    return { source: s, attendue, choisie, juste: choisie === attendue, verdict: verdictDe(attendue, choisie), regle };
  });
  const justes = lignes.filter((l) => l.juste).length;
  return { lignes, justes, erreurs: lignes.length - justes, total: lignes.length, niveau: niveauDe(justes, lignes.length) };
}

/** Conclusion du dossier, fidèle aux seules sources directes. */
export function conclusionDe(inv: Investigation) {
  const pour = inv.sources.filter((s) => inv.attentes[s.id].zone === "soutient").length;
  const contre = inv.sources.filter((s) => inv.attentes[s.id].zone === "contredit").length;
  if (pour && contre)
    return { titre: "Sources contradictoires", texte: `${pour} mesure${pour > 1 ? "s" : ""} directe${pour > 1 ? "s" : ""} la soutienn${pour > 1 ? "ent" : "e"}, ${contre} la dément : le dossier ne permet pas de trancher.` };
  if (pour)
    return { titre: "Affirmation étayée", texte: `${pour} mesure${pour > 1 ? "s" : ""} directe${pour > 1 ? "s" : ""} du dossier va${pour > 1 ? "nt" : ""} dans son sens, dans les limites de leur portée.` };
  if (contre)
    return { titre: "Affirmation contredite", texte: `${contre} mesure${contre > 1 ? "s" : ""} directe${contre > 1 ? "s" : ""} du dossier va${contre > 1 ? "nt" : ""} contre elle.` };
  return {
    titre: "Dossier insuffisant pour conclure",
    texte: "Aucune source du dossier ne mesure directement ce résultat. L’affirmation n’est ni prouvée, ni réfutée : l’absence de preuve n’en fait pas une affirmation fausse.",
  };
}

// ------------------------------------------------------------------ résultats du visiteur

/** Résultats enregistrés à part (localStorage) : le catalogue du musée n'est jamais modifié. */
export interface Resultat {
  justes: number;
  total: number;
  niveau: string;
  le: string;
}
const CLE_RESULTATS = "tv2046-architecte-resultats";

export function lireResultats(): Record<string, Resultat> {
  try {
    const r = JSON.parse(localStorage.getItem(CLE_RESULTATS) ?? "{}");
    return r && typeof r === "object" ? r : {};
  } catch {
    return {};
  }
}

export function enregistrerResultat(cle: string, r: Resultat) {
  try {
    localStorage.setItem(CLE_RESULTATS, JSON.stringify({ ...lireResultats(), [cle]: r }));
  } catch {
    /* stockage indisponible : la partie reste jouable */
  }
}

// ------------------------------------------------------------------ variantes générées par l'IA

/**
 * Recoupement d'une variante reçue du serveur avec le moteur du jeu. La variante n'apporte
 * qu'un habillage : si ses identifiants ou sa classification attendue divergent du dossier
 * réel, elle est écartée et le défi classique est joué. Renvoie le motif du refus, ou null.
 */
export function recouperVariante(inv: Investigation, v: VarianteDefi): string | null {
  if (v.fiche_id !== inv.fiche.id || v.affirmation_id !== inv.affirmation.id) return "identifiants de fiche ou d’affirmation différents";
  const ids = inv.sources.map((s) => s.id);
  const recus = v.fragments.map((f) => f.source_id);
  if (recus.length !== ids.length || ids.some((id) => !recus.includes(id)) || new Set(recus).size !== recus.length)
    return "fragments différents des sources du dossier";
  if (ids.some((id) => v.classification_attendue[id] !== ZONES[inv.attentes[id].zone].code)) return "classification attendue différente";
  return null;
}

/** Variantes déjà jouées pendant la session : le serveur en proposera une autre. */
const CLE_VUES = "tv2046-architecte-vues";
export function variantesVues(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(CLE_VUES) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(-50) : [];
  } catch {
    return [];
  }
}
export function marquerVue(id: string) {
  try {
    sessionStorage.setItem(CLE_VUES, JSON.stringify([...variantesVues().filter((x) => x !== id), id].slice(-50)));
  } catch {
    /* stockage indisponible */
  }
}

// ------------------------------------------------------------------ archives des parties

/** Partie archivée chez le visiteur : jamais mêlée au catalogue scientifique. */
export interface PartieArchivee {
  fiche_id: string;
  affirmation_id: string;
  source_ids: string[];
  variante: { id: string; scenario: string; difficulte: string; titre: string; modele: string } | null;
  placements: Placements;
  justes: number;
  total: number;
  niveau: string;
  correction: { source_id: string; attendue: string; choisie: string | null; juste: boolean }[];
  le: string;
}
const CLE_PARTIES = "tv2046-architecte-parties";

export function lireParties(): PartieArchivee[] {
  try {
    const p = JSON.parse(localStorage.getItem(CLE_PARTIES) ?? "[]");
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

export function archiverPartie(inv: Investigation, placements: Placements, variante: VarianteDefi | null) {
  const ev = evaluer(inv, placements);
  const partie: PartieArchivee = {
    fiche_id: inv.fiche.id,
    affirmation_id: inv.affirmation.id,
    source_ids: inv.sources.map((s) => s.id),
    variante: variante ? { id: variante.id, scenario: variante.scenario, difficulte: variante.difficulte, titre: variante.titre, modele: variante.modele } : null,
    placements,
    justes: ev.justes,
    total: ev.total,
    niveau: ev.niveau.nom,
    correction: ev.lignes.map((l) => ({ source_id: l.source.id, attendue: ZONES[l.attendue].code, choisie: l.choisie ? ZONES[l.choisie].code : null, juste: l.juste })),
    le: new Date().toISOString(),
  };
  try {
    localStorage.setItem(CLE_PARTIES, JSON.stringify([...lireParties(), partie].slice(-50)));
  } catch {
    /* stockage indisponible : la partie reste jouable */
  }
}
