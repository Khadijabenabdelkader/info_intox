/**
 * Pilote du test de parité (lancé par backend/tests/test_parite.py) :
 *   node scripts/parite.ts <entree.json>
 * Lit des textes, des jeux d'axes et des rapports IA ; écrit sur stdout ce que le moteur
 * du navigateur en calcule. Le test compare au résultat du moteur Python.
 * Node ≥ 22.18 exécute ce fichier TypeScript tel quel (types effacés).
 */
import { readFileSync } from "node:fs";
import { combiner, evaluerFiabilite } from "../src/moteur/fiabilite.ts";
import { construireRapport, MODELE_REGLES } from "../src/moteur/rapport.ts";
import { analyserParRegles } from "../src/moteur/regles.ts";
import type { AnalyzeResponse, Axe } from "../src/types/analysis.ts";

interface Entree {
  textes: string[];
  formules: Axe[][];
  rapports_ia: AnalyzeResponse[];
}

const entree = JSON.parse(readFileSync(process.argv[2], "utf8")) as Entree;

const sortie = {
  rapports: entree.textes.map((t) =>
    construireRapport({ titre: null, texte: t.trim() }, analyserParRegles(t.trim()), MODELE_REGLES, 0, "regles", null),
  ),
  formules: entree.formules.map((axes) => combiner(axes, "ia")),
  fiabilites_ia: entree.rapports_ia.map((r) =>
    evaluerFiabilite(r.texte, r.affirmations, r.formulations, r.incoherences, "ia"),
  ),
};
process.stdout.write(JSON.stringify(sortie));