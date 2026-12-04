import type { AnalyzeRequest, AnalyzeResponse, Fiabilite } from "../types";
import { NOMS } from "../textes";
import { API, MESSAGE_HORS_LIGNE } from "./api";

/**
 * Messages présentés au visiteur pour chaque code d'erreur renvoyé par POST /api/analyze
 * (backend/app/services/groq_service.py). Un code inconnu garde le message du serveur.
 */
const MESSAGES_ERREUR: Record<string, string> = {
  ia_non_configuree: `L’${NOMS.analyseur} n’est pas encore relié à son moteur d’analyse : la clé d’accès manque côté serveur.`,
  ia_refusee: "Le moteur d’analyse a refusé la connexion : la clé d’accès du serveur semble invalide.",
  trop_de_demandes: "Le laboratoire est très sollicité : patientez quelques secondes avant de relancer l’analyse.",
  delai_depasse: "L’analyse a pris trop de temps. Essayez avec un texte plus court.",
  ia_injoignable: "Le moteur d’analyse est injoignable pour le moment. Réessayez dans un instant.",
  ia_erreur: "Le moteur d’analyse a rencontré une erreur. Réessayez dans un instant.",
  reponse_invalide: "Le moteur d’analyse a renvoyé une réponse inexploitable. Réessayez dans un instant.",
  ia_desactivee: "L’IA est volontairement désactivée sur ce serveur : relancez l’analyse en mode règles locales.",
};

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
        forcer_regles: demande.forcer_regles ?? false,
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
    if (detail && typeof detail === "object" && "message" in detail) {
      const code = String((detail as { code?: string }).code ?? "erreur");
      // Le message affiché suit le vocabulaire de l'interface ; le contrat API (code, message) ne change pas.
      throw new ErreurAnalyse(code, r.status, MESSAGES_ERREUR[code] ?? String((detail as { message: string }).message));
    }
    throw new ErreurAnalyse("erreur", r.status, `Le laboratoire a répondu par une erreur ${r.status}.`);
  }
  const corps: unknown = await r.json().catch(() => null);
  if (!estRapport(corps))
    throw new ErreurAnalyse("reponse_incomplete", r.status, "Le laboratoire a renvoyé un rapport incomplet : il ne peut pas être affiché.");
  return corps;
}

const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const estListe = (x: unknown) => Array.isArray(x);

/** Fiabilité complète : six axes chiffrés et un pourcentage entre 0 et 100. */
export function estFiabilite(x: unknown): x is Fiabilite {
  if (!estObjet(x) || !estListe(x.axes) || ![6, 7, 8].includes((x.axes as unknown[]).length)) return false; // 7-8 : axes de vérification (référence, contenu)
  const p = x.pourcentage;
  return (
    typeof x.score === "number" && typeof p === "number" && p >= 0 && p <= 100 &&
    typeof x.categorie_libelle === "string" && typeof x.avertissement === "string" &&
    (x.axes as unknown[]).every(
      (a) => estObjet(a) && typeof a.libelle === "string" && typeof a.moyenne === "number" && typeof a.poids === "number" && estListe(a.observations),
    )
  );
}

/**
 * Vérifie la structure d'un rapport avant de l'afficher (réponse de POST /api/analyze ou
 * rapport archivé). Une fiabilité présente mais mal formée rend le rapport invalide.
 */
export function estRapport(x: unknown): x is AnalyzeResponse {
  return (
    estObjet(x) && typeof x.texte === "string" && typeof x.resume === "string" && typeof x.modele === "string" &&
    estListe(x.affirmations) && estListe(x.formulations) && estListe(x.incoherences) && estListe(x.a_verifier) &&
    estObjet(x.entites) && estObjet(x.synthese) &&
    (x.mode === undefined || x.mode === "ia" || x.mode === "regles") &&
    (x.fiabilite === undefined || x.fiabilite === null || estFiabilite(x.fiabilite))
  );
}
