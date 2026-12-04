/**
 * Dérivations d'affichage du rapport d'investigation.
 *
 * Tout ce qui est montré au visiteur est calculé ici à partir de la réponse réelle de
 * POST /api/analyze : aucun score, aucune source, aucune preuve n'est inventé. Les
 * relations (soutien, contexte…) sont établies par les positions des passages dans le
 * texte, déjà vérifiées par le serveur. Le verdict est composé par des règles
 * explicites, sans nouvel appel au modèle.
 */
import type { Affirmation, AnalyzeResponse, CleCritere, Critere, Entite, EvidenceMap, Passage, Rattachement, StatutPreuve } from "../../../types";

export const chevauche = (a: Passage, b: Passage) => a.debut < b.fin && b.debut < a.fin;

// --------------------------------------------------------------------------- chapitres repliés

export const EVENEMENT_OUVRIR_CHAPITRE = "ouvrir-chapitre";

/** Demande l'ouverture d'un chapitre replié du rapport (ex. depuis le rail des chapitres). */
export const ouvrirChapitre = (id: string) =>
  window.dispatchEvent(new CustomEvent(EVENEMENT_OUVRIR_CHAPITRE, { detail: id }));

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

/** Identifiant de position d'un passage : début et fin, uniques dans le texte soumis. */
export const position = (p: Passage) => `${p.debut}-${p.fin}`;

/**
 * Retire les doublons exacts (même catégorie, même passage). Le modèle peut renvoyer
 * deux fois le même repère ; l'afficher deux fois n'apporte rien et casserait l'unicité
 * des clés React.
 */
