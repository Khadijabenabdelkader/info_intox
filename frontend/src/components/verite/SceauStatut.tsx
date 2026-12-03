import { m } from "framer-motion";
import type { StatutPreuve } from "../../types";
import { ETATS } from "../scanner/investigation/derive";

/**
 * Sceau d'un statut de vérification : une forme par statut, lisible sans la couleur.
 * - Étayée : anneau plein.
 * - Partiellement étayée : demi-anneau.
 * - Sources contradictoires : anneau partagé or / vermillon.
 * - Contredite : anneau barré.
 * - Non vérifiée : anneau en pointillés, point d'interrogation — jamais une croix :
 *   l'absence de vérification n'est pas une preuve de fausseté.
 */
export default function SceauStatut({ statut, taille = 44, anime = true }: { statut: StatutPreuve; taille?: number; anime?: boolean }) {
  const t = ETATS[statut].trait;
  const R = 18;
  const tour = 2 * Math.PI * R;
  const trace = (longueur: number, couleur: string, depart = 0, epaisseur = 2.4) => (
    <m.circle
      cx={24}
      cy={24}
      r={R}
      fill="none"
      stroke={couleur}
      strokeWidth={epaisseur}
      strokeLinecap="round"
      transform={`rotate(${-90 + depart} 24 24)`}
      strokeDasharray={`${longueur} ${tour}`}
      initial={anime ? { strokeDashoffset: longueur } : false}
      whileInView={{ strokeDashoffset: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
    />
  );

  return (
    <svg width={taille} height={taille} viewBox="0 0 48 48" aria-hidden="true" className="shrink-0 overflow-visible">
      <circle cx={24} cy={24} r={23} fill="none" stroke={t} strokeOpacity={0.18} />
      <circle cx={24} cy={24} r={R} fill="none" stroke="rgb(231 237 246 / 0.12)" strokeWidth={2.4} />
      {statut === "etayee" && (
        <>
          {trace(tour, t)}
          <circle cx={24} cy={24} r={4} fill={t} />
        </>
      )}
      {statut === "partiellement_etayee" && (
        <>
          {trace(tour / 2, t)}
          <circle cx={24} cy={24} r={3} fill="none" stroke={t} strokeWidth={1.5} />
        </>
      )}
      {statut === "contestee" && (
        <>
          {trace(tour / 2 - 3, "#f1d08c", 0)}
          {trace(tour / 2 - 3, "#ff5c3d", 180)}
          <line x1={24} y1={16} x2={24} y2={32} stroke="rgb(231 237 246 / 0.6)" strokeWidth={1.5} />
        </>
      )}
      {statut === "contredite" && (
        <>
          {trace(tour, t)}
          <line x1={14} y1={34} x2={34} y2={14} stroke={t} strokeWidth={2.4} strokeLinecap="round" />
        </>
      )}
      {statut === "non_verifiee" && (
        <>
          <circle cx={24} cy={24} r={R} fill="none" stroke={t} strokeWidth={2} strokeDasharray="2 5" className="origin-center animate-tourner-lent [transform-box:fill-box]" />
          <text x={24} y={29.5} textAnchor="middle" fill={t} className="font-serif text-[17px]">
            ?
          </text>
        </>
      )}
    </svg>
  );
}
