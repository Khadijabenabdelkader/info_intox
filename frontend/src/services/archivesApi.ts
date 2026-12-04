import type { AnalyseArchivee, ListeAnalyses } from "../types/archives";
import { estRapport } from "./analysisApi";
import { API, ErreurApi } from "./api";

async function demander<T>(chemin: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}${chemin}`, init);
  if (!r.ok) throw new ErreurApi(r.status);
  return (r.status === 204 ? undefined : await r.json()) as T;
}

/** Archives des enquêtes : analyses conservées par le backend (MongoDB). */
export const archivesApi = {
  /** Enquêtes archivées dans MongoDB, les plus récentes d'abord (pagination : limite, saut). */
  liste: (limite = 20, saut = 0) => demander<ListeAnalyses>(`/api/analyses?limite=${limite}&saut=${saut}`, { cache: "no-store" }),
  /** Une enquête archivée dont le rapport est mal formé n'est pas affichée (erreur 500 côté client). */
  lire: async (id: string) => {
    const a = await demander<AnalyseArchivee>(`/api/analyses/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!estRapport(a?.rapport)) throw new ErreurApi(500);
    return a;
  },
  supprimer: (id: string) => demander<void>(`/api/analyses/${encodeURIComponent(id)}`, { method: "DELETE" }),
  /** Partie de L'Architecte de la vérité : le serveur recalcule la correction. */
  partie: (corps: { fiche_id: string; affirmation_id: string; placements: Record<string, string | null>; difficulte: string; variante: unknown }) =>
    demander<unknown>("/api/parties", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }),
};
