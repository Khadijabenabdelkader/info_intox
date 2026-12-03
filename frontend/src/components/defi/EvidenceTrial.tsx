/**
 * L'ÉPREUVE DES PREUVES — l'épreuve bonus de la salle des défis : parmi trois pièces,
 * laquelle vérifierait vraiment l'affirmation ? Construite par defis.ts à partir de la
 * fiche ; la progression survit à l'actualisation (sessionStorage).
 */
import { AnimatePresence, m } from "framer-motion";
import {
  ArrowRight,
  ChartColumn,
  Check,
  FlaskConical,
  Gauge,
  MessageSquareQuote,
  Newspaper,
  RotateCcw,
  ScanSearch,
  Sparkles,
  Waypoints,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Defi, GenrePiece, Piece } from "./defis";

const doux = [0.2, 0.8, 0.2, 1] as const;

const bouton =
  "group inline-flex cursor-pointer items-center justify-center gap-3 border px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette uppercase transition-[background-color,box-shadow,color] duration-500 disabled:cursor-not-allowed disabled:opacity-40";
const boutonCyan = `${bouton} border-cyan/60 text-cyan-pale hover:bg-cyan/10 hover:shadow-[0_0_30px_rgb(95_227_255/0.25)]`;

// ======================================================================= état B
function Ouverture({ defi, onEntrer }: { defi: Defi; onEntrer: () => void }) {
  return (
    <section className="relative max-w-3xl text-center" aria-labelledby="ouverture-titre">
      {/* Faisceau d'ouverture */}
      <m.span
        className="pointer-events-none absolute top-0 left-1/2 h-px w-[min(90vw,48rem)] -translate-x-1/2 bg-[linear-gradient(90deg,transparent,#5fe3ff,transparent)]"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: [0, 1, 0.3] }}
        transition={{ duration: 1.4, ease: doux }}
        aria-hidden="true"
      />
      <m.p
        className="flex items-center justify-center gap-3 pt-8 font-mono text-etiquette tracking-etiquette text-cyan uppercase"
        initial={{ opacity: 0, letterSpacing: "0.6em" }}
        animate={{ opacity: 1, letterSpacing: "0.22em" }}
        transition={{ duration: 1.2, ease: doux }}
      >
        <span className="size-1.5 animate-pouls rounded-full bg-cyan" aria-hidden="true" />
        Une nouvelle épreuve vient d’être ouverte
      </m.p>
      <m.p
        className="mt-10 font-mono text-micro tracking-catalogue text-os-3 uppercase"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
      >
        L’Épreuve des preuves · Épreuve n° {String(defi.numero).padStart(2, "0")} · {defi.fiche.titre}
      </m.p>
      <m.h1
        id="ouverture-titre"
        className="mt-4 font-serif text-[clamp(2.6rem,7vw,5.6rem)]/[0.98] tracking-[-0.02em]"
        initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ delay: 0.8, duration: 1, ease: doux }}
      >
        {defi.fiche.titre.split(" ").slice(0, -1).join(" ")} <em className="text-laiton-clair">{defi.fiche.titre.split(" ").slice(-1)}</em>
      </m.h1>
      <m.blockquote
        className="mx-auto mt-8 max-w-2xl border-y border-trait py-6 font-serif text-[clamp(1.3rem,2.4vw,1.8rem)]/[1.3] text-os-2"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.3, duration: 0.8 }}
      >
        <span className="block font-mono text-micro tracking-catalogue text-os-3 uppercase not-italic">Affirmation examinée</span>
        <span className="mt-3 block">
          <span className="text-laiton">« </span>
          {defi.affirmation.texte}
          <span className="text-laiton"> »</span>
        </span>
      </m.blockquote>
      <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.8, duration: 0.6 }} className="mt-10">
        <button type="button" onClick={onEntrer} className={boutonCyan}>
          Entrer dans l’épreuve
          <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>
      </m.div>
    </section>
  );
}

// ======================================================================= état C
const ICONES: Record<GenrePiece, typeof Newspaper> = {
  declaration: Newspaper,
  temoignage: MessageSquareQuote,
  voisine: FlaskConical,
  mesure: ChartColumn,
  source_directe: Gauge,
};

