import { m } from "framer-motion";
import { Archive, LoaderCircle, ScanSearch, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Protocole from "../components/scanner/Protocole";
import BandeauMode from "../components/BandeauMode";
import Investigation from "../components/scanner/investigation/Investigation";
import { memoriserEnquete } from "../services/enquete";
import { analyserTexte, ErreurAnalyse, LIMITES, valider } from "../services/analysisApi";
import { api, MESSAGE_HORS_LIGNE } from "../services/api";
import { archivesApi } from "../services/archivesApi";
import { surtitre, surtitreBase } from "../styles";
import type { AnalyzeResponse, Fiche } from "../types";
import { NOMS, titrePage } from "../textes";

type Etat =
  | { t: "repos" }
  | { t: "analyse" }
  | { t: "ok"; rapport: AnalyzeResponse }
  | { t: "erreur"; message: string };

/**
 * Pendant l'analyse : ce qui se passe réellement, sans simulation. La requête est partie
 * (vrai), le serveur travaille (durée réellement mesurée), la vérification des extraits
 * et le calcul arrivent avec la réponse. Aucun résultat n'est montré avant elle.
 */
function EnqueteEnCours({ ecoule, longueur }: { ecoule: number; longueur: number }) {
  const etapes = [
    { nom: "Texte transmis au laboratoire", etat: `${longueur} caractères envoyés`, fait: true },
    { nom: "Analyse par le moteur d’intelligence artificielle", etat: `en cours · ${ecoule.toFixed(1)} s`, fait: false, actif: true },
    { nom: "Vérification mot pour mot des extraits et calcul du niveau de preuve", etat: "livrés avec la réponse du serveur", fait: false },
  ];
  return (
    <section className="mt-[14vh] border-t border-os pt-5" aria-label="Enquête en cours" aria-busy="true">
      <p className="flex items-baseline gap-3 font-mono text-etiquette tracking-etiquette uppercase">
        <span className="text-laiton-clair">00</span>
        <span className="text-os-3">Enquête en cours</span>
      </p>
      <p className="mt-4 font-serif text-aile text-os-2">
        Le dossier <em className="text-laiton-clair">s’ouvre</em>…
      </p>
      <ol className="mt-10 grid max-w-3xl gap-0">
        {etapes.map((e, i) => (
          <li
            key={e.nom}
            className={`grid grid-cols-[3rem_1fr_auto] items-baseline gap-x-4 border-t border-trait py-3 font-mono text-xs tracking-widest uppercase ${
              e.fait ? "text-os-2" : e.actif ? "text-cyan-pale" : "text-os-3/60"
            }`}
          >
            <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
            <span>{e.nom}</span>
            <span className="normal-case tracking-normal tabular-nums" aria-hidden={e.actif ? undefined : true}>
              {e.fait ? "✓ " : e.actif ? <span className="mr-1 inline-block size-2 animate-pulse rounded-full bg-cyan align-middle" /> : ""}
              {e.etat}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-6 max-w-2xl text-[0.85rem] text-os-3 italic">
        Rien n’est simulé : le rapport apparaîtra dès que le serveur aura répondu.
      </p>
    </section>
  );
}

const champ =
  "w-full rounded-none border bg-onyx-2/70 px-4 py-3 text-os transition-[border-color,background-color,box-shadow] duration-300 placeholder:text-os-3 placeholder:italic focus:bg-onyx-3/85 focus:shadow-[0_0_0_1px_rgb(95_227_255/0.35),0_0_36px_rgb(95_227_255/0.18)] focus:outline-none disabled:opacity-60";

export default function Scanner() {
  const [params, setParams] = useSearchParams();
  const [titre, setTitre] = useState("");
  const [texte, setTexte] = useState("");
  const [ficheId, setFicheId] = useState<string | null>(null);
  const [fiches, setFiches] = useState<Fiche[]>([]);
  const [soumis, setSoumis] = useState(false);
  const [etat, setEtat] = useState<Etat>({ t: "repos" });
  const [depart, setDepart] = useState(0);
  const [maintenant, setMaintenant] = useState(0);
  const zone = useRef<HTMLTextAreaElement>(null);
  const requete = useRef<AbortController | null>(null);

  const erreurs = soumis ? valider({ titre, texte }) : {};
  const enCours = etat.t === "analyse";

  // Promesse préremplie depuis une fiche : /scanner?fiche=<id>
  useEffect(() => {
    document.title = titrePage(NOMS.analyseur);
    api.fiches().then(setFiches).catch(() => {});
    const id = params.get("fiche");
    if (id)
      api
        .fiche(id)
        .then((f) => {
          setTitre(f.titre);
          setTexte(f.promesse);
          setFicheId(f.id);
        })
        .catch(() => {});
    return () => requete.current?.abort();
  }, [params]);

  // Analyse archivée : /scanner?analyse=<id> la rouvre depuis les Archives (après une
  // actualisation, ou depuis un lien), sans relancer l'IA.
  const analyseId = params.get("analyse");
  const dejaAffichee = etat.t === "ok" && etat.rapport.analyse_id === analyseId;
  useEffect(() => {
    if (!analyseId || dejaAffichee) return;
    let vivant = true;
    archivesApi
      .lire(analyseId)
      .then((a) => {
        if (!vivant) return;
        setTitre(a.titre ?? "");
        setTexte(a.texte);
        setFicheId(a.fiche_id);
        setEtat({ t: "ok", rapport: a.rapport });
      })
      .catch(() => {
        if (vivant) setEtat({ t: "erreur", message: "Cette enquête n’a pas pu être retrouvée dans les archives." });
      });
    return () => {
      vivant = false;
    };
  }, [analyseId, dejaAffichee]);

  // Durée réelle de l'analyse en cours (aucune étape simulée).
  useEffect(() => {
    if (!enCours) return;
    const t = window.setInterval(() => setMaintenant(Date.now()), 200);
    return () => window.clearInterval(t);
  }, [enCours]);
  const ecoule = Math.max(0, (maintenant - depart) / 1000);

  // Le rapport entre en scène : on y descend.
  useEffect(() => {
    if (etat.t === "ok") document.getElementById("rapport")?.scrollIntoView({ behavior: "smooth" });
  }, [etat]);

  const choisirFiche = (f: Fiche) => {
    setTitre(f.titre);
    setTexte(f.promesse);
    setFicheId(f.id);
    zone.current?.focus();
  };

  const lancer = (e?: FormEvent) => {
    e?.preventDefault();
    setSoumis(true);
    const fautes = valider({ titre, texte });
    if (fautes.texte || fautes.titre) {
      zone.current?.focus();
      return;
    }
    requete.current?.abort();
    const ctrl = new AbortController();
    requete.current = ctrl;
    setDepart(Date.now());
    setMaintenant(Date.now());
    setEtat({ t: "analyse" });
    analyserTexte({ titre, texte, fiche_id: ficheId }, ctrl.signal)
      .then((rapport) => {
        // La salle des défis s'ouvre sur l'invention examinée (identifiants seulement).
        memoriserEnquete(rapport, ficheId);
        setEtat({ t: "ok", rapport });
        // L'adresse garde l'identifiant d'archive : une actualisation retrouve ce rapport.
        if (rapport.analyse_id) setParams({ analyse: rapport.analyse_id }, { replace: true });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setEtat({ t: "erreur", message: err instanceof ErreurAnalyse ? err.message : MESSAGE_HORS_LIGNE });
      });
  };

  const raccourci = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) lancer();
  };

  const nouvelle = () => {
    setEtat({ t: "repos" });
    if (params.get("analyse")) setParams({}, { replace: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => zone.current?.focus(), 400);
  };

  const longueur = texte.trim().length;

  return (
    <main id="contenu" className="relative z-1 px-marge pt-26 pb-24">
      <header className="grid gap-6 border-b border-trait pb-10 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-8">
          <p className={surtitre}>Laboratoire · Niveau −2</p>
          <h1 className="mt-4 font-serif text-salle">
            Analyseur <em className="text-laiton-clair">de vérité</em>
          </h1>
        </div>
        <p className="self-end text-os-2 lg:col-span-4">
          Collez un texte, ou choisissez une promesse de la collection. Le laboratoire en extrait
          chaque affirmation, retrouve ses passages exacts et compte ce qui est réellement documenté.
        </p>
      </header>

      <div className="mt-12 grid gap-14 lg:grid-cols-12 lg:gap-x-6">
        {/* Formulaire */}
        <form onSubmit={lancer} noValidate className="lg:col-span-7" aria-busy={enCours}>
          <fieldset disabled={enCours} className="grid gap-7">
            <legend className="sr-only">Texte à examiner</legend>

            {fiches.length > 0 && (
              <div>
                <p className={`${surtitreBase} text-os-3`}>Promesses de la collection</p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {fiches.map((f) => (
                    <li key={f.id}>
                      <button
                        type="button"
                        onClick={() => choisirFiche(f)}
                        aria-pressed={ficheId === f.id}
                        className={`cursor-pointer border px-3 py-1.5 text-left font-serif text-[1.05rem] transition-colors duration-300 ${
                          ficheId === f.id
                            ? "border-laiton bg-laiton/10 text-os"
                            : "border-trait text-os-2 hover:border-os-3 hover:text-os"
                        }`}
                      >
                        <span className="mr-2 font-mono text-micro text-laiton">{f.annee}</span>
                        {f.titre}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label htmlFor="scanner-titre" className={`${surtitreBase} text-os-3`}>
                Titre <span className="normal-case tracking-normal">(facultatif)</span>
              </label>
              <input
                id="scanner-titre"
                value={titre}
                onChange={(e) => setTitre(e.target.value)}
                maxLength={LIMITES.titreMax + 20}
                placeholder="Ex. : Article sur les façades bioclimatiques"
                aria-invalid={!!erreurs.titre}
                aria-describedby={erreurs.titre ? "erreur-titre" : undefined}
                className={`${champ} mt-2 font-serif text-[1.3rem] ${erreurs.titre ? "border-vermillon" : "border-trait focus:border-cyan"}`}
              />
              {erreurs.titre && (
                <p id="erreur-titre" className="mt-2 text-[0.85rem] text-vermillon">
                  {erreurs.titre}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="scanner-texte" className={`${surtitreBase} text-os-3`}>
                  Texte à examiner
                </label>
                <span
                  className={`font-mono text-[0.68rem] tabular-nums ${
                    longueur > LIMITES.texteMax ? "text-vermillon" : "text-os-3"
                  }`}
                >
                  {longueur} / {LIMITES.texteMax}
                </span>
              </div>
              <div className="relative mt-2 overflow-hidden">
                <textarea
                  ref={zone}
                  id="scanner-texte"
                  value={texte}
                  onChange={(e) => {
                    setTexte(e.target.value);
                    // La fiche reste rattachée même si la promesse est reformulée ;
                    // seul un champ vidé (ou « Détacher ») rompt le lien.
                    if (ficheId && !e.target.value.trim()) setFicheId(null);
                  }}
                  onKeyDown={raccourci}
                  rows={6}
                  placeholder="Collez ici un article, une publicité, une promesse…"
                  aria-invalid={!!erreurs.texte}
                  aria-describedby={erreurs.texte ? "erreur-texte" : "aide-texte"}
                  className={`${champ} min-h-40 resize-y text-base/[1.65] ${
                    erreurs.texte ? "border-vermillon" : "border-trait focus:border-cyan"
                  }`}
                />
                {/* Faisceau de lecture pendant l'analyse */}
                {enCours && (
                  <span
                    className="pointer-events-none absolute inset-x-0 h-16 animate-balayage bg-[linear-gradient(to_bottom,transparent,rgb(95_227_255/0.14),transparent)] after:absolute after:inset-x-0 after:top-1/2 after:h-px after:bg-cyan after:shadow-[0_0_14px_rgb(95_227_255/0.9)]"
                    aria-hidden="true"
                  />
                )}
              </div>
              {erreurs.texte ? (
                <p id="erreur-texte" className="mt-2 text-[0.85rem] text-vermillon">
                  {erreurs.texte}
                </p>
              ) : (
                <p id="aide-texte" className="mt-2 text-[0.85rem] text-os-3">
                  Vous pouvez modifier la promesse avant l’analyse. Ctrl + Entrée pour lancer.
                </p>
              )}
              {ficheId && (
                <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-l-2 border-laiton/60 pl-3 text-[0.85rem] text-os-2">
                  <span>
                    Rattachée à la fiche{" "}
                    <span className="font-serif text-[1rem] text-os">« {fiches.find((f) => f.id === ficheId)?.titre ?? ficheId} »</span> :
                    ses sources seront utilisées, même si vous reformulez la promesse.
                  </span>
                  <button
                    type="button"
                    onClick={() => setFicheId(null)}
                    className="cursor-pointer font-mono text-micro tracking-catalogue text-os-3 uppercase underline-offset-4 hover:text-os hover:underline"
                  >
                    Détacher
                  </button>
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="min-h-5 font-mono text-etiquette tracking-[0.1em] text-laiton-clair" aria-live="polite">
                {enCours ? `Analyse en cours · ${ecoule.toFixed(1)} s` : ""}
              </p>
              <m.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                className="group relative inline-flex cursor-pointer items-center justify-center gap-3 bg-os px-7 py-4 font-mono text-[0.75rem] font-medium tracking-etiquette text-onyx uppercase transition-[background-color,translate] duration-350 ease-doux enabled:hover:-translate-y-0.5 enabled:hover:bg-laiton-clair disabled:cursor-wait"
              >
                {enCours ? (
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <ScanSearch size={16} className="transition-transform duration-500 group-hover:rotate-12" aria-hidden="true" />
                )}
                {enCours ? "Analyse en cours" : "Analyser"}
                {enCours && <span className="pointer-events-none absolute -inset-1 animate-ping border border-cyan/60" aria-hidden="true" />}
              </m.button>
            </div>
            <p className="mt-4 text-right text-[0.78rem] text-os-3">
              Chaque analyse est conservée dans les {NOMS.archives.toLowerCase()} du musée, visibles par tous les visiteurs : n’y soumettez pas de texte personnel.
            </p>
          </fieldset>

          {etat.t === "erreur" && (
            <div role="alert" className="mt-8 flex gap-4 border-t border-vermillon pt-5">
              <TriangleAlert size={20} strokeWidth={1.6} className="mt-1 shrink-0 text-vermillon" aria-hidden="true" />
              <div>
                <p className={`${surtitreBase} text-vermillon`}>L’analyse n’a pas abouti</p>
                <p className="mt-2 font-serif text-[1.4rem]/snug">{etat.message}</p>
                <button
                  type="button"
                  onClick={() => lancer()}
                  className="mt-4 cursor-pointer border-b border-os-3 pb-0.5 font-mono text-etiquette tracking-etiquette uppercase hover:border-laiton hover:text-laiton-clair"
                >
                  Relancer l’analyse
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Protocole : ce que mesure le score */}
        <aside className="lg:col-span-5" aria-labelledby="protocole-titre">
          <p id="protocole-titre" className={surtitre}>
            Le protocole
          </p>
          <p className="mt-4 mb-6 font-serif text-[1.5rem]/[1.25]">
            Chaque affirmation reçoit un score de 0 à 3 : un point par élément{" "}
            <em className="text-laiton-clair">prouvé dans le texte.</em>
          </p>
          <Protocole compact />
          <p className="mt-5 text-[0.88rem]/relaxed text-os-3">
            Ce score mesure la documentation disponible, pas la probabilité que l’affirmation soit
            vraie. Une promesse peut être juste et mal documentée, ou bien documentée et fausse.
          </p>
        </aside>
      </div>

      {enCours && <EnqueteEnCours ecoule={ecoule} longueur={texte.trim().length} />}
      {etat.t === "ok" && (
        <p
          role="status"
          className={`mt-[10vh] flex flex-wrap items-center gap-x-3 gap-y-1 border-l-2 pl-4 text-[0.9rem] ${
            etat.rapport.analyse_id ? "border-cyan/60 text-os-2" : "border-vermillon/70 text-os-2"
          }`}
        >
          <Archive size={14} className={etat.rapport.analyse_id ? "text-cyan-pale" : "text-vermillon"} aria-hidden="true" />
          {etat.rapport.analyse_id ? (
            <>
              Enquête archivée dans les {NOMS.archives.toLowerCase()} du musée.
              <Link to={`/archives/${encodeURIComponent(etat.rapport.analyse_id)}`} viewTransition className="font-mono text-micro tracking-catalogue text-cyan-pale uppercase hover:underline">
                Voir dans les archives →
              </Link>
            </>
          ) : (
            (etat.rapport.archivage ?? "Cette enquête n’a pas été archivée.")
          )}
        </p>
      )}
      {etat.t === "ok" && (
        <div className="mt-6">
          <BandeauMode rapport={etat.rapport} />
        </div>
      )}
      {etat.t === "ok" && <Investigation key={etat.rapport.duree_ms + etat.rapport.texte} rapport={etat.rapport} onNouvelle={nouvelle} />}
    </main>
  );
}
