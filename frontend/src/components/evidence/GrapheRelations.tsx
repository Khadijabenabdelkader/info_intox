import { AnimatePresence, m } from "framer-motion";
import { ExternalLink, Locate, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as PE } from "react";
import type { EvidenceMap, Source, TypeSource } from "../../types";
import { TYPES } from "./visuel";

/**
 * Graphe des relations entre l'affirmation et ses sources réelles.
 * - Soutien et contradiction : liens directs, parcourus par une lumière.
 * - Contexte et preuve insuffisante : liens en pointillés qui s'arrêtent AVANT
 *   l'affirmation — ils ne sont jamais présentés comme une preuve directe.
 * - Si aucune mesure directe n'existe, un nœud « absent » le montre.
 */

const L = 1000;
const H = 600;
const R_AFFIRMATION = 64;
const LARGEUR_NOEUD = 230;
const HAUTEUR_NOEUD = 66;

type Relation = TypeSource | "absente";
type Noeud =
  | { id: "affirmation"; genre: "affirmation"; x: number; y: number }
  | { id: string; genre: "source"; source: Source; x: number; y: number }
  | { id: "manquante"; genre: "manquante"; x: number; y: number };

const RELATIONS: Record<Relation, { nom: string; trait: string; tirets?: string; directe: boolean; texte: string }> = {
  support: { nom: "Soutien", trait: "#f1d08c", directe: true, texte: "text-laiton-clair" },
  contradiction: { nom: "Contradiction", trait: "#ff5c3d", directe: true, texte: "text-vermillon" },
  context: { nom: "Contexte", trait: "rgb(231 237 246 / 0.45)", tirets: "2 7", directe: false, texte: "text-os-2" },
  insufficient: { nom: "Preuve insuffisante", trait: "rgb(255 92 61 / 0.6)", tirets: "6 6", directe: false, texte: "text-vermillon" },
  absente: { nom: "Mesure directe absente", trait: "rgb(95 227 255 / 0.45)", tirets: "3 9", directe: false, texte: "text-cyan-pale" },
};
const ORDRE_LEGENDE: Relation[] = ["support", "contradiction", "context", "insufficient", "absente"];

/** Position initiale : chaque type de relation occupe sa région autour de l'affirmation. */
function disposer(carte: EvidenceMap): Noeud[] {
  const region: Record<TypeSource, { x: number; y0: number }> = {
    support: { x: 830, y0: 150 },
    contradiction: { x: 830, y0: 430 },
    context: { x: 165, y0: 150 },
    insufficient: { x: 165, y0: 450 },
  };
  const parType = (t: TypeSource) => carte.sources.filter((s) => s.type === t);
  const noeuds: Noeud[] = [{ id: "affirmation", genre: "affirmation", x: L / 2, y: H / 2 }];
  (Object.keys(region) as TypeSource[]).forEach((t) =>
    parType(t).forEach((s, i) => noeuds.push({ id: s.id, genre: "source", source: s, x: region[t].x, y: region[t].y0 + i * 95 })),
  );
  if (!carte.sources.some((s) => s.directe)) noeuds.push({ id: "manquante", genre: "manquante", x: 830, y: 300 });
  return noeuds;
}

const relationDe = (n: Noeud): Relation | null => (n.genre === "source" ? n.source.type : n.genre === "manquante" ? "absente" : null);

const couper = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

interface Props {
  carte: EvidenceMap;
  choisie: string | null;
  onChoisir: (id: string) => void;
  /** Lien vers le dossier complet d'une source (ancre de la page, ou page de la carte). */
  lienDetail?: string;
}

