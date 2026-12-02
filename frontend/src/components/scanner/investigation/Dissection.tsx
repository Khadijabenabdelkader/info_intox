import { useEffect, useRef, useState, type RefObject } from "react";
import type { Affirmation, AnalyzeResponse } from "../../../types";
import TexteAnnote from "../TexteAnnote";
import Chapitre, { SelecteurPieces } from "./Chapitre";
import { fragmentsDe, numeroAff, type Fragment, type GenreFragment } from "./derive";

const COULEUR: Record<GenreFragment, string> = {
  nombre: "text-laiton-clair",
  date: "text-laiton-clair",
  lieu: "text-laiton-clair",
  nom: "text-laiton-clair",
  generalisation: "text-vermillon",
  sensationnalisme: "text-vermillon",
  critere: "text-os",
};

interface Trait {
  id: string;
  d: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Le passage de l'affirmation découpé en segments, chaque fragment ancré pour les lignes. */
function Specimen({
  a,
  fragments,
  survol,
  onSurvol,
  ancres,
}: {
  a: Affirmation;
  fragments: Fragment[];
  survol: string | null;
  onSurvol: (id: string | null) => void;
  ancres: RefObject<Map<string, HTMLElement>>;
}) {
  const { debut: D, fin: F, texte } = a.passage;
  const bornes = new Set([D, F]);
  for (const f of fragments) {
    bornes.add(Math.max(D, f.passage.debut));
    bornes.add(Math.min(F, f.passage.fin));
  }
  const points = [...bornes].sort((x, y) => x - y);

  return (
    <p className="font-serif text-[clamp(1.7rem,3vw,2.7rem)]/[1.45] tracking-[-0.01em] text-os">
      {points.slice(0, -1).map((s, i) => {
        const e = points[i + 1];
        const morceau = texte.slice(s - D, e - D);
        const couvrants = fragments.filter((f) => f.passage.debut <= s && f.passage.fin >= e);
        const commencent = fragments.filter((f) => Math.max(D, f.passage.debut) === s);
        const formulation = couvrants.some((f) => f.genre === "generalisation" || f.genre === "sensationnalisme");
        const entite = couvrants.some((f) => ["nombre", "date", "lieu", "nom"].includes(f.genre));
        const critere = couvrants.find((f) => f.genre === "critere");
        const eclaire = couvrants.some((f) => f.id === survol);
        return (
          <span
            key={s}
            ref={(el) => {
              for (const f of commencent) {
                if (el) ancres.current.set(f.id, el);
                else ancres.current.delete(f.id);
              }
            }}
            onMouseEnter={couvrants.length ? () => onSurvol(couvrants[0].id) : undefined}
            onMouseLeave={couvrants.length ? () => onSurvol(null) : undefined}
            className={[
              "box-decoration-clone transition-colors duration-300",
              critere ? (critere.documente ? "bg-laiton/20" : "bg-vermillon/10") : "",
              formulation
                ? "underline decoration-vermillon decoration-wavy decoration-1 underline-offset-[7px]"
                : entite
                  ? "underline decoration-laiton-clair decoration-2 underline-offset-[7px]"
                  : "",
              eclaire ? "bg-laiton/35 text-os" : couvrants.length ? "" : "text-os-2",
            ].join(" ")}
          >
            {morceau}
          </span>
        );
      })}
    </p>
  );
}

interface Props {
  r: AnalyzeResponse;
  a: Affirmation | null;
  onChoisir: (id: number) => void;
}

export default function Dissection({ r, a, onChoisir }: Props) {
  const fragments = a ? fragmentsDe(a, r) : [];
  const absents = a ? a.evaluation.criteres.filter((c) => !c.documente && !c.passage) : [];
  const [survol, setSurvol] = useState<string | null>(null);
  const [traits, setTraits] = useState<Trait[]>([]);
  const zone = useRef<HTMLDivElement>(null);
  const ancres = useRef(new Map<string, HTMLElement>());
  const notes = useRef(new Map<string, HTMLElement>());
  const cle = fragments.map((f) => f.id).join("|");
  const idAff = a?.id;

  // Lignes de connexion : mesurées dans le DOM, recalculées au redimensionnement.
  useEffect(() => {
    const z = zone.current;
    if (!z) return;
    let raf = 0;
    const mesurer = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!window.matchMedia("(min-width: 60rem)").matches) return setTraits([]);
        const box = z.getBoundingClientRect();
        const res: Trait[] = [];
        for (const id of cle.split("|").filter(Boolean)) {
          const an = ancres.current.get(id);
          const no = notes.current.get(id);
          if (!an || !no) continue;
          const rects = an.getClientRects();
          const ra = rects[rects.length - 1] ?? an.getBoundingClientRect();
          const rn = no.getBoundingClientRect();
          const x1 = ra.right - box.left;
          const y1 = ra.bottom - box.top - 4;
          const x2 = rn.left - box.left - 10;
          const y2 = rn.top - box.top + 13;
          const m = (x1 + x2) / 2;
          res.push({ id, x1, y1, x2, y2, d: `M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}` });
        }
        setTraits(res);
      });
    };
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(z);
    document.fonts?.ready.then(mesurer);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [cle, idAff]);

  return (
    <Chapitre
      id="dossier-dissection"
      numero="02"
      repliable
      code="Analyse de l’affirmation"
      titre={
        <>
          Dissection de <em className="text-laiton-clair">l’affirmation</em>
        </>
      }
      chapo="Le passage exact est placé sous verre. Chaque élément analysé y est repéré, puis relié à ce qu’il apporte — ou à ce qu’il promet sans le montrer."
    >
      {!a ? (
        <p className="font-serif text-avis text-os-2">
          Aucun passage à disséquer : le laboratoire n’a retrouvé aucune affirmation factuelle dans le texte.
        </p>
      ) : (
        <>
          <SelecteurPieces ids={r.affirmations.map((x) => x.id)} choisie={a.id} onChoisir={onChoisir} />

          <div ref={zone} className="relative grid gap-12 lg:grid-cols-12 lg:gap-x-6">
            {/* Lignes de connexion (grand écran) */}
            <svg className="pointer-events-none absolute inset-0 hidden size-full overflow-visible lg:block" aria-hidden="true">
              {traits.map((t) => (
                <g key={`${a.id}-${t.id}`} className={survol === t.id ? "text-laiton-clair" : "text-laiton/35"}>
                  <path
                    d={t.d}
                    pathLength={1}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={survol === t.id ? 1.5 : 1}
                    className="animate-tracer transition-colors duration-300 [stroke-dasharray:1] [stroke-dashoffset:1]"
                  />
                  <circle cx={t.x1} cy={t.y1} r={2.5} fill="currentColor" />
                  <circle cx={t.x2} cy={t.y2} r={3} fill="none" stroke="currentColor" />
                </g>
              ))}
            </svg>

            {/* Le spécimen sous verre */}
            <div className="relative lg:col-span-7">
              <div className="relative border border-trait bg-[radial-gradient(80%_70%_at_30%_20%,rgb(214_173_95/0.08),transparent_70%),linear-gradient(to_bottom,rgb(17_27_51/0.55),rgb(5_7_13/0.3))] p-7 sm:p-10">
                <span className="absolute top-3 left-3 size-4 border-t border-l border-laiton" aria-hidden="true" />
                <span className="absolute right-3 bottom-3 size-4 border-r border-b border-laiton" aria-hidden="true" />
                <p className="mb-6 flex justify-between font-mono text-micro tracking-catalogue text-os-3 uppercase">
                  <span>Spécimen A{numeroAff(a)}</span>
                  <span className="tabular-nums">
                    car. {a.passage.debut}–{a.passage.fin}
                  </span>
                </p>
                <Specimen a={a} fragments={fragments} survol={survol} onSurvol={setSurvol} ancres={ancres} />
                <p className="mt-8 border-t border-trait pt-4 text-[0.92rem] text-os-2">
                  <span className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Énoncé isolé · </span>
                  {a.enonce}
                </p>
              </div>
            </div>

            {/* Les annotations, reliées aux fragments */}
            <ol className="grid content-start gap-6 lg:col-span-4 lg:col-start-9" aria-label="Éléments analysés">
              {fragments.length === 0 && (
                <li className="text-[0.95rem] text-os-3 italic">
                  Aucun repère, aucune formulation ni preuve n’a été localisé dans ce passage.
                </li>
              )}
              {fragments.map((f) => (
                <li
                  key={f.id}
                  ref={(el) => {
                    if (el) notes.current.set(f.id, el);
                    else notes.current.delete(f.id);
                  }}
                  tabIndex={0}
                  onMouseEnter={() => setSurvol(f.id)}
                  onMouseLeave={() => setSurvol(null)}
                  onFocus={() => setSurvol(f.id)}
                  onBlur={() => setSurvol(null)}
                  className={`border-l pl-4 transition-colors duration-300 outline-none ${
                    survol === f.id ? "border-laiton-clair" : "border-trait"
                  }`}
                >
                  <p className={`font-mono text-micro tracking-catalogue uppercase ${COULEUR[f.genre]}`}>
                    {f.libelle}
                    {f.genre === "critere" && (
                      <span className={f.documente ? "text-laiton-clair" : "text-vermillon"}>
                        {f.documente ? " · prouvée" : " · non retenue"}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 font-serif text-[1.2rem]/snug">« {f.valeur} »</p>
                  <p className="mt-1 text-[0.88rem]/relaxed text-os-2">{f.note}</p>
                </li>
              ))}
              {absents.length > 0 && (
                <li className="border-t border-dashed border-vermillon/40 pt-4">
                  <p className="font-mono text-micro tracking-catalogue text-vermillon uppercase">
                    Absent du passage
                  </p>
                  <ul className="mt-2 grid gap-1">
                    {absents.map((c) => (
                      <li key={c.cle} className="flex items-baseline gap-2 font-serif text-[1.15rem] text-os-2">
                        <span className="font-mono text-xs text-vermillon" aria-hidden="true">
                          ∅
                        </span>
                        {c.libelle}
                      </li>
                    ))}
                  </ul>
                </li>
              )}
            </ol>
          </div>

          {/* Le document entier, pour situer le spécimen */}
          <details className="group mt-14 border-t border-trait pt-5">
            <summary className="cursor-pointer list-none font-mono text-etiquette tracking-etiquette text-os-3 uppercase transition-colors hover:text-os">
              <span className="mr-2 inline-block transition-transform duration-300 group-open:rotate-90">›</span>
              Le document examiné en entier
            </summary>
            <div className="mt-5 max-w-4xl">
              <TexteAnnote
                texte={r.texte}
                affirmations={r.affirmations}
                formulations={r.formulations}
                actif={a.id}
                onSurvol={() => {}}
                onChoisir={onChoisir}
              />
            </div>
          </details>
        </>
      )}
    </Chapitre>
  );
}
