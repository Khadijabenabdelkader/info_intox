import { FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Avis from "../components/Avis";
import IconeDomaine from "../components/musees/IconeDomaine";
import { MESSAGE_HORS_LIGNE } from "../services/api";
import { museesApi } from "../services/museesApi";
import { chargement, retour, surtitre } from "../styles";
import { titrePage } from "../textes";
import type { MuseeDetail } from "../types/musees";

const dateLisible = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** /musee/musees/:id : un musée créé à partir d'une archive, dans son domaine. */
export default function MuseeArchive() {
  const { id = "" } = useParams();
  const [musee, setMusee] = useState<MuseeDetail | null>(null);
  const [etat, setEtat] = useState<"charge" | "ok" | "absent" | "erreur">("charge");

  useEffect(() => {
    museesApi
      .musee(id)
      .then((m) => {
        setMusee(m);
        setEtat("ok");
        document.title = titrePage(m.nom);
      })
      .catch((e) => setEtat(e?.status === 404 ? "absent" : "erreur"));
  }, [id]);

  if (etat !== "ok" || !musee)
    return (
      <main id="contenu" className="relative z-1 min-h-svh px-marge pt-26 pb-24">
        <Link to="/musee" viewTransition className={retour}>
          ← Le Musée
        </Link>
        {etat === "charge" && <p className={chargement}>Ouverture du musée…</p>}
        {etat === "absent" && <Avis texte="Ce musée n’existe pas." />}
        {etat === "erreur" && <Avis texte={`Le musée n’a pas pu être ouvert. ${MESSAGE_HORS_LIGNE}`} />}
      </main>
    );

  const a = musee.affichage;
  return (
    <main id="contenu" className="relative z-1 px-marge pt-26 pb-24">
      <nav className="mb-10 flex flex-wrap justify-between gap-4" aria-label="Fil d’Ariane">
        <Link to={`/musee?domaine=${encodeURIComponent(musee.domaine.id)}#collection`} viewTransition className={retour}>
          ← {musee.domaine.titre}
        </Link>
        <span className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Ouvert le {dateLisible(musee.cree_le)}</span>
      </nav>

      <header className="grid gap-10 border-b border-trait pb-12 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-8">
          <p className={`${surtitre} flex items-center gap-2`}>
            <IconeDomaine cle={musee.domaine.icone} size={14} aria-hidden="true" /> Musée · Domaine {musee.domaine.titre}
          </p>
          <h1 className="mt-4 font-serif text-[clamp(2.2rem,5vw,4.2rem)]/[1.05] wrap-anywhere">{musee.nom}</h1>
          <p className="mt-6 max-w-2xl text-[1.1rem]/relaxed text-os-2 wrap-anywhere">{musee.description}</p>
        </div>
        <aside className="lg:col-span-4 lg:border-l lg:border-trait lg:pl-8">
          <p className="text-[0.88rem]/relaxed text-os-3">
            Musée créé par un visiteur à partir d’une enquête archivée. Ce n’est pas une salle officielle : il ne contient pas de
            dossier de sources vérifiées par le musée.
          </p>
        </aside>
      </header>

      <section className="mt-12 max-w-3xl border-l-2 border-laiton/60 pl-6" aria-labelledby="archive-origine">
        <h2 id="archive-origine" className="flex items-center gap-2 font-mono text-micro tracking-catalogue text-os-3 uppercase">
          <FileText size={13} aria-hidden="true" /> Archive d’origine
        </h2>
        <p className="mt-3 font-serif text-2xl text-os wrap-anywhere">{a.titre ?? "Texte sans titre"}</p>
        <p className="mt-2 text-os-2 italic wrap-anywhere">« {a.extrait} »</p>
        <p className="mt-4 font-mono text-micro tracking-catalogue text-laiton-clair uppercase">
          {dateLisible(a.archive_cree_le)} · {a.nb_affirmations} affirmation{a.nb_affirmations > 1 ? "s" : ""} · {a.synthese}
          {a.fiabilite !== null && ` · Score documentaire ${a.fiabilite} %`}
        </p>
        {musee.archive_disponible ? (
          <Link
            to={`/archives/${encodeURIComponent(musee.archive_id)}`}
            viewTransition
            className="mt-6 inline-block text-laiton-clair underline underline-offset-4"
          >
            Ouvrir l’enquête complète
          </Link>
        ) : (
          <p className="mt-6 text-sm text-os-3">L’enquête d’origine a été supprimée des Archives ; le musée en garde cet aperçu.</p>
        )}
      </section>
    </main>
  );
}
