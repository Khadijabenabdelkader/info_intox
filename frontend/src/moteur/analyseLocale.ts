/**
 * Analyse complète dans le navigateur, sans réseau : même pipeline que le serveur en
 * mode « regles » (règles locales → extraits vérifiés → formule). Seule différence :
 * le dossier de sources du musée (Evidence Map) n'est pas disponible hors ligne.
 */
import type { AnalyzeRequest, AnalyzeResponse, Repli } from "../types/analysis.ts";
import { construireRapport, MODELE_REGLES } from "./rapport.ts";
import { analyserParRegles } from "./regles.ts";

export function analyserLocalement(demande: AnalyzeRequest, repli: Repli | null): AnalyzeResponse {
  const debut = Date.now();
  const texte = demande.texte.trim();
  const brute = analyserParRegles(texte);
  const rapport = construireRapport({ titre: demande.titre, texte }, brute, MODELE_REGLES, 0, "regles", repli);
  return { ...rapport, duree_ms: Date.now() - debut, origine: "navigateur" };
}