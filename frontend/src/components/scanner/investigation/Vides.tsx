import { AnimatePresence, m } from "framer-motion";
import { useState, type ReactNode } from "react";
import type { AnalyzeResponse } from "../../../types";
import Chapitre from "./Chapitre";
import type { DossierDe } from "./dossiers";
import { lacunesDe, MANQUE, numeroAff, type Lacune } from "./derive";

/** Une ligne caviardée : la barre se lève au survol, au focus ou au clic. */
function Caviarde({ l }: { l: Lacune }) {
  const [ouvert, setOuvert] = useState(false);
  const { affirmation: a, critere: c } = l;
  return (
    <li className="grid gap-x-6 gap-y-2 border-t border-trait py-5 sm:grid-cols-[9rem_1fr]">
      <p className="font-mono text-micro tracking-catalogue uppercase">
        <span className="text-laiton">A{numeroAff(a)}</span>
        <span className="text-os-3"> · {c.libelle}</span>
      </p>
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        className="group relative min-h-16 cursor-pointer overflow-hidden text-left"
      >
        <span className="block pr-2">
          <span className="block font-serif text-[1.2rem]/snug text-os">{c.question}</span>
          <span className="mt-1 block text-[0.92rem]/relaxed text-os-2">{c.explication}</span>
        </span>
        <span
          className={`absolute inset-0 flex items-center bg-[repeating-linear-gradient(135deg,#050504_0_6px,#0b0a08_6px_12px)] px-4 transition-transform duration-700 ease-theatral group-hover:translate-x-full group-focus-visible:translate-x-full ${
            ouvert ? "translate-x-full" : ""
          }`}
          aria-hidden="true"
        >
          <span className="font-mono text-micro tracking-[0.3em] text-vermillon/80 uppercase">
            {c.non_verifie ? "[ signalée — introuvable dans le texte ]" : `[ ${c.libelle.toLowerCase()} — absente du texte ]`}
          </span>
        </span>
      </button>
    </li>
  );
}

const ONGLETS = [
  { cle: "manque", nom: "Informations manquantes" },
  { cle: "preuves", nom: "Preuves à apporter" },
  { cle: "questions", nom: "Questions ouvertes" },
  { cle: "limites", nom: "Limites" },
] as const;
type Onglet = (typeof ONGLETS)[number]["cle"];

/** Une ligne numérotée du dossier. */
function Ligne({ n, children, note }: { n: string; children: ReactNode; note?: string }) {
  return (
    <li className="grid grid-cols-[3.5rem_1fr] border-t border-trait py-4">
      <span className="pt-1 font-mono text-micro text-laiton tabular-nums">{n}</span>
      <span>
        <span className="block text-[0.98rem]/relaxed text-os">{children}</span>
        {note && <span className="mt-1 block text-[0.8rem] text-os-3 italic">{note}</span>}
      </span>
    </li>
  );
}

/**
 * Ce qu'il reste à vérifier : un dossier d'enquête incomplet. Chaque onglet ne liste
 * que ce que l'analyse ou le dossier de sources a réellement relevé.
 */
