import type { EvidenceMap, ResumeEvidence } from "../types";
import { API, ErreurApi } from "./api";

async function lire<T>(chemin: string): Promise<T> {
  const r = await fetch(`${API}${chemin}`);
  if (!r.ok) throw new ErreurApi(r.status);
  return r.json() as Promise<T>;
}

export const evidenceApi = {
  /** Dossiers disponibles (affirmations de référence et leur statut). */
  liste: () => lire<ResumeEvidence[]>("/api/evidence"),
  /** Carte complète d'une affirmation : sources vérifiées, évaluation, synthèse. */
  carte: (id: string) => lire<EvidenceMap>(`/api/evidence/${encodeURIComponent(id)}`),
};
