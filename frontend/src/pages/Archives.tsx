import { ScanSearch } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import Avis from "../components/Avis";
import DossierSource from "../components/evidence/DossierSource";
import GrapheRelations from "../components/evidence/GrapheRelations";
import NiveauPreuve from "../components/evidence/NiveauPreuve";
import SpectrePreuves from "../components/evidence/SpectrePreuves";
import { TEINTE_STATUT, TYPES } from "../components/evidence/visuel";
import Chapitre from "../components/scanner/investigation/Chapitre";
import { ErreurApi, MESSAGE_HORS_LIGNE } from "../services/api";
import { evidenceApi } from "../services/evidenceApi";
import { chargement, retour, surtitre } from "../styles";
import type { EvidenceMap as Carte, ResumeEvidence, TypeSource } from "../types";
import { ACTIONS, NOMS, titrePage } from "../textes";

const page = "relative z-1 px-marge pt-26 pb-24";
const ORDRE: TypeSource[] = ["support", "contradiction", "context", "insufficient"];
const dossiersParPage = 3;

/** Adresse de la carte d'un dossier : un clic sur un titre ouvre son analyse complète. */
const versDossier = (id: string) => `/archives/${encodeURIComponent(id)}`;

function EnTete({ titre }: { titre: ReactNode }) {
  return (
    <header className="border-b border-trait pb-10">
      <p className={surtitre}>Archives documentaires · Niveau −2</p>
      <h1 className="mt-4 font-serif text-salle">{titre}</h1>
    </header>
  );
}

