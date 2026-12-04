import { m, useReducedMotion } from "framer-motion";
import { Cpu, Sparkles } from "lucide-react";
import type { AnalyzeResponse, Categorie, Fiabilite } from "../types";

/** Message affiché pour chaque raison de repli connue ; sinon, le message du serveur. */
const POURQUOI: Record<string, string> = {
  regles_demandees: "Vous avez demandé une analyse sans l’IA.",
  ia_non_configuree: "L’IA n’est pas configurée sur ce serveur (clé d’accès absente).",
  ia_desactivee: "L’IA est volontairement désactivée sur ce serveur.",
  trop_de_demandes: "L’IA est saturée de demandes pour le moment.",
  delai_depasse: "L’IA a mis trop de temps à répondre.",
  ia_injoignable: "L’IA est injoignable pour le moment.",
  ia_refusee: "L’IA a refusé la connexion du serveur.",
};

/**
 * Dit toujours quel mode a produit le résultat : IA (Groq, extraits vérifiés par le serveur)
 * ou règles locales du serveur (choisies par le visiteur, ou repli si l'IA échoue).
 * Le score de fiabilité vient dans les deux cas de la même formule (backend/app/services/fiabilite.py).
 * En mode IA, le bandeau affiche le score de fiabilité calculé par le serveur ; en mode
 * règles, il garde son explication et la raison du repli.
 * Un rapport archivé avant l'ajout du champ « mode » est un rapport IA.
 *
 * `score={false}` : n'affiche pas la jauge, quand la page montre déjà ce score juste en dessous.
 */
export default function BandeauMode({ rapport, score = true }: { rapport: AnalyzeResponse; score?: boolean }) {
  const ia = rapport.mode !== "regles";
  const titre = ia ? "Analyse par l’IA" : "Analyse par les règles locales";
  const detail = ia
    ? null
    : "Moins fine : les règles repèrent des mots, des chiffres et des tournures, sans comprendre le sens. La formule du score est la même qu’en mode IA.";
  const pourquoi = !ia && rapport.repli ? (POURQUOI[rapport.repli.code] ?? rapport.repli.message) : null;

  return (
    <section
      role="note"
      aria-label={`Mode d’analyse : ${titre}`}
      data-mode={ia ? "ia" : "regles"}
      className={`flex gap-4 border-l-4 p-4 sm:p-5 ${ia ? "border-laiton-clair bg-laiton/10" : "border-[#e3ad63] bg-[#e3ad63]/10"}`}
    >
      {ia ? (
        <Sparkles size={22} className="mt-0.5 shrink-0 text-laiton-clair" aria-hidden="true" />
      ) : (
        <Cpu size={22} className="mt-0.5 shrink-0 text-[#e3ad63]" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={`font-mono text-xs font-semibold tracking-widest uppercase ${ia ? "text-laiton-clair" : "text-[#e3ad63]"}`}>
            {ia ? "Mode IA" : "Mode règles"}
          </span>
          <span className="font-serif text-xl text-os">{titre}</span>
        </p>
        {detail && <p className="mt-1 text-sm text-os-2">{detail}</p>}
        {ia && score && <JaugeFiabilite fiabilite={rapport.fiabilite} />}
        {pourquoi && (
          <p className="mt-1 text-sm text-os">
            <span className="font-semibold">Pourquoi :</span> {pourquoi}
          </p>
        )}
        {rapport.reutilise && (
          <p className="mt-2 text-xs text-os-3" data-reutilise="">
            Cette analyse existe déjà. Voici le résultat enregistré précédemment.
          </p>
        )}
      </div>
    </section>
  );
}

/** Couleur par catégorie : la catégorie vient du serveur (seuils de backend/app/config/methode.json). */
const TEINTE: Record<Categorie, { texte: string; fond: string; bande: string }> = {
  bien_documente: { texte: "text-laiton-clair", fond: "bg-laiton-clair", bande: "bg-laiton-clair/25" },
  a_verifier: { texte: "text-cyan-pale", fond: "bg-cyan-pale", bande: "bg-cyan/25" },
  peu_documente: { texte: "text-vermillon", fond: "bg-vermillon", bande: "bg-vermillon/25" },
};

/**
 * Score de fiabilité de l'analyse, tel que le serveur l'a calculé (rapport.fiabilite) :
 * rien n'est recalculé ici. Le pourcentage affiché est `pourcentage` (arrondi du serveur),
 * la jauge suit `score`. Sans `fiabilite` (ancien rapport, ancien serveur), on le dit.
 */
function JaugeFiabilite({ fiabilite: f }: { fiabilite?: Fiabilite | null }) {
  const reduit = useReducedMotion();
  if (!f) {
    return (
      <p className="mt-2 text-sm text-os-2" data-score="indisponible">
        <span className="font-mono text-xs tracking-widest text-os-3 uppercase">Score de fiabilité</span>{" "}
        · indisponible pour cette analyse.
      </p>
    );
  }
  const t = TEINTE[f.categorie];
  const largeur = Math.min(100, Math.max(0, f.score * 100));
  const inc = f.incertitude;
  return (
    <div className="mt-3" data-score={f.pourcentage}>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-mono text-xs tracking-widest text-os-3 uppercase">Score de fiabilité</span>
        <span className={`font-serif text-4xl/none tabular-nums ${t.texte}`}>{f.pourcentage} %</span>
        <span className={`font-serif text-lg ${t.texte}`}>{f.categorie_libelle}</span>
      </p>
      <div
        role="meter"
        aria-label="Score de fiabilité"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={f.pourcentage}
        aria-valuetext={`${f.pourcentage} %, ${f.categorie_libelle}`}
        className="relative mt-3 h-2 max-w-xl overflow-hidden bg-os/10"
      >
        {inc && (
          <span
            className={`absolute inset-y-0 ${t.bande}`}
            style={{ left: `${inc.bas * 100}%`, width: `${(inc.haut - inc.bas) * 100}%` }}
            aria-hidden="true"
          />
        )}
        <m.span
          key={f.score}
          className={`absolute inset-y-0 left-0 ${t.fond} shadow-[0_0_14px_currentColor]`}
          initial={reduit ? false : { width: "0%" }}
          animate={{ width: `${largeur}%` }}
          transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
          aria-hidden="true"
        />
      </div>
      <p className="mt-2 text-xs text-os-3">
        {inc ? `Fourchette : ${inc.bas_pourcentage} à ${inc.haut_pourcentage} % · ` : ""}
        Le score mesure la documentation, pas la vérité.
      </p>
    </div>
  );
}
