/**
 * THE EVIDENCE TRIAL — construction déterministe d'une épreuve à partir d'une fiche.
 *
 * Tout vient de data/fiches.json (via GET /api/fiches/{id}) : l'affirmation, sa
 * preuve attendue et les sources qui portent le même affirmation_id. Aucune IA ne
 * choisit la bonne réponse : les mêmes données donnent toujours la même épreuve.
 *
 * Les trois pièces à conviction :
 * - la pièce PERTINENTE : une mesure directe du dossier si elle existe, sinon la preuve
 *   attendue décrite par la fiche (preuve_attendue) ;
 * - une pièce VOISINE : une vraie source du dossier qui n'est pas une preuve directe
 *   (insuffisante, puis contexte) — sa limite est sa propre note n_etablit_pas ; à
 *   défaut de telle source, un témoignage ;
 * - une DÉCLARATION : la promesse répétée par son promoteur, sans méthode.
 *
 * Si la fiche ne décrit pas la preuve attendue, la correction ne serait pas fondée :
 * l'épreuve n'est pas construite (« Défi en préparation »).
 */
import type { AffirmationFiche, Fiche, Source } from "../../types";

export type GenrePiece = "mesure" | "source_directe" | "voisine" | "temoignage" | "declaration";

export interface Piece {
  cle: GenrePiece;
  titre: string;
  description: string;
  /** Vraie source de la fiche représentée par la pièce, s'il y en a une. */
  source: Source | null;
  pertinente: boolean;
  /** Pourquoi la pièce vérifie, ou non, l'affirmation (fondé sur la fiche). */
  verdict: string;
}

export interface Defi {
  id: string;
  fiche: Fiche;
  affirmation: AffirmationFiche;
  /** Rang de l'affirmation dans la fiche (épreuve n°). */
  numero: number;
  /** Élément concret de l'affirmation visé par la question (chiffre, résultat…). */
  element: string | null;
  question: string;
  pieces: Piece[];
  /** Ce que les sources du dossier établissent réellement. */
  etabli: { texte: string; source: Source }[];
  /** Ce qui reste à vérifier : limites des sources et preuve attendue. */
  aVerifier: { texte: string; origine: string }[];
  /** Une source directe du dossier mesure-t-elle déjà l'affirmation ? */
  mesureeDirectement: boolean;
  lecon: string;
}

export type ResultatDefi = { pret: true; defi: Defi } | { pret: false; fiche: Fiche; affirmation: AffirmationFiche | null; raison: string };

// ------------------------------------------------------------------ outils

/** Premier élément chiffré de l'affirmation : « 8 °C », « 30 % », « 2 000 kWh »… */
export function elementConcret(texte: string): string | null {
  const m = texte.match(/\d[\d\s.,]*(?:\s?(?:°\s?C|%|€|kWh|MWh|kW|km\/h|km|kg|g|m²|m|ans?|jours?|heures?|h|fois|dB))?/u);
  return m ? m[0].trim().replace(/\s+/g, " ") : null;
}

/** Permutation stable dérivée de l'identifiant : la bonne pièce ne tombe pas toujours au même endroit. */
function melanger<T>(liste: T[], graine: string): T[] {
  let h = 2166136261;
  for (const c of graine) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const res = [...liste];
  for (let i = res.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0;
    const j = h % (i + 1);
    [res[i], res[j]] = [res[j], res[i]];
  }
  return res;
}

const minuscule = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const sansPoint = (t: string) => t.replace(/[.\s]+$/, "");

/** Nom de la pièce pertinente, d'après ce que la fiche attend (mots de preuve_attendue). */
function nomDeLaPreuve(attendu: string[]): string {
  const t = attendu.join(" ").toLowerCase();
  if (/compar|avec et sans|témoin|temoin|avant et après|avant\/après/.test(t)) return "Mesures comparatives";
  if (/mesur|protocole|capteur|relev/.test(t)) return "Mesures documentées";
  if (/publication|rapport|étude|etude|essai/.test(t)) return "Étude publiée et reproductible";
  return "Preuve documentée";
}

// ------------------------------------------------------------------ construction

