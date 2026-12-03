import Title from "./Title";
import TextureOverlay from "./ui/TextureOverlay";
import GoldDivider from "./ui/GoldDivider";
import LuxeButton from "./ui/LuxeButton";
import LuxeCard from "./ui/LuxeCard";
import RevealOnScroll from "./ui/RevealOnScroll";
import { useEffect, useRef, useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { LoaderCircle, X } from "lucide-react";
import { analyserTexte, ErreurAnalyse, LIMITES, valider } from "../services/analysisApi";
import type { AnalyzeResponse, Fiabilite } from "../types";
import { EXAMPLES } from "../data/examples";
import BandeauMode from "./BandeauMode";
import ScoreBar from "./ScoreBar";
import VerdictCard from "./VerdictCard";
import UncertaintyPanel from "./UncertaintyPanel";
import "../styles/conservateur.css";

type Status =
  | { kind: "input" }
  | { kind: "loading"; sansIA: boolean; depart: number }
  | { kind: "success"; rapport: AnalyzeResponse; fiabilite: Fiabilite }
  | { kind: "error"; message: string };

/** Ce qui reste incertain, d'après le rapport réel du serveur. */
function incertitudes(r: AnalyzeResponse, f: Fiabilite): string[] {
  const liste = [f.avertissement];
  for (const a of f.axes) {
    if (a.note) liste.push(`${a.libelle} : ${a.note}`);
    else if (!a.observations.length)
      liste.push(`${a.libelle} : aucun indice dans le texte, cet axe reste inconnu. Il compte pour une valeur neutre de 50 %, qui n’est pas une mesure.`);
  }
  if (r.mode === "regles")
    liste.push("Analyse par les règles locales : elles ne comprennent pas le sens des phrases ; une affirmation ou une source peut leur échapper.");
  if (r.controle.extraits_rejetes > 0)
    liste.push(`${r.controle.extraits_rejetes} extrait${r.controle.extraits_rejetes > 1 ? "s proposés n’ont" : " proposé n’a"} pas été retrouvé${r.controle.extraits_rejetes > 1 ? "s" : ""} mot pour mot dans le texte : écarté${r.controle.extraits_rejetes > 1 ? "s" : ""} du rapport.`);
  for (const v of r.a_verifier) liste.push(`À vérifier hors du texte — ${v.element} : ${v.raison}`);
  return liste;
}

export default function VaultVerifier({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  /** Requête en cours : annulée à la fermeture, au démontage, ou par le bouton « Annuler ». */
  const requete = useRef<AbortController | null>(null);
  const [text, setText] = useState("");
  const [sansIA, setSansIA] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "input" });
  const [ecoule, setEcoule] = useState(0);
  const reduced = useReducedMotion();
  const longueur = text.trim().length;
  const erreurTexte = valider({ texte: text }).texte;
  const assezLong = !erreurTexte;

  // Dialogue modal natif : piège le focus, Échap déclenche « cancel ». Le fond ne défile plus.
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    const debordement = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      element?.close();
      document.documentElement.style.overflow = debordement;
    };
  }, []);

  // Démontage (fermeture, changement de page) : aucune requête ne survit au dialogue.
  useEffect(() => () => requete.current?.abort(), []);

  // Chronomètre de l'analyse en cours, arrêté dès que l'état change.
  const depart = status.kind === "loading" ? status.depart : null;
  useEffect(() => {
    if (depart === null) return;
    const horloge = window.setInterval(() => setEcoule((Date.now() - depart) / 1000), 200);
    return () => window.clearInterval(horloge);
  }, [depart]);

  useEffect(() => {
    if (status.kind === "success") resultHeading.current?.focus();
    if (status.kind === "input" || status.kind === "error") textarea.current?.focus();
  }, [status.kind]);

  function lancer() {
    if (!assezLong || status.kind === "loading") return;
    requete.current?.abort();
    const ctrl = new AbortController();
    requete.current = ctrl;
    setEcoule(0);
    setStatus({ kind: "loading", sansIA, depart: Date.now() });
    analyserTexte({ texte: text, forcer_regles: sansIA }, ctrl.signal)
      .then((rapport) => {
        if (ctrl.signal.aborted) return;
        // Le serveur calcule toujours la fiabilité : son absence est une réponse incomplète.
        if (rapport.fiabilite) setStatus({ kind: "success", rapport, fiabilite: rapport.fiabilite });
        else setStatus({ kind: "error", message: "Le rapport reçu ne contient pas de fiabilité documentaire : il ne peut pas être affiché." });
      })
      .catch((error: unknown) => {
        if (ctrl.signal.aborted) return;
        setStatus({ kind: "error", message: error instanceof ErreurAnalyse ? error.message : "Impossible de terminer cette analyse." });
      })
      .finally(() => {
        if (requete.current === ctrl) requete.current = null;
      });
  }

  function annuler() {
    requete.current?.abort();
    requete.current = null;
    setStatus({ kind: "input" });
  }

  function fermer() {
    requete.current?.abort();
    onClose();
  }

  function reset() {
    setText("");
    setStatus({ kind: "input" });
  }

  return (
    <m.dialog ref={dialog} aria-labelledby="vault-title"
      onCancel={(event) => { event.preventDefault(); fermer(); }}
      initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="vault-verifier fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto overscroll-contain p-0 backdrop:bg-ink">
      <TextureOverlay />
      <div className="relative mx-auto max-w-5xl px-5 pb-12 sm:px-9">
        <header className="relative border-b border-gold/35 py-7 pr-14 sm:py-10">
          <Title as="h1" id="vault-title" className="font-display text-[clamp(2.8rem,7vw,6rem)] leading-[.9] italic">Le Conservateur de la Vérité</Title>
          <p className="mt-4 text-[#e7dac4]">Soumettez un texte : le musée estime ce qui y est documenté, et vous dit ce qui reste incertain.</p>
          <button type="button" onClick={fermer} aria-label="Fermer le Conservateur"
            className="absolute top-6 right-0 grid size-11 place-items-center border border-gold hover:bg-gold/20"><X aria-hidden="true" /></button>
        </header>
        <GoldDivider />
        {(status.kind === "input" || status.kind === "error") && (
          <form className="mt-7 space-y-5" noValidate onSubmit={(event) => { event.preventDefault(); lancer(); }}>
            <label htmlFor="vault-text" className="block font-mono text-sm text-[#e6ca88]">Texte à analyser</label>
            <textarea ref={textarea} id="vault-text" aria-describedby="vault-count vault-public" value={text} onChange={(event) => setText(event.target.value)}
              placeholder="Collez ici un texte à analyser…" rows={7} maxLength={LIMITES.texteMax}
              aria-invalid={text.length > 0 && !assezLong}
              className="w-full resize-y border border-gold bg-[#14120f] p-4 text-lg placeholder:text-[#aaa094]" />
            <p id="vault-count" className="text-right font-mono text-xs text-[#e7dac4]" aria-live="polite">
              {text.length.toLocaleString("fr-FR")} / {LIMITES.texteMax.toLocaleString("fr-FR")} caractères · minimum {LIMITES.texteMin}
              {longueur > 0 && longueur < LIMITES.texteMin && ` · encore ${LIMITES.texteMin - longueur}`}
              {text.length >= LIMITES.texteMax && " · limite atteinte, le texte collé a été coupé"}
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Exemples fictifs">
              {EXAMPLES.map((example) => <button key={example.kind} type="button" onClick={() => setText(example.text)}
                className="rounded-full border border-gold/70 px-3 py-2 text-sm text-[#e6ca88] hover:bg-gold/15">{example.label}</button>)}
            </div>
            <label className="flex w-fit cursor-pointer items-center gap-3 text-[#e7dac4]">
              <input type="checkbox" checked={sansIA} onChange={(e) => setSansIA(e.target.checked)} className="size-4 accent-[#c9a961]" />
              Analyser sans l’IA (règles locales du serveur), pour comparer les deux modes
            </label>
            {status.kind === "error" && <p role="alert" className="text-[#e78484]">{status.message}</p>}
            <button type="submit" disabled={!assezLong}
              className="bg-gold px-6 py-3 font-semibold text-ink hover:bg-[#e6ca88] disabled:opacity-40">Analyser</button>
            <p id="vault-public" className="text-sm text-[#e7dac4]">
              Chaque analyse est archivée dans les Archives des enquêtes, consultables par tous les visiteurs : n’y collez pas de données personnelles.
            </p>
          </form>
        )}
        {status.kind === "loading" && (
          <section className="mt-9 flex flex-wrap items-center gap-4 border border-gold/40 p-6" aria-live="polite" aria-busy="true">
            <LoaderCircle className="animate-spin text-gold motion-reduce:animate-none" aria-hidden="true" />
            <p className="grow">
              {status.sansIA ? "Analyse par les règles locales du serveur…" : "Analyse par l’IA, avec repli sur les règles locales si elle ne répond pas…"}{" "}
              <span className="font-mono text-sm text-[#e7dac4] tabular-nums">{ecoule.toFixed(1)} s</span>
            </p>
            <LuxeButton variant="ghost" size="sm" onClick={annuler}>Annuler l’analyse</LuxeButton>
          </section>
        )}
        {status.kind === "success" && (
          <div className="mt-8 space-y-8">
            <Title as="h2" ref={resultHeading} tabIndex={-1} className="sr-only">Résultat de l’analyse</Title>
            <BandeauMode rapport={status.rapport} />
            <RevealOnScroll><VerdictCard rapport={status.rapport} fiabilite={status.fiabilite} onOuvrirArchive={onClose} /></RevealOnScroll>
            <RevealOnScroll delay={.08}><LuxeCard><section aria-labelledby="vault-criteria">
              <Title as="h2" id="vault-criteria" className="font-display text-3xl">Comment le score est calculé</Title>
              <p className="mt-2 text-[#e7dac4]">
                Six axes partent d’une valeur neutre de 50 % (rien n’est encore connu). Chaque indice retrouvé dans le texte
                les fait monter ou descendre ; le score est leur moyenne pondérée. Un axe sans indice reste « inconnu ».
              </p>
              {status.fiabilite.axes.map((axe) => <ScoreBar key={axe.cle} axe={axe} />)}
            </section>
            </LuxeCard></RevealOnScroll>
            {status.rapport.affirmations.length > 0 && (
              <section aria-labelledby="vault-observations" className="border border-gold/40 p-5 sm:p-7">
                <Title as="h2" id="vault-observations" className="font-display text-3xl">Affirmations repérées</Title>
                <p className="mt-2 text-[#e7dac4]">{status.rapport.resume}</p>
                <ul className="mt-3 list-disc space-y-2 pl-5">
                  {status.rapport.affirmations.map((a) => (
                    <li key={a.id}><q>{a.passage.texte}</q> <span className="text-[#e6ca88]">({a.evaluation.libelle})</span></li>
                  ))}
                </ul>
              </section>
            )}
            <UncertaintyPanel uncertainties={incertitudes(status.rapport, status.fiabilite)} />
            <LuxeButton variant="ghost" onClick={reset}>Nouvelle analyse</LuxeButton>
          </div>
        )}
      </div>
    </m.dialog>
  );
}