/** Une pièce à conviction projetée en hologramme. */
function Hologramme({ piece, rang, choisie, etat }: { piece: Piece; rang: number; choisie: boolean; etat?: "juste" | "faux" | "neutre" }) {
  const Icone = ICONES[piece.cle];
  const teinte = etat === "juste" ? "text-laiton-clair" : etat === "faux" ? "text-vermillon" : choisie ? "text-cyan-pale" : "text-cyan/80";
  return (
    <span className="relative mx-auto block h-36 w-full" aria-hidden="true">
      {/* cône de lumière */}
      <span
        className={`absolute bottom-3 left-1/2 h-28 w-32 -translate-x-1/2 bg-[linear-gradient(to_top,rgb(95_227_255/0.22),transparent)] transition-opacity duration-500 [clip-path:polygon(42%_100%,58%_100%,100%_0,0_0)] ${
          choisie ? "opacity-100" : "opacity-40 group-hover:opacity-80"
        }`}
      />
      {/* socle */}
      <span className="absolute bottom-1 left-1/2 h-4 w-24 -translate-x-1/2 rounded-[50%] border border-cyan/50 bg-cyan/10 shadow-[0_0_24px_rgb(95_227_255/0.4)]" />
      {/* objet flottant */}
      <m.span
        className={`absolute top-2 left-1/2 grid size-20 -translate-x-1/2 place-items-center rounded-full border border-current/40 bg-onyx/40 ${teinte}`}
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 4 + rang * 0.6, repeat: Infinity, ease: "easeInOut" }}
        style={{ filter: "drop-shadow(0 0 10px currentColor)" }}
      >
        <Icone size={34} strokeWidth={1.2} />
        <span className="absolute inset-0 rounded-full bg-[repeating-linear-gradient(to_bottom,rgb(191_244_255/0.12)_0_1px,transparent_1px_4px)]" />
      </m.span>
    </span>
  );
}

function Epreuve({ defi, choix, onChoisir, onValider }: { defi: Defi; choix: number | null; onChoisir: (i: number) => void; onValider: () => void }) {
  return (
    <section className="relative w-full max-w-6xl" aria-labelledby="epreuve-question">
      <header className="text-center">
        <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
          L’Épreuve des preuves · {defi.fiche.titre} · Épreuve n° {String(defi.numero).padStart(2, "0")}
        </p>
        <p className="mx-auto mt-4 max-w-2xl font-serif text-[1.15rem]/snug text-os-2 italic">« {defi.affirmation.texte} »</p>
        <h1 id="epreuve-question" className="mx-auto mt-6 max-w-3xl font-serif text-[clamp(2rem,4.6vw,3.6rem)]/[1.05] text-balance">
          {defi.question}
        </h1>
        <p className="mt-4 text-[0.92rem] text-os-3">Trois pièces à conviction. Sélectionnez celle qui vérifierait vraiment l’affirmation.</p>
      </header>

      <div className="mt-12 grid gap-5 md:grid-cols-3" role="radiogroup" aria-labelledby="epreuve-question">
        {defi.pieces.map((p, i) => {
          const choisie = choix === i;
          return (
            <m.button
              key={p.cle}
              type="button"
              role="radio"
              aria-checked={choisie}
              onClick={() => onChoisir(i)}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.15, duration: 0.7, ease: doux }}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.98 }}
              className={`group relative flex cursor-pointer flex-col border p-6 text-left transition-[border-color,box-shadow,background-color] duration-500 ${
                choisie
                  ? "border-cyan bg-cyan/8 shadow-[0_0_60px_-12px_rgb(95_227_255/0.6)]"
                  : "border-trait bg-onyx/50 hover:border-cyan/50 hover:shadow-[0_0_40px_-16px_rgb(95_227_255/0.5)]"
              }`}
            >
              <span className="flex items-center justify-between font-mono text-micro tracking-catalogue uppercase">
                <span className={choisie ? "text-cyan-pale" : "text-os-3"}>Pièce {String.fromCharCode(65 + i)}</span>
                <span
                  className={`grid size-5 place-items-center rounded-full border transition-colors ${choisie ? "border-cyan bg-cyan text-onyx" : "border-os-3"}`}
                  aria-hidden="true"
                >
                  {choisie && <Check size={12} strokeWidth={3} />}
                </span>
              </span>
              <Hologramme piece={p} rang={i} choisie={choisie} />
              <span className="mt-4 block font-serif text-[1.7rem]/tight">{p.titre}</span>
              <span className="mt-3 block text-[0.9rem]/relaxed text-os-2">{p.description}</span>
              {p.source && (
                <span className="mt-3 block font-mono text-[0.6rem] tracking-catalogue text-os-3 uppercase">Source réelle du dossier</span>
              )}
            </m.button>
          );
        })}
      </div>

      <div className="mt-10 flex flex-col items-center gap-3">
        <button type="button" onClick={onValider} disabled={choix === null} className={boutonCyan}>
          Valider mon choix
          <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>
        <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase" aria-live="polite">
          {choix === null ? "Aucune pièce sélectionnée" : `Pièce ${String.fromCharCode(65 + choix)} sélectionnée · vous pouvez encore changer`}
        </p>
      </div>
    </section>
  );
}

