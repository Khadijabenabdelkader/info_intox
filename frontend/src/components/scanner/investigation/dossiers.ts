import { useEffect, useMemo, useState } from "react";
import { evidenceApi } from "../../../services/evidenceApi";
import type { EvidenceMap, Rattachement } from "../../../types";

/** Dossier de sources d'une affirmation analysée, chargé depuis GET /api/evidence/{id}. */
export interface Dossier {
  lien: Rattachement;
  etat: "charge" | "ok" | "erreur";
  carte: EvidenceMap | null;
}

export type DossierDe = (affirmationId: number) => Dossier | null;

/**
 * Charge une fois les dossiers rattachés par le serveur (r.preuves). Aucun dossier
 * n'est deviné : sans rattachement, il n'y a rien à charger.
 */
export function useDossiers(preuves: Rattachement[] | undefined): DossierDe {
  const ids = useMemo(() => [...new Set((preuves ?? []).map((p) => p.affirmation_reference_id))], [preuves]);
  const cle = ids.join("|");
  const [cartes, setCartes] = useState<Record<string, EvidenceMap | "erreur">>({});

  useEffect(() => {
    let vivant = true;
    for (const id of cle.split("|").filter(Boolean))
      evidenceApi
        .carte(id)
        .then((c) => {
          if (vivant) setCartes((s) => ({ ...s, [id]: c }));
        })
        .catch(() => {
          if (vivant) setCartes((s) => ({ ...s, [id]: "erreur" }));
        });
    return () => {
      vivant = false;
    };
  }, [cle]);

  return (affirmationId) => {
    const lien = preuves?.find((p) => p.affirmation_id === affirmationId);
    if (!lien) return null;
    const c = cartes[lien.affirmation_reference_id];
    return { lien, etat: c === undefined ? "charge" : c === "erreur" ? "erreur" : "ok", carte: c && c !== "erreur" ? c : null };
  };
}
