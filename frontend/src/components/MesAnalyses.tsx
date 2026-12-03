import { useState } from "react";
import { Link } from "react-router-dom";
import type { AnalyseSauvegardee } from "../services/analysesSauvegardees";
import type { Affirmation, Fiche } from "../types";

const bouton = "cursor-pointer border border-trait px-3 py-2 text-sm text-laiton-clair hover:border-laiton disabled:cursor-default disabled:opacity-50";
const champ = "mt-2 block w-full max-w-sm border border-trait bg-onyx p-2 text-os";

export function JustificationExposition({ analyse, affirmation }: { analyse: AnalyseSauvegardee; affirmation: Affirmation }) {
  const indices = affirmation.evaluation.criteres.filter((critere) => critere.documente && critere.passage);
  return (
    <dl className="space-y-3 text-sm text-os-2">
      <div>
        <dt className="font-semibold text-os">Indices relevés dans le texte</dt>
        {indices.length ? indices.map((critere) => (
          <dd key={critere.cle}>{critere.libelle} · « {critere.passage?.texte} »</dd>
        )) : <dd>Le rapport n’a relevé aucun extrait documentant les critères pour cette affirmation.</dd>}
      </div>
      <div>
        <dt className="font-semibold text-os">Ce qui reste à vérifier</dt>
        {analyse.rapport.a_verifier.length ? analyse.rapport.a_verifier.map((point, i) => (
          <dd key={i}>{point.element} · {point.raison}</dd>
        )) : <dd>Consulter la source originale et comparer la portée du résultat à celle de l’affirmation.</dd>}
      </div>
    </dl>
  );
}

function ChoixExposition({ analyse, domaines, onPlacer }: {
  analyse: AnalyseSauvegardee;
  domaines: { id: string; titre: string }[];
  onPlacer: (analyse: AnalyseSauvegardee) => void;
}) {
  const [affirmationId, setAffirmationId] = useState(analyse.exposition?.affirmationId ?? analyse.affirmationId);
  const [choix, setChoix] = useState<"brute" | "attribuee" | null>(null);
  const [domaine, setDomaine] = useState(analyse.exposition?.domaine ?? "");
  const affirmation = analyse.rapport.affirmations.find((item) => item.id === affirmationId) ?? analyse.rapport.affirmations[0];
  if (!affirmation) return <p className="mt-4 text-sm text-os-2">Lance une analyse contenant une affirmation pour créer une exposition.</p>;
  const phrase = `Le texte indique : « ${affirmation.passage.texte} »`;
  const peutCreer = choix === "attribuee" && domaines.some((item) => item.id === domaine);

  return (
    <form className="mt-4 space-y-4 border-l border-laiton/50 bg-onyx/70 p-4 sm:p-6" onSubmit={(event) => {
      event.preventDefault();
      if (peutCreer) onPlacer({ ...analyse, ficheId: null, expositionPersonnelle: true, exposition: { domaine, affirmationId: affirmation.id, phrase } });
    }}>
      {analyse.rapport.affirmations.length > 1 && <label className="block text-sm text-os-2">
        Affirmation à examiner
        <select className={champ} value={affirmation.id} onChange={(event) => { setAffirmationId(Number(event.target.value)); setChoix(null); }}>
          {analyse.rapport.affirmations.map((item, index) => <option key={item.id} value={item.id}>Affirmation {index + 1}</option>)}
        </select>
      </label>}
      <fieldset className="space-y-2">
        <legend className="mb-3 font-semibold text-os">Quelle phrase exposerais-tu à partir de ce texte ?</legend>
        <label className="flex gap-3 border border-trait p-3 text-os-2"><input type="radio" name="formulation" checked={choix === "brute"} onChange={() => setChoix("brute")} /><span>Présenter comme un fait : « {affirmation.passage.texte} »</span></label>
        <label className="flex gap-3 border border-trait p-3 text-os-2"><input type="radio" name="formulation" checked={choix === "attribuee"} onChange={() => setChoix("attribuee")} /><span>{phrase}</span></label>
      </fieldset>
      {choix && <>
        <p role="status" className="text-sm text-laiton-clair">{choix === "brute"
          ? "Présenter cette phrase comme un fait suppose d’avoir vérifié les sources. Essaie la formulation qui attribue l’affirmation au texte."
          : "Cette formulation indique clairement d’où vient l’affirmation. Le lecteur peut ensuite examiner les indices et les vérifications restantes."}</p>
        <JustificationExposition analyse={analyse} affirmation={affirmation} />
      </>}
      <label className="block text-sm text-os-2">Domaine de l’exposition
        <select required className={champ} value={domaine} onChange={(event) => setDomaine(event.target.value)}>
          <option value="">Choisir un domaine</option>
          {domaines.map((item) => <option key={item.id} value={item.id}>{item.titre}</option>)}
        </select>
      </label>
      <button type="submit" className={bouton} disabled={!peutCreer}>Enregistrer l’exposition</button>
    </form>
  );
}

