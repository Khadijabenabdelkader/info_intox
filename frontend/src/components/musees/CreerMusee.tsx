import { AnimatePresence, m } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, FileText, Plus, Search, TriangleAlert, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { archivesApi } from "../../services/archivesApi";
import { MESSAGE_HORS_LIGNE } from "../../services/api";
import { ErreurMusee, museesApi } from "../../services/museesApi";
import { chargement, surtitre } from "../../styles";
import type { ResumeAnalyse } from "../../types/archives";
import type { AjoutDomaine, DomaineResume, Musee } from "../../types/musees";
import IconeDomaine from "./IconeDomaine";
import NouveauDomaine from "./NouveauDomaine";

const doux = [0.2, 0.8, 0.2, 1] as const;
const ETAPES = ["Archive", "Domaine", "Confirmation"] as const;

const dateCourte = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Aperçu d'une archive : ce qui sera exposé dans le musée. */
function ApercuArchive({ a, compact = false }: { a: ResumeAnalyse; compact?: boolean }) {
  return (
    <div>
      <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
        {dateCourte(a.cree_le)} · {a.origine === "musee" ? "Pièce du musée" : "Texte libre"}
      </p>
      <p className={`mt-2 font-serif text-os wrap-anywhere ${compact ? "text-xl" : "text-2xl"}`}>{a.titre ?? "Texte sans titre"}</p>
      <p className={`mt-2 text-[0.9rem] text-os-2 italic wrap-anywhere ${compact ? "line-clamp-2" : ""}`}>« {a.extrait} »</p>
      <p className="mt-3 font-mono text-micro tracking-catalogue text-laiton-clair uppercase">
        {a.nb_affirmations} affirmation{a.nb_affirmations > 1 ? "s" : ""} · {a.synthese}
      </p>
    </div>
  );
}

/**
 * Création d'un musée à partir d'une archive (collection « analyses ») et d'un domaine
 * existant (collection « domaines »), ou d'un domaine ajouté ici même. Le serveur revérifie
 * tout : domaine, archive, doublon.
 */
