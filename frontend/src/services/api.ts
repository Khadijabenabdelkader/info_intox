import type { Fiche, Sante } from "../types";

export const API =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:8000";

export const MESSAGE_HORS_LIGNE = "L'API ne répond pas : lancez le backend.";

export class ErreurApi extends Error {
  status: number;
  constructor(status: number, message = `Erreur ${status}`) {
    super(message);
    this.status = status;
  }
}

async function demander<T>(chemin: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}${chemin}`, init);
  if (!r.ok) throw new ErreurApi(r.status);
  return r.json() as Promise<T>;
}

export const api = {
  fiches: () => demander<Fiche[]>("/fiches"),
  fiche: (id: string) => demander<Fiche>(`/fiches/${encodeURIComponent(id)}`),
  sante: () => demander<Sante>("/sante"),
};
