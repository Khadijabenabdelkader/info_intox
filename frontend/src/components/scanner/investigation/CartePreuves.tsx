import { useState } from "react";
import type { Affirmation, AnalyzeResponse } from "../../../types";
import GrapheRelations from "../../evidence/GrapheRelations";
import Chapitre, { SelecteurPieces } from "./Chapitre";
import DossierMusee from "./DossierMusee";
import type { DossierDe } from "./dossiers";
import { incoherencesDuTexte, indicesDe, numeroAff, position, RELATIONS, sansDoublons, type Indice, type Relation } from "./derive";

// Géométrie de la constellation (unités du viewBox).
const W = 1000;
const H = 560;
const CX = W / 2;
const CY = H / 2;
const SECTEURS: Record<Relation, { de: number; a: number; coin: string }> = {
  soutien: { de: 198, a: 252, coin: "top-0 left-0" },
  contexte: { de: 288, a: 342, coin: "top-0 right-0 text-right" },
  contradiction: { de: 18, a: 72, coin: "bottom-0 right-0 text-right" },
  insuffisant: { de: 108, a: 162, coin: "bottom-0 left-0" },
};
const ORDRE: Relation[] = ["soutien", "contexte", "contradiction", "insuffisant"];

const STYLE: Record<Relation, { trait: string; tirets?: string; point: string; texte: string }> = {
  soutien: { trait: "text-laiton-clair", point: "bg-laiton-clair border-laiton-clair", texte: "text-laiton-clair" },
  contexte: { trait: "text-os-3", point: "bg-onyx border-os-2", texte: "text-os-2" },
  contradiction: { trait: "text-vermillon", point: "bg-vermillon border-vermillon", texte: "text-vermillon" },
  insuffisant: { trait: "text-vermillon/60", tirets: "2 7", point: "bg-onyx border-vermillon border-dashed", texte: "text-vermillon" },
};

/**
 * Chaque relation occupe un quadrant ; ses nœuds y forment une colonne en éventail :
 * espacement vertical régulier (aucun chevauchement), et une portée horizontale
 * bornée pour que les étiquettes restent dans la carte.
 */
function placer(indices: Indice[]) {
  return ORDRE.flatMap((rel) => {
    const groupe = indices.filter((i) => i.relation === rel);
    const { de } = SECTEURS[rel];
    const droite = Math.cos((de * Math.PI) / 180) > 0 || rel === "contexte";
    const haut = rel === "soutien" || rel === "contexte";
    const k = groupe.length;
    return groupe.map((ind, i) => {
      const t = k === 1 ? 0.5 : i / (k - 1); // 0 = près de l'axe, 1 = loin
      const ecart = 70 + t * (CY - 135); // distance verticale au centre
      const y = haut ? CY - ecart : CY + ecart;
      const x = CX + (droite ? 1 : -1) * (210 + t * 70);
      return { ind, x, y };
    });
  });
}

function Fiche({ ind }: { ind: Indice | undefined }) {
  if (!ind)
    return <p className="text-[0.95rem] text-os-3 italic">Sélectionnez un élément de la constellation.</p>;
  return (
    <div key={ind.id} className="animate-apparaitre-vite">
      <p className={`font-mono text-micro tracking-catalogue uppercase ${STYLE[ind.relation].texte}`}>
        {RELATIONS[ind.relation].nom}
      </p>
      <p className="mt-2 font-serif text-[1.6rem]/[1.15]">{ind.titre}</p>
      {ind.extrait && (
        <p className="mt-4 border-l border-laiton/60 pl-4 font-serif text-[1.15rem]/snug text-os">« {ind.extrait} »</p>
      )}
      <p className="mt-4 text-[0.95rem]/relaxed text-os-2">{ind.detail}</p>
      <p className="mt-5 font-mono text-micro tracking-catalogue text-os-3 uppercase">{RELATIONS[ind.relation].definition}</p>
    </div>
  );
}

interface Props {
  r: AnalyzeResponse;
  a: Affirmation | null;
  dossierDe: DossierDe;
  onChoisir: (id: number) => void;
}

