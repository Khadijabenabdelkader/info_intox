import { m, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, X } from "lucide-react";
import { incertitude } from "../../../moteur/fiabilite";
import methode from "../../../moteur/methode.json";

function pct(x: number) {
  return Math.round(x * 100);
}
import type { Axe, Categorie, Decomposition, Fiabilite } from "../../../types";

const SEUILS = [
  { valeur: pct(methode.seuils.peu_documente), libelle: "peu documenté" },
  { valeur: pct(methode.seuils.bien_documente), libelle: "bien documenté" },
];

/** Couleur par catégorie (classes Tailwind complètes, détectables à la compilation). */
const TEINTE: Record<Categorie, { texte: string; fond: string; bande: string }> = {
  bien_documente: { texte: "text-laiton-clair", fond: "bg-laiton-clair", bande: "bg-laiton-clair/25" },
  a_verifier: { texte: "text-cyan-pale", fond: "bg-cyan-pale", bande: "bg-cyan/25" },
  peu_documente: { texte: "text-vermillon", fond: "bg-vermillon", bande: "bg-vermillon/25" },
};


/** Ce que la largeur de la fourchette dit de l'estimation. */
function lectureIncertitude(largeur: number) {
  if (largeur >= 0.3) return "Le texte donne peu d’indices : l’estimation reste très incertaine.";
  if (largeur >= 0.18) return "Les indices sont limités : l’estimation reste approximative.";
  return "Le texte donne assez d’indices pour une estimation resserrée.";
}

/**
 * Fiabilité estimée du texte entier : le score des critères (six, plus la confrontation aux sources quand elle a eu lieu), sa fourchette d'incertitude,
 * les indices qui l'ont fait bouger et la méthode de calcul. Tout vient de r.fiabilite
 * (backend/app/services/fiabilite.py) : rien n'est recalculé ni inventé ici.
 */
