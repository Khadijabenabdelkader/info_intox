/**
 * Analyse dans le navigateur, sans réseau : même pipeline que le serveur en mode « regles »
 * (règles locales → extraits vérifiés → formule). Aperçu seulement : le serveur fait foi.
 * Aucune source n'est consultée (ni registre DOI, ni article, ni dossier du musée) : l'analyse est
 * toujours « dégradée », et ce qui reste incertain est dit affirmation par affirmation.
 */
import type { AnalyzeRequest, AnalyzeResponse, Degradation, PointIncertain, Repli } from "../types/analysis.ts";
import { construireRapport, MODELE_REGLES } from "./rapport.ts";
import { analyserParRegles } from "./regles.ts";

export function analyserLocalement(demande: AnalyzeRequest, repli: Repli | null): AnalyzeResponse {
  const debut = Date.now();
  const texte = demande.texte.trim();
  const brute = analyserParRegles(texte);
  const rapport = construireRapport({ titre: demande.titre, texte }, brute, MODELE_REGLES, 0, "regles", repli);

  const degradation: Degradation = {
    service: "regles",
    code: repli?.code ?? "serveur_injoignable",
    transitoire: true,
    message:
      "Analyse faite dans le navigateur, par les règles locales" +
      (repli ? ` (${repli.message.replace(/[.\s]+$/, "")})` : "") +
      " : aucune source n’a été consultée et le sens des phrases n’est pas compris.",
  };
  const incertitudes: PointIncertain[] = [
    {
      categorie: "mode_secours",
      importance: "importante",
      affirmation_id: null,
      affirmation: null,
      statut: "Mode de secours",
      raison: degradation.message,
      service: "Règles locales (navigateur)",
      pour_verifier: "Relancer l’analyse quand le serveur répond : il consulte les registres et le texte des articles cités.",
    },
    ...rapport.affirmations.map(
      (a): PointIncertain => ({
        categorie: "non_verifiee",
        importance: "secondaire",
        affirmation_id: a.id,
        affirmation: a.enonce,
        statut: "Non vérifiée",
        raison: "Aucune source n’a été consultée pour cette affirmation (analyse locale, hors ligne).",
        service: null,
        pour_verifier: a.evaluation.criteres.some((c) => c.cle === "source" && c.documente)
          ? "Consulter la source citée par le texte pour y retrouver ce point."
          : "Une source identifiable (étude avec DOI, organisme, article) qui traite précisément de ce point.",
      }),
    ),
  ];
  return {
    ...rapport,
    duree_ms: Date.now() - debut,
    origine: "navigateur",
    etat: "degradee",
    degradations: [degradation],
    incertitudes,
    verifie: [],
    extraction_en_cache: false,
  };
}
