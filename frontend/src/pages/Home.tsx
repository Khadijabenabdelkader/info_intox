import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, MESSAGE_HORS_LIGNE } from "../services/api";
import Artefact from "../components/Artefact";
import { ScanSearch } from "lucide-react";
import Avis from "../components/Avis";
import Protocole from "../components/scanner/Protocole";
import Statut from "../components/Statut";
import { useProgression } from "../hooks";
import { numero, romain, typo, vt } from "../outils";
import {
  arrivee,
  cartelInv,
  chargement,
  entrer,
  entrerFleche,
  entrerTexte,
  pointAllume,
  pointEteint,
  revele,
  surtitre,
} from "../styles";
import type { Fiche, Sante } from "../types";

const MANIFESTE =
  "Ici reposent les réussites que l’humanité a rêvées, construites, puis tenues. Chaque promesse exposée porte son dossier de preuves : car en 2046, une merveille sans source n’est qu’une rumeur.";

export default function Home() {
  const [fiches, setFiches] = useState<Fiche[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const { hash } = useLocation();

  // Lien direct vers /#inventaire : on attend que l'inventaire soit rendu.
  useEffect(() => {
    if (fiches && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [fiches, hash]);

  useEffect(() => {
    document.title = "TIME VAULT 2046 — Musée des réussites extraordinaires";
    api
      .fiches()
      .then(setFiches)
      .catch(() => setErreur(MESSAGE_HORS_LIGNE));
  }, []);

  return (
    <main id="contenu" className="relative z-1">
      <Ouverture />
      <Manifeste />
      <Laboratoire />

      <section className="relative px-marge pt-[10vh]" id="collection" aria-labelledby="aile-titre">
        <header
          className={`grid grid-cols-12 gap-x-6 gap-y-5 border-b border-trait pb-12 ${revele}`}
          data-reveal
        >
          <p className={`col-span-full ${surtitre}`}>Aile I — Niveau −3</p>
          <h2 id="aile-titre" className="col-span-full font-serif text-aile lg:col-span-7">
            Les promesses <em className="text-laiton-clair">exposées</em>
          </h2>
          <p className="col-span-full self-end text-[0.95rem] text-os-2 lg:col-[9/-1]">
            Chaque pièce est présentée avec son cartel : sa date de mise en service, la promesse
            qu’elle portait, et l’état de son dossier de preuves.
          </p>
        </header>

        {erreur && <Avis texte={erreur} />}
        {!fiches && !erreur && <p className={chargement}>Inventaire en cours…</p>}
        {fiches?.length === 0 && <Avis texte="L’aile est vide pour le moment : aucune pièce n’a été versée." />}
        {fiches?.map((f, i) => <Exposition key={f.id} fiche={f} rang={i} />)}
      </section>

      {fiches && fiches.length > 0 && <Inventaire fiches={fiches} />}
      <Sortie />
    </main>
  );
}

function Ouverture() {
  // [texte, italique, retrait de la ligne] : un titre composé en drapeau irrégulier.
  const lignes: [string, boolean, string][] = [
    ["Le Musée", false, ""],
    ["des réussites", false, "sm:pl-[0.9em]"],
    ["extraordinaires", true, "pl-[0.4em] sm:pl-[0.35em]"],
    ["de l’Humanité", false, "sm:pl-[1.6em]"],
  ];
  return (
    <section
      className="relative grid min-h-svh grid-cols-12 grid-rows-[auto_auto_auto_auto] gap-x-6 gap-y-4 px-marge pt-26 pb-10 lg:grid-rows-[auto_1fr_auto] lg:gap-y-0"
      aria-labelledby="titre-musee"
    >
      <p
        className={`col-span-full row-start-1 flex flex-wrap gap-5 border-b border-trait pb-4 font-mono text-[0.68rem] tracking-etiquette text-os-3 uppercase lg:flex-nowrap lg:gap-10 ${arrivee}`}
      >
        <span>TV—2046</span>
        <span>Aile des réussites</span>
        <span className="hidden lg:inline">Entrée libre depuis 2046</span>
      </p>
      <h1
        id="titre-musee"
        className="pointer-events-none relative z-2 col-span-full row-start-2 self-center pt-8 font-serif text-hero lg:col-[1/11] lg:pt-12 lg:pb-8"
      >
        {lignes.map(([mot, italique, retrait], i) => (
          <span key={mot} className={`block overflow-hidden pb-[0.06em] ${retrait}`}>
            <span
              className="inline-block transform-[translate3d(0,110%,0)] entree:animate-monter"
              style={{ animationDelay: `${i * 110 + 150}ms` }}
            >
              {italique ? <em className="text-laiton-clair">{mot}</em> : mot}
            </span>
          </span>
        ))}
      </h1>
      <div
        className={`relative z-1 col-span-full row-start-3 -mt-16 justify-self-center lg:col-[6/-1] lg:row-[1/4] lg:mt-0 lg:mr-[3vw] lg:self-center lg:justify-self-end ${arrivee}`}
      >
        <Artefact id="time-vault-2046" taille="hero" />
        <p className="absolute right-[8%] bottom-[2%] grid gap-[0.2rem] text-right font-mono text-micro tracking-[0.12em] text-os-3 uppercase">
          <span className="text-laiton">Pièce d’accueil</span>
          <span>Le Coffre, 2046 — laiton, verre, lumière</span>
        </p>
      </div>
      <div
        className={`relative z-2 col-span-full row-start-4 flex flex-col items-start justify-between gap-8 lg:row-start-3 lg:flex-row lg:items-end ${arrivee}`}
      >
        <p className="max-w-104 text-base text-os-2">
          Vingt ans d’inventions, de gestes et de promesses, conservés à trois niveaux sous la
          ville. Entrez : chaque salle raconte une réussite — et ce qui la prouve.
        </p>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
          <Link
            to="/scanner"
            viewTransition
            className="group inline-flex items-center gap-3 border border-laiton/60 bg-onyx/40 px-5 py-3.5 font-mono text-[0.72rem] font-medium tracking-etiquette text-laiton-clair uppercase backdrop-blur-sm transition-colors duration-500 hover:bg-laiton hover:text-onyx"
          >
            <ScanSearch size={16} strokeWidth={1.6} className="transition-transform duration-500 group-hover:rotate-12" aria-hidden="true" />
            Entrer au Truth Scanner
          </Link>
          <a
            className="inline-flex items-center gap-4 font-mono text-[0.72rem] tracking-etiquette uppercase"
            href="#collection"
          >
            <span
              className="relative h-14 w-px overflow-hidden bg-trait after:absolute after:inset-0 after:animate-chute after:bg-laiton-clair"
              aria-hidden="true"
            />
            Descendre dans le coffre
          </a>
        </div>
      </div>
      <p
        className="absolute top-1/2 right-[calc(var(--spacing-marge)*0.35)] hidden -translate-y-1/2 rotate-90 font-mono text-[0.62rem] tracking-[0.3em] whitespace-nowrap text-os-3 uppercase lg:block"
        aria-hidden="true"
      >
        Nuit de l’Info — Édition spéciale
      </p>
    </section>
  );
}

function Manifeste() {
  const ref = useRef<HTMLElement>(null);
  useProgression(ref, "epingle");
  const mots = MANIFESTE.split(" ");
  return (
    <section
      ref={ref}
      className="relative h-[220vh] [--p:0] lg:h-[260vh] motion-reduce:h-auto"
      aria-label="Manifeste du musée"
    >
      <div className="sticky top-0 grid h-svh max-w-328 content-center gap-8 px-marge motion-reduce:relative motion-reduce:h-auto motion-reduce:py-[20vh]">
        <p className={surtitre}>Manifeste</p>
        <p
          className="font-serif text-manifeste text-pretty"
          style={{ "--n": mots.length } as CSSProperties}
        >
          {/* Chaque mot s'allume à mesure que la progression --p avance */}
          {mots.map((m, i) => (
            <span
              key={i}
              className="opacity-[clamp(0.13,calc(var(--p)*(var(--n)+8)-var(--i)),1)] motion-reduce:opacity-100"
              style={{ "--i": i } as CSSProperties}
            >
              {m}{" "}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}

/** Le laboratoire du musée : présentation du Truth Scanner et de ses trois critères. */
function Laboratoire() {
  return (
    <section className="relative px-marge pt-[14vh] pb-[6vh]" aria-labelledby="labo-titre">
      <div className={`grid gap-10 lg:grid-cols-12 lg:gap-x-6 ${revele}`} data-reveal>
        <div className="lg:col-span-5">
          <p className={surtitre}>Laboratoire · Niveau −2</p>
          <h2 id="labo-titre" className="mt-5 font-serif text-aile">
            Truth <em className="text-laiton-clair">Scanner</em>
          </h2>
          <p className="mt-6 max-w-md text-os-2">
            Avant d’entrer dans les salles, apprenez à lire une promesse. Le scanner extrait chaque
            affirmation d’un texte, retrouve ses passages exacts, et compte ce qui est réellement
            documenté — sans jamais inventer de preuve.
          </p>
          <Link to="/scanner" viewTransition className={`${entrer} max-w-sm`}>
            <span className={entrerTexte}>Ouvrir le laboratoire</span>
            <span className={entrerFleche} aria-hidden="true">
              →
            </span>
          </Link>
        </div>
        <div className="lg:col-span-7 lg:self-end">
          <Protocole />
          <p className="mt-4 font-mono text-micro tracking-catalogue text-os-3 uppercase">
            Le score mesure la documentation, pas la vérité.
          </p>
        </div>
      </div>
    </section>
  );
}

function Exposition({ fiche: f, rang }: { fiche: Fiche; rang: number }) {
  const ref = useRef<HTMLElement>(null);
  useProgression(ref);
  const lien = `/salle/${encodeURIComponent(f.id)}`;
  const miroir = rang % 2 === 1;
  return (
    <article
      ref={ref}
      className={`relative flex flex-col items-stretch py-[10vh] [--p:0.5] lg:grid lg:min-h-svh lg:grid-cols-12 lg:items-center lg:gap-x-6 lg:py-[8vh] ${
        rang > 0 ? "border-t border-trait" : ""
      }`}
    >
      {/* Millésime géant en filigrane, en parallaxe inverse */}
      <span
        className="pointer-events-none absolute top-[30%] left-1/2 z-0 font-serif text-[46vw] leading-[0.8] tracking-tighter whitespace-nowrap text-transparent [-webkit-text-stroke:1px_rgb(236_230_216/0.1)] transform-[translate3d(-50%,calc(-50%+(var(--p)-0.5)*-34vh),0)] lg:top-1/2 lg:text-millesime"
        aria-hidden="true"
      >
        {f.annee}
      </span>
      <Link
        to={lien}
        viewTransition
        className={`relative z-1 block self-center transform-[translate3d(0,calc((var(--p)-0.5)*8vh),0)] lg:justify-self-center ${
          miroir ? "lg:col-[6/-1] lg:row-start-1" : "lg:col-[1/8]"
        }`}
        tabIndex={-1}
        aria-hidden="true"
        style={{ viewTransitionName: vt("art", f.id) }}
      >
        <Artefact id={f.id} taille="salle" />
      </Link>
      <div
        className={`relative z-2 mt-4 border-t border-os pt-5 lg:mt-0 lg:max-w-108 ${
          miroir ? "lg:col-[1/6] lg:row-start-1 lg:justify-self-end" : "lg:col-[8/-1]"
        } ${revele}`}
        data-reveal
      >
        <p className={cartelInv}>
          <span>Inv. TV-{numero(rang + 1)}</span>
          <span>Salle {romain(rang + 1)}</span>
        </p>
        <h3
          className="mt-[2.2rem] font-serif text-cartel text-balance"
          style={{ viewTransitionName: vt("titre", f.id) }}
        >
          {typo(f.titre)}
        </h3>
        <p className="mt-3 font-mono text-xs tracking-widest text-laiton">Mise en service · {f.annee}</p>
        <blockquote className="mt-8 mb-6 border-l border-laiton pl-[1.1rem] font-serif text-[1.35rem]/[1.35] text-os-2 italic">
          {typo(f.promesse)}
        </blockquote>
        <Statut sources={f.sources} />
        <Link to={lien} viewTransition className={entrer}>
          <span className={entrerTexte}>Entrer dans la salle</span>
          <span className={entrerFleche} aria-hidden="true">
            →
          </span>
        </Link>
      </div>
    </article>
  );
}

/** Colonnes du registre : N°, année, pièce, preuves, flèche. */
const colonnes = "lg:grid-cols-[7rem_6rem_1fr_9rem_2rem]";

function Inventaire({ fiches }: { fiches: Fiche[] }) {
  const tries = fiches
    .map((f, i) => ({ f, n: i + 1 }))
    .sort((a, b) => a.f.annee - b.f.annee);
  return (
    <section
      className="relative scroll-mt-8 px-marge pt-[18vh] pb-[8vh]"
      id="inventaire"
      aria-labelledby="inv-titre"
    >
      <header className={`mb-12 flex flex-wrap items-end justify-between gap-8 ${revele}`} data-reveal>
        <h2 id="inv-titre" className="font-serif text-inventaire">
          Inventaire <em className="text-laiton-clair">général</em>
        </h2>
        <p className={surtitre}>
          {fiches.length} pièce{fiches.length > 1 ? "s" : ""} conservée{fiches.length > 1 ? "s" : ""} ·
          classement chronologique
        </p>
      </header>
      <ol className="border-t border-os">
        <li
          className={`hidden items-baseline gap-6 border-b border-trait px-2 py-[0.8rem] font-mono text-[0.64rem] tracking-etiquette text-os-3 uppercase lg:grid ${colonnes}`}
          aria-hidden="true"
        >
          <span>N°</span>
          <span>Année</span>
          <span>Pièce</span>
          <span>Preuves</span>
        </li>
        {tries.map(({ f, n }, i) => (
          <li key={f.id} className={revele} data-reveal style={{ transitionDelay: `${i * 70}ms` }}>
            {/* Mobile : grille 3 colonnes sur 3 rangs ; dès lg : une seule ligne de registre */}
            <Link
              to={`/salle/${encodeURIComponent(f.id)}`}
              viewTransition
              className={`group relative isolate grid grid-cols-[auto_1fr_auto] items-baseline gap-x-6 gap-y-[0.4rem] border-b border-trait px-2 py-[1.4rem] transition-colors duration-400 before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:bg-os before:transition-transform before:duration-550 before:ease-doux hover:text-onyx hover:before:scale-y-100 focus-visible:text-onyx focus-visible:before:scale-y-100 ${colonnes}`}
            >
              <span className="col-start-1 row-start-1 font-mono text-xs tracking-widest uppercase lg:col-auto lg:row-auto">
                TV-{numero(n)}
              </span>
              <span className="col-start-2 row-start-1 font-serif text-[1.6rem] lg:col-auto lg:row-auto">
                {f.annee}
              </span>
              <span className="col-span-3 row-start-2 font-serif text-ligne transition-transform duration-600 ease-doux group-hover:translate-x-[0.8rem] lg:col-auto lg:row-auto">
                {typo(f.titre)}
              </span>
              <span
                className={`col-span-3 row-start-3 font-mono text-xs tracking-widest uppercase lg:col-auto lg:row-auto ${
                  f.sources.some((s) => s.directe) ? "" : "text-vermillon"
                }`}
              >
                {/* Seules les mesures directes comptent : le contexte ne lève pas le « à prouver ». */}
                {f.sources.some((s) => s.directe)
                  ? `${f.sources.filter((s) => s.directe).length} mesure${f.sources.filter((s) => s.directe).length > 1 ? "s" : ""}`
                  : "À prouver"}
              </span>
              <span
                className="col-start-3 row-start-1 justify-self-end transition-transform duration-600 ease-doux group-hover:translate-x-[-0.3rem] group-hover:-rotate-45 lg:col-auto lg:row-auto"
                aria-hidden="true"
              >
                →
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Sortie() {
  const [sante, setSante] = useState<Sante | null | "hors-ligne">(null);
  useEffect(() => {
    api
      .sante()
      .then(setSante)
      .catch(() => setSante("hors-ligne"));
  }, []);
  return (
    <footer className="relative z-1 px-marge pt-[14vh] pb-8">
      <p className={`font-serif text-sortie ${revele}`} data-reveal>
        La prochaine salle
        <br />
        reste <em className="text-laiton-clair">à inventer.</em>
      </p>
      <div className="mt-[10vh] flex flex-wrap justify-between gap-6 border-t border-trait pt-5 font-mono text-micro tracking-catalogue text-os-3 uppercase">
        <p>TIME VAULT 2046 · Musée des réussites extraordinaires de l’Humanité</p>
        <p>
          {sante === null && "Liaison avec le coffre…"}
          {sante === "hors-ligne" && (
            <>
              <span className={pointEteint} aria-hidden="true" />
              Coffre hors ligne
            </>
          )}
          {sante && sante !== "hors-ligne" && (
            <>
              <span className={pointAllume} aria-hidden="true" />
              Coffre connecté · Analyse IA {sante.ia ? "active" : "en veille"}
            </>
          )}
        </p>
        <p>Nuit de l’Info</p>
      </div>
    </footer>
  );
}