export default function CartePreuves({ r, a, dossierDe, onChoisir }: Props) {
  const dossier = a ? dossierDe(a.id) : null;
  const [sourceChoisie, setSourceChoisie] = useState<string | null>(null);
  const indices = a ? indicesDe(a, r) : [];
  const [choix, setChoix] = useState<string | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const actif = indices.find((i) => i.id === (survol ?? choix)) ?? indices.find((i) => i.relation === "soutien") ?? indices[0];
  const noeuds = placer(indices);
  const duTexte = incoherencesDuTexte(r);

  return (
    <Chapitre
      id="dossier-preuves"
      numero="04"
      repliable
      code="Enquête visuelle"
      titre={
        <>
          Les preuves <em className="text-laiton-clair">du texte</em>
        </>
      }
      chapo="Tout ce que le texte apporte — ou refuse — à l’affirmation, classé par relation. Les preuves proviennent uniquement du texte soumis : aucune source extérieure n’a été consultée."
    >
      {!a ? (
        <p className="font-serif text-avis text-os-2">Sans affirmation isolée, il n’y a pas de preuve à cartographier.</p>
      ) : (
        <>
          <SelecteurPieces ids={r.affirmations.map((x) => x.id)} choisie={a.id} onChoisir={onChoisir} />
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-x-6">
            {/* Constellation (grand écran) */}
            <div className="relative hidden aspect-1000/560 lg:col-span-8 lg:block">
              <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
                <ellipse cx={CX} cy={CY} rx={360} ry={205} fill="none" stroke="currentColor" className="text-trait" strokeDasharray="1 6" />
                <ellipse cx={CX} cy={CY} rx={260} ry={148} fill="none" stroke="currentColor" className="text-trait/60" strokeDasharray="1 6" />
                <line x1={CX - 420} y1={CY} x2={CX + 420} y2={CY} stroke="currentColor" className="text-trait/60" />
                <line x1={CX} y1={CY - 240} x2={CX} y2={CY + 240} stroke="currentColor" className="text-trait/60" />
                {noeuds.map(({ ind, x, y }, i) => (
                  <path
                    key={`${a.id}-${ind.id}`}
                    d={`M${CX},${CY} Q${(CX + x) / 2},${y} ${x},${y}`}
                    pathLength={1}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={actif?.id === ind.id ? 1.6 : 1}
                    strokeDasharray={STYLE[ind.relation].tirets}
                    className={`${STYLE[ind.relation].trait} transition-[stroke-width] duration-300 ${
                      STYLE[ind.relation].tirets ? "" : "animate-tracer [stroke-dasharray:1] [stroke-dashoffset:1]"
                    }`}
                    style={{ animationDelay: `${i * 90}ms` }}
                  />
                ))}
              </svg>

              {/* Noyau : l'affirmation */}
              <div className="absolute top-1/2 left-1/2 grid size-36 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-os bg-onyx text-center shadow-[0_0_60px_rgb(214_173_95/0.15)]">
                <div>
                  <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Affirmation</p>
                  <p className="font-serif text-[2.6rem]/none">A{numeroAff(a)}</p>
                  <p className="mt-1 font-mono text-micro text-laiton-clair">{a.evaluation.libelle.split(" ")[0]}</p>
                </div>
              </div>

              {/* Étiquettes des secteurs */}
              {ORDRE.map((rel) => {
                const n = indices.filter((i) => i.relation === rel).length;
                return (
                  <p key={rel} className={`absolute ${SECTEURS[rel].coin} max-w-48 font-mono text-micro tracking-catalogue uppercase`}>
                    <span className={n ? STYLE[rel].texte : "text-os-3"}>{RELATIONS[rel].nom}</span>
                    <span className="text-os-3"> · {n || "aucun"}</span>
                  </p>
                );
              })}

              {/* Nœuds */}
              {noeuds.map(({ ind, x, y }) => {
                const gauche = x < CX;
                return (
                  <button
                    key={ind.id}
                    type="button"
                    onClick={() => setChoix(ind.id)}
                    onMouseEnter={() => setSurvol(ind.id)}
                    onMouseLeave={() => setSurvol(null)}
                    onFocus={() => setSurvol(ind.id)}
                    onBlur={() => setSurvol(null)}
                    aria-pressed={actif?.id === ind.id}
                    className="group absolute flex cursor-pointer items-center gap-2.5"
                    style={{
                      left: `${(x / W) * 100}%`,
                      top: `${(y / H) * 100}%`,
                      transform: `translate(${gauche ? "calc(-100% + 7px)" : "-7px"}, -50%)`,
                      flexDirection: gauche ? "row-reverse" : "row",
                    }}
                  >
                    <span
                      className={`size-3.5 shrink-0 rounded-full border transition-transform duration-300 group-hover:scale-150 ${STYLE[ind.relation].point} ${
                        actif?.id === ind.id ? "scale-150 ring-4 ring-laiton/20" : ""
                      }`}
                    />
                    <span
                      className={`max-w-40 truncate font-serif text-[1.05rem] transition-colors duration-300 ${
                        actif?.id === ind.id ? "text-os" : "text-os-2 group-hover:text-os"
                      } ${gauche ? "text-right" : ""}`}
                    >
                      {ind.titre}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Liste (mobile et tablette) */}
            <div className="grid gap-8 lg:hidden">
              {ORDRE.map((rel) => {
                const groupe = indices.filter((i) => i.relation === rel);
                return (
                  <div key={rel} className="border-t border-trait pt-3">
                    <p className={`font-mono text-micro tracking-catalogue uppercase ${groupe.length ? STYLE[rel].texte : "text-os-3"}`}>
                      {RELATIONS[rel].nom} · {groupe.length || "aucun"}
                    </p>
                    <ul className="mt-2 grid gap-1">
                      {groupe.map((ind) => (
                        <li key={ind.id}>
                          <button
                            type="button"
                            onClick={() => setChoix(ind.id)}
                            aria-pressed={actif?.id === ind.id}
                            className={`cursor-pointer text-left font-serif text-[1.15rem] ${actif?.id === ind.id ? "text-os" : "text-os-2"}`}
                          >
                            {ind.titre}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>

            {/* Fiche de l'élément sélectionné */}
            <aside className="lg:col-span-4 lg:self-center lg:border-l lg:border-trait lg:pl-8" aria-live="polite">
              <p className="mb-5 font-mono text-micro tracking-catalogue text-os-3 uppercase">Pièce à conviction</p>
              <Fiche ind={actif} />
            </aside>
          </div>

          <DossierMusee lien={r.preuves?.find((p) => p.affirmation_id === a.id)} />

          {/* Les sources réelles du dossier, reliées à l'affirmation */}
          {dossier?.etat === "charge" && (
            <p className="mt-8 animate-clignote font-mono text-micro tracking-catalogue text-os-3 uppercase">Ouverture du dossier de sources…</p>
          )}
          {dossier?.etat === "erreur" && (
            <p className="mt-8 text-[0.95rem] text-vermillon">Le dossier de sources n’a pas pu être chargé : le graphe des sources est indisponible.</p>
          )}
          {dossier?.carte && dossier.carte.sources.length > 0 && (
            <div className="mt-12">
              <p className="mb-2 font-mono text-micro tracking-catalogue text-laiton uppercase">
                Graphe des sources · cliquez l’affirmation pour voir ses sources, une source pour son détail
              </p>
              <GrapheRelations
                key={`${a.id}-${dossier.carte.affirmation.id}`}
                carte={dossier.carte}
                choisie={sourceChoisie}
                onChoisir={setSourceChoisie}
                lienDetail={`/preuves/${encodeURIComponent(dossier.lien.affirmation_reference_id)}`}
              />
            </div>
          )}

          {duTexte.length > 0 && (
            <div className="mt-12 border-t border-dashed border-vermillon/40 pt-5">
              <p className="font-mono text-micro tracking-catalogue text-vermillon uppercase">
                Incohérences relevées ailleurs dans le texte
              </p>
              <ul className="mt-3 grid gap-3">
                {duTexte.map((inc, i) => (
                  <li key={i} className="text-[0.95rem] text-os-2">
                    {inc.description}
                    {sansDoublons(inc.passages.map((p) => ({ passage: p }))).map(({ passage: p }) => (
                      <span key={position(p)} className="ml-2 font-serif text-os italic">
                        « {p.texte} »
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Chapitre>
  );
}