export default function MesAnalyses({ analyses, fiches, domaines, onPlacer, erreur }: {
  analyses: AnalyseSauvegardee[];
  fiches: Fiche[] | null;
  domaines: { id: string; titre: string }[];
  onPlacer: (analyse: AnalyseSauvegardee) => boolean;
  erreur: boolean;
}) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  return (
    <section id="mes-analyses" aria-labelledby="titre-mes-analyses" className="mx-marge mt-12 scroll-mt-24 border border-trait bg-onyx-2 p-5 sm:p-7">
      <h2 id="titre-mes-analyses" className="text-3xl text-laiton-clair">Mes analyses</h2>
      <p className="mt-2 text-sm text-os-2">Tes rapports et expositions personnelles sont enregistrés dans ce navigateur. Les enquêtes conservées par le musée se consultent dans les <Link to="/archives" className="text-laiton-clair underline underline-offset-4">Archives</Link>.</p>
      {erreur && <p role="alert" className="mt-3 text-vermillon">L’enregistrement a échoué dans ce navigateur.</p>}
      {!analyses.length ? <Link to="/scanner" className="mt-4 inline-block text-laiton-clair underline">Analyser un texte</Link> : (
        <ul className="mt-4 divide-y divide-trait">
          {analyses.map((analyse) => (
            <li key={analyse.id} className="py-4">
              <h3 className="text-lg text-os wrap-anywhere">{analyse.titre}</h3>
              {analyse.rapport.fiabilite && <p className="text-sm text-laiton-clair">Score documentaire · {analyse.rapport.fiabilite.pourcentage} %</p>}
              <Link className="text-sm text-os-2 underline" to={`/scanner?analyse=${encodeURIComponent(analyse.id)}`}>Rouvrir l’analyse</Link>
              {analyse.rapport.analyse_id && (
                <Link className="ml-4 text-sm text-os-2 underline" to={`/archives/${encodeURIComponent(analyse.rapport.analyse_id)}`}>Voir l’enquête archivée</Link>
              )}
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <button type="button" className={bouton} aria-expanded={ouverte === analyse.id} onClick={() => setOuverte(ouverte === analyse.id ? null : analyse.id)}>
                  {analyse.expositionPersonnelle ? "Modifier l’exposition" : "Créer une exposition personnelle"}
                </button>
                {analyse.expositionPersonnelle && <>
                  <Link className={bouton} to={`/musee/exposition/${encodeURIComponent(analyse.id)}`}>Voir mon exposition</Link>
                  <button type="button" className={bouton} onClick={() => onPlacer({ ...analyse, expositionPersonnelle: false, exposition: null })}>Retirer l’exposition</button>
                </>}
                <label className="text-sm text-os-2">Relier à une salle existante
                  <select className={champ} value={analyse.ficheId ?? ""} disabled={!fiches} onChange={(event) => onPlacer({ ...analyse, ficheId: event.target.value || null, expositionPersonnelle: false, exposition: null })}>
                    <option value="">Choisir une salle</option>
                    {analyse.ficheId && !fiches?.some((fiche) => fiche.id === analyse.ficheId) && <option value={analyse.ficheId}>Salle associée</option>}
                    {fiches?.map((fiche) => <option key={fiche.id} value={fiche.id}>{fiche.titre}</option>)}
                  </select>
                </label>
                {analyse.ficheId && <Link className={bouton} to={`/salle/${encodeURIComponent(analyse.ficheId)}#analyses-liees`}>Voir dans la salle</Link>}
              </div>
              {ouverte === analyse.id && <ChoixExposition analyse={analyse} domaines={domaines} onPlacer={(item) => { if (onPlacer(item)) setOuverte(null); }} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