export default function FiabiliteTexte({ fiabilite: f }: { fiabilite: Fiabilite }) {
  const reduit = useReducedMotion();
  const t = TEINTE[f.categorie];
  // Fourchette : celle du serveur (calculée sur le score brut puis bornée par le plafond). Pour une
  // analyse archivée avant son ajout, recalculée avec la même formule (moteur/fiabilite.ts).
  const poids = f.axes.reduce((total, axe) => total + axe.poids, 0);
  const inc = f.incertitude ?? (poids > 0 && f.axes.every((axe) => axe.alpha > 0 && axe.beta > 0)
    ? incertitude(f.axes, f.score, f.plafond ?? null)
    : undefined);
  const nbIndices = f.axes.reduce((n, a) => n + a.observations.length, 0);
  const confrontation = f.axes.some((a) => a.cle === "preuves" || a.cle === "references");
  const nbCriteres = ({ 6: "six", 7: "sept", 8: "huit" } as Record<number, string>)[f.axes.length] ?? String(f.axes.length);
  const d = f.decomposition;

  return (
    <section aria-labelledby="fiabilite-titre" className="mb-12 border border-trait bg-onyx/80 p-6 sm:p-9">
      <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Estimation du laboratoire</p>
      <h2 id="fiabilite-titre" className="mt-2 font-serif text-4xl text-os">
        Fiabilité estimée du texte
      </h2>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-end">
        <div>
          <p className="flex items-baseline gap-4">
            <span className={`font-serif text-[clamp(3.5rem,8vw,6rem)]/none tabular-nums ${t.texte}`}>{f.pourcentage} %</span>
            <span className={`font-serif text-2xl ${t.texte}`}>{f.categorie_libelle}</span>
          </p>
          {inc && (
            <p className="mt-3 text-os-2">
              Fourchette à {pct(inc.niveau)} % : <strong className="font-semibold text-os">entre {inc.bas_pourcentage} et {inc.haut_pourcentage} %</strong>
              <span className="block text-[0.92rem] text-os-3">{lectureIncertitude(inc.haut - inc.bas)}</span>
            </p>
          )}
          <p className="mt-3 text-sm text-os-2">
            {confrontation
              ? "Le score combine la documentation du texte et sa confrontation aux sources réellement consultées."
              : "Le score estime la qualité de la documentation du texte : aucune affirmation n’a pu être confrontée à une source."}
          </p>
          {f.plancher != null && (
            <p className="mt-2 border-l-2 border-laiton-clair pl-3 text-sm text-os">
              Analyse archivée avec une méthode antérieure (moteur 3.1) : le score avait été relevé au minimum de {pct(f.plancher)} %
              ({d?.plancher?.motif ?? "une source réelle confirmait le contenu"}). Ce minimum a été supprimé depuis : relancer
              l’analyse donne le score de la méthode actuelle.
            </p>
          )}
          {f.plafond != null && (
            <p className="mt-2 border-l-2 border-vermillon pl-3 text-sm text-os">
              Score plafonné à {pct(f.plafond)} % :{" "}
              {d?.plafonds.length ? d.plafonds[0].motif : "une affirmation est contredite par une source"}.
            </p>
          )}
        </div>

        {/* Échelle 0–100 : bande = fourchette, trait = score, repères = seuils des catégories */}
        <div>
          <div
            className="relative h-3 bg-os/10"
            role="img"
            aria-label={`Score ${f.pourcentage} %${inc ? `, fourchette de ${inc.bas_pourcentage} à ${inc.haut_pourcentage} %` : ""}`}
          >
            {inc && (
              <m.span
                className={`absolute inset-y-0 ${t.bande}`}
                initial={reduit ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                style={{ left: `${pct(inc.bas)}%`, width: `${pct(inc.haut) - pct(inc.bas)}%` }}
              />
            )}
            <m.span
              className={`absolute -inset-y-1.5 w-0.5 ${t.fond}`}
              initial={reduit ? false : { left: "0%" }}
              animate={{ left: `${pct(f.score)}%` }}
              transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
            />
            {SEUILS.map((s) => (
              <span key={s.valeur} className="absolute -bottom-1.5 h-1.5 w-px bg-os-3" style={{ left: `${s.valeur}%` }} aria-hidden="true" />
            ))}
          </div>
          <div className="relative mt-2 h-4 font-mono text-[0.65rem] text-os-3" aria-hidden="true">
            <span className="absolute left-0">0</span>
            {SEUILS.map((s) => (
              <span key={s.valeur} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${s.valeur}%` }}>
                {s.valeur} · {s.libelle}
              </span>
            ))}
            <span className="absolute right-0">100</span>
          </div>
        </div>
      </div>

      {f.raisons && f.raisons.length > 0 && (
        <div className="mt-10">
          <h3 className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Pourquoi ce score</h3>
          <ol className="mt-3 grid gap-2.5">
            {f.raisons.map((x, i) => (
              <li key={i} className="grid grid-cols-[1.75rem_1fr] gap-2 text-[0.98rem]/relaxed text-os-2">
                <span className="font-serif text-lg/6 text-laiton-clair">{i + 1}.</span>
                <span>{x}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {d && <BilanVerification d={d} />}

      <h3 className="mt-10 font-mono text-micro tracking-catalogue text-os-3 uppercase">
        Les {nbCriteres} critères · {nbIndices} indice{nbIndices > 1 ? "s" : ""} relevé{nbIndices > 1 ? "s" : ""} dans le texte
      </h3>
      <ul className="mt-3 border-t border-trait">
        {f.axes.map((a) => (
          <CritereFiabilite key={a.cle} axe={a} />
        ))}
      </ul>

      <details className="group mt-8 border border-trait p-5">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-serif text-xl text-os [&::-webkit-details-marker]:hidden">
          Comment ce score est calculé
          <ChevronDown size={16} className="text-os-3 transition-transform duration-300 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <ol className="mt-4 grid gap-3 text-os-2">
          <li>
            <strong className="text-os">1. Repérer les indices.</strong>{" "}
            {f.mode === "ia"
              ? "L’IA lit le texte et relève les affirmations, les sources citées, les méthodes, les formulations sensationnalistes et les incohérences. Chaque passage relevé est vérifié mot pour mot dans le texte."
              : "Les règles locales du laboratoire (l’IA n’a pas été utilisée pour ce rapport) relèvent les sources citées, les chiffres, les formulations sensationnalistes et les appels à partager."}
          </li>
          <li>
            <strong className="text-os">2. Compter pour ou contre.</strong> Chaque indice compte « pour » ou « contre » l’un des {nbCriteres} critères. Un critère part de 50 % (aucune information), puis suit une loi Beta : chaque indice « pour » le fait monter, chaque indice « contre » le fait baisser.
            {confrontation && (
              <>
                {" "}
                La référence et le contenu sont comptés séparément. Référence bibliographique : chaque élément (DOI, année, revue, auteurs, titre) compte une seule fois, conforme à la notice Crossref +1, erroné −2. Contenu scientifique : chaque affirmation compte une fois, confirmée par le texte de l’article +1, partiellement +½, contredite −1 (−2 si une valeur est fausse) ; une affirmation non vérifiable ne compte ni pour ni contre.
              </>
            )}
          </li>
          <li>
            <strong className="text-os">3. Combiner.</strong> Le score est la moyenne des {nbCriteres} critères, pondérée :{" "}
            {f.axes.map((a) => `${a.libelle.toLowerCase()} ${pct(a.poids / poids)} %`).join(", ")}. L’IA ne choisit jamais le score : une formule fixe le calcule.
            {" "}Des plafonds empêchent qu’une absence de preuve passe pour une preuve : une contradiction limite le score à {pct(methode.verification.plafond_contradiction)} % ({pct(methode.verification.plafond_contradiction_centrale)} % si un résultat ou une valeur centrale est contredit, ou si le contenu est autant contredit que confirmé) ; sans affirmation scientifique confirmée par une source, avec une affirmation centrale non vérifiée, ou quand l’analyse est dégradée (mode de secours, service injoignable), il reste à {pct(methode.verification.plafond_non_verifie)} % au plus. L’absence d’un défaut n’est pas une preuve : un texte sans mot sensationnaliste ne gagne aucun point pour autant. Aucun minimum n’est garanti, et la catégorie se lit sur le pourcentage affiché.
          </li>
          {inc && (
            <li>
              <strong className="text-os">4. Mesurer l’incertitude.</strong> {inc.explication}
            </li>
          )}
        </ol>
        <p className="mt-4 border-l-2 border-laiton pl-3 text-[0.92rem] text-os-3 italic">{f.avertissement}</p>
      </details>
    </section>
  );
}

/** Ce que la vérification a réellement établi, séparé par nature, et les conditions de « Bien documenté ». */
function BilanVerification({ d }: { d: Decomposition }) {
  const appuis = d.scientifiques_confirmees + d.scientifiques_partielles;
  const conditions = [
    { ok: appuis > 0, texte: "Au moins une affirmation scientifique confirmée par le texte d’une source" },
    { ok: d.centrales_non_verifiees === 0, texte: "Aucun résultat ni aucune valeur chiffrée laissés sans vérification" },
    { ok: d.couverture == null || d.couverture >= methode.verification.couverture_min, texte: `Au moins ${pct(methode.verification.couverture_min)} % des affirmations scientifiques confrontées` },
    { ok: d.references_contredites + d.scientifiques_contredites === 0, texte: "Aucune contradiction avec les sources" },
  ];
  const pl = d.plancher;
  return (
    <div className="mt-10">
      <h3 className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Ce que la vérification a établi</h3>
      <div className="mt-3 grid gap-px border border-trait bg-trait md:grid-cols-3">
        <div className="bg-onyx p-5">
          <p className="font-mono text-[0.65rem] tracking-catalogue text-laiton-clair uppercase">Référence · notice Crossref</p>
          <p className="mt-2 font-serif text-3xl text-os tabular-nums">
            {d.references_confirmees}
            <span className="ml-2 text-base text-os-3">conforme{d.references_confirmees > 1 ? "s" : ""}</span>
          </p>
          <p className="mt-1 text-[0.88rem] text-os-2">
            <span className={d.references_contredites ? "text-vermillon" : ""}>{d.references_contredites} erroné{d.references_contredites > 1 ? "s" : ""}</span>
            {" · "}{d.references_non_verifiees} non vérifié{d.references_non_verifiees > 1 ? "s" : ""}
          </p>
          <p className="mt-3 text-[0.8rem] text-os-3">Identifie la publication ; ne confirme aucun résultat.</p>
        </div>
        <div className="bg-onyx p-5">
          <p className="font-mono text-[0.65rem] tracking-catalogue text-cyan-pale uppercase">Contenu scientifique · texte de l’article</p>
          <p className="mt-2 font-serif text-3xl text-os tabular-nums">
            {appuis}<span className="text-os-3">/{d.scientifiques}</span>
            <span className="ml-2 text-base text-os-3">confirmée{appuis > 1 ? "s" : ""}</span>
          </p>
          <p className="mt-1 text-[0.88rem] text-os-2">
            {d.scientifiques_partielles ? `dont ${d.scientifiques_partielles} partiellement · ` : ""}
            <span className={d.scientifiques_contredites ? "text-vermillon" : ""}>{d.scientifiques_contredites} contredite{d.scientifiques_contredites > 1 ? "s" : ""}</span>
            {" · "}{d.scientifiques_non_verifiees} non vérifiable{d.scientifiques_non_verifiees > 1 ? "s" : ""}
          </p>
          {d.couverture != null && (
            <p className="mt-3 text-[0.8rem] text-os-3">Couverture par des preuves : {pct(d.couverture)} %</p>
          )}
        </div>
        <div className="bg-onyx p-5">
          <p className="font-mono text-[0.65rem] tracking-catalogue text-os-3 uppercase">Conditions de « Bien documenté »</p>
          <ul className="mt-3 grid gap-2 text-[0.86rem]/snug">
            {conditions.map((c) => (
              <li key={c.texte} className={`flex gap-2 ${c.ok ? "text-os-2" : "text-os"}`}>
                {c.ok ? (
                  <Check size={15} className="mt-0.5 shrink-0 text-laiton-clair" aria-label="remplie" />
                ) : (
                  <X size={15} className="mt-0.5 shrink-0 text-vermillon" aria-label="non remplie" />
                )}
                {c.texte}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {pl && (
        <p className={`mt-3 flex gap-2 border p-4 text-[0.9rem] ${pl.remplie ? "border-laiton/50 text-os" : "border-dashed border-os-3/60 text-os-2"}`}>
          {pl.remplie ? (
            <Check size={15} className="mt-0.5 shrink-0 text-laiton-clair" aria-label="condition remplie" />
          ) : (
            <X size={15} className="mt-0.5 shrink-0 text-vermillon" aria-label="condition non remplie" />
          )}
          <span>
            <strong className="font-semibold">Méthode antérieure (moteur 3.1) · minimum de {pct(pl.valeur)} %</strong>
            {pl.remplie ? (pl.applique ? " appliqué : " : " acquis (le score le dépasse déjà) : ") : " non accordé : "}
            {pl.motif}.
          </span>
        </p>
      )}
    </div>
  );
}

/** Un critère : sa valeur, ses indices pour et contre, et les passages du texte qui les justifient. */
function CritereFiabilite({ axe: a }: { axe: Axe }) {
  // Somme des poids : une confirmation partielle compte ½, une valeur contredite compte 2.
  const pour = a.observations.filter((o) => o.sens === "pour").reduce((n, o) => n + (o.poids ?? 1), 0);
  const contre = a.observations.filter((o) => o.sens === "contre").reduce((n, o) => n + (o.poids ?? 1), 0);
  const valeur = pct(a.moyenne);
  return (
    <li className="border-b border-trait">
      <details className="group py-4">
        <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_minmax(5rem,10rem)_3.5rem] items-center gap-4 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-os">{a.libelle}</span>
            <span className="block text-[0.85rem] text-os-3">
              {a.question} · <span className="text-laiton-clair">{pour} pour</span>, <span className="text-vermillon">{contre} contre</span>
            </span>
          </span>
          <span className="relative h-1 bg-os/10" aria-hidden="true">
            <span className="absolute inset-y-[-3px] left-1/2 w-px bg-os-3" />
            <span className={`absolute inset-y-0 left-0 ${a.moyenne < 0.5 ? "bg-vermillon" : "bg-laiton-clair"}`} style={{ width: `${valeur}%` }} />
          </span>
          <span className="text-right font-mono text-sm tabular-nums text-os">{valeur} %</span>
        </summary>
        {a.note && <p className="mt-3 text-[0.9rem] text-os-3 italic">{a.note}</p>}
        {a.observations.length ? (
          <ul className="mt-3 grid gap-2 text-[0.92rem] text-os-2">
            {a.observations.map((o, i) => (
              <li key={i} className="grid grid-cols-[4.5rem_1fr] gap-3">
                <span className={`font-mono text-xs uppercase ${o.sens === "pour" ? "text-laiton-clair" : "text-vermillon"}`}>
                  {o.sens === "pour" ? "+ pour" : "− contre"}
                  {o.poids != null && o.poids !== 1 && <span className="block normal-case">{o.poids === 0.5 ? "×½" : `×${o.poids}`}</span>}
                </span>
                <span>
                  {o.passage && <q className="text-os">{o.passage.texte}</q>} {o.explication}{" "}
                  <span className="font-mono text-[0.7rem] text-os-3">({o.origine === "ia" ? "IA" : "règles"})</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          !a.note && <p className="mt-3 text-[0.9rem] text-os-3">Aucun indice dans le texte : ce critère reste à 50 %, faute d’information.</p>
        )}
      </details>
    </li>
  );
}