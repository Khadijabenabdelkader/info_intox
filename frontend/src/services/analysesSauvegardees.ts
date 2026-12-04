import type { AnalyzeResponse } from "../types";
import { API } from "./api";

const cle = "verifutur:analyses:v1";
const cleEspace = "verifutur:espace-analyses:v1";
const cleAttente = "verifutur:analyses-attente:v1";
export const changementAnalyses = "verifutur:analyses-modifiees";
let file = Promise.resolve();

function attente(): string[] {
  return JSON.parse(localStorage.getItem(cleAttente) ?? "[]") as string[];
}

export function synchroniserAnalyses() {
  async function synchroniser() {
    const locales = lireAnalyses();
    let espace = localStorage.getItem(cleEspace);
    if (!espace && !locales.length) return;
    if (!espace) {
      espace = Array.from(crypto.getRandomValues(new Uint8Array(32)), (octet) => octet.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(cleEspace, espace);
    }
    const url = `${API}/api/mes-analyses`;
    const headers = { "X-Espace-Analyses": espace, "Content-Type": "application/json" };
    const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) return;
    const contenu: unknown = await response.json();
    if (!Array.isArray(contenu)) return;
    const distantes = new Map(contenu.filter(estAnalyse).map((analyse) => [analyse.id, analyse]));
    const aEnvoyer = lireAnalyses().filter((analyse) => attente().includes(analyse.id) || !distantes.has(analyse.id));
    for (const analyse of aEnvoyer) {
      const corps = JSON.stringify(analyse);
      const sauvegarde = await fetch(url, { method: "POST", headers, body: corps, signal: AbortSignal.timeout(8000) });
      if (!sauvegarde.ok) continue;
      const distante: unknown = sauvegarde.status === 204 ? analyse : await sauvegarde.json();
      if (!estAnalyse(distante)) continue;
      distantes.set(distante.id, distante);
      if (JSON.stringify(lireAnalyses().find((item) => item.id === analyse.id)) === corps) {
        localStorage.setItem(cleAttente, JSON.stringify(attente().filter((id) => id !== analyse.id)));
        if (distante.id !== analyse.id) {
          const restantes = lireAnalyses().filter((item) => item.id !== analyse.id && item.id !== distante.id);
          localStorage.setItem(cle, JSON.stringify([distante, ...restantes]));
          window.dispatchEvent(new Event(changementAnalyses));
        }
      }
    }
    for (const analyse of lireAnalyses()) {
      if (!distantes.has(analyse.id) || attente().includes(analyse.id)) distantes.set(analyse.id, analyse);
    }
    const resultat = JSON.stringify([...distantes.values()].sort((a, b) => b.date.localeCompare(a.date)));
    if (resultat !== localStorage.getItem(cle)) {
      localStorage.setItem(cle, resultat);
      window.dispatchEvent(new Event(changementAnalyses));
    }
  }

  file = file.then(synchroniser).catch(() => { /* La copie locale reste disponible et sera resynchronisée. */ });
  return file;
}

export function formulerPhraseVerdict(texte: string) {
  return `Le texte indique\u00a0: « ${texte} »`;
}

export interface AnalyseSauvegardee {
  id: string;
  titre: string;
  date: string;
  affirmationId: number | null;
  ficheId?: string | null;
  expositionPersonnelle?: boolean;
  exposition?: { domaine: string; domaineTitre?: string; affirmationId: number; phrase: string } | null;
  rapport: AnalyzeResponse;
}

/** Phrase analysée, utilisée comme titre de l'analyse dans son domaine du musée. */
export function titreExposition(analyse: AnalyseSauvegardee) {
  const phrase = analyse.exposition?.phrase;
  if (!phrase) return analyse.titre;
  return phrase.match(/^Le texte indique\s*:\s*«\s*([\s\S]*?)\s*»$/)?.[1] ?? phrase;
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
  const doublon = analyses.find((item) => item.rapport.texte.trim() === analyse.rapport.texte.trim());
  if (!precedent && doublon) return doublon;
  const ficheId = analyse.ficheId === undefined ? precedent?.ficheId : analyse.ficheId;
  const expositionPersonnelle = analyse.expositionPersonnelle ?? precedent?.expositionPersonnelle;
  const exposition = analyse.exposition === undefined ? precedent?.exposition : analyse.exposition;
  const enregistree = { ...analyse, ficheId, expositionPersonnelle, exposition };
  const resultat = [enregistree, ...analyses.filter((item) => item.id !== analyse.id)];
  localStorage.setItem(cle, JSON.stringify(resultat));
  localStorage.setItem(cleAttente, JSON.stringify([...new Set([...attente(), analyse.id])]));
  window.dispatchEvent(new Event(changementAnalyses));
  void synchroniserAnalyses();
  return enregistree;
}