export function sansDoublons<T extends { passage: Passage }>(liste: T[], categorie: (x: T) => string = () => "") {
  const vus = new Set<string>();
  return liste.filter((x) => {
    const cle = `${categorie(x)}:${position(x.passage)}`;
    if (vus.has(cle)) return false;
    vus.add(cle);
    return true;
  });
}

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
  const consultees = r.verification?.sources_consultees ?? [];
  const nePasAffirmer: string[] = [
    consultees.length
      ? "Que les affirmations non vérifiées sont fausses : l’absence d’une information dans les sources consultées n’est pas une preuve de fausseté."
      : "Que ces affirmations sont vraies ou fausses : le laboratoire mesure la documentation présente dans le texte, pas la vérité.",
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
  for (const a of r.affirmations) {
    const v = a.verification;
    if (!v || v.statut === "non_verifiable") continue;
    affirmer.push(`Confrontée aux sources consultées, l’affirmation ${numeroAff(a)} est « ${v.statut_libelle} » : ${v.justification}`);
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

  const referenceConsultee = (r.references ?? []).some((x) => x.statut === "resolue");
  if (referenceConsultee)
    nePasAffirmer.push("Que tout le texte est exact : seuls les éléments listés ont été confrontés aux sources, un par un, et une source peut elle-même se tromper.");
  else if (r.affirmations.some((a) => a.evaluation.criteres.some((c) => c.cle === "source" && c.documente)))
    nePasAffirmer.push("Que la source citée existe et dit bien cela : elle est nommée dans le texte, mais n’a pas pu être consultée.");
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

// --------------------------------------------------------------------------- statut de vérification

/**
 * Statut de vérification d'une affirmation. Il ne vient QUE du dossier de sources du
 * musée (Rattachement renvoyé par le serveur) : sans dossier, l'affirmation n'a été
 * confrontée à aucune source extérieure, elle est donc « non vérifiée » — ce qui ne
 * dit rien de sa fausseté. « Contredite » ou « sources contradictoires » ne sont
 * jamais déduits du texte seul.
 */
export const ETATS: Record<StatutPreuve, { nom: string; sens: string; texte: string; bordure: string; trait: string }> = {
  etayee: {
    nom: "Étayée",
    sens: "Des mesures directes du dossier de sources vont dans son sens.",
    texte: "text-laiton-clair",
    bordure: "border-laiton-clair",
    trait: "#f1d08c",
  },
  partiellement_etayee: {
    nom: "Partiellement étayée",
    sens: "Une partie seulement de ce qu’elle annonce est mesurée par les sources du dossier.",
    texte: "text-os",
    bordure: "border-os-2",
    trait: "#e7edf6",
  },
  contredite: {
    nom: "Contredite",
    sens: "Une mesure directe du dossier de sources va contre elle.",
    texte: "text-vermillon",
    bordure: "border-vermillon",
    trait: "#ff5c3d",
  },
  contestee: {
    nom: "Sources contradictoires",
    sens: "Les mesures directes du dossier ne s’accordent pas : certaines la soutiennent, d’autres la démentent.",
    texte: "text-os",
    bordure: "border-os-2",
    trait: "#e7edf6",
  },
  non_verifiee: {
    nom: "Non vérifiée",
    sens: "Aucune source directe ne la mesure. Ce n’est pas une preuve qu’elle est fausse : la vérification reste à faire.",
    texte: "text-cyan-pale",
    bordure: "border-cyan/60",
    trait: "#5fe3ff",
  },
};

export const ORDRE_ETATS: StatutPreuve[] = ["etayee", "partiellement_etayee", "contestee", "contredite", "non_verifiee"];

export interface EtatPiece {
  statut: StatutPreuve;
  lien: Rattachement | null;
  origine: string;
}

export function etatPiece(a: Affirmation, r: AnalyzeResponse): EtatPiece {
  const lien = r.preuves?.find((p) => p.affirmation_id === a.id) ?? null;
  return lien
    ? { statut: lien.statut, lien, origine: `Selon le dossier de sources du musée : ${lien.libelle} d’après les sources.` }
    : {
        statut: "non_verifiee",
        lien: null,
        origine: "Aucun dossier de sources n’est rattaché : l’affirmation n’a été confrontée à aucune source extérieure.",
      };
}

/** Le passage d'origine dans son voisinage réel, coupé aux mots. */
export function voisinage(texte: string, p: Passage, marge = 160) {
  let d = Math.max(0, p.debut - marge);
  let f = Math.min(texte.length, p.fin + marge);
  if (d > 0) {
    const espace = texte.indexOf(" ", d);
    if (espace !== -1 && espace < p.debut) d = espace + 1;
  }
  if (f < texte.length) {
    const espace = texte.lastIndexOf(" ", f);
    if (espace > p.fin) f = espace;
  }
  return {
    avant: `${d > 0 ? "… " : ""}${texte.slice(d, p.debut)}`,
    dedans: texte.slice(p.debut, p.fin),
    apres: `${texte.slice(p.fin, f)}${f < texte.length ? " …" : ""}`,
  };
}

// --------------------------------------------------------------------------- instrument de mesure

export type Niveau = "documente" | "signale" | "absent";

/** Une ligne de l'instrument : un critère, tel que le serveur l'a évalué. */
export interface Mesure {
  cle: CleCritere;
  libelle: string;
  niveau: Niveau;
  question?: string;
  justification: string | null;
  origine?: string | null;
  explication: string;
  manque: string | null;
}

/** Ce qu'il faudrait apporter pour remplir chaque critère (explication fixe, pas une donnée). */
export const MANQUE: Record<CleCritere, string> = {
  source: "Le nom de l’étude, de l’organisme ou de la publication qui a établi le résultat.",
  methode: "La façon dont le résultat a été obtenu : instrument, protocole, durée, point de comparaison.",
  portee: "Les limites du résultat : où, quand, sur combien de cas il a été constaté.",
};

export const mesuresDuTexte = (a: Affirmation): Mesure[] =>
  a.evaluation.criteres.map((c) => ({
    cle: c.cle,
    libelle: c.libelle,
    niveau: c.documente ? "documente" : c.non_verifie ? "signale" : "absent",
    question: c.question,
    justification: c.documente ? (c.passage?.texte ?? null) : null,
    origine: c.documente ? "Retrouvé mot pour mot dans le texte soumis" : null,
    explication: c.explication,
    manque: c.documente ? null : MANQUE[c.cle],
  }));

export const mesuresDesSources = (carte: EvidenceMap): Mesure[] =>
  carte.evaluation.criteres.map((c) => ({
    cle: c.cle,
    libelle: c.libelle,
    niveau: c.documente ? "documente" : "absent",
    justification: c.documente ? c.extrait : null,
    origine: c.documente ? (carte.sources.find((s) => s.id === c.source_id)?.titre ?? null) : null,
    explication: c.explication,
    manque: c.documente ? null : `Dans une source directe : ${MANQUE[c.cle].charAt(0).toLowerCase()}${MANQUE[c.cle].slice(1)}`,
  }));

// --------------------------------------------------------------------------- mémoire de l'enquête

export interface Element {
  texte: string;
  origine: string;
}

/** Ce qui soutient, ce qui contredit, les limites : tout vient du texte ou du dossier réel. */
export function memoireDe(a: Affirmation, r: AnalyzeResponse, carte: EvidenceMap | null) {
  const soutiens: Element[] = a.evaluation.criteres
    .filter((c) => c.documente && c.passage)
    .map((c) => ({ texte: `« ${c.passage!.texte} »`, origine: `${c.libelle} · dans le texte` }));
  const contradictions: Element[] = r.incoherences
    .filter((inc) => inc.passages.some((p) => chevauche(p, a.passage)))
    .map((inc) => ({ texte: inc.description, origine: "Incohérence interne au texte" }));
  const limites: string[] = a.evaluation.criteres
    .filter((c) => !c.documente)
    .map((c) => (c.non_verifie ? `${c.libelle} : signalée par le modèle, mais introuvable dans le texte.` : `${c.libelle} : absente du texte.`));

  if (carte) {
    for (const s of carte.sources) {
      if (s.type === "support") soutiens.push({ texte: s.etablit, origine: `${s.titre} · mesure favorable` });
      if (s.type === "contradiction") contradictions.push({ texte: s.etablit, origine: `${s.titre} · mesure contraire` });
    }
    limites.push(...carte.synthese.limites);
  } else {
    limites.push("Aucune source extérieure n’a été consultée pour cette affirmation.");
  }
  const reste = [
    ...a.evaluation.criteres.filter((c) => !c.documente).map((c) => `${c.libelle} — ${MANQUE[c.cle]}`),
    ...(carte?.synthese.a_verifier ?? []),
  ];
  return { soutiens, contradictions, limites, reste };
}