export function construireDefi(fiche: Fiche, affirmationId?: string | null): ResultatDefi {
  // Une affirmation demandée mais absente n'est jamais remplacée par une autre affirmation de la fiche.
  const affirmation = affirmationId ? (fiche.affirmations.find((a) => a.id === affirmationId) ?? null) : (fiche.affirmations[0] ?? null);
  if (!affirmation)
    return {
      pret: false,
      fiche,
      affirmation: null,
      raison: affirmationId ? "Cette affirmation n’appartient pas à la fiche choisie." : "La fiche ne contient aucune affirmation à examiner.",
    };
  const attendu = (affirmation.preuve_attendue ?? []).map((p) => p.trim()).filter(Boolean);
  if (attendu.length === 0)
    return {
      pret: false,
      fiche,
      affirmation,
      raison:
        "La fiche ne décrit pas encore la preuve qui permettrait de vérifier cette affirmation : sans elle, aucune correction fiable ne peut être fixée.",
    };

  // Seules les sources de CETTE affirmation sont utilisées.
  const sources = fiche.sources.filter((s) => s.affirmation_id === affirmation.id);
  const directes = sources.filter((s) => s.directe && (s.type === "support" || s.type === "contradiction"));
  const voisine =
    sources.find((s) => s.type === "insufficient" && !s.directe) ?? sources.find((s) => s.type === "context" && !s.directe) ?? null;

  const element = elementConcret(affirmation.texte);
  const vise = element ? `ce résultat de ${element}` : "cette promesse";
  const question = `Quelle pièce permettrait réellement de vérifier ${vise} ?`;

  // 1. La pièce pertinente
  const nomPreuve = nomDeLaPreuve(attendu);
  const pertinente: Piece = directes[0]
    ? {
        cle: "source_directe",
        titre: "Mesure directe",
        description: `${directes[0].titre} — ${directes[0].editeur}.`,
        source: directes[0],
        pertinente: true,
        verdict: `Cette source mesure directement le résultat annoncé : ${minuscule(sansPoint(directes[0].etablit))}. ${
          directes[0].type === "contradiction" ? "Elle le dément — une mesure directe peut aussi contredire une promesse." : ""
        }`.trim(),
      }
    : {
        cle: "mesure",
        titre: nomPreuve,
        description: attendu[0],
        source: null,
        pertinente: true,
        verdict: `C’est la seule pièce qui confronte ${vise} à des mesures que l’on peut refaire. La fiche précise ce qu’il faudrait réunir : ${attendu
          .map((a) => minuscule(sansPoint(a)))
          .join(" ; ")}.`,
      };

  // 2. La pièce voisine : une vraie source du dossier, qui ne mesure pas ce résultat
  const voisinePiece: Piece = voisine
    ? {
        cle: "voisine",
        titre: voisine.type === "insufficient" ? "Étude voisine" : "Source de contexte",
        description: `${voisine.titre} — ${sansPoint(voisine.etablit)}.`,
        source: voisine,
        pertinente: false,
        verdict: `C’est une vraie source, sérieuse, mais elle ne porte pas sur cette affirmation : ${minuscule(sansPoint(voisine.n_etablit_pas))}. ${
          voisine.type === "insufficient"
            ? "Une étude sur un cas semblable ne prouve pas la promesse d’une invention précise."
            : "Expliquer un principe n’est pas mesurer un résultat."
        }`,
      }
    : {
        cle: "temoignage",
        titre: "Témoignage d’un usager",
        description: `Une personne raconte son expérience : selon elle, « ${sansPoint(affirmation.texte)} ».`,
        source: null,
        pertinente: false,
        verdict: `Un témoignage est sincère mais isolé : sans protocole, sans point de comparaison ni nombre de cas, il ne peut pas établir ${vise}.`,
      };

  // 3. La déclaration du promoteur
  const declaration: Piece = {
    cle: "declaration",
    titre: "Brochure commerciale",
    description: `Le document de présentation de « ${fiche.titre} » affirme : « ${sansPoint(affirmation.texte)} ».`,
    source: null,
    pertinente: false,
    verdict: `La brochure répète la promesse sans dire comment ${vise} aurait été obtenu : une affirmation répétée, même avec assurance, ne se prouve pas elle-même.`,
  };

  const pieces = melanger([pertinente, voisinePiece, declaration], affirmation.id);

  const etabli = sources.map((s) => ({ texte: s.etablit, source: s }));
  const aVerifier = [
    ...attendu.map((t) => ({ texte: t, origine: "Preuve attendue par la fiche" })),
    ...sources.map((s) => ({ texte: s.n_etablit_pas, origine: `Limite de « ${s.titre} »` })),
  ];

  const lecon = directes.length
    ? "Une affirmation se vérifie par une mesure directe de ce qu’elle annonce, dans les conditions où elle l’annonce."
    : voisine
      ? "Une affirmation précise se vérifie par une mesure directe et comparable : ni sa répétition, ni une source voisine ne suffisent. Sans cette mesure, elle reste non vérifiée — pas fausse."
      : "Une affirmation précise se vérifie par une mesure directe et comparable : ni sa répétition, ni un témoignage ne suffisent. Sans cette mesure, elle reste non vérifiée — pas fausse.";

  return {
    pret: true,
    defi: {
      id: `${fiche.id}:${affirmation.id}`,
      fiche,
      affirmation,
      numero: fiche.affirmations.indexOf(affirmation) + 1,
      element,
      question,
      pieces,
      etabli,
      aVerifier,
      mesureeDirectement: directes.length > 0,
      lecon,
    },
  };
}
