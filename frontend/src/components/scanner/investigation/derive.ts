/**
 * Dérivations d'affichage du rapport d'investigation.
 *
 * Tout ce qui est montré au visiteur est calculé ici à partir de la réponse réelle de
 * POST /api/analyze : aucun score, aucune source, aucune preuve n'est inventé. Les
 * relations (soutien, contexte…) sont établies par les positions des passages dans le
 * texte, déjà vérifiées par le serveur. Le verdict est composé par des règles
 * explicites, sans nouvel appel au modèle.
 */
import type { Affirmation, AnalyzeResponse, CleCritere, Critere, Entite, Passage } from "../../../types";

export const chevauche = (a: Passage, b: Passage) => a.debut < b.fin && b.debut < a.fin;

const joindre = (mots: string[]) =>
  mots.length <= 1 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`;

// --------------------------------------------------------------------------- statut

export type Statut = "documentee" | "partielle" | "non_documentee";

export const statutDe = (score: number, total: number): Statut =>
  score >= total ? "documentee" : score === 0 ? "non_documentee" : "partielle";

export const STATUTS: Record<Statut, { singulier: string; pluriel: string; court: string }> = {
  documentee: { singulier: "Affirmation documentée", pluriel: "Affirmations documentées", court: "Documentée" },
  partielle: { singulier: "Documentation partielle", pluriel: "Documentation partielle", court: "Partielle" },
  non_documentee: { singulier: "Promesse non documentée", pluriel: "Promesses non documentées", court: "Non documentée" },
};

/** Couleur d'accent par statut (classes Tailwind complètes, détectables). */
export const TEINTE: Record<Statut, { texte: string; bordure: string; fond: string }> = {
  documentee: { texte: "text-laiton-clair", bordure: "border-laiton-clair", fond: "bg-laiton-clair" },
  partielle: { texte: "text-os", bordure: "border-os-2", fond: "bg-os-2" },
  non_documentee: { texte: "text-vermillon", bordure: "border-vermillon", fond: "bg-vermillon" },
};

export function statutGlobal(r: AnalyzeResponse): Statut | null {
  if (r.affirmations.length === 0) return null;
  return statutDe(r.synthese.elements_documentes, r.synthese.elements_possibles);
}

export const statutAffirmation = (a: Affirmation) => statutDe(a.evaluation.score, a.evaluation.total);

// --------------------------------------------------------------------------- phrases

const PRESENT: Record<CleCritere, string> = {
  source: "cite une source identifiable",
  methode: "explique sa méthode",
  portee: "précise sa portée",
};
const ABSENT: Record<CleCritere, string> = {
  source: "ne nomme aucune source identifiable",
  methode: "n’explique pas sa méthode",
  portee: "ne délimite pas sa portée",
};

/** « cite une source identifiable, mais n’explique pas sa méthode… » d'après les critères réels. */
export function phraseCriteres(a: Affirmation): string {
  const ok = a.evaluation.criteres.filter((c) => c.documente).map((c) => PRESENT[c.cle]);
  const ko = a.evaluation.criteres.filter((c) => !c.documente).map((c) => ABSENT[c.cle]);
  if (ok.length === 0) return "n’avance ni source identifiable, ni méthode, ni portée délimitée";
  if (ko.length === 0) return joindre(ok);
  return `${joindre(ok)}, mais ${joindre(ko)}`;
}

export const numeroAff = (a: Affirmation) => String(a.id).padStart(2, "0");

// --------------------------------------------------------------------------- dissection

export type GenreFragment =
  | "nombre"
  | "date"
  | "lieu"
  | "nom"
  | "generalisation"
  | "sensationnalisme"
  | "critere";

export interface Fragment {
  id: string;
  genre: GenreFragment;
  libelle: string;
  valeur: string;
  passage: Passage;
  note: string;
  documente?: boolean;
}

const NOTES_ENTITE: Record<"nombre" | "date" | "lieu" | "nom", [string, string]> = {
  nombre: ["Valeur chiffrée", "Un chiffre engage : il suppose une mesure que l’on doit pouvoir refaire."],
  date: ["Repère temporel", "Une date situe l’affirmation : elle aide à retrouver la mesure d’origine."],
  lieu: ["Repère géographique", "Un lieu délimite l’endroit où l’affirmation aurait été établie."],
  nom: ["Nom propre", "Une personne ou une organisation nommée : une piste pour remonter à l’origine."],
};

/** Éléments analysés situés DANS le passage de l'affirmation (positions réelles). */
export function fragmentsDe(a: Affirmation, r: AnalyzeResponse): Fragment[] {
  const dedans = (p: Passage) => chevauche(p, a.passage);
  const res: Fragment[] = [];
  const entites = (liste: Entite[], genre: keyof typeof NOTES_ENTITE) =>
    liste.filter((e) => dedans(e.passage)).forEach((e) =>
      res.push({
        id: `${genre}-${e.passage.debut}`,
        genre,
        libelle: NOTES_ENTITE[genre][0],
        valeur: e.valeur,
        passage: e.passage,
        note: NOTES_ENTITE[genre][1],
      }),
    );
  entites(r.entites.nombres, "nombre");
  entites(r.entites.dates, "date");
  entites(r.entites.lieux, "lieu");
  entites(r.entites.noms_propres, "nom");
  r.formulations.filter((f) => dedans(f.passage)).forEach((f) =>
    res.push({
      id: `formulation-${f.passage.debut}`,
      genre: f.type,
      libelle: f.type === "generalisation" ? "Généralisation" : "Sensationnalisme",
      valeur: f.passage.texte,
      passage: f.passage,
      note: f.explication || "Formulation qui amplifie l’affirmation au-delà de ce qui est montré.",
    }),
  );
  a.evaluation.criteres.forEach((c) => {
    if (c.passage && dedans(c.passage))
      res.push({
        id: `critere-${c.cle}`,
        genre: "critere",
        libelle: c.libelle,
        valeur: c.passage.texte,
        passage: c.passage,
        note: c.explication,
        documente: c.documente,
      });
  });
  return res.sort((x, y) => x.passage.debut - y.passage.debut || y.passage.fin - x.passage.fin);
}

// --------------------------------------------------------------------------- carte des preuves

export type Relation = "soutien" | "contradiction" | "contexte" | "insuffisant";

export const RELATIONS: Record<Relation, { nom: string; definition: string }> = {
  soutien: { nom: "Soutien", definition: "Un passage du texte documente l’affirmation." },
  contradiction: { nom: "Contradiction", definition: "Le texte se contredit à l’endroit de l’affirmation." },
  contexte: { nom: "Contexte", definition: "Un repère ou une formulation qui situe l’affirmation, sans la prouver." },
  insuffisant: { nom: "Preuve insuffisante", definition: "Un élément de documentation attendu manque." },
};

export interface Indice {
  id: string;
  relation: Relation;
  titre: string;
  extrait: string | null;
  detail: string;
}

export function indicesDe(a: Affirmation, r: AnalyzeResponse): Indice[] {
  const res: Indice[] = [];
  for (const c of a.evaluation.criteres) {
    if (c.documente && c.passage)
      res.push({ id: `s-${c.cle}`, relation: "soutien", titre: c.libelle, extrait: c.passage.texte, detail: c.explication });
  }
  r.incoherences.forEach((inc, i) => {
    const lie = inc.passages.find((p) => chevauche(p, a.passage));
    if (lie)
      res.push({ id: `x-${i}`, relation: "contradiction", titre: "Incohérence interne", extrait: lie.texte, detail: inc.description });
  });
  for (const f of fragmentsDe(a, r)) {
    if (f.genre !== "critere")
      res.push({ id: `c-${f.id}`, relation: "contexte", titre: `${f.libelle} · ${f.valeur}`, extrait: f.passage.texte, detail: f.note });
  }
  for (const c of a.evaluation.criteres) {
    if (!c.documente)
      res.push({
        id: `i-${c.cle}`,
        relation: "insuffisant",
        titre: c.non_verifie ? `${c.libelle} · signalée, introuvable` : `${c.libelle} · absente`,
        extrait: c.passage?.texte ?? null,
        detail: c.explication,
      });
  }
  return res;
}

/** Incohérences qui ne touchent aucune affirmation : relevées au niveau du texte entier. */
export const incoherencesDuTexte = (r: AnalyzeResponse) =>
  r.incoherences.filter((inc) => !r.affirmations.some((a) => inc.passages.some((p) => chevauche(p, a.passage))));

// --------------------------------------------------------------------------- lacunes

export interface Lacune {
  affirmation: Affirmation;
  critere: Critere;
}

export const lacunesDe = (r: AnalyzeResponse): Lacune[] =>
  r.affirmations.flatMap((a) =>
    a.evaluation.criteres.filter((c) => !c.documente).map((critere) => ({ affirmation: a, critere })),
  );

// --------------------------------------------------------------------------- verdict

export interface Verdict {
  titre: string;
  constat: string;
  affirmer: string[];
  nePasAffirmer: string[];
}

export function verdictDe(r: AnalyzeResponse): Verdict {
  const n = r.affirmations.length;
  const statut = statutGlobal(r);
  const pluriel = n > 1;

  const affirmer: string[] = [];
  const nePasAffirmer: string[] = [
    "Que ces affirmations sont vraies ou fausses : le laboratoire mesure la documentation présente dans le texte, pas la vérité.",
  ];

  if (n === 0) {
    affirmer.push(
      "Le texte ne contient aucune affirmation factuelle que le laboratoire ait pu isoler et retrouver mot pour mot.",
    );
  }
  for (const a of r.affirmations) {
    affirmer.push(
      `L’affirmation ${numeroAff(a)} — « ${a.enonce} » — ${phraseCriteres(a)} (${a.evaluation.libelle}).`,
    );
  }
  for (const p of r.preuves ?? []) {
    const a = r.affirmations.find((x) => x.id === p.affirmation_id);
    if (!a) continue;
    affirmer.push(
      `D’après le dossier de sources du musée (Carte des preuves), l’affirmation ${numeroAff(a)} est classée « ${p.statut_libelle} » (${p.libelle}).`,
    );
    if (p.statut === "non_verifiee")
      nePasAffirmer.push(
        `Que le résultat de l’affirmation ${numeroAff(a)} a été mesuré : aucune source directe du dossier ne le mesure — les sources de contexte expliquent un principe, sans prouver ce chiffre.`,
      );
  }
  if (r.formulations.length > 0) {
    const exemples = r.formulations.slice(0, 2).map((f) => `« ${f.passage.texte} »`);
    affirmer.push(
      `Le texte emploie ${r.formulations.length} formulation${r.formulations.length > 1 ? "s" : ""} qui amplifie${
        r.formulations.length > 1 ? "nt" : ""
      } ou généralise${r.formulations.length > 1 ? "nt" : ""} : ${joindre(exemples)}.`,
    );
  }
  if (n > 0)
    affirmer.push(
      r.incoherences.length === 0
        ? "Aucune contradiction interne n’a été repérée dans le texte."
        : `${r.incoherences.length} incohérence${r.incoherences.length > 1 ? "s" : ""} interne${
            r.incoherences.length > 1 ? "s" : ""
          } appelle${r.incoherences.length > 1 ? "nt" : ""} une lecture attentive.`,
    );
  if (r.controle.extraits_rejetes > 0)
    affirmer.push(
      `${r.controle.extraits_rejetes} élément${r.controle.extraits_rejetes > 1 ? "s" : ""} proposé${
        r.controle.extraits_rejetes > 1 ? "s" : ""
      } par le modèle ${r.controle.extraits_rejetes > 1 ? "ont" : "a"} été écarté${
        r.controle.extraits_rejetes > 1 ? "s" : ""
      }, faute d’être retrouvé${r.controle.extraits_rejetes > 1 ? "s" : ""} dans le texte.`,
    );

  if (r.affirmations.some((a) => a.evaluation.criteres.some((c) => c.cle === "source" && c.documente)))
    nePasAffirmer.push("Que la source citée existe et dit bien cela : elle est nommée dans le texte, mais n’a pas été consultée.");
  if (r.a_verifier.length > 0)
    nePasAffirmer.push(
      `Ce que diraient des sources extérieures : ${r.a_verifier.length} point${r.a_verifier.length > 1 ? "s" : ""} reste${
        r.a_verifier.length > 1 ? "nt" : ""
      } à vérifier hors du texte.`,
    );
  if (statut === "non_documentee")
    nePasAffirmer.push("Que la promesse est fausse : elle n’est simplement pas étayée par ce texte.");

  return {
    titre: statut ? (pluriel ? STATUTS[statut].pluriel : STATUTS[statut].singulier) : "Rien à instruire",
    constat: n === 0 ? r.synthese.libelle : `${r.synthese.libelle}.`,
    affirmer,
    nePasAffirmer,
  };
}

/** Horodatage du musée (l'année du coffre, l'heure réelle de l'examen). */
export function horodatage(d = new Date()) {
  const p = (x: number) => String(x).padStart(2, "0");
  return `2046.${p(d.getMonth() + 1)}.${p(d.getDate())} — ${p(d.getHours())}:${p(d.getMinutes())}`;
}
