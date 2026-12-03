import { m } from "framer-motion";
import { Check, Search, TriangleAlert, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { MESSAGE_HORS_LIGNE } from "../../services/api";
import { ErreurMusee, museesApi } from "../../services/museesApi";
import { chargement } from "../../styles";
import type { AjoutDomaine, DomainePropose, DomaineResume } from "../../types/musees";
import IconeDomaine from "./IconeDomaine";

/** Même comparaison que le serveur : espaces réduits, sans majuscules ni accents. */
const cleNom = (s: string) =>
  s.split(/\s+/).filter(Boolean).join(" ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Panneau intégré à la création d'un musée : choisir un domaine dans la liste prédéfinie
 * (GET /api/domaines/proposes). Pas de saisie libre : la recherche ne fait que filtrer.
 * Un domaine absent est ajouté à la collection « domaines » ; un domaine déjà présent est
 * simplement sélectionné (le serveur le renvoie sans créer de doublon).
 */
export default function NouveauDomaine({
  domaines,
  onAjoute,
  onAnnuler,
}: {
  domaines: DomaineResume[];
  onAjoute: (ajout: AjoutDomaine) => void;
  onAnnuler: () => void;
}) {
  const recherche = useRef<HTMLInputElement>(null);
  const idListe = useId();
  const [proposes, setProposes] = useState<DomainePropose[] | null>(null);
  const [erreurListe, setErreurListe] = useState(false);
  const [filtre, setFiltre] = useState("");
  const [choisi, setChoisi] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState<{ t: "repos" } | { t: "en_cours" } | { t: "echec"; message: string }>({ t: "repos" });

  useEffect(() => {
    recherche.current?.focus();
    museesApi
      .domainesProposes()
      .then(setProposes)
      .catch(() => setErreurListe(true));
  }, []);

  // « Déjà présent » : selon le serveur, ou selon la liste des domaines déjà chargée ici.
  const options = useMemo(
    () =>
      (proposes ?? []).map((p) => {
        const local = domaines.find((d) => cleNom(d.titre) === cleNom(p.titre));
        return { ...p, existe: p.existe || !!local, domaine_id: p.domaine_id ?? local?.id ?? null };
      }),
    [proposes, domaines],
  );
  const visibles = options.filter((o) => !filtre.trim() || cleNom(o.titre).includes(cleNom(filtre)));
  const selection = options.find((o) => o.titre === choisi) ?? null;
  const nbAjoutables = options.filter((o) => !o.existe).length;

  function confirmer() {
    if (!selection || envoi.t === "en_cours") return;
    setEnvoi({ t: "en_cours" });
    museesApi
      .creerDomaine({ titre: selection.titre })
      .then(onAjoute)
      .catch((err) => setEnvoi({ t: "echec", message: err instanceof ErreurMusee ? err.message : MESSAGE_HORS_LIGNE }));
  }

  // Flèches haut/bas dans la liste, Entrée pour confirmer.
  function clavier(e: KeyboardEvent) {
    if (!visibles.length) return;
    const i = visibles.findIndex((o) => o.titre === choisi);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = visibles.length;
      const suivant = visibles[e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1];
      setChoisi(suivant.titre);
      document.getElementById(`${idListe}-${cleNom(suivant.titre)}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && selection) {
      e.preventDefault();
      confirmer();
    }
  }

  return (
    <m.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className="overflow-hidden"
      role="group"
      aria-label="Ajouter un nouveau domaine"
    >
      <div className="mt-4 border border-dashed border-laiton/60 bg-[linear-gradient(90deg,rgb(214_173_95/0.07),transparent)] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <p className="font-mono text-micro tracking-catalogue text-laiton uppercase">
            Nouveau domaine · liste du Musée
            {proposes && <span className="text-os-3"> · {nbAjoutables} à ajouter</span>}
          </p>
          <button type="button" onClick={onAnnuler} aria-label="Annuler l’ajout du domaine" className="cursor-pointer text-os-3 hover:text-os">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <label className="group relative mt-3 flex items-center">
          <Search size={15} className="pointer-events-none absolute left-3 text-os-3 group-focus-within:text-cyan" aria-hidden="true" />
          <span className="sr-only">Rechercher un domaine dans la liste</span>
          <input
            ref={recherche}
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-controls={idListe}
            aria-activedescendant={selection ? `${idListe}-${cleNom(selection.titre)}` : undefined}
            value={filtre}
            onChange={(e) => setFiltre(e.target.value)}
            onKeyDown={clavier}
            placeholder="Rechercher dans la liste…"
            className="w-full border border-trait bg-onyx py-2.5 pr-3 pl-9 text-[0.95rem] text-os placeholder:text-os-3 focus:border-cyan focus:outline-none"
          />
        </label>

        {erreurListe && <p className="mt-3 text-sm text-vermillon">La liste des domaines n’a pas pu être chargée. {MESSAGE_HORS_LIGNE}</p>}
        {!proposes && !erreurListe && <p className={chargement}>Ouverture de la liste…</p>}
        {proposes && (
          <ul
            id={idListe}
            role="listbox"
            aria-label="Domaines proposés"
            className="mt-2 grid max-h-60 gap-1 overflow-y-auto overscroll-contain border border-trait bg-onyx/70 p-1.5 [scrollbar-color:rgb(214_173_95/0.5)_transparent] [scrollbar-width:thin] sm:grid-cols-2"
          >
            {visibles.length === 0 && <li className="p-3 text-sm text-os-3">Aucun domaine de la liste ne correspond.</li>}
            {visibles.map((o) => {
              const actif = o.titre === choisi;
              return (
                <li
                  key={o.titre}
                  id={`${idListe}-${cleNom(o.titre)}`}
                  role="option"
                  aria-selected={actif}
                  onClick={() => {
                    setChoisi(o.titre);
                    if (envoi.t === "echec") setEnvoi({ t: "repos" });
                  }}
                  className={`flex cursor-pointer items-center gap-3 border px-3 py-2 transition-colors ${
                    actif ? "border-laiton-clair bg-laiton/10" : "border-transparent hover:bg-onyx-3"
                  }`}
                >
                  <IconeDomaine cle={o.icone} size={17} strokeWidth={1.5} className={o.existe ? "text-os-3" : "text-laiton-clair"} aria-hidden="true" />
                  <span className={`font-serif text-lg ${o.existe ? "text-os-2" : "text-os"}`}>{o.titre}</span>
                  <span
                    className={`ml-auto shrink-0 font-mono text-[0.6rem] tracking-catalogue uppercase ${o.existe ? "text-os-3" : "text-cyan-pale"}`}
                  >
                    {o.existe ? "Déjà présent" : "À ajouter"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className={`flex min-h-5 items-center gap-2 text-sm ${envoi.t === "echec" ? "text-vermillon" : "text-os-3"}`}>
            {envoi.t === "echec" ? (
              <>
                <TriangleAlert size={14} className="shrink-0" aria-hidden="true" /> {envoi.message}
              </>
            ) : selection ? (
              selection.existe ? (
                `« ${selection.titre} » est déjà au Musée : il sera simplement sélectionné.`
              ) : (
                `« ${selection.titre} » sera ajouté au Musée et sélectionné pour ce musée.`
              )
            ) : (
              "Choisissez un domaine dans la liste."
            )}
          </p>
          <button
            type="button"
            onClick={confirmer}
            disabled={!selection || envoi.t === "en_cours"}
            className="inline-flex cursor-pointer items-center gap-2 border border-laiton px-4 py-2 text-sm text-laiton-clair transition-colors enabled:hover:bg-laiton/10 disabled:cursor-default disabled:opacity-40"
          >
            <Check size={14} aria-hidden="true" />
            {envoi.t === "en_cours" ? "Ajout…" : selection?.existe ? "Sélectionner ce domaine" : "Ajouter ce domaine"}
          </button>
        </div>
      </div>
    </m.div>
  );
}
