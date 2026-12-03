import { m } from "framer-motion";
import { useState } from "react";
import type { Affirmation, AnalyzeResponse } from "../../../types";
import Instrument from "../../verite/Instrument";
import Chapitre, { SelecteurPieces } from "./Chapitre";
import type { DossierDe } from "./dossiers";
import { mesuresDesSources, mesuresDuTexte, numeroAff, phraseCriteres } from "./derive";

interface Props {
  r: AnalyzeResponse;
  a: Affirmation | null;
  dossierDe: DossierDe;
  onChoisir: (id: number) => void;
}

/**
 * Le niveau de preuve, mesuré par l'instrument : d'abord dans le texte soumis, puis —
 * si le serveur a rattaché un dossier — d'après les sources du musée.
 */
export default function Evaluation({ r, a, dossierDe, onChoisir }: Props) {
  const [mode, setMode] = useState<"texte" | "sources">("texte");
  const dossier = a ? dossierDe(a.id) : null;
  const carte = dossier?.carte ?? null;
  const vue = mode === "sources" && carte ? "sources" : "texte";

  return (
    <Chapitre
      id="dossier-evaluation"
      numero="05"
      repliable
      code="Instrument de mesure"
      titre={
        <>
          Le niveau de <em className="text-laiton-clair">preuve</em>
        </>
      }
      chapo="Trois canaux, un par critère : source identifiable, méthode expliquée, portée précisée. Un canal ne s’allume que si l’élément a été retrouvé ; l’aiguille se pose sur le total réel."
    >
      {!a ? (
        <p className="font-serif text-avis text-os-2">Aucune affirmation à mesurer.</p>
      ) : (
        <>
          <SelecteurPieces ids={r.affirmations.map((x) => x.id)} choisie={a.id} onChoisir={onChoisir} />

          <div className="mb-10 flex flex-wrap items-center gap-2" role="tablist" aria-label="Ce que mesure l’instrument">
            {(
              [
                { cle: "texte", nom: "Dans le texte soumis", dispo: true },
                {
                  cle: "sources",
                  nom: "D’après les sources du musée",
                  dispo: !!carte,
                  note: !dossier ? "aucun dossier" : dossier.etat === "charge" ? "chargement…" : dossier.etat === "erreur" ? "indisponible" : null,
                },
              ] as const
            ).map((o) => (
              <button
                key={o.cle}
                type="button"
                role="tab"
                aria-selected={vue === o.cle}
                disabled={!o.dispo}
                onClick={() => setMode(o.cle)}
                className={`relative cursor-pointer border px-4 py-2 font-mono text-micro tracking-catalogue uppercase transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-40 ${
                  vue === o.cle ? "border-cyan/70 text-cyan-pale" : "border-trait text-os-3 hover:text-os"
                }`}
              >
                {vue === o.cle && <m.span layoutId="mode-instrument" className="absolute inset-0 -z-1 bg-cyan/10" />}
                {o.nom}
                {"note" in o && o.note && <span className="ml-2 normal-case">({o.note})</span>}
              </button>
            ))}
          </div>

          {vue === "texte" ? (
            <>
              <Instrument key={`t-${a.id}`} idBase={`instr-t-${a.id}`} mesures={mesuresDuTexte(a)} score={a.evaluation.score} total={a.evaluation.total} contexte="texte" />
              <p className="mt-10 max-w-2xl font-serif text-[1.35rem]/[1.35] text-os-2">
                L’affirmation {numeroAff(a)} {phraseCriteres(a)}.
              </p>
            </>
          ) : (
            carte && (
              <>
                <Instrument
                  key={`s-${a.id}`}
                  idBase={`instr-s-${a.id}`}
                  mesures={mesuresDesSources(carte)}
                  score={carte.evaluation.score}
                  total={carte.evaluation.total}
                  contexte="sources"
                />
                <p className="mt-10 max-w-2xl text-[0.95rem]/relaxed text-os-2">
                  {carte.evaluation.sources_directes === 0
                    ? "Aucune source directe dans le dossier : aucun critère ne peut être rempli d’après les sources."
                    : `${carte.evaluation.sources_directes} source${carte.evaluation.sources_directes > 1 ? "s" : ""} directe${carte.evaluation.sources_directes > 1 ? "s" : ""} prise${carte.evaluation.sources_directes > 1 ? "s" : ""} en compte.`}
                  {carte.evaluation.sources_ecartees > 0 &&
                    ` ${carte.evaluation.sources_ecartees} source${carte.evaluation.sources_ecartees > 1 ? "s" : ""} de contexte ou insuffisante${carte.evaluation.sources_ecartees > 1 ? "s" : ""} écartée${carte.evaluation.sources_ecartees > 1 ? "s" : ""} du calcul : elles éclairent le sujet sans prouver le résultat.`}
                </p>
              </>
            )
          )}
        </>
      )}
    </Chapitre>
  );
}
