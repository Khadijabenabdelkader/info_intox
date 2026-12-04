import { CircleCheck, CircleDashed, CircleAlert, Database } from "lucide-react";
import methode from "../../../moteur/methode.json";
import type { AnalyzeResponse } from "../../../types";

type CleEtat = keyof typeof methode.etats;

/** Quel genre d'analyse a produit ce rapport (moteur 4 ; déduit du mode pour une analyse plus ancienne). */
function cleEtat(r: Pick<AnalyzeResponse, "etat" | "mode" | "degradations">): CleEtat {
  if (r.etat === "echouee") return "echouee";
  if (r.mode === "regles") return "secours";
  if (r.etat === "degradee") return "partielle";
  return "complete";
}

const STYLE: Record<CleEtat, { classe: string; Icone: typeof CircleCheck }> = {
  complete: { classe: "border-laiton/50 text-laiton-clair", Icone: CircleCheck },
  partielle: { classe: "border-cyan/40 text-cyan-pale", Icone: CircleDashed },
  secours: { classe: "border-vermillon/50 text-vermillon", Icone: CircleAlert },
  echouee: { classe: "border-vermillon/50 text-vermillon", Icone: CircleAlert },
};

/**
 * Transparence sur le mode : une ligne qui dit comment ce rapport a été produit (IA complète, IA avec
 * vérification externe partielle, mode de secours) et, s'il y a lieu, ce qui n'a pas pu être mené.
 * Les libellés viennent de methode.json (« etats »), la même configuration que le serveur.
 */
export default function EtatAnalyse({ r }: { r: AnalyzeResponse }) {
  const cle = cleEtat(r);
  const etat = methode.etats[cle];
  const { classe, Icone } = STYLE[cle];
  const degradations = r.degradations ?? [];
  return (
    <div className={`mb-6 border-l-2 bg-onyx/60 px-4 py-3 ${classe.split(" ")[0]}`} role="status">
      <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-micro tracking-catalogue uppercase ${classe.split(" ")[1]}`}>
        <Icone size={14} aria-hidden="true" />
        {etat.libelle}
        {r.origine === "navigateur" && <span className="text-os-3">· calculée dans le navigateur (aperçu)</span>}
        {r.extraction_en_cache && (
          <span className="flex items-center gap-1 text-os-3" title="Même titre, même texte, même modèle et même version du moteur : l’extraction validée a été relue, pour un résultat stable.">
            <Database size={12} aria-hidden="true" /> extraction relue (stable)
          </span>
        )}
      </p>
      <p className="mt-1.5 text-[0.9rem]/relaxed text-os-2">{etat.explication}</p>
      {degradations.length > 0 && (
        <ul className="mt-2 grid gap-1 text-[0.86rem]/snug text-os-2">
          {degradations.map((d, i) => (
            <li key={i} className="flex gap-2">
              <span aria-hidden="true" className="text-os-3">—</span>
              <span>
                {d.message}
                {d.transitoire && <span className="text-os-3"> Résultat provisoire : il sera refait à la prochaine demande.</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