export default function GrapheRelations({ carte, choisie, onChoisir, lienDetail = "#evidence-source" }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [noeuds, setNoeuds] = useState(() => disposer(carte));
  const [vue, setVue] = useState({ x: 0, y: 0, k: 1 });
  const [masquees, setMasquees] = useState<Set<Relation>>(new Set());
  const [eclairee, setEclairee] = useState<Relation | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [selection, setSelection] = useState<string>(choisie ?? "affirmation");
  const geste = useRef<{ mode: "noeud" | "carte"; id?: string; px: number; py: number; ox: number; oy: number } | null>(null);

  const affirmation = noeuds[0];
  const echelle = () => L / (svg.current?.getBoundingClientRect().width || L);
  const relationsPresentes = useMemo(() => new Set(noeuds.map(relationDe).filter(Boolean) as Relation[]), [noeuds]);

  // --- Gestes : déplacer un nœud, ou la carte entière
  const commencer = (e: PE, mode: "noeud" | "carte", n?: Noeud) => {
    if (e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    geste.current = { mode, id: n?.id, px: e.clientX, py: e.clientY, ox: n ? n.x : vue.x, oy: n ? n.y : vue.y };
  };
  const bouger = (e: PE) => {
    const g = geste.current;
    if (!g) return;
    const f = echelle();
    const dx = (e.clientX - g.px) * f;
    const dy = (e.clientY - g.py) * f;
    if (g.mode === "carte") setVue((v) => ({ ...v, x: g.ox + dx, y: g.oy + dy }));
    else
      setNoeuds((ns) =>
        ns.map((n) => (n.id === g.id ? { ...n, x: Math.min(L - 40, Math.max(40, g.ox + dx / vue.k)), y: Math.min(H - 30, Math.max(30, g.oy + dy / vue.k)) } : n)),
      );
  };
  const finir = () => (geste.current = null);

  const zoomer = (facteur: number) =>
    setVue((v) => {
      const k = Math.min(2.2, Math.max(0.6, v.k * facteur));
      // Zoom autour du centre de la carte
      return { k, x: L / 2 - ((L / 2 - v.x) * k) / v.k, y: H / 2 - ((H / 2 - v.y) * k) / v.k };
    });
  // Zoom à la molette seulement avec Ctrl : la page garde son défilement. Écouteur non passif,
  // sans quoi preventDefault() serait ignoré et le navigateur zoomerait toute la page.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const molette = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomer(e.deltaY < 0 ? 1.12 : 1 / 1.12);
    };
    el.addEventListener("wheel", molette, { passive: false });
    return () => el.removeEventListener("wheel", molette);
  });

  const recentrer = () => {
    setVue({ x: 0, y: 0, k: 1 });
    setNoeuds(disposer(carte));
  };

  const choisir = (n: Noeud) => {
    setSelection(n.id);
    if (n.genre === "source") onChoisir(n.id);
  };
  const clavier = (e: KeyboardEvent, n: Noeud) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choisir(n);
    }
  };
  const basculer = (r: Relation) =>
    setMasquees((s) => {
      const n = new Set(s);
      if (n.has(r)) n.delete(r);
      else n.add(r);
      return n;
    });

  // --- Géométrie des liens
  const lien = (n: Noeud, r: Relation) => {
    const dx = affirmation.x - n.x;
    const dy = affirmation.y - n.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const depart = { x: n.x + ux * (LARGEUR_NOEUD / 2 - 6) * Math.min(1, Math.abs(ux) * 1.2), y: n.y + uy * (HAUTEUR_NOEUD / 2) };
    // Les liens indirects s'arrêtent avant l'affirmation : ils ne l'atteignent pas.
    const marge = RELATIONS[r].directe ? R_AFFIRMATION + 4 : R_AFFIRMATION + 46;
    const fin = { x: affirmation.x - ux * marge, y: affirmation.y - uy * marge };
    const c = { x: (depart.x + fin.x) / 2 - uy * 28, y: (depart.y + fin.y) / 2 + ux * 28 };
    return { d: `M${depart.x},${depart.y} Q${c.x},${c.y} ${fin.x},${fin.y}`, fin, ux, uy };
  };

  const noeudChoisi = noeuds.find((n) => n.id === selection) ?? affirmation;
  // Survol d'un nœud : ses connexions s'éclairent, le reste s'efface.
  const foyer = survol;
  const efface = (n: Noeud, r: Relation) =>
    (eclairee !== null && eclairee !== r) || (foyer !== null && foyer !== "affirmation" && foyer !== n.id);
  const choisirSource = (id: string) => {
    setSelection(id);
    onChoisir(id);
  };
  const survole = noeuds.find((n) => n.id === survol);
  /** Position à l'écran en pourcentage du cadre : le SVG garde le rapport L×H, aucune mesure n'est nécessaire. */
  const versEcran = (n: Noeud) => ({
    x: `${((n.x * vue.k + vue.x) / L) * 100}%`,
    y: `calc(${((n.y * vue.k + vue.y) / H) * 100}% + 42px)`,
  });

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:gap-x-6">
      <div className="lg:col-span-8">
        {/* Légende interactive */}
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Légende : afficher ou masquer une relation">
          {ORDRE_LEGENDE.filter((r) => relationsPresentes.has(r) || r === "support" || r === "contradiction").map((r) => {
            const present = relationsPresentes.has(r);
            const visible = !masquees.has(r);
            return (
              <button
                key={r}
                type="button"
                disabled={!present}
                onClick={() => basculer(r)}
                onMouseEnter={() => setEclairee(r)}
                onMouseLeave={() => setEclairee(null)}
                onFocus={() => setEclairee(r)}
                onBlur={() => setEclairee(null)}
                aria-pressed={present && visible}
                className={`inline-flex cursor-pointer items-center gap-2 border px-3 py-1.5 font-mono text-micro tracking-catalogue uppercase transition-[opacity,border-color] duration-300 disabled:cursor-default disabled:opacity-35 ${
                  visible ? "border-trait" : "border-dashed border-trait opacity-50"
                } ${RELATIONS[r].texte}`}
              >
                <svg width="26" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="26" y2="3" stroke={RELATIONS[r].trait} strokeWidth="2" strokeDasharray={RELATIONS[r].tirets} />
                </svg>
                {RELATIONS[r].nom}
                {!present && <span className="text-os-3 normal-case">(aucune)</span>}
              </button>
            );
          })}
        </div>

        <div className="relative overflow-hidden border border-trait bg-[radial-gradient(60%_60%_at_50%_50%,rgb(95_227_255/0.06),transparent_70%),linear-gradient(rgb(95_227_255/0.04)_1px,transparent_1px),linear-gradient(90deg,rgb(95_227_255/0.04)_1px,transparent_1px)] bg-size-[auto,40px_40px,40px_40px]">
          <svg
            ref={svg}
            viewBox={`0 0 ${L} ${H}`}
            className="block h-auto w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
            role="img"
            aria-label="Graphe des relations entre l’affirmation et ses sources"
            onPointerDown={(e) => commencer(e, "carte")}
            onPointerMove={bouger}
            onPointerUp={finir}
            onPointerCancel={finir}
          >
            <g transform={`translate(${vue.x} ${vue.y}) scale(${vue.k})`}>
              {/* Liens */}
              {noeuds.slice(1).map((n) => {
                const r = relationDe(n)!;
                if (masquees.has(r)) return null;
                const { d, fin, ux, uy } = lien(n, r);
                const actif = eclairee === r || selection === n.id || foyer === n.id || foyer === "affirmation";
                const st = RELATIONS[r];
                return (
                  <g key={`l-${n.id}`} opacity={efface(n, r) ? 0.18 : 1} className="transition-opacity duration-300">
                    {actif && <path d={d} fill="none" stroke={st.trait} strokeWidth={7} opacity={0.18} />}
                    <path
                      d={d}
                      fill="none"
                      stroke={st.trait}
                      strokeWidth={actif ? 2.4 : 1.4}
                      strokeDasharray={st.tirets}
                      // Les liens indirects avancent lentement : ils approchent sans jamais atteindre.
                      className={st.tirets ? "animate-flux" : undefined}
                      style={st.tirets ? { animationDuration: "6s" } : undefined}
                    />
                    {st.directe && (
                      <path d={d} fill="none" stroke="#ffffff" strokeWidth={2} strokeDasharray="10 26" className="animate-flux" opacity={0.8} />
                    )}
                    {!st.directe && (
                      // Barre d'arrêt : le lien n'atteint pas l'affirmation.
                      <line x1={fin.x - uy * 9} y1={fin.y + ux * 9} x2={fin.x + uy * 9} y2={fin.y - ux * 9} stroke={st.trait} strokeWidth={2} />
                    )}
                  </g>
                );
              })}

              {/* Nœuds */}
              {noeuds.map((n) => {
                const choisi = selection === n.id;
                if (n.genre === "affirmation")
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x} ${n.y})`}
                      tabIndex={0}
                      role="button"
                      aria-label={`Affirmation : ${carte.affirmation.enonce}`}
                      className="cursor-pointer outline-none"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        commencer(e, "noeud", n);
                      }}
                      onClick={() => choisir(n)}
                      onKeyDown={(e) => clavier(e, n)}
                      onMouseEnter={() => setSurvol(n.id)}
                      onMouseLeave={() => setSurvol(null)}
                    >
                      <circle r={R_AFFIRMATION + 14} fill="rgb(95 227 255 / 0.06)" className="animate-pulse" />
                      <circle r={R_AFFIRMATION} fill="#0a1122" stroke={choisi ? "#bff4ff" : "#e7edf6"} strokeWidth={choisi ? 2.5 : 1.5} />
                      <text textAnchor="middle" y={-14} className="fill-os-3 font-mono text-[11px] tracking-[0.18em] uppercase">
                        Affirmation
                      </text>
                      <text textAnchor="middle" y={12} className="fill-os font-serif text-[19px]">
                        {couper(carte.affirmation.enonce, 18)}
                      </text>
                      <text textAnchor="middle" y={32} className="fill-laiton-clair font-mono text-[11px]">
                        {carte.evaluation.libelle.split(" ")[0]}
                      </text>
                    </g>
                  );
                const r = relationDe(n)!;
                if (masquees.has(r)) return null;
                const st = RELATIONS[r];
                const titre = n.genre === "source" ? n.source.titre : "Mesure directe manquante";
                const sous = n.genre === "source" ? TYPES[n.source.type].nom : "Aucune source ne mesure ce résultat";
                return (
                  <g
                    key={n.id}
                    transform={`translate(${n.x - LARGEUR_NOEUD / 2} ${n.y - HAUTEUR_NOEUD / 2})`}
                    tabIndex={0}
                    role="button"
                    aria-pressed={choisi}
                    aria-label={`${sous} : ${titre}`}
                    className="cursor-pointer outline-none"
                    opacity={efface(n, r) ? 0.3 : 1}
                    style={{ transition: "opacity 300ms" }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      commencer(e, "noeud", n);
                    }}
                    onClick={() => choisir(n)}
                    onKeyDown={(e) => clavier(e, n)}
                    onMouseEnter={() => setSurvol(n.id)}
                    onMouseLeave={() => setSurvol(null)}
                  >
                    <rect
                      width={LARGEUR_NOEUD}
                      height={HAUTEUR_NOEUD}
                      fill={n.genre === "manquante" ? "rgb(95 227 255 / 0.04)" : "#0a1122"}
                      stroke={choisi ? "#bff4ff" : st.trait}
                      strokeWidth={choisi ? 2.2 : 1.2}
                      strokeDasharray={n.genre === "manquante" ? "4 6" : undefined}
                    />
                    <text x={14} y={24} fill={st.trait} className="font-mono text-[10.5px] tracking-[0.16em] uppercase">
                      {sous.length > 30 ? couper(sous, 30) : sous}
                    </text>
                    <text x={14} y={47} className="fill-os font-serif text-[16px]">
                      {couper(titre, 27)}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Résumé au survol */}
          <AnimatePresence>
            {survole && survole.id !== selection && (
              <m.div
                key={survole.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-none absolute z-10 max-w-64 border border-cyan/50 bg-onyx/90 px-3 py-2 text-[0.82rem]/snug text-os-2 shadow-[0_0_24px_rgb(95_227_255/0.25)] backdrop-blur-md"
                style={{ left: versEcran(survole).x, top: versEcran(survole).y, transform: "translateX(-50%)" }}
              >
                {survole.genre === "source"
                  ? TYPES[survole.source.type].role
                  : survole.genre === "manquante"
                    ? "Pour prouver ce résultat, il faudrait une mesure directe : elle manque au dossier."
                    : `${carte.evaluation.statut_libelle} · ${carte.evaluation.libelle}`}
              </m.div>
            )}
          </AnimatePresence>

          {/* Commandes de la carte */}
          <div className="absolute right-3 bottom-3 flex gap-1.5" role="toolbar" aria-label="Commandes de la carte">
            {[
              { icone: Plus, nom: "Zoomer", action: () => zoomer(1.2) },
              { icone: Minus, nom: "Dézoomer", action: () => zoomer(1 / 1.2) },
              { icone: Locate, nom: "Recentrer la carte", action: recentrer },
            ].map(({ icone: Icone, nom, action }) => (
              <button
                key={nom}
                type="button"
                onClick={action}
                aria-label={nom}
                title={nom}
                className="grid size-8 cursor-pointer place-items-center border border-cyan/40 bg-onyx/80 text-cyan-pale transition-[background-color,box-shadow] hover:bg-cyan/10 hover:shadow-[0_0_14px_rgb(95_227_255/0.35)]"
              >
                <Icone size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 font-mono text-micro tracking-catalogue text-os-3 uppercase">
          Survolez un nœud pour éclairer ses liens · glissez les nœuds ou la carte · Ctrl + molette pour zoomer · cliquez pour le détail
        </p>
      </div>

      {/* Panneau détaillé du nœud choisi */}
      <aside className="lg:col-span-4 lg:border-l lg:border-trait lg:pl-8" aria-live="polite">
        <AnimatePresence mode="wait">
          <m.div
            key={noeudChoisi.id}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.3 }}
          >
            {noeudChoisi.genre === "affirmation" && (
              <>
                <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Affirmation examinée</p>
                <p className="mt-3 font-serif text-[1.6rem]/[1.15]">« {carte.affirmation.enonce} »</p>
                <p className="mt-4 text-[0.95rem]/relaxed text-os-2">
                  {carte.evaluation.statut_libelle} · {carte.evaluation.libelle} d’après les sources. {carte.sources.length} source
                  {carte.sources.length > 1 ? "s" : ""} au dossier, dont {carte.evaluation.sources_directes} directe
                  {carte.evaluation.sources_directes > 1 ? "s" : ""}.
                </p>
                <p className="mt-6 font-mono text-micro tracking-catalogue text-os-3 uppercase">Ses sources</p>
                <ul className="mt-2 grid gap-1.5">
                  {carte.sources.map((src) => (
                    <li key={src.id}>
                      <button
                        type="button"
                        onClick={() => choisirSource(src.id)}
                        onMouseEnter={() => setSurvol(src.id)}
                        onMouseLeave={() => setSurvol(null)}
                        onFocus={() => setSurvol(src.id)}
                        onBlur={() => setSurvol(null)}
                        className="group grid w-full cursor-pointer grid-cols-[0.5rem_1fr] items-baseline gap-x-3 border-b border-trait py-2 text-left"
                      >
                        <span className="size-2 rounded-full" style={{ background: RELATIONS[src.type].trait }} aria-hidden="true" />
                        <span>
                          <span className={`block font-mono text-micro tracking-catalogue uppercase ${RELATIONS[src.type].texte}`}>
                            {TYPES[src.type].nom}
                          </span>
                          <span className="block font-serif text-[1.02rem]/snug text-os-2 transition-colors group-hover:text-os">{src.titre}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {noeudChoisi.genre === "source" && (
              <>
                <p className={`font-mono text-micro tracking-catalogue uppercase ${RELATIONS[noeudChoisi.source.type].texte}`}>
                  {TYPES[noeudChoisi.source.type].nom}
                </p>
                <p className="mt-2 font-serif text-[1.45rem]/[1.15]">{noeudChoisi.source.titre}</p>
                <p className="mt-1 font-mono text-[0.66rem] tracking-widest text-os-3">{noeudChoisi.source.editeur}</p>
                <blockquote lang={noeudChoisi.source.langue} className="mt-4 border-l border-laiton/60 pl-3 font-serif text-[1.05rem]/snug text-os italic">
                  « {noeudChoisi.source.extraits[0]} »
                </blockquote>
                <p className="mt-3 font-mono text-micro tracking-catalogue text-os-3 uppercase">
                  {noeudChoisi.source.directe ? "Source directe" : "Source indirecte · ne compte pas comme preuve"}
                </p>
                <dl className="mt-4 grid gap-3 text-[0.9rem]/relaxed">
                  <div>
                    <dt className="font-mono text-micro tracking-catalogue text-laiton-clair uppercase">Ce qu’elle démontre</dt>
                    <dd className="mt-1 text-os-2">{noeudChoisi.source.etablit}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-micro tracking-catalogue text-vermillon uppercase">Ce qu’elle ne démontre pas</dt>
                    <dd className="mt-1 text-os-2">{noeudChoisi.source.n_etablit_pas}</dd>
                  </div>
                  {noeudChoisi.source.methode && (
                    <div>
                      <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Méthode</dt>
                      <dd className="mt-1 text-os-2">{noeudChoisi.source.methode}</dd>
                    </div>
                  )}
                  {noeudChoisi.source.portee && (
                    <div>
                      <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Portée</dt>
                      <dd className="mt-1 text-os-2">{noeudChoisi.source.portee}</dd>
                    </div>
                  )}
                </dl>
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 font-mono text-micro tracking-catalogue uppercase">
                  <a href={noeudChoisi.source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-cyan-pale hover:underline">
                    Document original <ExternalLink size={12} aria-hidden="true" />
                  </a>
                  <a href={lienDetail} className="text-os-2 hover:text-os">
                    {lienDetail.startsWith("#") ? "Dossier complet ↓" : "Dossier complet →"}
                  </a>
                </div>
              </>
            )}
            {noeudChoisi.genre === "manquante" && (
              <>
                <p className="font-mono text-micro tracking-catalogue text-cyan-pale uppercase">Mesure directe absente</p>
                <p className="mt-3 font-serif text-[1.45rem]/[1.15]">Aucune source du dossier ne mesure directement ce résultat.</p>
                <p className="mt-4 font-mono text-micro tracking-catalogue text-os-3 uppercase">Ce qu’il faudrait pour le prouver</p>
                <ol className="mt-2 grid gap-2">
                  {carte.affirmation.preuve_attendue.map((p, i) => (
                    <li key={i} className="grid grid-cols-[1.4rem_1fr] text-[0.88rem]/relaxed text-os-2">
                      <span className="font-mono text-micro text-laiton">{i + 1}.</span>
                      {p}
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-[0.78rem] text-os-3 italic">Protocole rédigé par le musée — ce n’est pas une source.</p>
              </>
            )}
          </m.div>
        </AnimatePresence>
      </aside>
    </div>
  );
}
