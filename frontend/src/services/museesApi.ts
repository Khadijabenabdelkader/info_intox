import type { AjoutDomaine, DemandeDomaine, DemandeMusee, DomainePropose, DomaineResume, Musee, MuseeDetail } from "../types/musees";
import { API, ErreurApi } from "./api";

/** Erreur de l'API avec le message rédigé par le serveur (domaine invalide, doublon…). */
export class ErreurMusee extends ErreurApi {
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(status, message);
    this.code = code;
  }
}

async function demander<T>(chemin: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}${chemin}`, init);
  if (!r.ok) {
    let message = `Erreur ${r.status}`;
    let code: string | undefined;
    try {
      const corps = await r.json();
      const detail = corps?.detail;
      if (detail && typeof detail.message === "string") ({ message, code } = detail);
      else if (Array.isArray(detail)) message = "Certains champs ne sont pas valides : vérifiez le nom et la description.";
    } catch {
      /* corps non JSON : on garde le message générique */
    }
    throw new ErreurMusee(r.status, message, code);
  }
  return r.json() as Promise<T>;
}

/** Domaines (collection MongoDB « domaines ») et musées créés depuis une archive (« musees »). */
export const museesApi = {
  domaines: () => demander<DomaineResume[]>("/api/domaines"),
  /** Liste prédéfinie des domaines qu'on peut ajouter, marqués « déjà présents » ou non. */
  domainesProposes: () => demander<DomainePropose[]>("/api/domaines/proposes"),
  /** Ajoute un domaine de la liste prédéfinie ; s'il existe déjà, il est renvoyé (cree = false). */
  creerDomaine: (corps: DemandeDomaine) =>
    demander<AjoutDomaine>("/api/domaines", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }),
  musees: (domaineId?: string) =>
    demander<Musee[]>(domaineId ? `/api/domaines/${encodeURIComponent(domaineId)}/musees` : "/api/musees"),
  musee: (id: string) => demander<MuseeDetail>(`/api/musees/${encodeURIComponent(id)}`),
  creer: (corps: DemandeMusee) =>
    demander<Musee>("/api/musees", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }),
};
