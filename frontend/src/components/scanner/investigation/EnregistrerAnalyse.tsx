import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { enregistrerAnalyse } from "../../../services/analysesSauvegardees";
import type { Affirmation, AnalyzeResponse } from "../../../types";

/**
 * « Enregistrer dans Mes analyses » (repris du Verdict de dev, commits 4e6c334 et c69db0a).
 *
 * Deux conservations distinctes, et la page dit lesquelles s'appliquent :
 * - Mes analyses : une copie du rapport dans CE navigateur (localStorage), pour la rouvrir,
 *   la relier à une salle ou en faire une exposition personnelle ;
 * - les Archives du musée : l'enquête archivée par le serveur dans MongoDB (r.analyse_id),
 *   quand l'analyse a été faite par le serveur et que la base était joignable.
 */
export default function EnregistrerAnalyse({
  r,
  archiveId,
  affirmation,
}: {
  r: AnalyzeResponse;
  /** Identifiant d'une analyse déjà enregistrée (rouverte par /scanner?analyse=…). */
  archiveId?: string;
  affirmation: Affirmation | null;
}) {
  const titreId = useId();
  const [titre, setTitre] = useState(r.titre?.trim() || "");
  const [id, setId] = useState<string | null>(archiveId ?? null);
  const [notice, setNotice] = useState<"ok" | "erreur" | null>(null);

  function sauvegarder() {
    const propre = titre.trim();
    if (!propre) return;
    try {
      const cle = id ?? r.analyse_id ?? crypto.randomUUID();
      enregistrerAnalyse({ id: cle, titre: propre, date: new Date().toISOString(), affirmationId: affirmation?.id ?? null, rapport: r });
      setId(cle);
      setNotice("ok");
    } catch {
      setNotice("erreur");
    }
  }

  return (
    <section className="mt-16 border border-trait bg-onyx-2 p-5 sm:p-7" aria-labelledby="titre-enregistrement">
      <h2 id="titre-enregistrement" className="font-serif text-3xl text-laiton-clair">
        Enregistrer dans Mes analyses
      </h2>
      <label className="mt-4 block text-sm text-os-2" htmlFor={titreId}>
        Titre de l’analyse
      </label>
      <input
        id={titreId}
        className="mt-2 block w-full max-w-lg border border-trait bg-onyx p-3 text-os"
        value={titre}
        onChange={(event) => {
          setTitre(event.target.value);
          setNotice(null);
        }}
        maxLength={200}
        placeholder="Donnez un titre à votre analyse"
      />
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={sauvegarder}
          disabled={!titre.trim()}
          className="cursor-pointer bg-laiton px-4 py-3 font-medium text-onyx enabled:hover:bg-laiton-clair disabled:cursor-default disabled:opacity-50"
        >
          Enregistrer cette analyse
        </button>
        <Link className="text-laiton-clair underline underline-offset-4" to="/musee#mes-analyses">
          Voir mes analyses au Musée
        </Link>
      </div>
      <p className="mt-3 text-sm text-os-2" role="status">
        {notice === "ok"
          ? "Analyse enregistrée dans ce navigateur."
          : notice === "erreur"
            ? "Impossible d’enregistrer cette analyse dans ce navigateur."
            : "Mes analyses restent dans ce navigateur : elles ne sont pas partagées et disparaissent si ses données sont effacées."}
      </p>
      <p className="mt-2 text-sm text-os-3">
        {r.analyse_id ? (
          <>
            Cette enquête est aussi conservée par le musée :{" "}
            <Link className="text-os-2 underline underline-offset-4 hover:text-os" to={`/archives/${encodeURIComponent(r.analyse_id)}`}>
              la voir dans les Archives
            </Link>
            .
          </>
        ) : r.archivage ? (
          r.archivage
        ) : r.origine === "navigateur" ? (
          "Cette analyse a été calculée dans le navigateur : elle n’a pas été archivée par le musée."
        ) : null}
      </p>
    </section>
  );
}
