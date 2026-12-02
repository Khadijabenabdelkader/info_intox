import { Waypoints } from "lucide-react";
import { Link } from "react-router-dom";
import type { Rattachement, TypeSource } from "../../../types";
import { TEINTE_STATUT, TYPES } from "../../evidence/visuel";

const ORDRE: TypeSource[] = ["support", "contradiction", "context", "insufficient"];

/**
 * Pont entre le Truth Scanner et l'Evidence Map : si l'affirmation analysée
 * correspond à un dossier de sources vérifiées, on l'annonce avec son niveau de preuve.
 */
export default function DossierMusee({ lien }: { lien: Rattachement | undefined }) {
  return (
    <div className="mt-14 border-t border-os pt-6">
      <p className="flex items-center gap-2.5 font-mono text-micro tracking-catalogue text-laiton uppercase">
        <Waypoints size={14} aria-hidden="true" /> Sources documentaires du musée · Carte des preuves
      </p>
      {!lien ? (
        <p className="mt-4 max-w-2xl text-[0.95rem]/relaxed text-os-3 italic">
          Aucun dossier de sources vérifiées n’est rattaché à cette affirmation : seules les preuves internes au texte
          ont pu être examinées.
        </p>
      ) : (
        <div className="mt-5 grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-x-6">
          <div className="lg:col-span-8">
            <p className={`inline-block -rotate-1 border-2 px-3 py-2 font-serif text-[1.6rem]/none italic ${TEINTE_STATUT[lien.statut]}`}>
              {lien.statut_libelle}
            </p>
            <p className="mt-4 text-[0.95rem]/relaxed text-os-2">
              {lien.libelle} d’après les sources · {lien.raison}
            </p>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-micro tracking-catalogue text-os-3 uppercase">
              {ORDRE.map((t) => (
                <span key={t} className={lien.repartition[t] ? TYPES[t].texte : ""}>
                  {TYPES[t].nom} · {lien.repartition[t]}
                </span>
              ))}
            </p>
          </div>
          <Link
            to={`/preuves/${encodeURIComponent(lien.reference_id)}`}
            viewTransition
            className="group inline-flex items-center justify-between gap-4 border border-os px-5 py-3.5 font-mono text-[0.72rem] font-medium tracking-etiquette uppercase transition-colors duration-300 hover:bg-os hover:text-onyx lg:col-span-4"
          >
            Ouvrir la carte des preuves
            <span className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true">
              →
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
