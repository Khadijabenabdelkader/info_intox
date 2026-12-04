/**
 * Pilote du test de parité (lancé par backend/tests/test_parite.py) :
 *   node --experimental-strip-types scripts/parite.ts <entree.json>
 * Lit des textes, des jeux d'axes et des jeux d'indices ; écrit sur stdout ce que le moteur du
 * navigateur en calcule. Le test compare au résultat du moteur Python (qui fait foi).
 */
import { readFileSync } from "node:fs";
import { combiner, evaluerFiabilite } from "../src/moteur/fiabilite.ts";
import { construireRapport, MODELE_REGLES } from "../src/moteur/rapport.ts";
import { analyserParRegles } from "../src/moteur/regles.ts";
import type { Affirmation, Axe, Formulation, Incoherence, ModeAnalyse } from "../src/types/analysis.ts";

interface Entree {
  textes: string[];
  formules: { axes: Axe[]; plafond: number | null }[];
  indices: { texte: string; affirmations: Affirmation[]; formulations: Formulation[]; incoherences: Incoherence[]; mode: ModeAnalyse }[];
}

const entree = JSON.parse(readFileSync(process.argv[2], "utf8")) as Entree;

const sortie = {
  rapports: entree.textes.map((t) =>
    construireRapport({ titre: null, texte: t.trim() }, analyserParRegles(t.trim()), MODELE_REGLES, 0, "regles", null),
  ),
  formules: entree.formules.map((f) => combiner(f.axes, "ia", f.plafond)),
  fiabilites: entree.indices.map((x) => evaluerFiabilite(x.texte, x.affirmations, x.formulations, x.incoherences, x.mode)),
};
process.stdout.write(JSON.stringify(sortie));