export default function Vides({ r, dossierDe }: { r: AnalyzeResponse; dossierDe: DossierDe }) {
  const [onglet, setOnglet] = useState<Onglet>("manque");
  const lacunes = lacunesDe(r);
  const [verifies, setVerifies] = useState<Set<number>>(new Set());
  const basculer = (i: number) =>
    setVerifies((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const dossiers = r.affirmations.map((a) => ({ a, d: dossierDe(a.id) }));
  const preuves = [
    ...lacunes.map((l) => ({ a: l.affirmation, texte: `${l.critere.libelle} : ${MANQUE[l.critere.cle]}`, note: undefined as string | undefined })),
    ...dossiers.flatMap(({ a, d }) =>
      (d?.carte?.affirmation.preuve_attendue ?? []).map((p) => ({ a, texte: p, note: "Protocole rédigé par le musée — ce n’est pas une source." })),
    ),
    ...dossiers.flatMap(({ a, d }) => (d?.carte?.synthese.a_verifier ?? []).map((p) => ({ a, texte: p, note: "D’après le dossier de sources du musée." }))),
  ];
  const limites = [
    ...dossiers.filter(({ d }) => !d).map(({ a }) => `A${numeroAff(a)} : aucune source extérieure n’a été consultée — seul le texte soumis a été examiné.`),
    ...dossiers.flatMap(({ a, d }) => (d?.carte?.synthese.limites ?? []).map((l) => `A${numeroAff(a)} : ${l}`)),
    ...dossiers.filter(({ d }) => d?.etat === "erreur").map(({ a }) => `A${numeroAff(a)} : le dossier de sources n’a pas pu être chargé.`),
    "Le niveau de preuve mesure la documentation disponible : il ne dit pas si une affirmation est vraie ou fausse.",
    r.avertissement,
  ].filter(Boolean);
  const compte: Record<Onglet, number> = {
    manque: lacunes.length,
    preuves: preuves.length,
    questions: r.a_verifier.length + r.incoherences.length,
    limites: limites.length,
  };
  const { elements_documentes: presents, elements_possibles: possibles } = r.synthese;
  const complet = r.affirmations.length > 0 && lacunes.length === 0;

  return (
    <Chapitre
      id="dossier-vides"
      numero="06"
      repliable
      code="Dossier incomplet"
      titre={
        <>
          Ce qu’il reste à <em className="text-laiton-clair">vérifier</em>
        </>
      }
      chapo="L’enquête n’est pas close. Voici les pièces qui manquent au dossier, les preuves qu’il faudrait apporter, les questions encore ouvertes et les limites de l’examen."
    >
      <div className="relative">
        {/* Onglets du classeur */}
        <div className="flex flex-wrap gap-1 pl-2" role="tablist" aria-label="Sections du dossier">
          {ONGLETS.map((o) => (
            <button
              key={o.cle}
              type="button"
              role="tab"
              id={`onglet-${o.cle}`}
              aria-selected={onglet === o.cle}
              aria-controls="dossier-feuille"
              onClick={() => setOnglet(o.cle)}
              className={`relative -mb-px cursor-pointer border border-b-0 px-4 py-2.5 font-mono text-micro tracking-catalogue uppercase transition-colors duration-300 ${
                onglet === o.cle ? "border-laiton/60 bg-onyx-2 text-laiton-clair" : "border-trait bg-onyx/60 text-os-3 hover:text-os"
              }`}
            >
              {o.nom} <span className="tabular-nums opacity-70">· {compte[o.cle]}</span>
            </button>
          ))}
        </div>

        {/* La feuille du dossier */}
        <div
          id="dossier-feuille"
          role="tabpanel"
          aria-labelledby={`onglet-${onglet}`}
          className="relative overflow-hidden border border-laiton/60 bg-[linear-gradient(to_bottom,rgb(10_17_34/0.95),rgb(5_7_13/0.9))] p-5 sm:p-8 [clip-path:polygon(0_0,100%_0,100%_calc(100%-22px),calc(100%-22px)_100%,0_100%)]"
        >
          {/* Tampon et état du dossier */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <p
              className={`-rotate-3 border-2 px-3 py-1.5 font-mono text-[0.72rem] tracking-[0.25em] uppercase ${
                complet ? "border-laiton-clair text-laiton-clair" : "border-vermillon/80 text-vermillon"
              }`}
            >
              {complet ? "Complet dans le texte · à confronter aux sources" : "Dossier incomplet"}
            </p>
            {r.affirmations.length > 0 && (
              <div className="min-w-48">
                <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase tabular-nums">
                  Pièces présentes · {presents}/{possibles}
                </p>
                <div className="mt-1.5 flex gap-1" aria-hidden="true">
                  {Array.from({ length: possibles }, (_, i) => (
                    <span key={i} className={`h-2 flex-1 ${i < presents ? "bg-laiton-clair" : "border border-dashed border-os-3/60"}`} />
                  ))}
                </div>
              </div>
            )}
          </div>

          <AnimatePresence mode="wait">
            <m.div key={onglet} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>
              {onglet === "manque" &&
                (lacunes.length === 0 ? (
                  <p className="font-serif text-[1.4rem]/snug text-os-2">
                    {r.affirmations.length
                      ? "Aucune information ne manque dans le texte : chaque affirmation réunit source, méthode et portée. Reste à vérifier que ces éléments sont exacts."
                      : "Aucune affirmation n’a été isolée : il n’y a pas d’information attendue à relever."}
                  </p>
                ) : (
                  <>
                    <p className="text-[0.9rem] text-os-3">Levez chaque bande pour lire ce qui manque.</p>
                    <ul className="mt-3">
                      {lacunes.map((l) => (
                        <Caviarde key={`${l.affirmation.id}-${l.critere.cle}`} l={l} />
                      ))}
                    </ul>
                  </>
                ))}

              {onglet === "preuves" &&
                (preuves.length === 0 ? (
                  <p className="font-serif text-[1.4rem]/snug text-os-2">Aucune preuve supplémentaire n’a été identifiée comme nécessaire.</p>
                ) : (
                  <ol>
                    {preuves.map((p, i) => (
                      <Ligne key={i} n={`A${numeroAff(p.a)}`} note={p.note}>
                        {p.texte}
                      </Ligne>
                    ))}
                  </ol>
                ))}

              {onglet === "questions" &&
                (compte.questions === 0 ? (
                  <p className="font-serif text-[1.4rem]/snug text-os-2">Aucune question ouverte n’a été relevée par l’analyse.</p>
                ) : (
                  <ol>
                    {r.a_verifier.map((v, i) => {
                      const fait = verifies.has(i);
                      return (
                        <li key={i} className="grid grid-cols-[3.5rem_1fr] border-t border-trait py-4">
                          <span className="pt-1 font-mono text-micro text-laiton tabular-nums">Q-{String(i + 1).padStart(2, "0")}</span>
                          <div className="min-w-0">
                            <p className={`font-serif text-[1.15rem]/snug transition-colors ${fait ? "text-os-3 line-through decoration-1" : "text-os"}`}>{v.element}</p>
                            {v.raison && <p className="mt-1 text-[0.9rem]/relaxed text-os-2">{v.raison}</p>}
                            <button
                              type="button"
                              onClick={() => basculer(i)}
                              aria-pressed={fait}
                              className="mt-3 inline-flex cursor-pointer items-center gap-2 font-mono text-micro tracking-catalogue text-os-3 uppercase transition-colors hover:text-os"
                            >
                              <span className={`grid size-3.5 place-items-center border ${fait ? "border-laiton-clair bg-laiton-clair text-onyx" : "border-os-3"}`} aria-hidden="true">
                                {fait ? "✓" : ""}
                              </span>
                              {fait ? "Vérifié par vous" : "Je l’ai vérifié"}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                    {r.incoherences.map((inc, i) => (
                      <Ligne key={`inc${i}`} n={`INC-${String(i + 1).padStart(2, "0")}`} note={inc.passages.map((p) => `« ${p.texte} »`).join(" · ")}>
                        Comment concilier ces passages ? {inc.description}
                      </Ligne>
                    ))}
                  </ol>
                ))}

              {onglet === "limites" && (
                <>
                  <ol>
                    {limites.map((l, i) => (
                      <Ligne key={i} n={String(i + 1).padStart(2, "0")}>
                        {l}
                      </Ligne>
                    ))}
                  </ol>
                  {r.controle.details.length > 0 && (
                    <div className="mt-8 border-t border-dashed border-os-3/50 pt-5">
                      <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
                        Pièces écartées par le contrôle · {r.controle.extraits_rejetes}
                      </p>
                      <ul className="mt-3 grid gap-2 text-[0.88rem] text-os-3">
                        {r.controle.details.map((d, i) => (
                          <li key={i} className="line-through decoration-os-3/40">
                            {d}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </m.div>
          </AnimatePresence>
        </div>
      </div>
    </Chapitre>
  );
}