export default function CreerMusee({
  domaines,
  domaineInitial,
  onFermer,
  onCree,
  onDomaineCree,
}: {
  domaines: DomaineResume[];
  domaineInitial?: string | null;
  onFermer: () => void;
  onCree: (musee: Musee) => void;
  /** Un domaine vient d'être ajouté : le Musée relit sa liste. */
  onDomaineCree?: (domaine: DomaineResume) => void;
}) {
  const fermer = useRef<HTMLButtonElement>(null);
  const titreId = useId();
  const [etape, setEtape] = useState(0);
  const [archives, setArchives] = useState<ResumeAnalyse[] | null>(null);
  const [erreurArchives, setErreurArchives] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [archive, setArchive] = useState<ResumeAnalyse | null>(null);
  const [domaineId, setDomaineId] = useState<string | null>(domaines.some((d) => d.id === domaineInitial) ? domaineInitial! : null);
  const [nom, setNom] = useState("");
  const [description, setDescription] = useState("");
  // Domaines ajoutés depuis cette fenêtre, en attendant que la liste du Musée soit relue.
  const [ajoutes, setAjoutes] = useState<DomaineResume[]>([]);
  const [ajoutOuvert, setAjoutOuvert] = useState(false);
  const [domaineAjoute, setDomaineAjoute] = useState<{ titre: string; cree: boolean } | null>(null);
  const [envoi, setEnvoi] = useState<{ t: "repos" } | { t: "en_cours" } | { t: "ok"; musee: Musee } | { t: "echec"; message: string }>({ t: "repos" });

  useEffect(() => {
    fermer.current?.focus();
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", touche);
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", touche);
      document.body.style.overflow = avant;
    };
  }, [onFermer]);

  useEffect(() => {
    archivesApi
      .liste(200)
      .then((l) => setArchives(l.analyses))
      .catch(() => setErreurArchives(true));
  }, []);

  const filtrees = useMemo(() => {
    const q = sansAccents(recherche.trim());
    return (archives ?? []).filter((a) => !q || sansAccents(`${a.titre ?? ""} ${a.extrait} ${a.synthese}`).includes(q));
  }, [archives, recherche]);

  const liste = [...domaines, ...ajoutes.filter((a) => !domaines.some((d) => d.id === a.id))];
  const domaine = liste.find((d) => d.id === domaineId) ?? null;

  function domaineAjouteDepuisListe({ domaine: nouveau, cree }: AjoutDomaine) {
    setAjoutes((a) => (a.some((d) => d.id === nouveau.id) ? a : [...a, nouveau]));
    setDomaineId(nouveau.id);
    setDomaineAjoute({ titre: nouveau.titre, cree });
    setAjoutOuvert(false);
    if (cree) onDomaineCree?.(nouveau);
  }
  const nomValide = nom.trim().length >= 3;
  const descriptionValide = description.trim().length >= 10;
  const peutContinuer = etape === 0 ? !!archive : etape === 1 ? !!domaine && nomValide && descriptionValide : false;

  function choisirArchive(a: ResumeAnalyse) {
    setArchive(a);
    // Proposition modifiable : le nom et la description reprennent l'archive choisie.
    setNom((a.titre ?? "").slice(0, 120));
    setDescription(a.extrait.slice(0, 600));
    setEnvoi({ t: "repos" });
  }

  function creer() {
    if (!archive || !domaine) return;
    setEnvoi({ t: "en_cours" });
    museesApi
      .creer({ archive_id: archive.id, domaine_id: domaine.id, nom: nom.trim(), description: description.trim() })
      .then((musee) => {
        setEnvoi({ t: "ok", musee });
        onCree(musee);
      })
      .catch((e) => setEnvoi({ t: "echec", message: e instanceof ErreurMusee && e.status !== 0 ? e.message : MESSAGE_HORS_LIGNE }));
  }

  return (
    <m.div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-8" role="dialog" aria-modal="true" aria-labelledby={titreId}>
      <m.button
        type="button"
        aria-label="Fermer"
        onClick={onFermer}
        className="absolute inset-0 cursor-default bg-onyx/80 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <m.section
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.97 }}
        transition={{ duration: 0.5, ease: doux }}
        className="relative flex max-h-[92svh] w-full max-w-5xl flex-col overflow-hidden border border-laiton/40 bg-[linear-gradient(to_bottom,rgb(17_27_51/0.97),rgb(5_7_13/0.97))] shadow-[0_0_120px_-20px_rgb(214_173_95/0.35)]"
      >
        <header className="border-b border-trait px-5 pt-6 pb-5 sm:px-8">
          <button
            ref={fermer}
            type="button"
            onClick={onFermer}
            aria-label="Fermer la création"
            className="absolute top-4 right-4 grid size-9 cursor-pointer place-items-center border border-trait bg-onyx/70 text-os-2 transition-colors hover:border-cyan hover:text-os"
          >
            <X size={16} aria-hidden="true" />
          </button>
          <p className={surtitre}>Conservation · Nouvelle aile</p>
          <h2 id={titreId} className="mt-2 pr-10 font-serif text-[clamp(1.8rem,4vw,2.8rem)]/[1.1] text-os">
            Créer un <em className="text-laiton-clair">musée</em>
          </h2>
          <ol className="mt-5 flex flex-wrap gap-x-6 gap-y-2" aria-label="Étapes">
            {ETAPES.map((nomEtape, i) => (
              <li
                key={nomEtape}
                aria-current={i === etape ? "step" : undefined}
                className={`flex items-center gap-2 font-mono text-micro tracking-catalogue uppercase ${
                  i === etape ? "text-laiton-clair" : i < etape ? "text-os-2" : "text-os-3"
                }`}
              >
                <span className={`grid size-5 place-items-center border ${i <= etape ? "border-laiton-clair" : "border-os-3"}`}>
                  {i < etape ? <Check size={11} aria-hidden="true" /> : i + 1}
                </span>
                {nomEtape}
              </li>
            ))}
          </ol>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          <AnimatePresence mode="wait">
            {etape === 0 && (
              <m.div key="archive" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35, ease: doux }}>
                <p className="max-w-2xl text-os-2">Choisissez l’enquête archivée qui deviendra le cœur du musée.</p>
                <label className="group relative mt-5 flex items-center sm:max-w-md">
                  <Search size={15} className="pointer-events-none absolute left-3 text-os-3 group-focus-within:text-cyan" aria-hidden="true" />
                  <span className="sr-only">Rechercher une archive</span>
                  <input
                    type="search"
                    value={recherche}
                    onChange={(e) => setRecherche(e.target.value)}
                    placeholder="Rechercher une archive…"
                    className="w-full border border-trait bg-onyx-2/80 py-2.5 pr-3 pl-9 text-[0.92rem] text-os placeholder:text-os-3 focus:border-cyan focus:outline-none"
                  />
                </label>
                {erreurArchives && <p className="mt-6 text-vermillon">Les archives n’ont pas pu être ouvertes. {MESSAGE_HORS_LIGNE}</p>}
                {!archives && !erreurArchives && <p className={chargement}>Ouverture des archives…</p>}
                {archives?.length === 0 && (
                  <p className="mt-6 text-os-2">
                    Aucune enquête n’a encore été archivée.{" "}
                    <Link to="/scanner" className="text-laiton-clair underline underline-offset-4">
                      Analyser un texte
                    </Link>
                  </p>
                )}
                {archives && archives.length > 0 && filtrees.length === 0 && <p className="mt-6 text-os-2">Aucune archive ne correspond.</p>}
                <ul className="mt-5 grid gap-3 md:grid-cols-2" aria-label="Archives disponibles">
                  {filtrees.map((a) => {
                    const choisie = archive?.id === a.id;
                    return (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => choisirArchive(a)}
                          aria-pressed={choisie}
                          className={`group relative flex h-full w-full cursor-pointer flex-col border p-4 text-left transition-[border-color,background-color,box-shadow] duration-300 ${
                            choisie
                              ? "border-laiton-clair bg-laiton/10 shadow-[0_0_40px_-12px_rgb(214_173_95/0.5)]"
                              : "border-trait bg-onyx-2/60 hover:border-os-3"
                          }`}
                        >
                          {choisie && <Check size={16} className="absolute top-3 right-3 text-laiton-clair" aria-hidden="true" />}
                          <ApercuArchive a={a} compact />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </m.div>
            )}

            {etape === 1 && archive && (
              <m.div key="domaine" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35, ease: doux }}>
                <fieldset>
                  <legend className="text-os-2">Dans quel domaine ce musée prendra-t-il place ?</legend>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup">
                    {liste.map((d) => {
                      const actif = d.id === domaineId;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          role="radio"
                          aria-checked={actif}
                          onClick={() => {
                            setDomaineId(d.id);
                            setDomaineAjoute(null);
                          }}
                          className={`flex cursor-pointer flex-col items-start border p-4 text-left transition-colors ${
                            actif ? "border-laiton-clair bg-laiton/10" : "border-trait bg-onyx-2/60 hover:border-os-3"
                          }`}
                        >
                          <IconeDomaine cle={d.icone} size={22} strokeWidth={1.5} className="text-laiton-clair" aria-hidden="true" />
                          <span className="mt-3 font-serif text-xl text-os">{d.titre}</span>
                          <span className="mt-1 text-sm text-os-3">
                            {d.fiches} salle{d.fiches > 1 ? "s" : ""} · {d.musees} musée{d.musees > 1 ? "s" : ""}
                          </span>
                        </button>
                      );
                    })}
                    {!ajoutOuvert && (
                      <button
                        type="button"
                        onClick={() => {
                          setAjoutOuvert(true);
                          setDomaineAjoute(null);
                        }}
                        className="group flex cursor-pointer flex-col items-start justify-center border border-dashed border-os-3/60 p-4 text-left text-os-2 transition-colors hover:border-laiton hover:text-laiton-clair"
                      >
                        <Plus size={22} strokeWidth={1.5} className="transition-transform group-hover:rotate-90" aria-hidden="true" />
                        <span className="mt-3 font-serif text-xl">Ajouter un nouveau domaine</span>
                      </button>
                    )}
                  </div>
                </fieldset>
                <AnimatePresence>
                  {ajoutOuvert && <NouveauDomaine domaines={liste} onAjoute={domaineAjouteDepuisListe} onAnnuler={() => setAjoutOuvert(false)} />}
                </AnimatePresence>
                {domaineAjoute && domaine && (
                  <p role="status" className="mt-4 flex items-center gap-2 text-sm text-laiton-clair">
                    <Check size={15} aria-hidden="true" />
                    {domaineAjoute.cree
                      ? `Domaine « ${domaineAjoute.titre} » ajouté au Musée et sélectionné pour ce musée.`
                      : `Le domaine « ${domaineAjoute.titre} » existait déjà : il est sélectionné, sans doublon.`}
                  </p>
                )}

                <div className="mt-8 grid gap-6 lg:grid-cols-2">
                  <div className="grid content-start gap-5">
                    <label className="block text-sm text-os-2">
                      Nom du musée
                      <input
                        value={nom}
                        onChange={(e) => setNom(e.target.value)}
                        maxLength={120}
                        aria-invalid={!nomValide}
                        className="mt-2 block w-full border border-trait bg-onyx p-3 font-serif text-lg text-os focus:border-cyan focus:outline-none"
                      />
                      {!nomValide && <span className="mt-1 block text-xs text-os-3">3 caractères au moins.</span>}
                    </label>
                    <label className="block text-sm text-os-2">
                      Description
                      <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        maxLength={600}
                        rows={4}
                        aria-invalid={!descriptionValide}
                        className="mt-2 block w-full resize-y border border-trait bg-onyx p-3 text-os focus:border-cyan focus:outline-none"
                      />
                      <span className="mt-1 block text-xs text-os-3">
                        {descriptionValide ? `${description.trim().length} / 600` : "10 caractères au moins."}
                      </span>
                    </label>
                  </div>
                  <div className="border border-trait bg-onyx/60 p-5">
                    <p className="flex items-center gap-2 font-mono text-micro tracking-catalogue text-os-3 uppercase">
                      <FileText size={12} aria-hidden="true" /> Archive d’origine
                    </p>
                    <div className="mt-3">
                      <ApercuArchive a={archive} />
                    </div>
                  </div>
                </div>
              </m.div>
            )}

            {etape === 2 && archive && domaine && (
              <m.div key="confirmation" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35, ease: doux }}>
                <p className="text-os-2">Vérifiez la nouvelle aile avant de l’ouvrir au public.</p>
                <article className="mt-5 border-l-2 border-laiton bg-[linear-gradient(90deg,rgb(17_27_51/0.7),transparent)] p-6 sm:p-8">
                  <p className="flex items-center gap-2 font-mono text-micro tracking-catalogue text-laiton uppercase">
                    <IconeDomaine cle={domaine.icone} size={13} aria-hidden="true" />
                    Domaine · {domaine.titre}
                  </p>
                  <h3 className="mt-3 font-serif text-[clamp(1.8rem,4vw,2.6rem)]/[1.1] text-os wrap-anywhere">{nom.trim()}</h3>
                  <p className="mt-3 max-w-2xl text-os-2 wrap-anywhere">{description.trim()}</p>
                  <div className="mt-6 border-t border-trait pt-5">
                    <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Créé à partir de l’archive</p>
                    <div className="mt-3">
                      <ApercuArchive a={archive} compact />
                    </div>
                  </div>
                </article>

                <div className="mt-6" role="status" aria-live="polite">
                  {envoi.t === "ok" && (
                    <div className="flex flex-col gap-3 border border-laiton-clair/60 bg-laiton/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="flex items-center gap-2 text-os">
                        <Check size={18} className="text-laiton-clair" aria-hidden="true" /> Le musée « {envoi.musee.nom} » est ouvert dans le domaine {domaine.titre}.
                      </p>
                      <Link to={`/musee/musees/${encodeURIComponent(envoi.musee.id)}`} className="text-laiton-clair underline underline-offset-4">
                        Visiter le musée
                      </Link>
                    </div>
                  )}
                  {envoi.t === "echec" && (
                    <p className="flex items-start gap-2 border border-vermillon/60 bg-vermillon/10 p-4 text-os">
                      <TriangleAlert size={18} className="mt-0.5 shrink-0 text-vermillon" aria-hidden="true" /> {envoi.message}
                    </p>
                  )}
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-trait px-5 py-4 sm:px-8">
          {etape > 0 && envoi.t !== "ok" ? (
            <button
              type="button"
              onClick={() => {
                setEtape(etape - 1);
                setEnvoi({ t: "repos" });
              }}
              className="inline-flex cursor-pointer items-center gap-2 text-sm text-os-2 hover:text-os"
            >
              <ArrowLeft size={15} aria-hidden="true" /> Retour
            </button>
          ) : (
            <span />
          )}
          {etape < 2 && (
            <button
              type="button"
              disabled={!peutContinuer}
              onClick={() => setEtape(etape + 1)}
              className="inline-flex cursor-pointer items-center gap-2 border border-laiton px-5 py-2.5 text-laiton-clair transition-colors enabled:hover:bg-laiton/10 disabled:cursor-default disabled:opacity-40"
            >
              Continuer <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
          {etape === 2 && envoi.t !== "ok" && (
            <button
              type="button"
              disabled={envoi.t === "en_cours"}
              onClick={creer}
              className="inline-flex cursor-pointer items-center gap-2 bg-[linear-gradient(100deg,#f8e2ad,#d6ad5f)] px-6 py-3 font-medium text-onyx shadow-[0_0_30px_rgb(214_173_95/0.25)] transition-shadow hover:shadow-[0_0_50px_rgb(214_173_95/0.45)] disabled:opacity-60"
            >
              {envoi.t === "en_cours" ? "Ouverture du musée…" : envoi.t === "echec" ? "Réessayer" : "Confirmer la création"}
            </button>
          )}
          {envoi.t === "ok" && (
            <button type="button" onClick={onFermer} className="cursor-pointer border border-trait px-5 py-2.5 text-os-2 hover:text-os">
              Fermer
            </button>
          )}
        </footer>
      </m.section>
    </m.div>
  );
}
