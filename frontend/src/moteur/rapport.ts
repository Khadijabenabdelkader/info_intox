/**
 * Assemblage du rapport : jumeau de analysis_service.py, math_engine.py (evaluer,
 * synthetiser) et claim_extractor.py (entités, formulations, incohérences).
 * Règle d'or conservée : rien n'est cité s'il n'est pas retrouvé dans le texte.
 */
import type {
  Affirmation,
  AnalyzeResponse,
  Critere,
  Entite,
  EvaluationDocumentaire,
  Formulation,
  Incoherence,
  ModeAnalyse,
  Passage,
  Repli,
  Synthese,
} from "../types/analysis.ts";
import methode from "./methode.json" with { type: "json" };
import type { AnalyseBrute, IndiceBrut } from "./regles.ts";
import { ANNEE, chevauche, generalisation, localiser, NOMBRE, trouverTous } from "./texte.ts";
import { evaluerFiabilite } from "./fiabilite.ts";

export const AVERTISSEMENT =
  "Ce résultat mesure la documentation présente dans le texte, pas la probabilité que l'affirmation soit vraie.";
export const MODELE_REGLES = "règles locales";

const accord = (score: number) => (score === 1 ? "élément documenté" : "éléments documentés");

/** Jumeau de math_engine.evaluer. */
export function evaluer(aff: AnalyseBrute["affirmations"][number], passageAff: Passage, texte: string): EvaluationDocumentaire {
  const criteres: Critere[] = [];
  for (const d of methode.criteres) {
    const ind = aff[d.cle as "source" | "methode" | "portee"] as IndiceBrut;
    const base = { cle: d.cle as Critere["cle"], libelle: d.libelle, question: d.question, neutre: false };

    if (!(ind.present && ind.extrait)) {
      let explication = d.si_absent;
      if (ind.remarque) explication += ` ${ind.remarque}`;
      const mot = d.cle === "portee" ? generalisation(passageAff.texte) : null;
      if (mot) explication += ` Le mot « ${mot} » étend l’affirmation sans la délimiter.`;
      criteres.push({ ...base, documente: false, passage: null, explication, non_verifie: false });
      continue;
    }

    const preuve = localiser(ind.extrait, texte);
    if (preuve === null) {
      criteres.push({
        ...base,
        documente: false,
        passage: null,
        non_verifie: true,
        explication:
          "Le modèle a signalé cet élément, mais le passage qu’il cite est introuvable dans le texte : il n’est donc pas compté.",
      });
      continue;
    }

    const mot = d.cle === "portee" ? generalisation(preuve.texte) : null;
    if (mot) {
      criteres.push({
        ...base,
        documente: false,
        passage: preuve,
        non_verifie: false,
        explication: `« ${preuve.texte} » généralise au lieu de délimiter : le mot « ${mot} » ne précise ni lieu, ni période, ni nombre de cas mesurés.`,
      });
      continue;
    }

    criteres.push({
      ...base,
      documente: true,
      passage: preuve,
      non_verifie: false,
      explication: ind.explication.trim() || "Le texte fournit cet élément.",
    });
  }
  const score = criteres.filter((c) => c.documente).length;
  return {
    score,
    total: methode.criteres.length,
    libelle: `${score}/${methode.criteres.length} ${accord(score)}`,
    criteres,
    manquants: criteres.filter((c) => !c.documente).map((c) => c.libelle),
  };
}

/** Jumeau de math_engine.synthetiser. */
export function synthetiser(evaluations: EvaluationDocumentaire[]): Synthese {
  const n = evaluations.length;
  const documentes = evaluations.reduce((t, e) => t + e.score, 0);
  const possibles = n * methode.criteres.length;
  const libelle =
    n === 0
      ? "Aucune affirmation factuelle vérifiable n’a été extraite du texte."
      : `${documentes}/${possibles} ${accord(documentes)} sur ${n} affirmation${n > 1 ? "s" : ""}`;
  return { affirmations: n, elements_documentes: documentes, elements_possibles: possibles, libelle };
}

// --------------------------------------------------------------------------- claim_extractor

function entitesVerifiees(valeurs: string[], texte: string, rejets: string[], categorie: string): Entite[] {
  const res: Entite[] = [];
  for (const v of valeurs) {
    const p = localiser(v, texte);
    if (p === null) rejets.push(`${categorie} « ${v} » écarté : absent du texte.`);
    else if (!chevauche(p, res.map((e) => e.passage))) res.push({ valeur: p.texte, passage: p });
  }
  return res;
}

