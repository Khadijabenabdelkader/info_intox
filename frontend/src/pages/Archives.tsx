import { ExternalLink, FileText, RefreshCw, Trash2, Waypoints } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Avis from "../components/Avis";
import Investigation from "../components/scanner/investigation/Investigation";
import { TYPES } from "../components/evidence/visuel";
import { MESSAGE_HORS_LIGNE, ErreurApi } from "../services/api";
import { archivesApi } from "../services/archivesApi";
import { chargement, retour, surtitre } from "../styles";
import { NOMS, titrePage } from "../textes";
import type { AnalyseArchivee, ListeAnalyses } from "../types/archives";
import type { TypeSource } from "../types";

const page = "relative z-1 px-marge pt-26 pb-24";
/** Enquêtes par page de la liste (lues par tranches dans MongoDB). */
const PAR_PAGE = 20;

const dateLisible = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Message d'erreur : base indisponible (503) ou API injoignable. */
const messageErreur = (e: unknown, quoi: string) =>
  e instanceof ErreurApi && e.status === 503
    ? `${quoi} : la base de données des archives est inaccessible pour le moment. Réessayez dans un instant.`
    : `${quoi}. ${MESSAGE_HORS_LIGNE}`;

/** Les archives ne sont pas encore privées : le site n'a pas de comptes visiteurs. */
function AvisPartage() {
  return (
    <p className="mt-6 max-w-2xl border-l-2 border-laiton/60 pl-4 text-[0.88rem]/relaxed text-os-3">
      Ces archives sont communes à tous les visiteurs de ce site : il n’existe pas encore de comptes personnels. Toute
      personne qui ouvre cette page voit les enquêtes ci-dessous et peut les supprimer.
    </p>
  );
}

function EnTete({ sous }: { sous?: string }) {
  return (
    <header className="border-b border-trait pb-10">
      <p className={surtitre}>Archives des enquêtes · Niveau −2</p>
      <h1 className="mt-4 font-serif text-salle">
        Les enquêtes <em className="text-laiton-clair">sauvegardées</em>
      </h1>
      {sous && <p className="mt-6 max-w-2xl text-os-2">{sous}</p>}
    </header>
  );
}

