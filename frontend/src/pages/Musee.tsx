import { AnimatePresence, m } from "framer-motion";
import { ArrowLeft, ArrowRight, Plus, ScanSearch, Search, Waypoints, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import Artefact from "../components/Artefact";
import Avis from "../components/Avis";
import { collectionDe, COLLECTIONS, type CleCollection } from "../components/collections";
import { domaineDeFiche, useDomaines } from "../components/domaines";
import Embleme from "../components/Embleme";
import CarteMusee from "../components/musees/CarteMusee";
import CreerMusee from "../components/musees/CreerMusee";
import IconeDomaine from "../components/musees/IconeDomaine";
import { numero, typo } from "../outils";
import { api, MESSAGE_HORS_LIGNE } from "../services/api";
import { lireAnalyses, type AnalyseSauvegardee } from "../services/analysesSauvegardees";
import { evidenceApi } from "../services/evidenceApi";
import { museesApi } from "../services/museesApi";
import { cartelInv, chargement, surtitre } from "../styles";
import { NOMS, titrePage } from "../textes";
import type { Fiche, ResumeEvidence } from "../types";
import type { Musee as MuseeArchive } from "../types/musees";

const doux = [0.2, 0.8, 0.2, 1] as const;
type Filtre = "toutes" | CleCollection;

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Analyses du visiteur enregistrées dans ce navigateur : on n'en lit ici que les expositions personnelles. */
function lireAnalysesDuMusee(): AnalyseSauvegardee[] {
  try {
    return lireAnalyses();
  } catch {
    return [];
  }
}

/**
 * Le Musée : des domaines (collection MongoDB « domaines »), puis dans chacun une galerie de
 * vitrines officielles (fiches, filtres par collection, recherche) et les musées créés à partir
 * d'une archive (collection « musees »), et les expositions personnelles du visiteur.
 */
export default function Musee() {
  const [fiches, setFiches] = useState<Fiche[] | null>(null);
  const [dossiers, setDossiers] = useState<ResumeEvidence[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [recherche, setRecherche] = useState("");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const { hash } = useLocation();
  const [params, setParams] = useSearchParams();
  // Domaine ouvert : gardé dans l'adresse (?domaine=…) pour survivre à une actualisation.
  const domaine = params.get("domaine");
  const { domaines, erreur: erreurDomaines, recharger: rechargerDomaines } = useDomaines();
  const [musees, setMusees] = useState<MuseeArchive[] | null>(null);
  const [erreurMusees, setErreurMusees] = useState(false);
  const [creation, setCreation] = useState(false);
  const [recent, setRecent] = useState<string | null>(null);
  const [analyses] = useState(lireAnalysesDuMusee);
  const personnelles = analyses.filter((analyse) => analyse.expositionPersonnelle);

  // Lien direct vers /musee#inventaire : on attend que la galerie soit rendue
  // ET que la mise en page au-dessus soit calculée (deux images), puis on saute sans animation.
  useEffect(() => {
    if (!fiches || !hash) return;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() =>
        document.getElementById(hash === "#inventaire" ? "collection" : hash.slice(1))?.scrollIntoView({ behavior: "instant", block: "start" }),
      );
    });
    return () => cancelAnimationFrame(id);
  }, [fiches, hash]);

  useEffect(() => {
    document.title = titrePage(NOMS.musee);
    api
      .fiches()
      .then(setFiches)
      .catch(() => setErreur(MESSAGE_HORS_LIGNE));
    evidenceApi.liste().then(setDossiers).catch(() => {});
    museesApi
      .musees()
      .then(setMusees)
      .catch(() => setErreurMusees(true));
  }, []);

  function museeCree(musee: MuseeArchive) {
    setMusees((liste) => [musee, ...(liste ?? [])]);
    setRecent(musee.id);
    rechargerDomaines();
  }

  const dossierDe = (id: string) => dossiers.find((d) => d.fiche_id === id);
  const collectionDeFiche = (f: Fiche) => collectionDe(dossierDe(f.id)?.statut);
  const salles = (domaines ?? []).map((salle) => ({
    ...salle,
    pieces: (fiches ?? []).filter((fiche) => fiche.domaine_id === salle.id),
    musees: (musees ?? []).filter((musee) => musee.domaine_id === salle.id),
    personnelles: personnelles.filter((analyse) => analyse.exposition?.domaine === salle.id),
  }));
  const salleActive = salles.find((salle) => salle.id === domaine);

  const visibles = useMemo(() => {
    const q = sansAccents(recherche.trim());
    return (fiches ?? []).filter((f) => {
      if (f.domaine_id !== domaine) return false;
      const c = collectionDe(dossiers.find((d) => d.fiche_id === f.id)?.statut);
      if (filtre !== "toutes" && c?.cle !== filtre) return false;
      if (!q) return true;
      return sansAccents(`${f.titre} ${f.promesse} ${f.annee} ${domaineDeFiche(f, domaines ?? [])?.titre ?? ""}`).includes(q);
    });
  }, [fiches, dossiers, domaines, domaine, filtre, recherche]);

  const compte = (cle: Filtre) =>
    cle === "toutes"
      ? (salleActive?.pieces.length ?? 0)
      : (salleActive?.pieces ?? []).filter((f) => collectionDeFiche(f)?.cle === cle).length;
  const ficheOuverte = fiches?.find((f) => f.id === ouverte) ?? null;

  function choisirDomaine(id: string | null) {
    setParams(id ? { domaine: id } : {}, { replace: true, preventScrollReset: true });
    setFiltre("toutes");
    setRecherche("");
    requestAnimationFrame(() => document.getElementById(id ? "titre-domaine-actif" : "titre-domaines")?.focus());
  }

  return (
    <main id="contenu" className="relative z-1">
      <header className="relative overflow-hidden px-marge pt-26 pb-10">
        {/* Grille holographique du sol de la galerie */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-64 mask-[linear-gradient(to_top,#000,transparent)] bg-[linear-gradient(rgb(95_227_255/0.08)_1px,transparent_1px),linear-gradient(90deg,rgb(95_227_255/0.08)_1px,transparent_1px)] bg-size-[56px_56px] transform-[perspective(600px)_rotateX(60deg)] origin-bottom"
          aria-hidden="true"
        />
        <p className={surtitre}>{NOMS.musee} · Aile I — Niveau −3</p>
        <h1 className="mt-4 font-serif text-salle">
          Le <em className="text-laiton-clair">Musée</em>
        </h1>
        <p className="mt-6 max-w-2xl text-os-2">
          Les réussites de l’Humanité, présentées comme des pièces de musée. Chacune rejoint une collection selon ce que
          ses sources démontrent réellement. Choisissez une vitrine pour entrer dans sa salle.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button
            type="button"
            onClick={() => setCreation(true)}
            disabled={!domaines?.length}
            className="group relative inline-flex cursor-pointer items-center gap-2 bg-[linear-gradient(100deg,#f8e2ad,#d6ad5f)] px-5 py-3 font-medium text-onyx shadow-[0_0_30px_rgb(214_173_95/0.25)] transition-shadow hover:shadow-[0_0_50px_rgb(214_173_95/0.45)] disabled:cursor-default disabled:opacity-50"
          >
            <Plus size={16} className="transition-transform group-hover:rotate-90" aria-hidden="true" />
            Créer un musée
          </button>
          
        </div>
        {erreurDomaines && <p className="mt-4 text-sm text-vermillon">Les domaines du Musée n’ont pas pu être chargés. {MESSAGE_HORS_LIGNE}</p>}
      </header>

      {salleActive && (
        <>
      <div className="px-marge pt-6">
        <button type="button" onClick={() => choisirDomaine(null)} className="inline-flex cursor-pointer items-center gap-2 text-sm text-os-2 hover:text-laiton-clair">
          <ArrowLeft size={16} aria-hidden="true" /> Tous les domaines
        </button>
        <h2 id="titre-domaine-actif" tabIndex={-1} className="mt-4 scroll-mt-28 font-serif text-4xl text-laiton-clair">
          {salleActive.titre}
        </h2>
      </div>
      {/* Commandes de la galerie : collections et recherche */}
      <section className="sticky top-20 z-20 px-marge py-4 backdrop-blur-md lg:top-16" aria-label="Filtrer la galerie">
        <div className="flex flex-col gap-4 border-y border-trait bg-onyx/70 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Collections">
            {(["toutes", ...COLLECTIONS.map((c) => c.cle)] as Filtre[]).map((cle) => {
              const c = COLLECTIONS.find((x) => x.cle === cle);
              const actif = filtre === cle;
              return (
                <button
                  key={cle}
                  type="button"
                  onClick={() => setFiltre(cle)}
                  aria-pressed={actif}
                  className={`group relative inline-flex cursor-pointer items-center gap-2 border px-3 py-2 font-mono text-micro tracking-catalogue uppercase transition-[border-color,background-color,color] duration-300 ${
                    actif
                      ? `${c ? `${c.trait} ${c.fond} ${c.teinte}` : "border-os bg-os/10 text-os"}`
                      : "border-trait text-os-2 hover:border-os-3 hover:text-os"
                  }`}
                >
                  {c && <Embleme cle={c.cle} className="size-4" />}
                  {c ? c.titre : "Toutes les pièces"}
                  <span className="tabular-nums opacity-70">{compte(cle)}</span>
                  {actif && <m.span layoutId="filtre-actif" className="absolute inset-x-0 -bottom-px h-px bg-current" />}
                </button>
              );
            })}
          </div>
          <label className="group relative flex items-center lg:w-80">
            <Search size={15} className="pointer-events-none absolute left-3 text-os-3 transition-colors group-focus-within:text-cyan" aria-hidden="true" />
            <span className="sr-only">Rechercher une pièce</span>
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher une pièce, une promesse, une année…"
              className="w-full border border-trait bg-onyx-2/80 py-2.5 pr-3 pl-9 text-[0.92rem] text-os transition-[border-color,box-shadow] duration-300 placeholder:text-os-3 focus:border-cyan focus:shadow-[0_0_24px_rgb(95_227_255/0.2)] focus:outline-none"
            />
          </label>
        </div>
        <p className="sr-only" aria-live="polite">
          {fiches ? `${visibles.length} pièce${visibles.length > 1 ? "s" : ""} affichée${visibles.length > 1 ? "s" : ""}` : ""}
        </p>
      </section>
        </>
      )}

      <section className="relative px-marge pt-10" id="collection" aria-label="Galerie des pièces">
        {erreur && <Avis texte={erreur} />}
        {!fiches && !erreur && <p className={chargement}>Inventaire en cours…</p>}
        {domaines && !salleActive && (
          <>
            <h2 id="titre-domaines" tabIndex={-1} className="mb-5 scroll-mt-28 font-serif text-3xl text-os">
              Explorer par domaine
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {salles.map(({ id, titre, icone, pieces, musees: museesDuDomaine, personnelles: expositions }) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => choisirDomaine(id)}
                      className="group flex min-h-44 w-full cursor-pointer flex-col items-start border border-trait bg-linear-to-br from-onyx-2 to-onyx p-5 text-left transition-colors hover:border-laiton focus-visible:border-laiton sm:p-6"
                    >
                      <IconeDomaine cle={icone} size={26} strokeWidth={1.5} className="mb-5 text-laiton-clair" aria-hidden="true" />
                      <span className="font-serif text-2xl text-os">{titre}</span>
                      <span className="mt-2 flex w-full items-center justify-between gap-2 text-sm text-os-2">
                        {pieces.length} salle{pieces.length > 1 ? "s" : ""} · {museesDuDomaine.length} musée{museesDuDomaine.length > 1 ? "s" : ""}
                        {expositions.length > 0 && ` · ${expositions.length} exposition${expositions.length > 1 ? "s" : ""}`}
                        <ArrowRight size={18} className="text-laiton-clair transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          </>
        )}
        {salleActive && salleActive.pieces.length > 0 && visibles.length === 0 && (
          <div className="py-20 text-center">
            <p className="font-serif text-avis text-os-2">Aucune pièce ne correspond à cette recherche.</p>
            <button
              type="button"
              onClick={() => {
                setFiltre("toutes");
                setRecherche("");
              }}
              className="mt-6 cursor-pointer border-b border-os-3 pb-0.5 font-mono text-micro tracking-catalogue uppercase hover:border-cyan hover:text-cyan-pale"
            >
              Afficher toutes les pièces
            </button>
          </div>
        )}
        {salleActive && (
        <m.ul layout className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {visibles.map((f) => (
              <m.li
                key={f.id}
                layout
                initial={{ opacity: 0, scale: 0.94, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.5, ease: doux }}
              >
                <Vitrine fiche={f} rang={(fiches ?? []).indexOf(f) + 1} dossier={dossierDe(f.id)} onOuvrir={() => setOuverte(f.id)} />
              </m.li>
            ))}
          </AnimatePresence>
        </m.ul>
        )}
        {salleActive && (
          <section className="mt-14" aria-labelledby="titre-musees-domaine">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-trait pb-4">
              <div>
                <p className={surtitre}>Ailes ouvertes depuis les archives</p>
                <h3 id="titre-musees-domaine" className="mt-2 font-serif text-3xl text-os">
                  Musées du domaine {salleActive.titre}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreation(true)}
                className="inline-flex cursor-pointer items-center gap-2 border border-laiton px-4 py-2 text-sm text-laiton-clair transition-colors hover:bg-laiton/10"
              >
                <Plus size={14} aria-hidden="true" /> Créer un musée ici
              </button>
            </div>
            {erreurMusees && <p className="mt-5 text-vermillon">Les musées n’ont pas pu être chargés. {MESSAGE_HORS_LIGNE}</p>}
            {!musees && !erreurMusees && <p className={chargement}>Ouverture des ailes…</p>}
            {musees && salleActive.musees.length === 0 && (
              <p className="mt-5 text-os-2">Aucun musée n’a encore été créé dans ce domaine à partir d’une archive.</p>
            )}
            <ul className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {salleActive.musees.map((musee) => (
                <li key={musee.id}>
                  <CarteMusee musee={musee} domaine={salleActive} recent={musee.id === recent} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {!!salleActive?.personnelles.length && (
          <section className="mt-8" aria-labelledby="titre-expositions-personnelles">
            <h3 id="titre-expositions-personnelles" className="mb-1 font-serif text-2xl text-laiton-clair">
              Mes expositions dans ce domaine
            </h3>
            <p className="mb-4 text-sm text-os-3">Créées par vous depuis « Mes analyses » : elles ne font pas partie des dossiers vérifiés du musée.</p>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {salleActive.personnelles.map((analyse) => (
                <li key={analyse.id}>
                  <Link className="block h-full border border-trait bg-onyx-2 p-5 hover:border-laiton" to={`/musee/exposition/${encodeURIComponent(analyse.id)}`}>
                    <span className="block text-xl text-os wrap-anywhere">{analyse.titre}</span>
                    {analyse.exposition && <span className="mt-2 block text-sm text-os-2 wrap-anywhere">{analyse.exposition.phrase}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>

      <AnimatePresence>
        {creation && domaines && (
          <CreerMusee
            domaines={domaines}
            domaineInitial={domaine}
            onFermer={() => setCreation(false)}
            onDomaineCree={rechargerDomaines}
            onCree={(musee) => {
              museeCree(musee);
              // La fenêtre reste ouverte sur le message de réussite : on ouvre le domaine derrière.
              setParams({ domaine: musee.domaine_id }, { replace: true, preventScrollReset: true });
              setFiltre("toutes");
              setRecherche("");
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {ficheOuverte && (
          <FicheOuverte
            fiche={ficheOuverte}
            rang={(fiches ?? []).indexOf(ficheOuverte) + 1}
            dossier={dossierDe(ficheOuverte.id)}
            onFermer={() => setOuverte(null)}
          />
        )}
      </AnimatePresence>

      <div className="h-[12vh]" />
    </main>
  );
}

/** Vitrine de la galerie : s'incline en 3D sous le curseur, s'ouvre au clic. */
function Vitrine({ fiche: f, rang, dossier, onOuvrir }: { fiche: Fiche; rang: number; dossier?: ResumeEvidence; onOuvrir: () => void }) {
  const carte = useRef<HTMLButtonElement>(null);
  const c = collectionDe(dossier?.statut);
  const incliner = (e: PE<HTMLButtonElement>) => {
    const el = carte.current;
    if (!el || e.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(900px) rotateY(${(x * 10).toFixed(2)}deg) rotateX(${(-y * 8).toFixed(2)}deg) translateZ(0)`;
    el.style.setProperty("--lx", `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--ly", `${((y + 0.5) * 100).toFixed(1)}%`);
  };
  const redresser = () => {
    if (carte.current) carte.current.style.transform = "";
  };
  return (
    <m.button
      ref={carte}
      layoutId={`vitrine-${f.id}`}
      type="button"
      onClick={onOuvrir}
      onPointerMove={incliner}
      onPointerLeave={redresser}
      aria-haspopup="dialog"
      aria-label={`Ouvrir la fiche « ${f.titre} »`}
      className={`group relative flex h-full w-full cursor-pointer flex-col overflow-hidden border bg-[linear-gradient(to_bottom,rgb(17_27_51/0.75),rgb(5_7_13/0.65))] p-6 text-left transition-[border-color,box-shadow,transform] duration-300 ease-out hover:shadow-[0_30px_80px_-30px_rgb(95_227_255/0.35)] ${
        c ? c.trait : "border-trait"
      }`}
      style={{ transformStyle: "preserve-3d" }}
    >
      {/* Reflet qui suit le curseur */}
      <span
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: "radial-gradient(420px circle at var(--lx,50%) var(--ly,30%), rgb(95 227 255 / 0.12), transparent 60%)" }}
        aria-hidden="true"
      />
      <span className={`${cartelInv} relative`}>
        <span>Inv. TV-{numero(rang)}</span>
        <span>{f.annee}</span>
      </span>
      {/* La pièce, dans un cadre de hauteur fixe : la réduction n'occupe pas plus de place qu'elle n'en montre */}
      <span className="relative my-3 grid h-56 w-full place-items-center overflow-hidden" aria-hidden="true">
        <span className="block origin-center scale-[0.5] transition-transform duration-700 ease-doux group-hover:scale-[0.56]">
          <Artefact id={f.id} taille="salle" />
        </span>
      </span>
      <span className="relative font-serif text-[1.9rem]/[1.05] text-balance">{typo(f.titre)}</span>
      <span className="relative mt-3 line-clamp-2 text-[0.92rem]/relaxed text-os-2">« {typo(f.promesse)} »</span>
      <span className={`relative mt-5 inline-flex items-center gap-2 font-mono text-micro tracking-catalogue uppercase ${c ? c.teinte : "text-os-3"}`}>
        {c && <Embleme cle={c.cle} className="size-4" />}
        {c ? c.titre : "Hors collection"}
        {dossier && <span className="text-os-3">· {dossier.statut_libelle}</span>}
      </span>
      <span className="relative mt-5 flex items-center justify-between border-t border-trait pt-4 font-mono text-micro tracking-catalogue text-os-2 uppercase">
        Ouvrir la fiche
        <ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </m.button>
  );
}

/** Fiche détaillée : la vitrine s'agrandit en salle d'exposition. */
function FicheOuverte({ fiche: f, rang, dossier, onFermer }: { fiche: Fiche; rang: number; dossier?: ResumeEvidence; onFermer: () => void }) {
  const fermer = useRef<HTMLButtonElement>(null);
  const c = collectionDe(dossier?.statut);
  const directes = f.sources.filter((s) => s.directe).length;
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

  return (
    <m.div className="fixed inset-0 z-50 grid place-items-center p-4 sm:p-8" role="dialog" aria-modal="true" aria-labelledby="fiche-titre">
      <m.button
        type="button"
        aria-label="Fermer la fiche"
        onClick={onFermer}
        className="absolute inset-0 cursor-default bg-onyx/80 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <m.article
        layoutId={`vitrine-${f.id}`}
        transition={{ duration: 0.65, ease: doux }}
        className={`relative grid max-h-[90svh] w-full max-w-5xl overflow-y-auto border bg-[linear-gradient(to_bottom,rgb(17_27_51/0.97),rgb(5_7_13/0.97))] shadow-[0_0_120px_-20px_rgb(95_227_255/0.35)] lg:grid-cols-[1fr_1.1fr] ${
          c ? c.trait : "border-trait"
        }`}
      >
        <button
          ref={fermer}
          type="button"
          onClick={onFermer}
          aria-label="Fermer la fiche"
          className="absolute top-4 right-4 z-10 grid size-9 cursor-pointer place-items-center border border-trait bg-onyx/70 text-os-2 transition-colors hover:border-cyan hover:text-os"
        >
          <X size={16} aria-hidden="true" />
        </button>
        {/* La pièce, manipulable */}
        <div className="relative grid min-h-72 place-items-center overflow-hidden border-b border-trait bg-[radial-gradient(70%_55%_at_50%_62%,rgb(214_173_95/0.14),transparent_70%)] p-6 lg:border-r lg:border-b-0">
          <m.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25, duration: 0.6, ease: doux }}>
            <Artefact id={f.id} taille="vitrine" manipulable />
          </m.div>
          <p className="absolute bottom-4 font-mono text-micro tracking-catalogue text-os-3 uppercase">Faites pivoter la pièce</p>
        </div>
        {/* Le cartel */}
        <m.div
          className="p-7 sm:p-10"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.6, ease: doux }}
        >
          <p className={`${cartelInv} pr-12`}>
            <span>Inv. TV-{numero(rang)}</span>
            <span>Mise en service {f.annee}</span>
          </p>
          <h2 id="fiche-titre" className="mt-6 font-serif text-[clamp(2.2rem,4vw,3.4rem)]/[1] text-balance">
            {typo(f.titre)}
          </h2>
          <blockquote className="mt-6 border-l border-laiton pl-4 font-serif text-[1.35rem]/[1.35] text-os-2 italic">{typo(f.promesse)}</blockquote>
          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-trait pt-5 font-mono text-micro tracking-catalogue uppercase">
            <div>
              <dt className="text-os-3">Collection</dt>
              <dd className={`mt-1 flex items-center gap-2 ${c ? c.teinte : "text-os-2"}`}>
                {c && <Embleme cle={c.cle} className="size-4" />}
                {c ? c.titre : "Hors collection"}
              </dd>
            </div>
            <div>
              <dt className="text-os-3">Niveau de preuve</dt>
              <dd className="mt-1 text-os">{dossier ? `${dossier.statut_libelle} · ${dossier.libelle}` : "Non évalué"}</dd>
            </div>
            <div>
              <dt className="text-os-3">Sources au dossier</dt>
              <dd className="mt-1 text-os">{f.sources.length}</dd>
            </div>
            <div>
              <dt className="text-os-3">Mesures directes</dt>
              <dd className={`mt-1 ${directes ? "text-laiton-clair" : "text-vermillon"}`}>{directes}</dd>
            </div>
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to={`/salle/${encodeURIComponent(f.id)}`}
              viewTransition
              className="group inline-flex items-center gap-2 bg-[linear-gradient(100deg,#f8e2ad,#d6ad5f)] px-5 py-3 font-mono text-micro font-medium tracking-catalogue text-onyx uppercase shadow-[0_0_30px_rgb(214_173_95/0.25)] transition-shadow hover:shadow-[0_0_50px_rgb(214_173_95/0.45)]"
            >
              Entrer dans la salle
              <ArrowRight size={13} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
            {dossier && (
              <Link
                to={`/preuves/${encodeURIComponent(f.id)}`}
                viewTransition
                className="group inline-flex items-center gap-2 border border-cyan/60 px-5 py-3 font-mono text-micro font-medium tracking-catalogue text-cyan-pale uppercase transition-colors hover:bg-cyan/10"
              >
                <Waypoints size={13} className="transition-transform group-hover:rotate-12" aria-hidden="true" />
                Examiner les preuves
              </Link>
            )}
            <Link
              to={`/scanner?fiche=${encodeURIComponent(f.id)}`}
              viewTransition
              className="group inline-flex items-center gap-2 border border-trait px-5 py-3 font-mono text-micro font-medium tracking-catalogue text-os-2 uppercase transition-colors hover:border-os-3 hover:text-os"
            >
              <ScanSearch size={13} className="transition-transform group-hover:rotate-12" aria-hidden="true" />
              Analyser la promesse
            </Link>
          </div>
        </m.div>
      </m.article>
    </m.div>
  );
}