const parDebut = <T extends { passage: Passage }>(xs: T[]) => [...xs].sort((a, b) => a.passage.debut - b.passage.debut);

function extraireEntites(llm: AnalyseBrute, texte: string, rejets: string[]) {
  const dates = entitesVerifiees(llm.entites.dates, texte, rejets, "Date");
  const nombres = entitesVerifiees(llm.entites.nombres, texte, rejets, "Nombre");
  for (const m of trouverTous(ANNEE, texte)) {
    const p = { texte: m[0], debut: m.index, fin: m.index + m[0].length };
    if (!chevauche(p, dates.map((e) => e.passage))) dates.push({ valeur: p.texte, passage: p });
  }
  for (const m of trouverTous(NOMBRE, texte)) {
    const brut = m[0].trim();
    const p = { texte: brut, debut: m.index, fin: m.index + brut.length };
    if (!chevauche(p, [...nombres, ...dates].map((e) => e.passage))) nombres.push({ valeur: p.texte, passage: p });
  }
  return {
    dates: parDebut(dates),
    nombres: parDebut(nombres),
    lieux: entitesVerifiees(llm.entites.lieux, texte, rejets, "Lieu"),
    noms_propres: entitesVerifiees(llm.entites.noms_propres, texte, rejets, "Nom propre"),
  };
}

function extraireFormulations(llm: AnalyseBrute, texte: string, rejets: string[]): Formulation[] {
  const res: Formulation[] = [];
  for (const f of llm.formulations) {
    const p = localiser(f.extrait, texte);
    if (p === null) rejets.push(`Formulation « ${f.extrait} » écartée : absente du texte.`);
    else if (!chevauche(p, res.map((r) => r.passage))) res.push({ type: f.type, passage: p, explication: f.explication.trim() });
  }
  return parDebut(res);
}

function extraireIncoherences(llm: AnalyseBrute, texte: string, rejets: string[]): Incoherence[] {
  const res: Incoherence[] = [];
  for (const inc of llm.incoherences) {
    const passages = inc.extraits.map((e) => localiser(e, texte)).filter((p): p is Passage => p !== null);
    if (inc.extraits.length && !passages.length) {
      rejets.push(`Incohérence « ${inc.description} » écartée : extraits introuvables.`);
      continue;
    }
    res.push({ description: inc.description.trim(), passages });
  }
  return res;
}

// --------------------------------------------------------------------------- analysis_service

export function construireRapport(
  demande: { titre?: string | null; texte: string },
  llm: AnalyseBrute,
  modele: string,
  dureeMs: number,
  mode: ModeAnalyse,
  repli: Repli | null,
): AnalyzeResponse {
  const texte = demande.texte;
  const rejets: string[] = [];
  const affirmations: Affirmation[] = [];
  for (const brute of llm.affirmations) {
    const p = localiser(brute.extrait, texte);
    if (p === null) {
      rejets.push(`Affirmation « ${brute.enonce} » écartée : son extrait est introuvable dans le texte.`);
      continue;
    }
    if (affirmations.some((a) => a.passage.debut === p.debut && a.passage.fin === p.fin)) continue;
    affirmations.push({ id: affirmations.length + 1, enonce: brute.enonce.trim(), passage: p, evaluation: evaluer(brute, p, texte) });
  }
  const formulations = extraireFormulations(llm, texte, rejets);
  const incoherences = extraireIncoherences(llm, texte, rejets);
  const entites = extraireEntites(llm, texte, rejets);
  return {
    titre: demande.titre?.trim() || null,
    texte,
    resume: llm.resume.trim(),
    affirmations,
    entites,
    formulations,
    incoherences,
    a_verifier: llm.a_verifier
      .filter((v) => v.element.trim())
      .map((v) => ({ element: v.element.trim(), raison: v.raison.trim() })),
    synthese: synthetiser(affirmations.map((a) => a.evaluation)),
    controle: { extraits_rejetes: rejets.length, details: rejets },
    preuves: [],
    modele,
    duree_ms: dureeMs,
    avertissement: AVERTISSEMENT,
    mode,
    repli,
    fiabilite: evaluerFiabilite(texte, affirmations, formulations, incoherences, mode),
  };
}