// ======================================================================= état D
function Revelation({ defi, choix, onCarte }: { defi: Defi; choix: number; onCarte: () => void }) {
  const piece = defi.pieces[choix];
  const juste = piece.pertinente;
  const bonne = defi.pieces.find((p) => p.pertinente)!;

  return (
    <section className="relative w-full max-w-6xl" aria-labelledby="revelation-titre">
      {/* Balayage de révélation */}
      <m.span
        className="pointer-events-none fixed inset-x-0 top-0 z-20 h-40 bg-[linear-gradient(to_bottom,transparent,rgb(95_227_255/0.18),transparent)]"
        initial={{ y: "-20vh" }}
        animate={{ y: "120vh" }}
        transition={{ duration: 1.3, ease: "easeIn" }}
        aria-hidden="true"
      />
      <header className="text-center">
        <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Révélation · {defi.fiche.titre}</p>
        <m.p
          className={`mx-auto mt-6 inline-block -rotate-2 border-2 px-5 py-2 font-mono text-[0.8rem] tracking-[0.3em] uppercase outline outline-offset-4 ${
            juste ? "border-laiton-clair text-laiton-clair outline-laiton/30" : "border-cyan/70 text-cyan-pale outline-cyan/20"
          }`}
          initial={{ opacity: 0, scale: 1.8, rotate: -12 }}
          animate={{ opacity: 1, scale: 1, rotate: -2 }}
          transition={{ delay: 0.9, type: "spring", stiffness: 260, damping: 16 }}
        >
          {juste ? "Pièce pertinente" : "Piste à affiner"}
        </m.p>
        <m.h1
          id="revelation-titre"
          className="mx-auto mt-6 max-w-3xl font-serif text-[clamp(2rem,4.6vw,3.4rem)]/[1.08] text-balance"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.2, duration: 0.7, ease: doux }}
        >
          {juste ? (
            <>
              Bien vu : la pièce « <em className="text-laiton-clair">{piece.titre}</em> » permettrait de trancher.
            </>
          ) : (
            <>
              Réflexe courant — mais la pièce qui vérifierait vraiment est « <em className="text-laiton-clair">{bonne.titre}</em> ».
            </>
          )}
        </m.h1>
        {!juste && (
          <m.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} className="mx-auto mt-4 max-w-xl text-[0.95rem] text-os-2">
            Votre choix — « {piece.titre} » — apporte quelque chose, mais pas la preuve de ce résultat. Voici pourquoi.
          </m.p>
        )}
      </header>

      {/* Les trois pièces, examinées */}
      <ol className="mt-12 grid gap-5 md:grid-cols-3">
        {defi.pieces.map((p, i) => (
          <m.li
            key={p.cle}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.6 + i * 0.18, duration: 0.6, ease: doux }}
            className={`relative border p-5 ${p.pertinente ? "border-laiton-clair/70 bg-laiton/5" : "border-trait bg-onyx/50"} ${i === choix ? "ring-1 ring-cyan/60 ring-offset-4 ring-offset-onyx" : ""}`}
          >
            <p className="flex items-center justify-between gap-2 font-mono text-micro tracking-catalogue uppercase">
              <span className={p.pertinente ? "text-laiton-clair" : "text-os-3"}>
                Pièce {String.fromCharCode(65 + i)} · {p.pertinente ? "vérifierait l’affirmation" : "ne suffit pas"}
              </span>
              {i === choix && <span className="text-cyan-pale">Votre choix</span>}
            </p>
            <p className="mt-2 font-serif text-[1.4rem]/tight">{p.titre}</p>
            <p className="mt-3 text-[0.9rem]/relaxed text-os-2">{p.verdict}</p>
            {p.source && (
              <p className="mt-3 border-t border-trait pt-3 text-[0.78rem] text-os-3">
                Source : <span lang={p.source.langue}>{p.source.titre} — {p.source.editeur}</span>
              </p>
            )}
          </m.li>
        ))}
      </ol>

      {/* Ce que dit la fiche : établi / à vérifier */}
      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.3, duration: 0.8 }}
        className="mt-14 grid gap-10 border-t border-os pt-8 lg:grid-cols-2 lg:gap-x-12"
      >
        <section aria-labelledby="etabli-titre">
          <h2 id="etabli-titre" className="font-mono text-etiquette tracking-etiquette text-laiton-clair uppercase">
            Ce que le dossier établit
          </h2>
          {defi.etabli.length === 0 ? (
            <p className="mt-4 text-[0.92rem] text-os-3 italic">Aucune source n’a encore été versée au dossier de cette affirmation.</p>
          ) : (
            <ul className="mt-3">
              {defi.etabli.map((e) => (
                <li key={e.source.id} className="border-b border-trait py-4">
                  <p className="text-[0.95rem]/relaxed text-os">{e.texte}</p>
                  <p className="mt-1 text-[0.78rem] text-os-3">
                    {e.source.titre} · {e.source.directe ? "source directe" : "source indirecte, ne prouve pas le résultat"}
                  </p>
                  {e.source.extraits[0] && (
                    <p lang={e.source.langue} className="mt-2 border-l border-laiton/50 pl-3 font-serif text-[0.95rem] text-os-2 italic">
                      « {e.source.extraits[0]} »
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="averifier-titre">
          <h2 id="averifier-titre" className="font-mono text-etiquette tracking-etiquette text-cyan-pale uppercase">
            Ce qui reste à vérifier
          </h2>
          <ul className="mt-3">
            {defi.aVerifier.map((v, i) => (
              <li key={i} className="border-b border-trait py-4">
                <p className="text-[0.95rem]/relaxed text-os-2">{v.texte}</p>
                <p className="mt-1 text-[0.78rem] text-os-3">{v.origine}</p>
              </li>
            ))}
          </ul>
        </section>
      </m.div>

      {!defi.mesureeDirectement && (
        <p className="mt-8 max-w-3xl border-l-2 border-cyan/50 pl-4 text-[0.92rem]/relaxed text-os-2">
          Aucune source du dossier ne mesure encore ce résultat : l’affirmation reste <strong className="text-cyan-pale">non vérifiée</strong> — ni
          prouvée, ni réfutée. « {defi.fiche.titre} » est une pièce de la collection de 2046 ; les sources citées sont des documents réels, mais
          aucune ne porte sur cette invention elle-même.
        </p>
      )}

      <m.aside
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 2.6, duration: 0.7 }}
        className="mt-12 border border-laiton/50 bg-[radial-gradient(60%_80%_at_0%_0%,rgb(214_173_95/0.12),transparent)] p-6 sm:p-8"
      >
        <p className="flex items-center gap-2 font-mono text-micro tracking-catalogue text-laiton uppercase">
          <Sparkles size={13} aria-hidden="true" /> Principe à retenir
        </p>
        <p className="mt-3 font-serif text-[clamp(1.3rem,2.4vw,1.8rem)]/[1.3]">{defi.lecon}</p>
      </m.aside>

      <div className="mt-10 flex justify-center">
        <button type="button" onClick={onCarte} className={boutonCyan}>
          Voir mon empreinte d’enquêteur
          <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

// ======================================================================= état E
function Empreinte({ defi, choix, onRejouer }: { defi: Defi; choix: number; onRejouer: () => void }) {
  const piece = defi.pieces[choix];
  const juste = piece.pertinente;
  const lignes: [string, ReactNode][] = [
    ["Invention examinée", defi.fiche.titre],
    ["Affirmation étudiée", `« ${defi.affirmation.texte} »`],
    ["Votre choix", piece.titre],
    ["Résultat", juste ? "Pièce pertinente identifiée" : `Piste à affiner — la pièce décisive : ${defi.pieces.find((p) => p.pertinente)!.titre}`],
    ["Leçon retenue", defi.lecon],
  ];
  return (
    <section className="relative w-full max-w-2xl" aria-labelledby="empreinte-titre">
      <m.article
        initial={{ opacity: 0, rotateX: 25, y: 40 }}
        animate={{ opacity: 1, rotateX: 0, y: 0 }}
        transition={{ duration: 1, ease: doux }}
        className="relative overflow-hidden border border-laiton/60 bg-[radial-gradient(80%_60%_at_100%_0%,rgb(95_227_255/0.14),transparent_60%),linear-gradient(160deg,rgb(17_27_51/0.97),rgb(5_7_13/0.97))] p-7 shadow-[0_0_100px_-20px_rgb(214_173_95/0.4)] sm:p-10"
      >
        <span
          className="pointer-events-none absolute -inset-1/2 animate-reflet bg-[linear-gradient(115deg,transparent_40%,rgb(241_208_140/0.08)_50%,transparent_60%)]"
          aria-hidden="true"
        />
        <header className="relative flex items-start justify-between gap-6">
          <div>
            <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">TIME VAULT 2046 · L’Épreuve des preuves</p>
            <h1 id="empreinte-titre" className="mt-3 font-serif text-[clamp(1.9rem,4.5vw,2.8rem)]/[1.02]">
              Votre empreinte <em className="text-laiton-clair">d’enquêteur</em>
            </h1>
          </div>
          <span
            className={`grid size-16 shrink-0 place-items-center rounded-full border-2 ${juste ? "border-laiton-clair text-laiton-clair" : "border-cyan/70 text-cyan-pale"}`}
            aria-hidden="true"
          >
            {juste ? <Check size={28} /> : <ScanSearch size={26} />}
          </span>
        </header>
        <dl className="relative mt-8 grid gap-0">
          {lignes.map(([cle, valeur], i) => (
            <m.div
              key={cle}
              className="grid gap-1 border-t border-trait py-4 sm:grid-cols-[10rem_1fr] sm:gap-4"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.5 + i * 0.12 }}
            >
              <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">{cle}</dt>
              <dd className={`text-[0.98rem]/relaxed ${cle === "Résultat" ? (juste ? "text-laiton-clair" : "text-cyan-pale") : "text-os"}`}>{valeur}</dd>
            </m.div>
          ))}
        </dl>
        <p className="relative mt-4 font-mono text-[0.6rem] tracking-catalogue text-os-3 uppercase">
          Fiche {defi.fiche.id} · affirmation {defi.affirmation.id}
        </p>
      </m.article>

      <div className="mt-10 flex flex-col items-center gap-4">
        <Link to="/defi" className={`${boutonCyan} w-full sm:w-auto`}>
          Retour aux inventions
          <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </Link>
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 font-mono text-micro tracking-catalogue uppercase">
          <button type="button" onClick={onRejouer} className="inline-flex cursor-pointer items-center gap-1.5 tracking-catalogue text-os-3 uppercase hover:text-os">
            <RotateCcw size={12} aria-hidden="true" /> Rejouer l’épreuve
          </button>
          <Link to={`/preuves/${encodeURIComponent(defi.affirmation.id)}`} viewTransition className="inline-flex items-center gap-1.5 text-os-3 hover:text-os">
            <Waypoints size={12} aria-hidden="true" /> Revoir les preuves
          </Link>
        </div>
      </div>
    </section>
  );
}

// ======================================================================= l'épreuve
type Etape = "ouverture" | "epreuve" | "revelation" | "carte";
interface Progression {
  etape: Etape;
  choix: number | null;
}

const cleProgression = (id: string) => `tv2046-epreuve:${id}`;
function lireProgression(id: string): Progression {
  try {
    const p = JSON.parse(sessionStorage.getItem(cleProgression(id)) ?? "null") as Progression | null;
    if (p && ["ouverture", "epreuve", "revelation", "carte"].includes(p.etape)) {
      // Une révélation ou une carte sans choix enregistré n'a pas de sens : on revient à l'épreuve.
      if ((p.etape === "revelation" || p.etape === "carte") && typeof p.choix !== "number") return { etape: "epreuve", choix: null };
      return p;
    }
  } catch {
    /* progression illisible : on repart du début */
  }
  return { etape: "ouverture", choix: null };
}

/** THE EVIDENCE TRIAL pour un défi ; la progression survit à l'actualisation (sessionStorage). */
export default function EvidenceTrial({ defi }: { defi: Defi }) {
  const [progression, setProgression] = useState<Progression>(() => lireProgression(defi.id));
  const avancer = (p: Progression) => {
    setProgression(p);
    sessionStorage.setItem(cleProgression(defi.id), JSON.stringify(p));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  let contenu: ReactNode;
  if (progression.etape === "ouverture") contenu = <Ouverture defi={defi} onEntrer={() => avancer({ etape: "epreuve", choix: null })} />;
  else if (progression.etape === "epreuve")
    contenu = (
      <Epreuve
        defi={defi}
        choix={progression.choix}
        onChoisir={(i) => setProgression({ etape: "epreuve", choix: i })}
        onValider={() => progression.choix !== null && avancer({ etape: "revelation", choix: progression.choix })}
      />
    );
  else if (progression.etape === "revelation")
    contenu = <Revelation defi={defi} choix={progression.choix!} onCarte={() => avancer({ etape: "carte", choix: progression.choix })} />;
  else contenu = <Empreinte defi={defi} choix={progression.choix!} onRejouer={() => avancer({ etape: "epreuve", choix: null })} />;

  return (
    <AnimatePresence mode="wait">
      <m.div
        key={progression.etape}
        className="relative grid w-full place-items-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, y: -12 }}
        transition={{ duration: 0.4 }}
      >
        {contenu}
      </m.div>
    </AnimatePresence>
  );
}

