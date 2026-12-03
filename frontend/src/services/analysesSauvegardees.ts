import type { AnalyzeResponse } from "../types";

const cle = "verifutur:analyses:v1";

export interface AnalyseSauvegardee {
  id: string;
  titre: string;
  date: string;
  affirmationId: number | null;
  ficheId?: string | null;
  expositionPersonnelle?: boolean;
  exposition?: { domaine: string; affirmationId: number; phrase: string } | null;
  rapport: AnalyzeResponse;
}

function estAnalyse(valeur: unknown): valeur is AnalyseSauvegardee {
  if (!valeur || typeof valeur !== "object") return false;
  const analyse = valeur as Partial<AnalyseSauvegardee>;
  return typeof analyse.id === "string" && typeof analyse.titre === "string" &&
    typeof analyse.date === "string" && typeof analyse.rapport?.texte === "string" &&
    Array.isArray(analyse.rapport?.affirmations);
}

export function lireAnalyses(): AnalyseSauvegardee[] {
  const json: unknown = JSON.parse(localStorage.getItem(cle) ?? "[]");
  return Array.isArray(json) ? json.filter(estAnalyse) : [];
}

export function enregistrerAnalyse(analyse: AnalyseSauvegardee) {
  const analyses = lireAnalyses();
  const precedent = analyses.find((item) => item.id === analyse.id);
  const ficheId = analyse.ficheId === undefined ? precedent?.ficheId : analyse.ficheId;
  const expositionPersonnelle = analyse.expositionPersonnelle ?? precedent?.expositionPersonnelle;
  const exposition = analyse.exposition === undefined ? precedent?.exposition : analyse.exposition;
  const resultat = [{ ...analyse, ficheId, expositionPersonnelle, exposition }, ...analyses.filter((item) => item.id !== analyse.id)];
  localStorage.setItem(cle, JSON.stringify(resultat));
  return resultat;
}