/** /archives : la liste des dossiers de preuves. */
function Index() {
  const { hash } = useLocation();
  const [dossiers, setDossiers] = useState<ResumeEvidence[] | null>(null);
  const [pageDossiers, setPageDossiers] = useState(0);
  const [erreur, setErreur] = useState(false);

  const total = dossiers?.length ?? 0;
  const debut = pageDossiers * dossiersParPage;
  const fin = Math.min(debut + dossiersParPage, total);

  useEffect(() => {
    document.title = titrePage(NOMS.carte);
    evidenceApi.liste().then(setDossiers).catch(() => setErreur(true));
  }, []);

  if (hash === "#mes-analyses") return <Navigate to="/musee#mes-analyses" replace />;

  const changerPage = (p: number) => {
    setPageDossiers(p);
    window.scrollTo({ top: 0 });
  };

  return (
    <main id="contenu" className={page}>
      <EnTete titre={<>Carte des <em className="text-laiton-clair">preuves</em></>} />
      <p className="mt-8 max-w-2xl text-os-2">
        Pour chaque promesse de la collection, l’équipe du musée a réuni des sources réelles, ouvertes et vérifiées.
        La carte montre ce que chacune démontre vraiment — et ce qu’elle ne démontre pas.
      </p>

      {erreur && <Avis texte={MESSAGE_HORS_LIGNE} />}
      {!dossiers && !erreur && <p className={chargement}>Ouverture des archives…</p>}
      {dossiers?.length === 0 && <Avis texte="Aucun dossier de sources n’a encore été constitué." />}

      {dossiers && dossiers.length > 0 && (
        <section className="mt-12" aria-label="Dossiers de preuves">
          {total > dossiersParPage && (
            <nav aria-label="Parcourir les dossiers" className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-os-2" aria-live="polite">
                Dossiers {debut + 1} à {fin} sur {total}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={debut === 0}
                  onClick={() => changerPage(pageDossiers - 1)}
                  className="cursor-pointer border border-trait px-3 py-2 text-sm text-laiton-clair hover:border-laiton disabled:cursor-default disabled:opacity-45"
                >
                  <span aria-hidden="true">← </span>Précédents
                </button>
                <button
                  type="button"
                  disabled={fin === total}
                  onClick={() => changerPage(pageDossiers + 1)}
                  className="cursor-pointer border border-trait px-3 py-2 text-sm text-laiton-clair hover:border-laiton disabled:cursor-default disabled:opacity-45"
                >
                  Suivants<span aria-hidden="true"> →</span>
                </button>
              </div>
            </nav>
          )}

          <ol className="border-t border-os" start={debut + 1}>
            {dossiers.slice(debut, fin).map((d) => (
              <li key={d.id}>
                <Link
                  to={versDossier(d.id)}
                  viewTransition
                  className="group grid gap-4 border-b border-trait py-7 transition-colors duration-300 hover:bg-onyx-3/60 lg:grid-cols-12 lg:gap-x-6 lg:px-2"
                >
                  <p className="font-serif text-[1.7rem]/[1.15] transition-transform duration-500 ease-doux group-hover:translate-x-2 lg:col-span-6">
                    « {d.enonce} »
                  </p>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-micro tracking-catalogue text-os-3 uppercase lg:col-span-3 lg:self-center">
                    {ORDRE.map((t) => (
                      <span key={t} className={d.repartition[t] ? TYPES[t].texte : ""}>
                        {TYPES[t].court} {d.repartition[t]}
                      </span>
                    ))}
                  </p>
                  <p
                    className={`font-serif text-[1.3rem] italic lg:col-span-3 lg:self-center lg:text-right ${TEINTE_STATUT[d.statut].split(" ")[0]}`}
                  >
                    {d.statut_libelle} →
                  </p>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}

/** /archives/:id : la carte complète d'une affirmation. */
function Dossier({ id }: { id: string }) {
  const [carte, setCarte] = useState<Carte | null>(null);
  const [etat, setEtat] = useState<"charge" | "ok" | "absent" | "erreur">("charge");
  const [choisie, setChoisie] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    evidenceApi
      .carte(id)
      .then((c) => {
        setCarte(c);
        setEtat("ok");
        document.title = titrePage(`${NOMS.carte} · ${c.affirmation.enonce}`);
      })
      .catch((e) => setEtat(e instanceof ErreurApi && e.status === 404 ? "absent" : "erreur"));
  }, [id]);

  if (etat !== "ok" || !carte)
    return (
      <main id="contenu" className={`${page} min-h-svh`}>
        <Link to="/archives" viewTransition className={retour}>
          ← Toutes les archives
        </Link>
        {etat === "charge" && <p className={chargement}>Ouverture du dossier…</p>}
        {etat === "erreur" && <Avis texte={MESSAGE_HORS_LIGNE} />}
        {etat === "absent" && <Avis texte="Aucun dossier de preuves n’existe pour cette affirmation." />}
      </main>
    );

  const ev = carte.evaluation;
  const source = carte.sources.find((s) => s.id === choisie) ?? carte.sources[0] ?? null;

  return (
    <main id="contenu" className={page}>
      <nav
        className="mb-10 flex justify-between gap-4 font-mono text-[0.68rem] tracking-catalogue text-os-3 uppercase"
        aria-label="Fil d’Ariane"
      >
        <Link to="/archives" viewTransition className={retour}>
          ← Toutes les archives
        </Link>
        <span className="hidden sm:inline">
          {NOMS.carte} / {carte.affirmation.id}
        </span>
      </nav>

      {/* 1. L'affirmation et son statut */}
      <header className="grid gap-10 border-b border-trait pb-12 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-8">
          <p className={surtitre}>{NOMS.carte} · affirmation principale</p>
          <blockquote className="mt-5 font-serif text-[clamp(2.2rem,5vw,4.8rem)]/[1.05] tracking-[-0.025em] text-balance">
            <span className="text-laiton">« </span>
            {carte.affirmation.enonce}
            <span className="text-laiton"> »</span>
          </blockquote>
          <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
            {carte.affirmation.fiche_id && (
              <Link to={`/salle/${encodeURIComponent(carte.affirmation.fiche_id)}`} viewTransition className={retour}>
                Voir la pièce dans sa salle →
              </Link>
            )}
            {carte.affirmation.fiche_id && (
              <Link
                to={`/scanner?fiche=${encodeURIComponent(carte.affirmation.fiche_id)}`}
                viewTransition
                className={`${retour} inline-flex items-center gap-2`}
              >
                <ScanSearch size={13} aria-hidden="true" /> Analyser le texte {ACTIONS.avecAnalyseur}
              </Link>
            )}
          </div>
        </div>
        <aside className="lg:col-span-4 lg:border-l lg:border-trait lg:pl-8">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Niveau de preuve</p>
          <p className={`mt-3 inline-block -rotate-2 border-2 px-4 py-3 font-serif text-[2rem]/[1.05] italic ${TEINTE_STATUT[ev.statut]}`}>
            {ev.statut_libelle}
          </p>
          <p className="mt-4 text-[0.95rem]/relaxed text-os-2">
            {ev.libelle} d’après les sources · {carte.sources.length} source{carte.sources.length > 1 ? "s" : ""} au dossier,{" "}
            {ev.sources_directes} directe{ev.sources_directes > 1 ? "s" : ""}.
          </p>
        </aside>
      </header>

      {/* 2. Le graphe des relations, interactif */}
      <Chapitre
        id="evidence-graphe"
        numero="01"
        code="Graphe des relations"
        titre={<>Affirmation et <em className="text-laiton-clair">sources</em></>}
        chapo="Chaque source est reliée à l’affirmation selon ce qu’elle apporte réellement. Les liens de contexte s’arrêtent avant l’affirmation : expliquer un principe n’est pas prouver un résultat."
      >
        {carte.sources.length === 0 ? (
          <p className="font-serif text-avis text-os-2">Aucune source n’a encore été versée à ce dossier.</p>
        ) : (
          <GrapheRelations carte={carte} choisie={source?.id ?? null} onChoisir={setChoisie} />
        )}
      </Chapitre>

      {/* 3. Le spectre de la preuve */}
      <Chapitre
        id="evidence-carte"
        numero="02"
        code="Carte des preuves"
        titre={<>Le spectre de la <em className="text-laiton-clair">preuve</em></>}
        chapo="Chaque source est placée selon sa distance au résultat annoncé. Seule une mesure directe du résultat annoncé — dans les conditions où il est annoncé — peut atteindre l’affirmation."
      >
        {carte.sources.length === 0 ? (
          <p className="font-serif text-avis text-os-2">Aucune source n’a encore été versée à ce dossier.</p>
        ) : (
          <SpectrePreuves carte={carte} choisie={source?.id ?? null} onChoisir={setChoisie} />
        )}
      </Chapitre>

      {/* 4. Le dossier de la source choisie */}
      {source && (
        <Chapitre id="evidence-source" numero="03" code="Fiche de la source" titre={<>Ce que dit <em className="text-laiton-clair">la source</em></>}>
          <DossierSource s={source} consulteLe={carte.consulte_le} />
        </Chapitre>
      )}

      {/* 5. Le moteur mathématique */}
      <Chapitre
        id="evidence-niveau"
        numero="04"
        code="Moteur mathématique de vérité"
        titre={<>Niveau de <em className="text-laiton-clair">preuve</em></>}
        chapo="Les trois critères du moteur, cette fois évalués d’après les sources. Une source de contexte n’est jamais une preuve directe : elle ne rapporte aucun point."
      >
        <NiveauPreuve ev={ev} sources={carte.sources} />
      </Chapitre>

      {/* 6. Synthèse */}
      <Chapitre id="evidence-synthese" numero="05" code="Synthèse" titre={<>Établi, <em className="text-laiton-clair">à vérifier</em>, limites</>}>
        <div className="grid gap-12 lg:grid-cols-3 lg:gap-x-8">
          {[
            { titre: "Ce qui est établi", items: carte.synthese.etabli, couleur: "text-laiton-clair", vide: "Rien n’est établi par les sources du dossier." },
            { titre: "Ce qui reste à vérifier", items: carte.synthese.a_verifier, couleur: "text-os", vide: "Rien : les mesures directes sont réunies." },
            { titre: "Limites de l’analyse", items: carte.synthese.limites, couleur: "text-vermillon", vide: "" },
          ].map((bloc) => (
            <section key={bloc.titre}>
              <h3 className={`border-b border-os pb-3 font-mono text-etiquette tracking-etiquette uppercase ${bloc.couleur}`}>
                {bloc.titre}
              </h3>
              {bloc.items.length === 0 ? (
                <p className="mt-4 text-[0.95rem] text-os-3 italic">{bloc.vide}</p>
              ) : (
                <ol>
                  {bloc.items.map((it, i) => (
                    <li key={i} className="grid grid-cols-[2rem_1fr] border-b border-trait py-4 text-[0.97rem]/relaxed text-os-2">
                      <span className="pt-0.5 font-mono text-micro text-os-3">{String(i + 1).padStart(2, "0")}</span>
                      {it}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ))}
        </div>
      </Chapitre>
    </main>
  );
}

export default function Archives() {
  const { id } = useParams();
  return id ? <Dossier key={id} id={id} /> : <Index />;
}