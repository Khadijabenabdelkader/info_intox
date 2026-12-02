import { useEffect } from "react";
import { Link } from "react-router-dom";
import { entrer, entrerFleche, entrerTexte, surtitre } from "../styles";

export default function Perdu() {
  useEffect(() => {
    document.title = "Salle introuvable — TIME VAULT 2046";
  }, []);
  return (
    <main
      id="contenu"
      className="relative z-1 grid min-h-svh max-w-[70rem] content-center gap-6 px-marge py-24"
    >
      <p className={surtitre}>Erreur 404 · Couloir non cartographié</p>
      <h1 className="font-serif text-perdu">
        Cette salle n’existe <em className="text-laiton-clair">pas encore.</em>
      </h1>
      <p className="text-os-2">Peut-être en 2047. En attendant, le hall vous attend.</p>
      <Link to="/" viewTransition className={`${entrer} max-w-[22rem]`}>
        <span className={entrerTexte}>Retour au hall</span>
        <span className={entrerFleche} aria-hidden="true">
          →
        </span>
      </Link>
    </main>
  );
}