/** /archives : les analyses réellement enregistrées dans MongoDB (collection « analyses »). */
function Liste() {
  const { hash } = useLocation();
  const [params, setParams] = useSearchParams();
  const numero = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const [liste, setListe] = useState<ListeAnalyses | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [actualisation, setActualisation] = useState(false);
  const requete = useRef(0);

  const charger = useCallback(() => {
    const n = ++requete.current;
    archivesApi
      .liste(PAR_PAGE, (numero - 1) * PAR_PAGE)
      .then((l) => {
        if (n !== requete.current) return;
        setListe(l);
        setErreur(null);
      })
      .catch((e) => n === requete.current && setErreur(messageErreur(e, "Les archives n’ont pas pu être ouvertes")))
      .finally(() => n === requete.current && setActualisation(false));
  }, [numero]);

  useEffect(() => {
    document.title = titrePage(NOMS.archives);
    charger();
  }, [charger]);

  // Une analyse faite dans un autre onglet apparaît au retour sur cette page.
  useEffect(() => {
    const auRetour = () => document.visibilityState === "visible" && charger();
    document.addEventListener("visibilitychange", auRetour);
    window.addEventListener("focus", auRetour);
    return () => {
      document.removeEventListener("visibilitychange", auRetour);
      window.removeEventListener("focus", auRetour);
    };
  }, [charger]);

  if (hash === "#mes-analyses") return <Navigate to="/musee#mes-analyses" replace />;

  const pages = liste ? Math.max(1, Math.ceil(liste.total / PAR_PAGE)) : 1;
  const allerA = (p: number) => {
    setParams(p > 1 ? { page: String(p) } : {});
    window.scrollTo({ top: 0 });
  };
  // Page demandée au-delà de la dernière (enquêtes supprimées entre-temps) : retour à la dernière.
  if (liste && liste.total > 0 && liste.analyses.length === 0 && numero > pages)
    return <Navigate to={pages > 1 ? `/archives?page=${pages}` : "/archives"} replace />;

  const debut = (numero - 1) * PAR_PAGE;

  return (
    <main id="contenu" className={page}>
      <EnTete sous="Chaque texte examiné par l’Analyseur de vérité est conservé ici, avec son rapport complet. Les dossiers scientifiques du musée, eux, se consultent dans la Carte des preuves." />
      <AvisPartage />
      {erreur && <Avis texte={erreur} />}
      {!liste && !erreur && <p className={chargement}>Ouverture des archives…</p>}
      {liste?.total === 0 && (
        <div className="mt-12">
          <Avis texte="Aucune enquête n’a encore été archivée." />
          <Link to="/scanner" viewTransition className={retour}>
            Examiner un texte avec l’{NOMS.analyseur} →
          </Link>
        </div>
      )}
      {liste && liste.total > 0 && (
        <>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase tabular-nums" aria-live="polite">
              {liste.total} enquête{liste.total > 1 ? "s" : ""} archivée{liste.total > 1 ? "s" : ""}
              {pages > 1 && ` · ${debut + 1} à ${debut + liste.analyses.length}, les plus récentes d’abord`}
            </p>
            <button
              type="button"
              onClick={() => {
                setActualisation(true);
                charger();
              }}
              disabled={actualisation}
              className="inline-flex cursor-pointer items-center gap-2 font-mono text-micro tracking-catalogue text-os-3 uppercase transition-colors hover:text-os disabled:cursor-default disabled:opacity-50"
            >
              <RefreshCw size={12} aria-hidden="true" className={actualisation ? "animate-spin" : ""} /> Actualiser
            </button>
          </div>
          <ol className="mt-4 border-t border-os" start={debut + 1}>
            {liste.analyses.map((a) => (
              <li key={a.id}>
                <Link
                  to={`/archives/${encodeURIComponent(a.id)}`}
                  viewTransition
                  className="group grid gap-3 border-b border-trait py-7 transition-colors duration-300 hover:bg-onyx-3/60 lg:grid-cols-12 lg:gap-x-6 lg:px-2"
                >
                  <div className="lg:col-span-7">
                    <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
                      {dateLisible(a.cree_le)} · {a.origine === "musee" ? "Pièce du musée" : "Texte libre"}
                      {a.mode === "regles" && " · Règles locales"}
                      {a.remplacee_par ? (
                        <span className="text-os-3"> · Résultat provisoire, refait depuis</span>
                      ) : (
                        a.etat === "degradee" && a.mode !== "regles" && <span className="text-cyan-pale"> · Vérification partielle</span>
                      )}
                    </p>
                    <p className="mt-2 font-serif text-[1.6rem]/[1.15] wrap-anywhere transition-transform duration-500 ease-doux group-hover:translate-x-2">
                      {a.titre ?? "Texte sans titre"}
                    </p>
                    <p className="mt-2 line-clamp-2 text-[0.92rem] text-os-2 italic wrap-anywhere">« {a.extrait} »</p>
                  </div>
                  <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase lg:col-span-3 lg:self-center">
                    {a.nb_affirmations} affirmation{a.nb_affirmations > 1 ? "s" : ""} · {a.nb_sources} source{a.nb_sources > 1 ? "s" : ""}{" "}
                    identifiée{a.nb_sources > 1 ? "s" : ""} · {a.references} lien{a.references > 1 ? "s" : ""} au catalogue
                  </p>
                  <div className="lg:col-span-2 lg:self-center lg:text-right">
                    {a.fiabilite !== null && a.fiabilite !== undefined && (
                      <p className="font-mono text-[1.35rem] text-os tabular-nums">
                        {a.fiabilite}
                        <span className="text-[0.8rem] text-os-3"> %</span>
                      </p>
                    )}
                    <p className="font-serif text-[1.15rem] text-laiton-clair italic">{a.verdict ?? a.synthese} →</p>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
          {pages > 1 && (
            <nav aria-label="Parcourir les enquêtes" className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-os-2">
                Page {numero} sur {pages}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={numero <= 1}
                  onClick={() => allerA(numero - 1)}
                  className="cursor-pointer border border-trait px-3 py-2 text-sm text-laiton-clair hover:border-laiton disabled:cursor-default disabled:opacity-45"
                >
                  <span aria-hidden="true">← </span>Plus récentes
                </button>
                <button
                  type="button"
                  disabled={numero >= pages}
                  onClick={() => allerA(numero + 1)}
                  className="cursor-pointer border border-trait px-3 py-2 text-sm text-laiton-clair hover:border-laiton disabled:cursor-default disabled:opacity-45"
                >
                  Plus anciennes<span aria-hidden="true"> →</span>
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </main>
  );
}

/** /archives/:id : une enquête lue dans MongoDB, avec son texte original et son rapport complet. */
function Enquete({ id }: { id: string }) {
  const naviguer = useNavigate();
  const [analyse, setAnalyse] = useState<AnalyseArchivee | null>(null);
  const [etat, setEtat] = useState<"charge" | "ok" | "absente" | "erreur">("charge");
  const [erreur, setErreur] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  const [suppression, setSuppression] = useState<"repos" | "en_cours" | "echec">("repos");

  useEffect(() => {
    window.scrollTo({ top: 0 });
    archivesApi
      .lire(id)
      .then((a) => {
        setAnalyse(a);
        setEtat("ok");
        document.title = titrePage(`${NOMS.archives} · ${a.titre ?? "Texte sans titre"}`);
      })
      .catch((e) => {
        setErreur(messageErreur(e, "L’enquête n’a pas pu être ouverte"));
        setEtat(e instanceof ErreurApi && e.status === 404 ? "absente" : "erreur");
      });
  }, [id]);

  const supprimer = () => {
    setSuppression("en_cours");
    archivesApi
      .supprimer(id)
      .then(() => naviguer("/archives", { replace: true }))
      .catch(() => setSuppression("echec"));
  };

  if (etat !== "ok" || !analyse)
    return (
      <main id="contenu" className={`${page} min-h-svh`}>
        <Link to="/archives" viewTransition className={retour}>
          ← Toutes les enquêtes
        </Link>
        {etat === "charge" && <p className={chargement}>Ouverture de l’enquête…</p>}
        {etat === "absente" && <Avis texte="Cette enquête n’existe pas dans les archives, ou elle a été supprimée." />}
        {etat === "erreur" && <Avis texte={erreur} />}
      </main>
    );

  const fiabilite = analyse.rapport.fiabilite;

  return (
    <main id="contenu" className={page}>
      <nav className="mb-10 flex flex-wrap justify-between gap-4" aria-label="Fil d’Ariane">
        <Link to="/archives" viewTransition className={retour}>
          ← Toutes les enquêtes
        </Link>
        <span className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Archivée le {dateLisible(analyse.cree_le)}</span>
      </nav>

      <header className="grid gap-10 border-b border-trait pb-12 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-8">
          <p className={surtitre}>
            Enquête archivée · {analyse.origine === "musee" ? "Pièce du musée" : "Texte libre"}
          </p>
          <h1 className="mt-4 font-serif text-[clamp(2.2rem,5vw,4.2rem)]/[1.05] wrap-anywhere">{analyse.titre ?? "Texte sans titre"}</h1>
          {fiabilite && (
            <p className="mt-5 font-mono text-micro tracking-catalogue text-laiton-clair uppercase">
              Score documentaire {fiabilite.pourcentage} % · {fiabilite.categorie_libelle}
            </p>
          )}
          <section className="mt-8" aria-labelledby="texte-original">
            <h2 id="texte-original" className="flex items-center gap-2 font-mono text-micro tracking-catalogue text-os-3 uppercase">
              <FileText size={13} aria-hidden="true" /> Texte original soumis
            </h2>
            <p className="mt-3 border-l border-laiton/60 pl-4 font-serif text-[1.15rem]/[1.6] whitespace-pre-line text-os wrap-anywhere">{analyse.texte}</p>
          </section>
        </div>
        <aside className="lg:col-span-4 lg:border-l lg:border-trait lg:pl-8">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Liens au catalogue du musée</p>
          {analyse.references_catalogue.length === 0 ? (
            <p className="mt-3 text-[0.92rem]/relaxed text-os-3 italic">
              Aucune affirmation de ce texte n’a été rattachée à un dossier de sources du musée.
            </p>
          ) : (
            <ul className="mt-3 grid gap-5">
              {analyse.references_catalogue.map((r) => (
                <li key={`${r.affirmation_extraite_id}-${r.affirmation_id}`}>
                  <p className="text-[0.92rem] text-os-2">« {r.enonce_extrait} »</p>
                  <Link
                    to={`/preuves/${encodeURIComponent(r.affirmation_id)}`}
                    viewTransition
                    className="mt-2 inline-flex items-center gap-1.5 font-mono text-micro tracking-catalogue text-cyan-pale uppercase hover:underline"
                  >
                    <Waypoints size={12} aria-hidden="true" /> Dossier {r.affirmation_id}
                  </Link>
                  <ul className="mt-2 grid gap-1.5">
                    {r.sources.map((s) => (
                      <li key={s.id} className="text-[0.82rem]/snug">
                        <span className={`font-mono text-[0.6rem] tracking-catalogue uppercase ${TYPES[s.type as TypeSource]?.texte ?? "text-os-3"}`}>
                          {TYPES[s.type as TypeSource]?.court ?? s.type}
                        </span>{" "}
                        <a href={s.url} target="_blank" rel="noreferrer" lang="en" className="text-os-2 hover:text-os hover:underline">
                          {s.titre} <ExternalLink size={10} className="inline" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-10 border-t border-trait pt-6">
            {!confirmer ? (
              <button
                type="button"
                onClick={() => setConfirmer(true)}
                className="inline-flex cursor-pointer items-center gap-2 font-mono text-micro tracking-catalogue text-os-3 uppercase transition-colors hover:text-vermillon"
              >
                <Trash2 size={13} aria-hidden="true" /> Supprimer cette enquête
              </button>
            ) : (
              <div role="alertdialog" aria-labelledby="confirmer-suppression">
                <p id="confirmer-suppression" className="text-[0.92rem] text-os">
                  Supprimer définitivement cette enquête des archives ?
                </p>
                <div className="mt-3 flex gap-3">
                  <button
                    type="button"
                    onClick={supprimer}
                    disabled={suppression === "en_cours"}
                    className="cursor-pointer border border-vermillon px-4 py-2 font-mono text-micro tracking-catalogue text-vermillon uppercase transition-colors hover:bg-vermillon/10 disabled:opacity-50"
                  >
                    {suppression === "en_cours" ? "Suppression…" : "Supprimer"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmer(false)}
                    className="cursor-pointer border border-trait px-4 py-2 font-mono text-micro tracking-catalogue text-os-2 uppercase hover:text-os"
                  >
                    Annuler
                  </button>
                </div>
                {suppression === "echec" && <p className="mt-2 text-[0.85rem] text-vermillon">La suppression a échoué. Réessayez dans un instant.</p>}
              </div>
            )}
          </div>
        </aside>
      </header>

      <div className="mt-10" />
      <Investigation key={analyse.id} rapport={analyse.rapport} onNouvelle={() => naviguer("/scanner")} />
    </main>
  );
}

export default function Archives() {
  const { id } = useParams();
  return id ? <Enquete key={id} id={id} /> : <Liste />;
}
