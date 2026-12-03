import type { Difficulte, VarianteDefi } from "../types/defi";
import { API } from "./api";

/** Délai côté navigateur : un peu plus que le budget du serveur (génération + attente de quota). */
const DELAI_MAX_MS = 35_000;

export class ErreurVariante extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/**
 * POST /api/defis/variante : une variante narrative validée par le serveur.
 * La clé Groq reste côté serveur ; le navigateur ne parle jamais directement à l'IA.
 */
export async function demanderVariante(
  demande: { fiche_id: string; affirmation_id: string; difficulte: Difficulte; deja_vues: string[] },
  signal?: AbortSignal,
): Promise<VarianteDefi> {
  const delai = new AbortController();
  const minuterie = window.setTimeout(() => delai.abort(), DELAI_MAX_MS);
  const annuler = () => delai.abort();
  signal?.addEventListener("abort", annuler);
  try {
    let r: Response;
    try {
      r = await fetch(`${API}/api/defis/variante`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(demande),
        signal: delai.signal,
      });
    } catch {
      if (signal?.aborted) throw new ErreurVariante("annulee", "Préparation annulée.");
      if (delai.signal.aborted) throw new ErreurVariante("delai_depasse", "Le générateur a mis trop de temps à répondre.");
      throw new ErreurVariante("hors_ligne", "Le générateur d’enquêtes est injoignable.");
    }
    if (!r.ok) {
      const corps = (await r.json().catch(() => null)) as { detail?: { code?: string; message?: string } } | null;
      throw new ErreurVariante(corps?.detail?.code ?? `http_${r.status}`, corps?.detail?.message ?? `Le générateur a répondu par une erreur ${r.status}.`);
    }
    return (await r.json()) as VarianteDefi;
  } finally {
    window.clearTimeout(minuterie);
    signal?.removeEventListener("abort", annuler);
  }
}
