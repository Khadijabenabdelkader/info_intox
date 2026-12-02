import type { AnalyzeRequest, AnalyzeResponse } from "../types";
import { API, MESSAGE_HORS_LIGNE } from "./api";

/** Limites partagées avec backend/app/schemas/analysis.py. */
export const LIMITES = { texteMin: 10, texteMax: 6000, titreMax: 200 } as const;

export class ErreurAnalyse extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** Valide la demande côté client ; renvoie un message par champ fautif. */
export function valider(demande: AnalyzeRequest): { titre?: string; texte?: string } {
  const erreurs: { titre?: string; texte?: string } = {};
  const texte = demande.texte.trim();
  if (!texte) erreurs.texte = "Collez ou écrivez un texte à examiner.";
  else if (texte.length < LIMITES.texteMin)
    erreurs.texte = `Le texte est trop court : ${LIMITES.texteMin} caractères minimum.`;
  else if (texte.length > LIMITES.texteMax)
    erreurs.texte = `Le texte dépasse ${LIMITES.texteMax} caractères : raccourcissez-le.`;
  if ((demande.titre ?? "").trim().length > LIMITES.titreMax)
    erreurs.titre = `Le titre dépasse ${LIMITES.titreMax} caractères.`;
  return erreurs;
}

/** POST /api/analyze : extraction par Groq, extraits vérifiés, score documentaire. */
export async function analyserTexte(
  demande: AnalyzeRequest,
  signal?: AbortSignal,
): Promise<AnalyzeResponse> {
  let r: Response;
  try {
    r = await fetch(`${API}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        titre: demande.titre?.trim() || null,
        texte: demande.texte.trim(),
        fiche_id: demande.fiche_id ?? null,
      }),
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    // fetch ne distingue pas un serveur éteint d'un refus CORS : on nomme les deux causes.
    throw new ErreurAnalyse(
      "hors_ligne",
      0,
      `${MESSAGE_HORS_LIGNE} Si le backend tourne déjà, vérifiez qu’il autorise l’origine ` +
        `${window.location.origin} (ORIGINES_AUTORISEES) et qu’il écoute sur ${API}.`,
    );
  }

  if (!r.ok) {
    const corps = (await r.json().catch(() => null)) as { detail?: unknown } | null;
    const detail = corps?.detail;
    if (r.status === 422)
      throw new ErreurAnalyse(
        "invalide",
        422,
        `Le texte doit contenir entre ${LIMITES.texteMin} et ${LIMITES.texteMax} caractères.`,
      );
    if (detail && typeof detail === "object" && "message" in detail)
      throw new ErreurAnalyse(
        String((detail as { code?: string }).code ?? "erreur"),
        r.status,
        String((detail as { message: string }).message),
      );
    throw new ErreurAnalyse("erreur", r.status, `Le laboratoire a répondu par une erreur ${r.status}.`);
  }
  return r.json() as Promise<AnalyzeResponse>;
}
