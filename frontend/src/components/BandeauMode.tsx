import { Cpu, Sparkles } from "lucide-react";
import type { AnalyzeResponse } from "../types";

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
 * Un rapport archivé avant l'ajout du champ « mode » est un rapport IA.
 */
export default function BandeauMode({ rapport }: { rapport: AnalyzeResponse }) {
  const ia = rapport.mode !== "regles";
  const titre = ia ? "Analyse par l’IA" : "Analyse par les règles locales";
  const detail = ia
    ? `Le modèle ${rapport.modele} propose les affirmations et les indices. Le serveur vérifie chaque extrait mot pour mot, puis la formule calcule le score.`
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
      <div>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={`font-mono text-xs font-semibold tracking-widest uppercase ${ia ? "text-laiton-clair" : "text-[#e3ad63]"}`}>
            {ia ? "Mode IA" : "Mode règles"}
          </span>
          <span className="font-serif text-xl text-os">{titre}</span>
        </p>
        <p className="mt-1 text-sm text-os-2">{detail}</p>
        {pourquoi && (
          <p className="mt-1 text-sm text-os">
            <span className="font-semibold">Pourquoi :</span> {pourquoi}
          </p>
        )}
      </div>
    </section>
  );
}
