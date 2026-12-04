/**
 * Point d'entrée unique de l'analyse (Analyseur et Conservateur).
 *
 * 1. Le serveur fait foi : POST /api/analyze (Groq + vérification + formule). Si Groq
 *    est indisponible, le serveur répond lui-même en mode « regles ».
 * 2. Si le serveur ne répond pas (éteint, CORS, délai, erreur), l'analyse est refaite
 *    dans le navigateur par le même moteur de règles : jamais d'écran d'erreur vide.
 * Le rapport indique toujours le mode (ia / regles) et l'origine (serveur / navigateur).
 */
import { analyserLocalement } from "../moteur/analyseLocale.ts";
import { evaluerFiabilite } from "../moteur/fiabilite.ts";
import type { AnalyzeRequest, AnalyzeResponse } from "../types";
import { analyserTexte, ErreurAnalyse } from "./analysisApi";

/**
 * Groq peut prendre ~30 s (et une seconde tentative), puis la vérification lit les sources citées
 * (Crossref, page de l'éditeur, Europe PMC : jusqu'à 40 s chacune, avec de nouvelles tentatives
 * limitées) : au-delà de 2 minutes, on passe en local. Couper plus tôt remplacerait une analyse
 * complète en cours par un simple aperçu.
 */
export const DELAI_SERVEUR_MS = 120_000;

function completer(r: AnalyzeResponse): AnalyzeResponse {
  const mode = r.mode ?? "ia";
  // Ancien serveur sans le champ fiabilite : même formule, calculée ici.
  const fiabilite = r.fiabilite ?? evaluerFiabilite(r.texte, r.affirmations, r.formulations, r.incoherences, mode);
  return { ...r, mode, repli: r.repli ?? null, fiabilite, origine: "serveur" };
}

export async function analyser(demande: AnalyzeRequest, signal?: AbortSignal): Promise<AnalyzeResponse> {
  const ctrl = new AbortController();
  let delaiDepasse = false;
  const minuterie = window.setTimeout(() => {
    delaiDepasse = true;
    ctrl.abort();
  }, DELAI_SERVEUR_MS);
  const relayer = () => ctrl.abort();
  signal?.addEventListener("abort", relayer);
  try {
    return completer(await analyserTexte(demande, ctrl.signal));
  } catch (e) {
    if (signal?.aborted) throw e; // annulé par le visiteur
    if (e instanceof ErreurAnalyse && e.code === "invalide") throw e; // texte refusé : rien à replier
    const repli = delaiDepasse
      ? { code: "serveur_lent", message: `Le serveur n’a pas répondu en ${DELAI_SERVEUR_MS / 1000} s.` }
      : e instanceof ErreurAnalyse
        ? { code: e.code === "hors_ligne" ? "serveur_injoignable" : e.code, message: e.code === "hors_ligne" ? "Le serveur d’analyse est injoignable." : e.message }
        : { code: "serveur_erreur", message: "Le serveur d’analyse a renvoyé une réponse inattendue." };
    return analyserLocalement(demande, repli);
  } finally {
    window.clearTimeout(minuterie);
    signal?.removeEventListener("abort", relayer);
  }
}
