import { Building2, FolderOpen, HeartPulse, Leaf, Waypoints, Zap } from "lucide-react";
import type { AnalyseSauvegardee } from "../services/analysesSauvegardees";

export const domaines = [
  { id: "sante", titre: "Santé", icone: HeartPulse, fiches: ["vaccin-arnm", "vaccin-hpv-col", "gelule-beta-carotene", "vaccin-ror-autisme"] },
  { id: "environnement", titre: "Environnement", icone: Leaf, fiches: ["essence-sans-plomb"] },
  { id: "architecture", titre: "Architecture", icone: Building2, fiches: ["facade-respirante"] },
  { id: "energie", titre: "Énergie", icone: Zap, fiches: ["centrale-fusion"] },
];
export const autresDomaines = { id: "autres", titre: "Autres domaines", icone: Waypoints };
export const toutesSalles = [...domaines, autresDomaines];

/** Domaines créés par l'utilisateur : déduits des analyses qui y sont rangées. */
export const sallesPerso = (analyses: AnalyseSauvegardee[]) => [...new Map(analyses
  .filter((analyse) => analyse.expositionPersonnelle && analyse.exposition && !toutesSalles.some((salle) => salle.id === analyse.exposition?.domaine))
  .map((analyse) => [analyse.exposition!.domaine, {
    id: analyse.exposition!.domaine, titre: analyse.exposition!.domaineTitre ?? analyse.exposition!.domaine, icone: FolderOpen, fiches: [] as string[],
  }])).values()];

/** Domaines de connaissance acceptés comme nom de domaine du musée. */
export const DOMAINES_RECONNUS = [
  "Santé", "Médecine", "Alimentation", "Nutrition", "Psychologie", "Sport",
  "Environnement", "Climat", "Biodiversité", "Écologie", "Eau", "Océans", "Agriculture",
  "Architecture", "Urbanisme", "Construction", "Énergie", "Transport", "Mobilité", "Industrie",
  "Numérique", "Informatique", "Intelligence artificielle", "Technologie",
  "Sciences", "Physique", "Chimie", "Biologie", "Astronomie", "Espace", "Mathématiques",
  "Éducation", "Économie", "Finance", "Politique", "Société", "Droit", "Histoire", "Culture",
];

const normaliser = (texte: string) => texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const versId = (titre: string) => `perso-${normaliser(titre).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

export type VerificationDomaine =
  | { ok: true; id: string; titre: string }
  | { ok: false; message: string; suggestions: string[] };

/** Vérifie qu'un nom saisi correspond bien à un domaine : existant dans le musée ou reconnu. */
export function verifierDomaine(nom: string, existants: { id: string; titre: string }[]): VerificationDomaine {
  const n = normaliser(nom);
  if (!n) return { ok: false, message: "Indique un nom de domaine.", suggestions: [] };
  const existant = existants.find((d) => normaliser(d.titre) === n);
  if (existant) return { ok: true, id: existant.id, titre: existant.titre };
  const reconnu = DOMAINES_RECONNUS.find((d) => normaliser(d) === n);
  if (reconnu) return { ok: true, id: versId(reconnu), titre: reconnu };
  const suggestions = DOMAINES_RECONNUS.filter((d) => {
    const r = normaliser(d);
    return r.includes(n) || n.includes(r) || r.startsWith(n.slice(0, 3));
  }).slice(0, 5);
  return { ok: false, message: `« ${nom.trim()} » n’est pas un nom de domaine reconnu.`, suggestions };
}