import Title from "./Title";
import TextureOverlay from "./ui/TextureOverlay";
import GoldDivider from "./ui/GoldDivider";
import LuxeButton from "./ui/LuxeButton";
import LuxeCard from "./ui/LuxeCard";
import RevealOnScroll from "./ui/RevealOnScroll";
import { useEffect, useRef, useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { LoaderCircle, X } from "lucide-react";
import { analyser } from "../services/analyse";
import { ErreurAnalyse, LIMITES } from "../services/analysisApi";
import type { AnalyzeResponse, Fiabilite } from "../types";
import { EXAMPLES } from "../data/examples";
import BandeauMode from "./BandeauMode";
import ScoreBar from "./ScoreBar";
import VerdictCard from "./VerdictCard";
import UncertaintyPanel from "./UncertaintyPanel";
import "../styles/conservateur.css";

type Rapport = AnalyzeResponse & { fiabilite: Fiabilite };
type Status =
  | { kind: "input" }
  | { kind: "loading"; text: string; sansIA: boolean }
  | { kind: "success"; rapport: Rapport }
  | { kind: "error"; message: string };

/** Ce qui reste incertain, d'après les résultats réels de ce texte (moteur 4) ; pour une analyse plus
 * ancienne, d'après les indices de son rapport. */
function incertitudes(r: Rapport): string[] {
  if (r.incertitudes?.length)
    return r.incertitudes.map(
      (p) =>
        (p.affirmation ? `« ${p.affirmation} » — ` : p.service ? `${p.service} — ` : "") +
        `${p.statut} : ${p.raison.replace(/\s*\.?$/, ".")} Pour trancher : ${p.pour_verifier}`,
    );
  const liste = [r.fiabilite.avertissement];
  for (const a of r.fiabilite.axes) {
    if (a.note) liste.push(`${a.libelle} : ${a.note}`);
    else if (!a.observations.length) liste.push(`${a.libelle} : aucun indice dans le texte, cet axe reste inconnu (a priori 50 %).`);
  }
  if (r.mode === "regles")
    liste.push("Analyse locale : les règles ne comprennent pas le sens des phrases ; une affirmation ou une source peut leur échapper.");
  for (const v of r.a_verifier) liste.push(`À vérifier hors du texte — ${v.element} : ${v.raison}`);
  return liste;
}

export default function VaultVerifier({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [text, setText] = useState("");
  const [sansIA, setSansIA] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "input" });
  const [ecoule, setEcoule] = useState(0);
  const reduced = useReducedMotion();
  const assezLong = text.trim().length >= LIMITES.texteMin;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    textarea.current?.focus();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (status.kind !== "loading") return;
    const ctrl = new AbortController();
    const depart = Date.now();
    const horloge = window.setInterval(() => setEcoule((Date.now() - depart) / 1000), 200);
    analyser({ texte: status.text, forcer_regles: status.sansIA }, ctrl.signal)
      .then((rapport) => {
        if (rapport.fiabilite) setStatus({ kind: "success", rapport: rapport as Rapport });
        else setStatus({ kind: "error", message: "Le rapport ne contient pas de score." });
      })
      .catch((error: unknown) => {
        if (ctrl.signal.aborted) return;
        setStatus({ kind: "error", message: error instanceof ErreurAnalyse ? error.message : "Impossible de terminer cette analyse." });
      });
    return () => {
      ctrl.abort();
      window.clearInterval(horloge);
    };
  }, [status]);

  useEffect(() => {
    if (status.kind === "success") resultHeading.current?.focus();
    if (status.kind === "input") textarea.current?.focus();
  }, [status.kind]);

  function reset() {
    setText("");
    setStatus({ kind: "input" });
  }

  return (
    <m.dialog ref={dialog} aria-modal="true" aria-labelledby="vault-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="vault-verifier fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto p-0 backdrop:bg-ink">
      <TextureOverlay />
      <div className="relative mx-auto max-w-5xl px-5 pb-12 sm:px-9">
        <header className="relative border-b border-gold/35 py-7 pr-14 sm:py-10">
          <Title as="h1" id="vault-title" className="font-display text-[clamp(2.8rem,7vw,6rem)] leading-[.9] italic">Le Conservateur de la Vérité</Title>
          <p className="mt-4 text-[#e7dac4]">Soumettez un texte : le musée estime ce qui y est documenté, et vous dit ce qui reste incertain.</p>
          <button type="button" onClick={onClose} aria-label="Fermer le Conservateur"
            className="absolute top-6 right-0 grid size-11 place-items-center border border-gold hover:bg-gold/20"><X aria-hidden="true" /></button>
        </header>
        <GoldDivider />
        {(status.kind === "input" || status.kind === "error") && (
          <form className="mt-7 space-y-5" onSubmit={(event) => {
            event.preventDefault();
            if (!assezLong) return;
            setEcoule(0);
            setStatus({ kind: "loading", text: text.trim(), sansIA });
          }}>
            <label htmlFor="vault-text" className="block font-mono text-sm text-[#e6ca88]">Texte à analyser</label>
            <textarea ref={textarea} id="vault-text" aria-describedby="vault-count" value={text} onChange={(event) => setText(event.target.value)}
              placeholder="Collez ici un texte à analyser…" rows={7} maxLength={LIMITES.texteMax}
              className="w-full resize-y border border-gold bg-[#14120f] p-4 text-lg placeholder:text-[#aaa094]" />
            <p id="vault-count" className="text-right font-mono text-xs text-[#e7dac4]">
              {text.length} / {LIMITES.texteMax.toLocaleString("fr-FR")} caractères · minimum {LIMITES.texteMin}
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Exemples fictifs">
              {EXAMPLES.map((example) => <button key={example.kind} type="button" onClick={() => setText(example.text)}
                className="rounded-full border border-gold/70 px-3 py-2 text-sm text-[#e6ca88] hover:bg-gold/15">{example.label}</button>)}
            </div>
            <label className="flex w-fit cursor-pointer items-center gap-3 text-[#e7dac4]">
              <input type="checkbox" checked={sansIA} onChange={(e) => setSansIA(e.target.checked)} className="size-4 accent-[#c9a961]" />
              Analyser sans l’IA (règles locales seules), pour comparer les deux modes
            </label>
            {status.kind === "error" && <p role="alert" className="text-[#e78484]">{status.message}</p>}
            <button type="submit" disabled={!assezLong}
              className="bg-gold px-6 py-3 font-semibold text-ink hover:bg-[#e6ca88] disabled:opacity-40">Analyser</button>
          </form>
        )}
        {status.kind === "loading" && (
          <section className="mt-9 flex items-center gap-4 border border-gold/40 p-6" aria-live="polite" aria-busy="true">
            <LoaderCircle className="animate-spin text-gold motion-reduce:animate-none" aria-hidden="true" />
            <p>
              {status.sansIA ? "Analyse par les règles locales…" : "Analyse par l’IA, avec repli local si elle ne répond pas…"}{" "}
              <span className="font-mono text-sm text-[#e7dac4] tabular-nums">{ecoule.toFixed(1)} s</span>
            </p>
          </section>
        )}
        {status.kind === "success" && (
          <div className="mt-8 space-y-8">
            <Title as="h2" ref={resultHeading} tabIndex={-1} className="sr-only">Résultat de l’analyse</Title>
            {/* Le score est déjà affiché en grand juste en dessous (VerdictCard). */}
            <BandeauMode rapport={status.rapport} score={false} />
            <RevealOnScroll><VerdictCard rapport={status.rapport} /></RevealOnScroll>
            <RevealOnScroll delay={.08}><LuxeCard><section aria-labelledby="vault-criteria">
              <Title as="h2" id="vault-criteria" className="font-display text-3xl">Comment le score est calculé</Title>
              <p className="mt-2 text-[#e7dac4]">
                Six axes partent de 50 % (rien n’est encore connu). Chaque indice retrouvé dans le texte les fait monter ou
                descendre ; le score est leur moyenne pondérée.
              </p>
              {status.rapport.fiabilite.axes.map((axe) => <ScoreBar key={axe.cle} axe={axe} />)}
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
            <UncertaintyPanel uncertainties={incertitudes(status.rapport)} />
            <LuxeButton variant="ghost" onClick={reset}>Nouvelle analyse</LuxeButton>
          </div>
        )}
      </div>
    </m.dialog>
  );
}
