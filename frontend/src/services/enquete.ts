import type { AnalyzeResponse } from "../types";

/**
 * Mémoire de la dernière enquête menée dans l'Analyseur de vérité : seuls des
 * identifiants sont gardés (fiche, affirmations de référence), jamais de contenu
 * documentaire recopié. La salle des défis ne s'en sert plus : elle est indépendante
 * et charge directement le catalogue (GET /fiches).
 * Une analyse de texte libre est mémorisée sans fiche : aucune invention ne lui est attribuée.
 */
export interface Enquete {
  /** Fiche du musée examinée, ou null pour un texte libre. */
  fiche_id: string | null;
  /** Affirmations de fiche rattachées par le serveur (Rattachement.affirmation_reference_id). */
  affirmations: string[];
  titre: string | null;
  le: string;
}

const CLE = "tv2046-enquete";

export function memoriserEnquete(rapport: AnalyzeResponse, ficheId: string | null) {
  const preuves = rapport.preuves ?? [];
  const enquete: Enquete = {
    fiche_id: ficheId ?? preuves[0]?.reference_id ?? null,
    affirmations: [...new Set(preuves.map((p) => p.affirmation_reference_id))],
    titre: rapport.titre,
    le: new Date().toISOString(),
  };
  try {
    localStorage.setItem(CLE, JSON.stringify(enquete));
  } catch {
    // Stockage indisponible (navigation privée stricte) : la salle des défis restera en préparation.
  }
}

export function lireEnquete(): Enquete | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const e = JSON.parse(brut) as Partial<Enquete>;
    if (typeof e !== "object" || !e || !("fiche_id" in e)) return null;
    return {
      fiche_id: typeof e.fiche_id === "string" ? e.fiche_id : null,
      affirmations: Array.isArray(e.affirmations) ? e.affirmations.filter((x): x is string => typeof x === "string") : [],
      titre: typeof e.titre === "string" ? e.titre : null,
      le: typeof e.le === "string" ? e.le : "",
    };
  } catch {
    return null;
  }
}
