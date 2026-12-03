import { AnimatePresence, m } from "framer-motion";
import { ExternalLink, Microscope, Waypoints, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import type { Affirmation, AnalyzeResponse, StatutPreuve } from "../../../types";
import { TYPES } from "../../evidence/visuel";
import SceauStatut from "../../verite/SceauStatut";
import Chapitre from "./Chapitre";
import type { DossierDe } from "./dossiers";
import { chevauche, ETATS, etatPiece, fragmentsDe, numeroAff, ORDRE_ETATS, voisinage } from "./derive";

const doux = [0.2, 0.8, 0.2, 1] as const;

/** Trois segments : un par critère, plein seulement s'il est documenté dans le texte. */
function Jauge({ a }: { a: Affirmation }) {
  return (
    <span className="flex gap-1" aria-label={`Documentation dans le texte : ${a.evaluation.libelle}`}>
      {a.evaluation.criteres.map((c) => (
        <span
          key={c.cle}
          title={c.libelle}
          className={`h-1.5 w-7 ${c.documente ? "bg-laiton-clair shadow-[0_0_8px_rgb(241_208_140/0.6)]" : c.non_verifie ? "border border-dashed border-cyan/50" : "bg-os/12"}`}
        />
      ))}
    </span>
  );
}

/** Une affirmation présentée comme un objet d'exposition : on l'incline, on l'ouvre. */
function Objet({ a, r, rang, onOuvrir }: { a: Affirmation; r: AnalyzeResponse; rang: number; onOuvrir: () => void }) {
  const etat = etatPiece(a, r);
  const e = ETATS[etat.statut];
  const [inclinaison, setInclinaison] = useState({ x: 0, y: 0 });
  const incliner = (ev: PointerEvent<HTMLButtonElement>) => {
    if (ev.pointerType !== "mouse") return;
    const b = ev.currentTarget.getBoundingClientRect();
    setInclinaison({ x: ((ev.clientY - b.top) / b.height - 0.5) * -8, y: ((ev.clientX - b.left) / b.width - 0.5) * 10 });
  };

  return (
    <m.li
      initial={{ opacity: 0, y: 30, rotateX: 12 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, margin: "-8%" }}
      transition={{ delay: rang * 0.12, duration: 0.8, ease: doux }}
      className="[perspective:900px]"
    >
      <m.button
        layoutId={`piece-${a.id}`}
        type="button"
        onClick={onOuvrir}
        onPointerMove={incliner}
        onPointerLeave={() => setInclinaison({ x: 0, y: 0 })}
        animate={{ rotateX: inclinaison.x, rotateY: inclinaison.y }}
        transition={{ type: "spring", stiffness: 180, damping: 18 }}
        whileTap={{ scale: 0.98 }}
        aria-haspopup="dialog"
        aria-label={`Ouvrir l’affirmation ${numeroAff(a)} : ${a.enonce}. Statut : ${e.nom}.`}
        className={`group relative flex h-full w-full cursor-pointer flex-col overflow-hidden border bg-[linear-gradient(160deg,rgb(17_27_51/0.9),rgb(5_7_13/0.95))] p-6 text-left transition-[border-color,box-shadow] duration-500 [transform-style:preserve-3d] hover:shadow-[0_0_50px_-10px_rgb(95_227_255/0.45)] focus-visible:shadow-[0_0_50px_-10px_rgb(95_227_255/0.45)] ${e.bordure}`}
      >
        {/* Reflet holographique */}
        <span
          className="pointer-events-none absolute -inset-x-1/2 -top-1/2 h-full rotate-12 bg-[linear-gradient(90deg,transparent,rgb(191_244_255/0.07),transparent)] opacity-0 transition-[opacity,translate] duration-700 group-hover:translate-y-1/2 group-hover:opacity-100"
          aria-hidden="true"
        />
        <span className="flex items-start justify-between gap-4">
          <span>
            <span className="block font-mono text-micro tracking-catalogue text-os-3 uppercase">Pièce</span>
            <span className="block font-serif text-[2.4rem]/none text-os">A{numeroAff(a)}</span>
          </span>
          <SceauStatut statut={etat.statut} taille={52} />
        </span>
        <span className={`mt-3 font-mono text-micro tracking-catalogue uppercase ${e.texte}`}>{e.nom}</span>
        <span className="mt-4 block font-serif text-[1.35rem]/[1.25] text-os text-balance">{a.enonce}</span>
        <span className="mt-4 line-clamp-2 border-l border-laiton/50 pl-3 text-[0.88rem]/snug text-os-3 italic">« {a.passage.texte} »</span>
        <span className="mt-auto flex items-end justify-between gap-4 pt-6">
          <span className="grid gap-1.5">
            <span className="font-mono text-[0.6rem] tracking-catalogue text-os-3 uppercase">Documentation · {a.evaluation.score}/{a.evaluation.total}</span>
            <Jauge a={a} />
          </span>
          <span className="font-mono text-micro tracking-catalogue text-cyan-pale uppercase transition-transform duration-500 group-hover:translate-x-1">
            Ouvrir →
          </span>
        </span>
      </m.button>
    </m.li>
  );
}

function Bloc({ titre, children, teinte = "text-os-3" }: { titre: string; children: ReactNode; teinte?: string }) {
  return (
    <section className="border-t border-trait pt-4">
      <h3 className={`font-mono text-micro tracking-catalogue uppercase ${teinte}`}>{titre}</h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Panneau immersif d'une affirmation : contenu exact, origine, statut, sources, limites. */
function Panneau({
  a,
  r,
  dossierDe,
  onFermer,
  onExaminer,
}: {
  a: Affirmation;
  r: AnalyzeResponse;
  dossierDe: DossierDe;
  onFermer: () => void;
  onExaminer: () => void;
}) {
  const fermer = useRef<HTMLButtonElement>(null);
  const etat = etatPiece(a, r);
  const e = ETATS[etat.statut];
  const dossier = dossierDe(a.id);
  const v = voisinage(r.texte, a.passage);
  const infos = fragmentsDe(a, r).filter((f) => f.genre !== "critere");
  const incoherences = r.incoherences.filter((inc) => inc.passages.some((p) => chevauche(p, a.passage)));
  const manquants = a.evaluation.criteres.filter((c) => !c.documente);

  useEffect(() => {
    fermer.current?.focus();
    const touche = (ev: KeyboardEvent) => ev.key === "Escape" && onFermer();
    window.addEventListener("keydown", touche);
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", touche);
      document.body.style.overflow = avant;
    };
  }, [onFermer]);

  return (
    <m.div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-8" role="dialog" aria-modal="true" aria-labelledby={`piece-titre-${a.id}`}>
      <m.button
        type="button"
        aria-label="Fermer la pièce"
        onClick={onFermer}
        className="absolute inset-0 cursor-default bg-onyx/80 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <m.article
        layoutId={`piece-${a.id}`}
        transition={{ duration: 0.6, ease: doux }}
        className={`relative max-h-[92svh] w-full max-w-5xl overflow-y-auto border bg-[radial-gradient(70%_40%_at_20%_0%,rgb(95_227_255/0.1),transparent_70%),linear-gradient(to_bottom,rgb(17_27_51/0.98),rgb(5_7_13/0.98))] shadow-[0_0_120px_-20px_rgb(95_227_255/0.4)] ${e.bordure}`}
      >
        <button
          ref={fermer}
          type="button"
          onClick={onFermer}
          aria-label="Fermer la pièce"
          className="absolute top-4 right-4 z-10 grid size-9 cursor-pointer place-items-center border border-trait bg-onyx/70 text-os-2 transition-colors hover:border-cyan hover:text-os"
        >
          <X size={16} aria-hidden="true" />
        </button>

        <m.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.6, ease: doux }} className="p-6 sm:p-10">
          <header className="flex flex-wrap items-center gap-5 pr-12">
            <SceauStatut statut={etat.statut} taille={72} />
            <div>
              <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Pièce A{numeroAff(a)} · statut de vérification</p>
              <p className={`mt-1 font-serif text-[2rem]/none italic ${e.texte}`}>{e.nom}</p>
              <p className="mt-2 max-w-xl text-[0.9rem]/relaxed text-os-2">{e.sens}</p>
              <p className="mt-1 max-w-xl text-[0.8rem] text-os-3">{etat.origine}</p>
            </div>
          </header>

          <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-x-10">
            <div className="grid content-start gap-8">
              <Bloc titre="Contenu exact de l’affirmation">
                <p id={`piece-titre-${a.id}`} className="font-serif text-[1.7rem]/[1.2] text-balance">
                  <span className="text-laiton">« </span>
                  {a.enonce}
                  <span className="text-laiton"> »</span>
                </p>
              </Bloc>
              <Bloc titre="Passage d’origine dans le texte">
                <p className="font-serif text-[1.1rem]/[1.6] text-os-3">
                  {v.avant}
                  <mark className="bg-laiton/20 px-0.5 text-os shadow-[inset_0_-2px_0_#d6ad5f]">{v.dedans}</mark>
                  {v.apres}
                </p>
                <p className="mt-2 font-mono text-[0.6rem] tracking-catalogue text-os-3 uppercase tabular-nums">
                  Caractères {a.passage.debut} à {a.passage.fin} · retrouvé mot pour mot
                </p>
              </Bloc>
              <Bloc titre="Informations disponibles">
                <p className="text-[0.92rem] text-os-2">
                  Documentation dans le texte : <span className="text-os">{a.evaluation.libelle}</span>
                </p>
                <div className="mt-2">
                  <Jauge a={a} />
                </div>
                {infos.length > 0 ? (
                  <ul className="mt-4 grid gap-2">
                    {infos.map((f) => (
                      <li key={f.id} className="text-[0.88rem]/snug">
                        <span className={`font-mono text-micro tracking-catalogue uppercase ${f.genre === "generalisation" || f.genre === "sensationnalisme" ? "text-vermillon" : "text-cyan-pale"}`}>
                          {f.libelle}
                        </span>{" "}
                        <span className="text-os">{f.valeur}</span>
                        <span className="block text-os-3">{f.note}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-[0.88rem] text-os-3 italic">Aucun repère (chiffre, date, lieu, nom) dans ce passage.</p>
                )}
              </Bloc>
            </div>

            <div className="grid content-start gap-8">
              <Bloc titre="Sources associées" teinte="text-laiton">
                {!dossier ? (
                  <p className="text-[0.92rem]/relaxed text-os-3 italic">
                    Aucun dossier de sources vérifiées n’est rattaché à cette affirmation. Seul le texte soumis a été examiné.
                  </p>
                ) : dossier.etat === "charge" ? (
                  <p className="animate-clignote font-mono text-micro tracking-catalogue text-os-3 uppercase">Ouverture du dossier de sources…</p>
                ) : dossier.etat === "erreur" || !dossier.carte ? (
                  <p className="text-[0.92rem] text-vermillon">Le dossier de sources n’a pas pu être chargé. Le statut ci-dessus reste celui renvoyé par le serveur.</p>
                ) : dossier.carte.sources.length === 0 ? (
                  <p className="text-[0.92rem] text-os-3 italic">Le dossier existe, mais aucune source n’y a encore été versée.</p>
                ) : (
                  <ul className="grid gap-4">
                    {dossier.carte.sources.map((s) => (
                      <li key={s.id} className={`border-l-2 pl-4 ${TYPES[s.type].bordure}`}>
                        <p className={`font-mono text-micro tracking-catalogue uppercase ${TYPES[s.type].texte}`}>
                          {TYPES[s.type].nom} · {s.directe ? "directe" : "indirecte"}
                        </p>
                        <p className="mt-1 font-serif text-[1.1rem]/snug text-os">{s.titre}</p>
                        <p className="text-[0.75rem] text-os-3">{s.editeur}</p>
                        <p className="mt-2 text-[0.85rem]/relaxed text-os-2">
                          <span className="text-laiton-clair">Établit : </span>
                          {s.etablit}
                        </p>
                        <p className="mt-1 text-[0.85rem]/relaxed text-os-2">
                          <span className="text-vermillon">N’établit pas : </span>
                          {s.n_etablit_pas}
                        </p>
                        <a href={s.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 font-mono text-micro tracking-catalogue text-cyan-pale uppercase hover:underline">
                          Document original <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </Bloc>
              <Bloc titre="Limites" teinte="text-vermillon">
                <ul className="grid gap-2 text-[0.9rem]/relaxed text-os-2">
                  {manquants.map((c) => (
                    <li key={c.cle}>
                      <span className="text-os">{c.libelle}</span> — {c.non_verifie ? "signalée par le modèle, mais introuvable dans le texte." : "absente du texte."}
                    </li>
                  ))}
                  {incoherences.map((inc, i) => (
                    <li key={i}>
                      <span className="text-vermillon">Incohérence interne</span> — {inc.description}
                    </li>
                  ))}
                  {dossier?.carte?.synthese.limites.map((l, i) => <li key={`l${i}`}>{l}</li>)}
                  <li className="text-os-3">Le statut mesure la documentation disponible ; il ne tranche pas la vérité de l’affirmation.</li>
                </ul>
              </Bloc>
            </div>
          </div>

          <footer className="mt-10 flex flex-wrap gap-3 border-t border-trait pt-6">
            <button
              type="button"
              onClick={onExaminer}
              className="inline-flex cursor-pointer items-center gap-2.5 border border-cyan/60 px-5 py-3 font-mono text-[0.7rem] tracking-etiquette text-cyan-pale uppercase transition-colors hover:bg-cyan/10"
            >
              <Microscope size={14} aria-hidden="true" /> Mesurer le niveau de preuve
            </button>
            {etat.lien && (
              <Link
                to={`/preuves/${encodeURIComponent(etat.lien.affirmation_reference_id)}`}
                viewTransition
                className="inline-flex items-center gap-2.5 border border-os px-5 py-3 font-mono text-[0.7rem] tracking-etiquette uppercase transition-colors hover:bg-os hover:text-onyx"
              >
                <Waypoints size={14} aria-hidden="true" /> Ouvrir la carte des preuves
              </Link>
            )}
          </footer>
        </m.div>
      </m.article>
    </m.div>
  );
}

interface Props {
  r: AnalyzeResponse;
  dossierDe: DossierDe;
  onChoisir: (id: number) => void;
}

/** Les affirmations exposées comme des pièces à conviction, chacune avec son statut honnête. */
export default function Pieces({ r, dossierDe, onChoisir }: Props) {
  const [ouverte, setOuverte] = useState<number | null>(null);
  const a = r.affirmations.find((x) => x.id === ouverte) ?? null;
  const fermer = useCallback(() => setOuverte(null), []);
  const compte = (s: StatutPreuve) => r.affirmations.filter((x) => etatPiece(x, r).statut === s).length;

  const examiner = (id: number) => {
    onChoisir(id);
    setOuverte(null);
    window.setTimeout(() => document.getElementById("dossier-evaluation")?.scrollIntoView({ behavior: "smooth" }), 350);
  };

  return (
    <Chapitre
      id="dossier-pieces"
      numero="02"
      code="Pièces à conviction"
      titre={
        <>
          Les affirmations, <em className="text-laiton-clair">une à une</em>
        </>
      }
      chapo="Chaque affirmation est une pièce à examiner. Son statut de vérification vient uniquement du dossier de sources du musée : sans dossier, elle reste « non vérifiée » — ce qui ne veut pas dire fausse."
    >
      {r.affirmations.length === 0 ? (
        <p className="font-serif text-avis text-os-2">Aucune pièce : le texte ne contient pas d’affirmation factuelle retrouvée mot pour mot.</p>
      ) : (
        <>
          {/* Légende des statuts, avec le compte réel */}
          <ul className="mb-10 flex flex-wrap gap-x-6 gap-y-3" aria-label="Statuts de vérification">
            {ORDRE_ETATS.map((s) => {
              const n = compte(s);
              return (
                <li key={s} className={`flex items-center gap-2 ${n ? "" : "opacity-40"}`} title={ETATS[s].sens}>
                  <SceauStatut statut={s} taille={22} anime={false} />
                  <span className={`font-mono text-micro tracking-catalogue uppercase ${n ? ETATS[s].texte : "text-os-3"}`}>
                    {ETATS[s].nom} · {n}
                  </span>
                </li>
              );
            })}
          </ul>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {r.affirmations.map((x, i) => (
              <Objet key={x.id} a={x} r={r} rang={i} onOuvrir={() => setOuverte(x.id)} />
            ))}
          </ul>
        </>
      )}
      {/* Rendu dans <body> : aucun ancêtre transformé ne peut décaler le panneau plein écran. */}
      {createPortal(
        <AnimatePresence>
          {a && <Panneau key={a.id} a={a} r={r} dossierDe={dossierDe} onFermer={fermer} onExaminer={() => examiner(a.id)} />}
        </AnimatePresence>,
        document.body,
      )}
    </Chapitre>
  );
}
