import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Eye, Lightbulb, Lock, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import {
  archiverPartie,
  construireInvestigation,
  enregistrerResultat,
  evaluer,
  investigationsDe,
  lireResultats,
  marquerVue,
  NATURES,
  natureDe,
  recouperVariante,
  variantesVues,
  type Investigation,
  type Placements,
  type Zone,
} from "../components/defi/architecte";
import type { FragmentChambre, ModeChambre } from "../components/defi/Chambre";
import Construction from "../components/defi/Construction";
import { construireDefi } from "../components/defi/defis";
import EvidenceTrial from "../components/defi/EvidenceTrial";
import FondChambre from "../components/defi/FondChambre";
import PanneauPreuve from "../components/defi/PanneauPreuve";
import Rapport from "../components/defi/Rapport";
import Revelation from "../components/defi/Revelation";
import { chambre3DPossible } from "../components/defi/troisD";
import { api, MESSAGE_HORS_LIGNE } from "../services/api";
import { archivesApi } from "../services/archivesApi";
import { demanderVariante, ErreurVariante } from "../services/defisApi";
import { NOMS, titrePage } from "../textes";
import type { Fiche } from "../types";
import type { Difficulte, VarianteDefi } from "../types/defi";

const doux = [0.2, 0.8, 0.2, 1] as const;
const CLE_ENTREE = "tv2046-chambre-ouverte";
const bouton =
  "group inline-flex cursor-pointer items-center justify-center gap-3 border px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette uppercase transition-[background-color,box-shadow,color] duration-500";
const boutonCyan = `${bouton} border-cyan/60 text-cyan-pale hover:bg-cyan/10 hover:shadow-[0_0_30px_rgb(95_227_255/0.3)]`;

type Niveau = Difficulte | "classique";
const NIVEAUX_JEU: { cle: Niveau; nom: string; texte: string }[] = [
  { cle: "debutant", nom: "Débutant", texte: "Consignes simples, indices accessibles." },
  { cle: "intermediaire", nom: "Intermédiaire", texte: "Comparer les sources, repérer ce qu’elles mesurent." },
  { cle: "expert", nom: "Expert", texte: "Examen critique de la portée et des limites." },
  { cle: "classique", nom: "Défi classique", texte: "Sans IA : l’enquête telle que la fiche la présente." },
];
const estNiveau = (n: string | null): n is Niveau => NIVEAUX_JEU.some((x) => x.cle === n);

// ======================================================================= phase 1
function Intro({ onEntrer }: { onEntrer: () => void }) {
  const titre = "L’ARCHITECTE DE LA VÉRITÉ";
  return (
    <section className="pointer-events-auto relative max-w-3xl text-center" aria-labelledby="intro-titre">
      <m.p
        className="font-mono text-micro tracking-catalogue text-os-3 uppercase"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3, duration: 1 }}
      >
        TIME VAULT 2046 · Niveau −1 · La chambre des preuves
      </m.p>
      <h1 id="intro-titre" aria-label={titre} className="mt-6 font-serif text-[clamp(2.4rem,7vw,5.6rem)]/[0.98] tracking-[0.02em]">
        {/* Lettre à lettre, mais chaque mot reste insécable : le titre ne se coupe qu'entre deux mots. */}
        {titre.split(" ").map((mot, im, mots) => {
          const avant = mots.slice(0, im).join(" ").length + (im ? 1 : 0);
          return (
            <Fragment key={mot}>
              <span aria-hidden="true" className="inline-block whitespace-nowrap">
                {mot.split("").map((c, i) => (
                  <m.span
                    key={i}
                    className={`inline-block ${im === mots.length - 1 ? "text-laiton-clair italic" : ""}`}
                    initial={{ opacity: 0, y: 24, filter: "blur(10px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={{ delay: 0.6 + (avant + i) * 0.04, duration: 0.7, ease: doux }}
                  >
                    {c}
                  </m.span>
                ))}
              </span>
              {/* L'espace reste hors du bloc insécable : à l'intérieur, il serait supprimé en fin de bloc. */}
              {im < mots.length - 1 && " "}
            </Fragment>
          );
        })}
      </h1>
      <m.p
        className="mt-6 font-mono text-[0.8rem] tracking-[0.3em] text-cyan uppercase"
        initial={{ opacity: 0, letterSpacing: "0.7em" }}
        animate={{ opacity: 1, letterSpacing: "0.3em" }}
        transition={{ delay: 1.7, duration: 1.2, ease: doux }}
      >
        Construisez la vérité. Ne la supposez pas.
      </m.p>
      <m.blockquote
        className="mx-auto mt-10 max-w-xl font-serif text-[clamp(1.15rem,2.2vw,1.5rem)]/[1.45] text-os-2 italic"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.3, duration: 1 }}
      >
        « En 2046, chaque affirmation doit être examinée. Chaque preuve doit trouver sa place. Votre mission est de construire une vérité vérifiable. »
      </m.blockquote>
      <m.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.8, duration: 0.7 }} className="mt-12">
        <button type="button" onClick={onEntrer} className={`${boutonCyan} relative overflow-hidden px-8`}>
          <span
            className="absolute inset-0 -translate-x-full bg-[linear-gradient(90deg,transparent,rgb(95_227_255/0.25),transparent)] transition-transform duration-1000 group-hover:translate-x-full"
            aria-hidden="true"
          />
          Entrer dans la chambre
          <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>
      </m.div>
    </section>
  );
}

