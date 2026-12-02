import { BookMarked, Crosshair, FlaskConical } from "lucide-react";

const CRITERES = [
  {
    Icone: BookMarked,
    titre: "Source identifiable",
    texte: "Qui l’affirme ? Une étude, un organisme, une publication nommée permet de remonter à l’origine.",
  },
  {
    Icone: FlaskConical,
    titre: "Méthode expliquée",
    texte: "Comment le sait-on ? Mesure, protocole, durée, échantillon : la façon d’obtenir le résultat.",
  },
  {
    Icone: Crosshair,
    titre: "Portée précisée",
    texte: "Où, quand, sur quoi ? « Toutes les classes » généralise ; « 12 classes exposées au sud » délimite.",
  },
] as const;

/** Les trois critères du Mathematical Truth Engine, expliqués au visiteur. */
export default function Protocole({ compact = false }: { compact?: boolean }) {
  return (
    <ol className={`grid gap-px bg-trait ${compact ? "" : "sm:grid-cols-3"}`}>
      {CRITERES.map(({ Icone, titre, texte }, i) => (
        <li key={titre} className="group bg-onyx p-6 transition-colors duration-500 hover:bg-onyx-3">
          <div className="flex items-center justify-between">
            <span className="grid size-10 place-items-center rounded-full border border-laiton/50 text-laiton-clair transition-transform duration-500 ease-doux group-hover:rotate-12">
              <Icone size={17} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="font-mono text-micro tracking-catalogue text-os-3">0{i + 1} / 03</span>
          </div>
          <h3 className="mt-5 font-serif text-[1.6rem]/none">{titre}</h3>
          <p className="mt-2 text-[0.92rem]/relaxed text-os-2">{texte}</p>
        </li>
      ))}
    </ol>
  );
}
