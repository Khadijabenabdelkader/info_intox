import { useEffect, useState } from "react";
import { museesApi } from "../services/museesApi";
import type { Fiche } from "../types";
import type { DomaineResume } from "../types/musees";

/**
 * Domaines du Musée. La liste vient de MongoDB (collection « domaines », GET /api/domaines) :
 * le frontend n'en définit aucun. La clé `icone` est traduite par musees/IconeDomaine.tsx.
 */

export type EtatDomaines = { domaines: DomaineResume[] | null; erreur: boolean; recharger: () => void };

/** Charge les domaines depuis l'API ; `recharger` relit les compteurs après une création. */
export function useDomaines(): EtatDomaines {
  const [domaines, setDomaines] = useState<DomaineResume[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let actif = true;
    museesApi
      .domaines()
      .then((d) => {
        if (!actif) return;
        setDomaines(d);
        setErreur(false);
      })
      .catch(() => actif && setErreur(true));
    return () => {
      actif = false;
    };
  }, [version]);
  return { domaines, erreur, recharger: () => setVersion((v) => v + 1) };
}

/** Domaine d'une fiche, d'après son `domaine_id` (relation enregistrée dans MongoDB). */
export const domaineDeFiche = <D extends { id: string }>(fiche: Fiche, domaines: D[]): D | undefined =>
  domaines.find((d) => d.id === fiche.domaine_id);
