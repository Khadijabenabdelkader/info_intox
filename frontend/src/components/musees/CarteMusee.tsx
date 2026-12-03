import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { Domaine, Musee } from "../../types/musees";
import IconeDomaine from "./IconeDomaine";

/** Carte d'un musée créé depuis une archive : son domaine est toujours affiché. */
export default function CarteMusee({ musee, domaine, recent = false }: { musee: Musee; domaine?: Domaine; recent?: boolean }) {
  return (
    <Link
      to={`/musee/musees/${encodeURIComponent(musee.id)}`}
      viewTransition
      className={`group relative flex h-full flex-col border bg-[linear-gradient(to_bottom,rgb(17_27_51/0.75),rgb(5_7_13/0.65))] p-6 transition-[border-color,box-shadow] duration-300 hover:border-laiton hover:shadow-[0_30px_80px_-30px_rgb(214_173_95/0.35)] ${
        recent ? "border-laiton-clair shadow-[0_0_50px_-15px_rgb(214_173_95/0.5)]" : "border-trait"
      }`}
    >
      <p className="flex items-center gap-2 font-mono text-micro tracking-catalogue text-laiton uppercase">
        <IconeDomaine cle={domaine?.icone ?? ""} size={13} aria-hidden="true" />
        {domaine?.titre ?? musee.domaine_id}
        {recent && <span className="ml-auto text-laiton-clair">Nouveau</span>}
      </p>
      <h4 className="mt-4 font-serif text-2xl/[1.15] text-os wrap-anywhere">{musee.nom}</h4>
      <p className="mt-2 line-clamp-3 text-[0.92rem] text-os-2 wrap-anywhere">{musee.description}</p>
      <p className="mt-auto flex items-center justify-between gap-3 pt-5 font-mono text-micro tracking-catalogue text-os-3 uppercase">
        <span className="line-clamp-1">Archive · {musee.affichage.titre ?? "Texte sans titre"}</span>
        <ArrowRight size={15} className="shrink-0 text-laiton-clair transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </p>
    </Link>
  );
}
