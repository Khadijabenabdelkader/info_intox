import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useDomaines } from "../components/domaines";
import { JustificationExposition } from "../components/MesAnalyses";
import { lireAnalyses, type AnalyseSauvegardee } from "../services/analysesSauvegardees";
import { surtitre } from "../styles";
import { titrePage } from "../textes";

function lireAnalysesDuNavigateur(): AnalyseSauvegardee[] {
  try {
    return lireAnalyses();
  } catch {
    return [];
  }
}

/**
 * /musee/exposition/:id : l'exposition personnelle d'un visiteur (commit dev c69db0a).
 * Elle vient de « Mes analyses », enregistrées dans ce navigateur : ce n'est pas une pièce
 * officielle du musée, et la page le dit.
 */
export default function ExpositionPersonnelle() {
  const { id } = useParams();
  const analyse = lireAnalysesDuNavigateur().find((item) => item.id === id && item.expositionPersonnelle);
  const exposition = analyse?.exposition;
  const affirmation = analyse?.rapport.affirmations.find((item) => item.id === exposition?.affirmationId);
  const { domaines } = useDomaines();
  const salle = domaines?.find((d) => d.id === exposition?.domaine);
  const titre = analyse?.titre ?? "Exposition introuvable";
  useEffect(() => {
    document.title = titrePage(titre);
  }, [titre]);

  return (
    <main id="contenu" className="relative z-1 px-marge pt-26 pb-24">
      <Link
        to={salle ? `/musee?domaine=${salle.id}#collection` : "/musee#mes-analyses"}
        className="text-sm text-laiton-clair underline underline-offset-4"
      >
        {salle ? `Retour à ${salle.titre}` : "Retour au musée"}
      </Link>
      <p className={`mt-8 ${surtitre}`}>
        Exposition personnelle{salle && ` · ${salle.titre}`}
      </p>
      <h1 className="mt-4 max-w-5xl font-serif text-salle wrap-anywhere">{titre}</h1>
      {analyse ? (
        <article className="mt-8 max-w-3xl border border-trait bg-onyx-2 p-6 sm:p-8">
          <p className="mb-4 text-sm text-os-3">
            Exposition créée par un visiteur à partir de son analyse, enregistrée dans ce navigateur. Elle ne fait pas partie
            des dossiers de sources vérifiés par le musée.
          </p>
          {analyse.rapport.fiabilite && <p className="text-laiton-clair">Score documentaire · {analyse.rapport.fiabilite.pourcentage} %</p>}
          {exposition && <blockquote className="my-5 border-l-2 border-laiton pl-4 text-xl text-os wrap-anywhere">{exposition.phrase}</blockquote>}
          {affirmation ? (
            <JustificationExposition analyse={analyse} affirmation={affirmation} />
          ) : (
            <p className="mt-4 whitespace-pre-wrap text-os-2 wrap-anywhere">{analyse.rapport.resume || analyse.rapport.texte}</p>
          )}
          <Link to={`/scanner?analyse=${encodeURIComponent(analyse.id)}`} className="mt-6 inline-block text-laiton-clair underline underline-offset-4">
            Ouvrir le rapport complet
          </Link>
        </article>
      ) : (
        <p className="mt-6 text-os-2">Cette exposition est indisponible dans ce navigateur.</p>
      )}
    </main>
  );
}
