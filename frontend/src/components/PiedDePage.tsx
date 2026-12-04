import { Link } from "react-router-dom";
import { NOMS } from "../textes";

const VISITER = [
  { vers: "/musee", nom: "Les salles du musée" },
  { vers: "/scanner", nom: "Analyser un texte" },
  { vers: "/defi", nom: "Relever le défi" },
  { vers: "/archives", nom: "Les archives" },
  { vers: "/preuves", nom: "La carte des preuves" },
];

/** Pied de page : comme le dos d'un billet de musée. */
export default function PiedDePage() {
  return (
    <footer className="relative z-1 mt-auto border-t border-trait px-marge pt-12 pb-8 text-[0.95rem] text-os-3">
      <div className="grid gap-10 sm:grid-cols-3">
        <div>
          <p className="font-serif text-[1.3rem] text-os">{NOMS.site}</p>
          <p className="mt-2 max-w-xs leading-relaxed">
            Un musée des réussites humaines, où l’on apprend à vérifier avant de croire.
          </p>
        </div>

        <nav aria-label="Pied de page">
          <p className="font-medium text-os-2">Pour continuer la visite</p>
          <ul className="mt-3 grid gap-2">
            {VISITER.map((l) => (
              <li key={l.vers}>
                <Link to={l.vers} viewTransition className="transition-colors hover:text-os">
                  {l.nom}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="font-medium text-os-2">Avant de partir</p>
          <p className="mt-3 max-w-xs leading-relaxed">
            La prochaine fois qu’une information vous surprend, posez-vous une seule question :{" "}
            <em className="text-laiton-clair not-italic">qui l’a mesuré, et comment ?</em>
          </p>
        </div>
      </div>

      <p className="mt-10 border-t border-trait pt-5 text-[0.85rem]">
        Imaginé et construit en une nuit par l’équipe X_men, pour la Nuit de l’Info {new Date().getFullYear()}.
      </p>
    </footer>
  );
}