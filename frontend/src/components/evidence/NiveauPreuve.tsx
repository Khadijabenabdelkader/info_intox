import type { EvidenceMap } from "../../types";
import { mesuresDesSources } from "../scanner/investigation/derive";
import Instrument from "../verite/Instrument";

/** Les trois critères du moteur mathématique, mesurés d'après les sources par l'instrument. */
export default function NiveauPreuve({ carte }: { carte: EvidenceMap }) {
  const ev = carte.evaluation;
  return (
    <>
      <Instrument idBase={`niveau-${carte.affirmation.id}`} mesures={mesuresDesSources(carte)} score={ev.score} total={ev.total} contexte="sources" />
      <div className="mt-10 grid max-w-3xl gap-4">
        <p className="font-serif text-[1.35rem]/[1.35] text-os-2">
          {ev.sources_directes === 0
            ? "Aucune source directe : aucun des trois critères ne peut être rempli."
            : `${ev.sources_directes} source${ev.sources_directes > 1 ? "s" : ""} directe${ev.sources_directes > 1 ? "s" : ""} prise${ev.sources_directes > 1 ? "s" : ""} en compte.`}
        </p>
        {ev.sources_ecartees > 0 && (
          <p className="border-l-2 border-vermillon/60 pl-4 text-[0.92rem]/relaxed text-os-2">
            <span className="font-mono text-micro tracking-catalogue text-vermillon uppercase">
              {ev.sources_ecartees} source{ev.sources_ecartees > 1 ? "s" : ""} écartée{ev.sources_ecartees > 1 ? "s" : ""} du calcul ·{" "}
            </span>
            le contexte et les preuves insuffisantes éclairent le sujet, mais ne prouvent pas le résultat chiffré.
          </p>
        )}
      </div>
    </>
  );
}
