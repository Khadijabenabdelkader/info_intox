import type { Affirmation, Formulation } from "../../types";

interface Props {
  texte: string;
  affirmations: Affirmation[];
  formulations: Formulation[];
  actif: number | null;
  onSurvol: (id: number | null) => void;
  onChoisir?: (id: number) => void;
}

/**
 * Le texte soumis, tel quel, avec ses passages vérifiés :
 * - affirmations : teinte de laiton, numérotées (cliquables si onChoisir est fourni) ;
 * - formulations sensationnalistes ou généralisantes : soulignement ondulé vermillon.
 * Les positions viennent du serveur, qui les a retrouvées mot pour mot.
 */
export default function TexteAnnote({ texte, affirmations, formulations, actif, onSurvol, onChoisir }: Props) {
  const bornes = new Set([0, texte.length]);
  for (const p of [...affirmations.map((a) => a.passage), ...formulations.map((f) => f.passage)]) {
    bornes.add(p.debut);
    bornes.add(p.fin);
  }
  const points = [...bornes].sort((a, b) => a - b);

  return (
    <p className="font-serif text-[1.45rem]/[1.55] whitespace-pre-wrap text-os-2">
      {points.slice(0, -1).map((debut, i) => {
        const fin = points[i + 1];
        const morceau = texte.slice(debut, fin);
        const aff = affirmations.find((a) => a.passage.debut <= debut && a.passage.fin >= fin);
        const form = formulations.find((f) => f.passage.debut <= debut && f.passage.fin >= fin);
        if (!aff && !form) return <span key={debut}>{morceau}</span>;

        const soulignement = form
          ? "underline decoration-vermillon decoration-wavy decoration-1 underline-offset-[5px]"
          : "";
        const teinte = aff
          ? `text-os transition-colors duration-300 ${actif === aff.id ? "bg-laiton/30" : "bg-laiton/10"} ${
              onChoisir ? "cursor-pointer hover:bg-laiton/25" : ""
            }`
          : "bg-transparent text-os";
        return (
          <mark
            key={debut}
            className={`${teinte} ${soulignement} box-decoration-clone`}
            onMouseEnter={aff ? () => onSurvol(aff.id) : undefined}
            onMouseLeave={aff ? () => onSurvol(null) : undefined}
            onClick={aff && onChoisir ? () => onChoisir(aff.id) : undefined}
          >
            {aff && aff.passage.debut === debut && (
              <sup className="mr-0.5 font-mono text-[0.6rem] font-medium text-laiton-clair">{aff.id}</sup>
            )}
            {morceau}
          </mark>
        );
      })}
    </p>
  );
}