// ======================================================================= phase 2
function presentation(f: Fiche) {
  const n = f.sources.length;
  return n === 0 ? "Aucune source n’a encore été versée à son dossier." : `${n} source${n > 1 ? "s" : ""} documentaire${n > 1 ? "s" : ""} au dossier.`;
}

function Catalogue({ fiches }: { fiches: Fiche[] }) {
  const [resultats] = useState(lireResultats);
  return (
    <section className="pointer-events-auto relative w-full max-w-6xl" aria-labelledby="catalogue-titre">
      <header className="text-center">
        <p className="font-mono text-micro tracking-catalogue text-cyan uppercase">Phase 2 · Choisissez votre invention</p>
        <h1 id="catalogue-titre" className="mt-4 font-serif text-[clamp(2.2rem,5.5vw,4.4rem)]/[1]">
          L’Architecte <em className="text-laiton-clair">de la vérité</em>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-os-2">
          Chaque invention du musée cache une affirmation. Choisissez celle dont vous voulez construire la vérité — à partir de ses preuves réelles.
        </p>
      </header>
      {fiches.length === 0 ? (
        <p className="mx-auto mt-14 max-w-lg text-center text-os-2">
          Le catalogue du musée ne contient encore aucune invention : aucune enquête ne peut être ouverte.
        </p>
      ) : (
        <ul className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-label="Inventions disponibles">
          {fiches.map((f, i) => {
            const prets = investigationsDe(f).filter((r) => r.pret);
            const dernier = prets.map((r) => (r.pret ? resultats[`${f.id}:${r.investigation.affirmation.id}`] : undefined)).find(Boolean);
            return (
              <m.li key={f.id} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.12, duration: 0.7, ease: doux }}>
                <article className="group relative flex h-full flex-col overflow-hidden border border-cyan/25 bg-[linear-gradient(160deg,rgb(17_27_51/0.82),rgb(5_7_13/0.88))] p-6 backdrop-blur-sm transition-[border-color,box-shadow,translate] duration-500 hover:-translate-y-1 hover:border-cyan/60 hover:shadow-[0_0_60px_-14px_rgb(95_227_255/0.55)]">
                  <span
                    className="pointer-events-none absolute -top-16 left-1/2 h-32 w-3/4 -translate-x-1/2 rounded-full bg-cyan/20 opacity-40 blur-3xl transition-opacity group-hover:opacity-80"
                    aria-hidden="true"
                  />
                  <p className="relative flex items-center justify-between gap-3 font-mono text-micro tracking-catalogue text-os-3 uppercase">
                    <span>Invention · {f.annee}</span>
                    {dernier && (
                      <span className="text-laiton-clair">
                        Dernier score {dernier.justes}/{dernier.total}
                      </span>
                    )}
                  </p>
                  <h2 className="relative mt-3 font-serif text-[2rem]/[1.05]">{f.titre}</h2>
                  <p className="relative mt-4 border-l border-laiton/60 pl-3 font-serif text-[1.05rem]/snug text-os italic">« {f.promesse} »</p>
                  <p className="relative mt-4 text-[0.88rem] text-os-2">{presentation(f)}</p>
                  <p className={`relative mt-auto pt-6 font-mono text-micro tracking-catalogue uppercase ${prets.length ? "text-cyan-pale" : "text-os-3"}`}>
                    {prets.length ? `${prets.length} affirmation${prets.length > 1 ? "s" : ""} vérifiable${prets.length > 1 ? "s" : ""}` : "Défi pas encore disponible"}
                  </p>
                  <Link
                    to={`/defi?fiche=${encodeURIComponent(f.id)}`}
                    className={`relative mt-4 inline-flex items-center justify-between gap-3 border px-4 py-3 font-mono text-micro tracking-catalogue uppercase transition-colors ${
                      prets.length ? "border-cyan/60 text-cyan-pale hover:bg-cyan/10" : "border-trait text-os-3 hover:text-os-2"
                    }`}
                  >
                    {prets.length ? "Choisir cette enquête" : "Voir pourquoi"} <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </article>
              </m.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** L'affirmation exacte, puis le choix du niveau — ou du défi classique, sans IA. */
function ChoixAffirmation({ fiche }: { fiche: Fiche }) {
  const resultats = investigationsDe(fiche);
  return (
    <section className="pointer-events-auto relative w-full max-w-4xl" aria-labelledby="choix-titre">
      <header className="text-center">
        <p className="font-mono text-micro tracking-catalogue text-cyan uppercase">Invention sélectionnée · {fiche.annee}</p>
        <h1 id="choix-titre" className="mt-3 font-serif text-[clamp(2.4rem,6vw,4.6rem)]/[1]">
          {fiche.titre}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-os-2">
          {resultats.some((r) => r.pret)
            ? "Voici l’affirmation exacte à examiner. Choisissez votre niveau : l’IA du musée rédige alors un nouveau scénario d’enquête, vérifié avant de vous être montré."
            : "Aucune affirmation de cette fiche ne peut encore être mise à l’épreuve."}
        </p>
      </header>
      <ol className="mt-12 grid gap-5">
        {resultats.map((r, i) => (
          <m.li
            key={r.pret ? r.investigation.affirmation.id : `${fiche.id}-${i}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + i * 0.1, duration: 0.6, ease: doux }}
            className={`border p-6 sm:p-8 ${r.pret ? "border-cyan/40 bg-onyx/75 backdrop-blur-sm" : "border-dashed border-trait bg-onyx/60"}`}
          >
            <p className={`font-mono text-micro tracking-catalogue uppercase ${r.pret ? "text-cyan-pale" : "text-os-3"}`}>
              Affirmation {String(i + 1).padStart(2, "0")} ·{" "}
              {r.pret ? `${r.investigation.sources.length} preuve${r.investigation.sources.length > 1 ? "s" : ""} au dossier` : "Défi pas encore disponible"}
            </p>
            <p className="mt-3 font-serif text-[clamp(1.4rem,2.8vw,2rem)]/[1.2]">
              {r.pret ? `« ${r.investigation.affirmation.texte} »` : r.affirmation ? `« ${r.affirmation.texte} »` : "Aucune affirmation"}
            </p>
            {r.pret ? (
              <div className="mt-6">
                <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Commencer l’enquête — niveau</p>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="Niveau de l’enquête">
                  {NIVEAUX_JEU.map((n) => (
                    <li key={n.cle}>
                      <Link
                        to={`/defi?fiche=${encodeURIComponent(fiche.id)}&affirmation=${encodeURIComponent(r.investigation.affirmation.id)}&niveau=${n.cle}`}
                        className={`group flex h-full flex-col border p-4 transition-[border-color,background-color,box-shadow] duration-300 ${
                          n.cle === "classique" ? "border-trait hover:border-os-3" : "border-cyan/40 hover:border-cyan hover:bg-cyan/8 hover:shadow-[0_0_30px_-10px_rgb(95_227_255/0.6)]"
                        }`}
                      >
                        <span className={`flex items-center gap-2 font-mono text-micro tracking-catalogue uppercase ${n.cle === "classique" ? "text-os-2" : "text-cyan-pale"}`}>
                          {n.cle === "classique" ? <ShieldCheck size={13} aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
                          {n.nom}
                        </span>
                        <span className="mt-2 text-[0.82rem]/snug text-os-3">{n.texte}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-4 flex items-start gap-2 text-[0.92rem]/relaxed text-os-2">
                <Lock size={14} className="mt-1 shrink-0 text-os-3" aria-hidden="true" /> {r.raison}
              </p>
            )}
          </m.li>
        ))}
      </ol>
    </section>
  );
}

// ======================================================================= préparation de l'enquête (génération)
function Preparation({ niveau, onClassique }: { niveau: Difficulte; onClassique: () => void }) {
  const [depart] = useState(() => Date.now());
  const [maintenant, setMaintenant] = useState(depart);
  useEffect(() => {
    const t = window.setInterval(() => setMaintenant(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);
  const ecoule = (maintenant - depart) / 1000;
  return (
    <section className="pointer-events-auto relative max-w-2xl text-center" aria-labelledby="preparation-titre" aria-busy="true">
      <div className="relative mx-auto size-28" aria-hidden="true">
        <span className="absolute inset-0 animate-tourner-lent rounded-full border border-dashed border-cyan/50" />
        <span className="absolute inset-3 animate-[tourner_6s_linear_infinite_reverse] rounded-full border border-laiton/50" />
        <span className="absolute inset-9 animate-pouls rounded-full bg-cyan/30 shadow-[0_0_40px_rgb(95_227_255/0.6)]" />
      </div>
      <p className="mt-8 font-mono text-micro tracking-catalogue text-cyan uppercase">Préparation de l’enquête · {NIVEAUX_JEU.find((n) => n.cle === niveau)?.nom}</p>
      <h1 id="preparation-titre" className="mt-3 font-serif text-[clamp(2rem,4.6vw,3.2rem)]/[1.08]">
        Le musée rédige <em className="text-laiton-clair">votre enquête</em>
      </h1>
      <ol className="mx-auto mt-8 grid max-w-md gap-3 text-left text-[0.92rem]/snug text-os-2">
        <li className="flex gap-3">
          <span className="text-laiton-clair">✓</span> Le dossier réel de la fiche est transmis au générateur (sources, extraits, limites).
        </li>
        <li className="flex gap-3">
          <span className="animate-clignote text-cyan">●</span>
          <span>
            L’IA rédige un scénario, puis le laboratoire le vérifie avant de vous le montrer —{" "}
            <span className="font-mono text-[0.8rem] text-os tabular-nums">{ecoule.toFixed(1)} s</span>
          </span>
        </li>
        <li className="flex gap-3 text-os-3">
          <span>○</span> Les réponses attendues ne dépendent pas de l’IA : elles sont calculées à partir des sources.
        </li>
      </ol>
      <button type="button" onClick={onClassique} className="mt-10 cursor-pointer font-mono text-micro tracking-catalogue text-os-3 uppercase underline-offset-4 hover:text-os hover:underline">
        Jouer le défi classique sans attendre
      </button>
    </section>
  );
}

// ======================================================================= phase 3
interface PropsDecouverte {
  inv: Investigation;
  variante: VarianteDefi | null;
  repli: string | null;
  troisD: boolean;
  vus: string[];
  survol: string | null;
  setSurvol: (id: string | null) => void;
  onExaminer: (id: string) => void;
  onConstruire: () => void;
}

function Decouverte({ inv, variante, repli, troisD, vus, survol, setSurvol, onExaminer, onConstruire }: PropsDecouverte) {
  const [indicesOuverts, setIndicesOuverts] = useState<Set<string>>(new Set());
  const basculerIndice = (id: string) =>
    setIndicesOuverts((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const fragmentDe = (id: string) => variante?.fragments.find((f) => f.source_id === id);

  return (
    <section
      className={`relative w-full ${troisD ? "grid min-h-[calc(100svh-11rem)] max-w-7xl grid-cols-12 content-between gap-6" : "max-w-4xl"}`}
      aria-labelledby="decouverte-titre"
    >
      <header className={`pointer-events-auto ${troisD ? "col-span-5 self-start" : "text-center"}`}>
        <p className="font-mono text-micro tracking-catalogue text-cyan uppercase">
          Phase 3 · Découvrir les preuves{variante && ` · ${variante.scenario_libelle} · ${variante.difficulte_libelle}`}
        </p>
        <h1 id="decouverte-titre" className="mt-3 font-serif text-[clamp(1.8rem,3.4vw,2.8rem)]/[1.08]">
          {variante?.titre ?? inv.fiche.titre}
        </h1>
        <p className="mt-3 border-l border-laiton/60 pl-3 text-left font-serif text-[1.15rem]/snug text-os italic">« {inv.affirmation.texte} »</p>
        {variante ? (
          <div className="mt-4 grid gap-3 text-left text-[0.9rem]/relaxed">
            <p className="text-os-2">{variante.contexte}</p>
            <p className="font-serif text-[1.15rem]/snug text-cyan-pale">{variante.question}</p>
            <p className="text-os-3">{variante.message_intro}</p>
            {variante.indices.length > 0 && (
              <details className="group border-l border-cyan/40 pl-3">
                <summary className="cursor-pointer font-mono text-micro tracking-catalogue text-os-3 uppercase hover:text-cyan-pale">
                  Indices de l’enquête · {variante.indices.length}
                </summary>
                <ul className="mt-2 grid gap-1.5 text-os-2">
                  {variante.indices.map((x, i) => (
                    <li key={i} className="flex gap-2">
                      <Lightbulb size={13} className="mt-1 shrink-0 text-laiton" aria-hidden="true" /> {x}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {variante.limites_donnees && <p className="text-[0.82rem] text-os-3 italic">Note du laboratoire : {variante.limites_donnees}</p>}
          </div>
        ) : (
          <p className="mt-4 text-[0.88rem] text-os-3">
            {troisD
              ? "Chaque fragment holographique est une source réelle du dossier. Survolez-le, ouvrez-le, lisez ce qu’il établit — et ce qu’il n’établit pas."
              : "Chaque fragment est une source réelle du dossier. Ouvrez-le pour lire ce qu’il établit — et ce qu’il n’établit pas."}
          </p>
        )}
        {repli && (
          <p className="mt-4 border-l-2 border-laiton/60 pl-3 text-left text-[0.82rem]/relaxed text-os-2" role="status">
            Défi classique : {repli}
          </p>
        )}
      </header>

      <div className={`pointer-events-auto min-w-0 ${troisD ? "col-span-4 col-start-9 self-center" : "mt-10"}`}>
        <p className="mb-3 font-mono text-micro tracking-catalogue text-os-3 uppercase tabular-nums">
          Fragments examinés · {vus.length} / {inv.sources.length}
        </p>
        <ul className={troisD ? "grid gap-2" : "grid gap-4 sm:grid-cols-2"} aria-label="Fragments de preuve">
          {inv.sources.map((s, i) => {
            const nature = NATURES[natureDe(s)];
            const vu = vus.includes(s.id);
            const fragment = fragmentDe(s.id);
            return (
              <m.li
                key={s.id}
                className="min-w-0"
                initial={{ opacity: 0, x: troisD ? 20 : 0, y: troisD ? 0 : 20 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{ delay: 0.4 + i * 0.12, duration: 0.6 }}
              >
                <button
                  type="button"
                  onClick={() => onExaminer(s.id)}
                  onMouseEnter={() => setSurvol(s.id)}
                  onMouseLeave={() => setSurvol(null)}
                  onFocus={() => setSurvol(s.id)}
                  onBlur={() => setSurvol(null)}
                  className={`group relative flex w-full cursor-pointer gap-3 border text-left backdrop-blur-sm transition-[border-color,box-shadow,background-color,translate] duration-300 hover:-translate-y-0.5 ${
                    troisD ? "items-center bg-onyx/70 px-3 py-3" : "flex-col items-start bg-onyx/75 p-5"
                  } ${survol === s.id ? "border-cyan shadow-[0_0_30px_-8px_rgb(95_227_255/0.7)]" : "border-cyan/25 hover:border-cyan/60"}`}
                >
                  <span
                    className={`grid shrink-0 place-items-center rounded-full border font-mono ${troisD ? "size-9 text-[0.72rem]" : "size-14 text-[0.9rem] shadow-[0_0_24px_-4px_currentColor]"}`}
                    style={{ borderColor: nature.couleur, color: nature.couleur }}
                    aria-hidden="true"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-[0.58rem] tracking-catalogue text-os-3 uppercase">{nature.nom}</span>
                    <span lang={s.langue} className={`block font-serif text-os ${troisD ? "truncate text-[1.02rem]/tight" : "mt-1 text-[1.25rem]/tight"}`}>{s.titre}</span>
                    {fragment && <span className={`mt-1 block text-[0.8rem]/snug text-os-2 ${troisD ? "line-clamp-2" : ""}`}>{fragment.formulation}</span>}
                    {!troisD && !fragment && <span lang={s.langue} className="mt-2 block text-[0.82rem] text-os-3">{s.editeur}</span>}
                  </span>
                  <span className={`inline-flex shrink-0 items-center gap-1 font-mono text-[0.58rem] tracking-catalogue uppercase ${vu ? "text-laiton-clair" : "text-os-3"}`}>
                    <Eye size={11} aria-hidden="true" /> {vu ? "Examiné" : "Examiner"}
                  </span>
                </button>
                {fragment?.indice && (
                  <div className="mt-1 pl-3">
                    <button
                      type="button"
                      onClick={() => basculerIndice(s.id)}
                      aria-expanded={indicesOuverts.has(s.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[0.58rem] tracking-catalogue text-os-3 uppercase hover:text-laiton-clair"
                    >
                      <Lightbulb size={11} aria-hidden="true" /> {indicesOuverts.has(s.id) ? "Masquer l’indice" : "Révéler l’indice"}
                    </button>
                    {indicesOuverts.has(s.id) && <p className="mt-1 text-[0.8rem]/snug text-os-2">{fragment.indice}</p>}
                  </div>
                )}
              </m.li>
            );
          })}
        </ul>
      </div>

      <div className={`pointer-events-auto flex flex-col items-center gap-2 ${troisD ? "col-span-12" : "mt-10"}`}>
        <button type="button" onClick={onConstruire} className={boutonCyan}>
          Construire la vérité <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>
        {vus.length < inv.sources.length && <p className="text-[0.8rem] text-os-3">Conseil : examinez chaque fragment avant de construire.</p>}
      </div>
    </section>
  );
}

// ======================================================================= partie (préparation, phases 3 à 6)
type Phase = "preparation" | "decouverte" | "construction" | "revelation" | "rapport";
interface Progression {
  phase: Phase;
  niveau: Niveau;
  placements: Placements;
  vus: string[];
  /** Variante validée (serveur, puis recoupée ici) ; null : défi classique. */
  variante: VarianteDefi | null;
  /** Pourquoi le défi classique remplace la variante demandée. */
  repli: string | null;
  /** Incrémenté pour demander une nouvelle variante. */
  demande: number;
}
const PHASES: Phase[] = ["preparation", "decouverte", "construction", "revelation", "rapport"];
const cleProgression = (inv: Investigation) => `tv2046-architecte:${inv.fiche.id}:${inv.affirmation.id}`;

function nouvellePartie(niveau: Niveau, demande = 0): Progression {
  return { phase: niveau === "classique" ? "decouverte" : "preparation", niveau, placements: {}, vus: [], variante: null, repli: null, demande };
}

function lireProgression(inv: Investigation, niveau: Niveau): Progression {
  try {
    const p = JSON.parse(sessionStorage.getItem(cleProgression(inv)) ?? "null") as Progression | null;
    // Autre niveau demandé, ou progression illisible : nouvelle partie.
    if (!p || p.niveau !== niveau || !PHASES.includes(p.phase)) return nouvellePartie(niveau);
    const ids = new Set(inv.sources.map((s) => s.id));
    const zones: (Zone | null)[] = ["soutient", "insuffisant", "contredit", null];
    const placements: Placements = Object.fromEntries(Object.entries(p.placements ?? {}).filter(([id, z]) => ids.has(id) && zones.includes(z)));
    // Une variante conservée doit toujours correspondre au dossier actuel.
    const variante = p.variante && !recouperVariante(inv, p.variante) ? p.variante : null;
    const complet = inv.sources.every((s) => placements[s.id]);
    let phase: Phase = (p.phase === "revelation" || p.phase === "rapport") && !complet ? "construction" : p.phase;
    if (phase !== "preparation" && niveau !== "classique" && !variante && !p.repli) phase = "preparation";
    return { phase, niveau, placements, vus: (p.vus ?? []).filter((id) => ids.has(id)), variante, repli: p.repli ?? null, demande: p.demande ?? 0 };
  } catch {
    return nouvellePartie(niveau);
  }
}

const MESSAGES_REPLI: Record<string, string> = {
  ia_indisponible: "le générateur d’enquêtes est momentanément indisponible.",
  variante_refusee: "aucun scénario n’a passé la vérification du laboratoire.",
  limite_atteinte: "vous avez demandé beaucoup de nouvelles enquêtes ; réessayez dans quelques minutes.",
  delai_depasse: "le générateur a mis trop de temps à répondre.",
  hors_ligne: "le générateur d’enquêtes est injoignable.",
  recoupement: "le scénario reçu ne correspondait pas exactement au dossier : il a été écarté.",
};

function Partie({ inv, niveau, troisD, calme }: { inv: Investigation; niveau: Niveau; troisD: boolean; calme: boolean }) {
  const [prog, setProg] = useState<Progression>(() => lireProgression(inv, niveau));
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);

  const maj = useCallback(
    (p: Progression, defiler = false) => {
      setProg(p);
      sessionStorage.setItem(cleProgression(inv), JSON.stringify(p));
      if (defiler) window.scrollTo({ top: 0, behavior: calme ? "auto" : "smooth" });
    },
    [inv, calme],
  );

  // Génération : la variante n'est montrée qu'après validation (serveur) et recoupement (ici).
  const enPreparation = prog.phase === "preparation" && prog.niveau !== "classique";
  useEffect(() => {
    if (!enPreparation || prog.niveau === "classique") return;
    const ctrl = new AbortController();
    const base: Progression = { ...prog, phase: "decouverte", placements: {}, vus: [] };
    demanderVariante({ fiche_id: inv.fiche.id, affirmation_id: inv.affirmation.id, difficulte: prog.niveau, deja_vues: variantesVues() }, ctrl.signal)
      .then((v) => {
        const ecart = recouperVariante(inv, v);
        if (ecart) {
          console.warn(`Variante écartée : ${ecart}.`);
          maj({ ...base, variante: null, repli: MESSAGES_REPLI.recoupement });
          return;
        }
        marquerVue(v.id);
        maj({ ...base, variante: v, repli: null });
      })
      .catch((e) => {
        if (e instanceof ErreurVariante && e.code === "annulee") return;
        const code = e instanceof ErreurVariante ? e.code : "hors_ligne";
        maj({ ...base, variante: null, repli: MESSAGES_REPLI[code] ?? "le générateur d’enquêtes n’a pas pu préparer de scénario." });
      });
    return () => ctrl.abort();
    // Une demande par entrée en préparation (prog.demande change pour « Nouvelle enquête »).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enPreparation, prog.demande, inv]);

  const examiner = (id: string) => {
    setOuverte(id);
    if (!prog.vus.includes(id)) maj({ ...prog, vus: [...prog.vus, id] });
  };
  const fermer = useCallback(() => setOuverte(null), []);

  const valider = () => {
    const ev = evaluer(inv, prog.placements);
    enregistrerResultat(`${inv.fiche.id}:${inv.affirmation.id}`, { justes: ev.justes, total: ev.total, niveau: ev.niveau.nom, le: new Date().toISOString() });
    archiverPartie(inv, prog.placements, prog.variante);
    // Archive serveur (MongoDB) : le serveur recalcule lui-même la correction. Un échec réseau
    // n'interrompt pas la partie (la copie locale reste disponible).
    archivesApi
      .partie({
        fiche_id: inv.fiche.id,
        affirmation_id: inv.affirmation.id,
        placements: prog.placements,
        difficulte: prog.niveau,
        variante: prog.variante ? { id: prog.variante.id, scenario: prog.variante.scenario, titre: prog.variante.titre, modele: prog.variante.modele } : null,
      })
      .catch(() => console.warn("Partie non archivée sur le serveur (copie locale conservée)."));
    setOuverte(null);
    maj({ ...prog, phase: "revelation" }, true);
  };

  const fragments: FragmentChambre[] = inv.sources.map((s) => ({
    id: s.id,
    nature: natureDe(s),
    couleur: NATURES[natureDe(s)].couleur,
    // La zone justifiée n'est transmise à la scène qu'après validation.
    zone: prog.phase === "revelation" ? inv.attentes[s.id].zone : undefined,
  }));
  const mode: ModeChambre = prog.phase === "decouverte" ? "decouverte" : prog.phase === "revelation" ? "architecture" : "salle";
  const source = inv.sources.find((s) => s.id === ouverte) ?? null;
  const bonus = construireDefi(inv.fiche, inv.affirmation.id).pret
    ? `/defi?fiche=${encodeURIComponent(inv.fiche.id)}&affirmation=${encodeURIComponent(inv.affirmation.id)}&mode=trial`
    : null;

  let contenu: ReactNode;
  if (prog.phase === "preparation" && prog.niveau !== "classique")
    contenu = (
      <Preparation
        niveau={prog.niveau}
        onClassique={() => maj({ ...prog, phase: "decouverte", variante: null, repli: "vous avez choisi de jouer sans attendre le générateur." })}
      />
    );
  else if (prog.phase === "decouverte" || prog.phase === "preparation")
    contenu = (
      <Decouverte
        inv={inv}
        variante={prog.variante}
        repli={prog.repli}
        troisD={troisD}
        vus={prog.vus}
        survol={survol}
        setSurvol={setSurvol}
        onExaminer={examiner}
        onConstruire={() => {
          setOuverte(null);
          maj({ ...prog, phase: "construction" }, true);
        }}
      />
    );
  else if (prog.phase === "construction")
    contenu = (
      <Construction
        inv={inv}
        placements={prog.placements}
        onPlacer={(id, z) => maj({ ...prog, placements: { ...prog.placements, [id]: z } })}
        onExaminer={examiner}
        onValider={valider}
        consigne={prog.variante?.consigne}
        vus={prog.vus}
        onVu={(id) => !prog.vus.includes(id) && maj({ ...prog, vus: [...prog.vus, id] })}
        formulations={Object.fromEntries((prog.variante?.fragments ?? []).map((f) => [f.source_id, f.formulation]))}
      />
    );
  else if (prog.phase === "revelation")
    contenu = <Revelation inv={inv} placements={prog.placements} troisD={troisD} onRapport={() => maj({ ...prog, phase: "rapport" }, true)} />;
  else
    contenu = (
      <Rapport
        inv={inv}
        placements={prog.placements}
        bonus={bonus}
        variante={prog.variante}
        onRejouer={() => maj({ ...prog, phase: "decouverte", placements: {}, vus: [] }, true)}
        onAutreVariante={prog.niveau !== "classique" ? () => maj(nouvellePartie(prog.niveau, prog.demande + 1), true) : undefined}
      />
    );

  return (
    <>
      <FondChambre
        troisD={troisD}
        mode={mode}
        fragments={fragments}
        survol={survol}
        selection={ouverte}
        onSurvol={setSurvol}
        onChoisir={examiner}
        calme={calme}
        interactif={prog.phase === "decouverte"}
        voile={prog.phase === "decouverte" ? 0 : prog.phase === "revelation" ? 0.2 : prog.phase === "preparation" ? 0.3 : 0.72}
      />
      <AnimatePresence mode="wait">
        <m.div
          key={prog.phase}
          className="pointer-events-none relative z-1 grid w-full place-items-center"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -14 }}
          transition={{ duration: calme ? 0 : 0.45 }}
        >
          {contenu}
        </m.div>
      </AnimatePresence>
      {createPortal(
        <AnimatePresence>{source && <PanneauPreuve key={source.id} source={source} numero={inv.sources.indexOf(source) + 1} onFermer={fermer} />}</AnimatePresence>,
        document.body,
      )}
    </>
  );
}

// ======================================================================= page
type Catalogue = { t: "charge" } | { t: "erreur" } | { t: "ok"; fiches: Fiche[] };

/**
 * /defi — L'ARCHITECTE DE LA VÉRITÉ. Module indépendant : il charge directement le
 * catalogue du musée (GET /fiches) et n'exige aucune analyse préalable. L'adresse porte la
 * sélection (?fiche=…&affirmation=…&niveau=…) ; la progression d'une partie (et sa
 * variante) est gardée en sessionStorage, les scores et les parties archivées à part en
 * localStorage — jamais dans le catalogue.
 */
export default function Challenge() {
  const [params] = useSearchParams();
  const ficheId = params.get("fiche");
  const affirmationId = params.get("affirmation");
  const niveauDemande = params.get("niveau");
  const niveau = estNiveau(niveauDemande) ? niveauDemande : null;
  const modeTrial = params.get("mode") === "trial";
  const [catalogue, setCatalogue] = useState<Catalogue>({ t: "charge" });
  const [essai, setEssai] = useState(0);
  const [entree, setEntree] = useState(() => sessionStorage.getItem(CLE_ENTREE) === "1");
  const [troisD] = useState(chambre3DPossible);
  const calme = useReducedMotion() ?? false;

  useEffect(() => {
    document.title = titrePage(`${NOMS.defi} · L’Architecte de la vérité`);
  }, []);

  useEffect(() => {
    let vivant = true;
    api
      .fiches()
      .then((fiches) => {
        if (vivant) setCatalogue({ t: "ok", fiches });
      })
      .catch(() => {
        if (vivant) setCatalogue({ t: "erreur" });
      });
    return () => {
      vivant = false;
    };
  }, [essai]);

  const entrer = () => {
    sessionStorage.setItem(CLE_ENTREE, "1");
    setEntree(true);
  };

  const fiche = catalogue.t === "ok" && ficheId ? (catalogue.fiches.find((f) => f.id === ficheId) ?? null) : null;
  const resultat = fiche && affirmationId ? construireInvestigation(fiche, affirmationId) : null;

  let vue: string;
  let contenu: ReactNode;
  let partie = false;

  if (!entree && !ficheId) {
    vue = "intro";
    contenu = <Intro onEntrer={entrer} />;
  } else if (catalogue.t === "charge") {
    vue = "charge";
    contenu = <p className="animate-clignote font-mono text-micro tracking-catalogue text-cyan uppercase">Ouverture de la chambre…</p>;
  } else if (catalogue.t === "erreur") {
    vue = "erreur";
    contenu = (
      <div className="pointer-events-auto max-w-lg text-center">
        <p className="font-serif text-avis">Le catalogue des inventions n’a pas pu être chargé.</p>
        <p className="mt-3 text-os-2">{MESSAGE_HORS_LIGNE}</p>
        <button
          type="button"
          onClick={() => {
            setCatalogue({ t: "charge" });
            setEssai((n) => n + 1);
          }}
          className={`${boutonCyan} mt-8`}
        >
          <RotateCcw size={14} aria-hidden="true" /> Réessayer
        </button>
      </div>
    );
  } else if (ficheId && !fiche) {
    vue = "inconnue";
    contenu = (
      <div className="pointer-events-auto max-w-lg text-center">
        <p className="font-serif text-avis">Cette invention n’existe pas dans le catalogue du musée.</p>
        <p className="mt-3 text-os-2">Aucune enquête n’est fabriquée pour une fiche absente.</p>
      </div>
    );
  } else if (resultat?.pret && modeTrial) {
    const defi = construireDefi(fiche!, affirmationId);
    vue = `trial-${resultat.investigation.affirmation.id}`;
    contenu = defi.pret ? (
      <div className="pointer-events-auto grid w-full place-items-center">
        <EvidenceTrial key={defi.defi.id} defi={defi.defi} />
      </div>
    ) : (
      <p className="pointer-events-auto max-w-lg text-center text-os-2">{defi.raison}</p>
    );
  } else if (resultat?.pret && niveau) {
    vue = `partie-${resultat.investigation.affirmation.id}-${niveau}`;
    partie = true; // la partie pilote elle-même la chambre
    contenu = <Partie key={`${resultat.investigation.affirmation.id}-${niveau}`} inv={resultat.investigation} niveau={niveau} troisD={troisD} calme={calme} />;
  } else if (fiche) {
    vue = `fiche-${fiche.id}`;
    contenu = (
      <>
        {resultat && !resultat.pret && <p className="pointer-events-auto mb-8 border-l-2 border-vermillon/60 pl-4 text-[0.92rem] text-os-2">{resultat.raison}</p>}
        <ChoixAffirmation fiche={fiche} />
      </>
    );
  } else {
    vue = "catalogue";
    contenu = <Catalogue fiches={catalogue.fiches} />;
  }

  const filAriane = (ficheId || affirmationId) && catalogue.t === "ok";

  return (
    <main id="contenu" className="pointer-events-none relative z-1 grid min-h-svh place-items-center overflow-x-hidden px-marge pt-28 pb-20">
      {!partie && (
        <FondChambre
          troisD={troisD}
          mode={entree || ficheId ? "salle" : "intro"}
          fragments={[]}
          survol={null}
          selection={null}
          calme={calme}
          interactif={false}
          voile={vue === "intro" ? 0.2 : 0.25}
        />
      )}
      {filAriane && (
        <nav className="pointer-events-auto relative z-2 mb-8 flex w-full max-w-7xl flex-wrap gap-x-6 gap-y-2" aria-label="Fil d’Ariane de la salle des défis">
          <Link to="/defi" className="inline-flex items-center gap-2 font-mono text-micro tracking-catalogue text-os-2 uppercase transition-colors hover:text-cyan-pale">
            <ArrowLeft size={13} aria-hidden="true" /> Catalogue des défis
          </Link>
          {fiche && affirmationId && (
            <Link to={`/defi?fiche=${encodeURIComponent(fiche.id)}`} className="font-mono text-micro tracking-catalogue text-os-3 uppercase transition-colors hover:text-cyan-pale">
              {fiche.titre} · changer de niveau
            </Link>
          )}
        </nav>
      )}
      <AnimatePresence mode="wait">
        <m.div
          key={vue}
          className="pointer-events-none relative z-1 grid w-full place-items-center"
          initial={{ opacity: 0, scale: vue === "catalogue" ? 1.04 : 1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: vue === "intro" ? 0.94 : 1 }}
          transition={{ duration: calme ? 0 : 0.7, ease: doux }}
        >
          {contenu}
        </m.div>
      </AnimatePresence>
    </main>
  );
}
