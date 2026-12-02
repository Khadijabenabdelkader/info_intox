import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { pointAllume } from "../styles";

function heureDuCoffre() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `2046.${p(d.getMonth() + 1)}.${p(d.getDate())} — ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Lien de navigation : un filet de laiton se déroule sous le lien survolé ou actif. */
const lien =
  "relative font-mono text-[0.72rem] uppercase tracking-etiquette text-os-2 transition-colors duration-300 hover:text-os [&.active]:text-os after:absolute after:inset-x-0 after:-bottom-[0.4rem] after:h-px after:origin-right after:scale-x-0 after:bg-laiton after:transition-transform after:duration-500 after:ease-doux hover:after:origin-left hover:after:scale-x-100 [&.active]:after:origin-left [&.active]:after:scale-x-100";

export default function Entete() {
  const [heure, setHeure] = useState(heureDuCoffre);
  useEffect(() => {
    const t = window.setInterval(() => setHeure(heureDuCoffre()), 15000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-40 grid grid-cols-[1fr_auto] items-center gap-4 bg-[linear-gradient(to_bottom,rgb(14_13_11/0.97)_0%,rgb(14_13_11/0.9)_55%,rgb(14_13_11/0)_100%)] px-marge pt-5 pb-9 [view-transition-name:entete] lg:grid-cols-[1fr_auto_1fr]">
      <Link
        to="/"
        viewTransition
        className="group/marque inline-flex items-baseline gap-[0.45rem] justify-self-start font-mono text-xs font-medium uppercase tracking-[0.2em]"
        aria-label="TIME VAULT 2046, retour au hall"
      >
        <span
          className="relative size-[0.7rem] self-center rounded-full border border-laiton after:absolute after:inset-0.5 after:rounded-full after:bg-laiton after:transition-transform after:duration-600 after:ease-doux group-hover/marque:after:scale-30"
          aria-hidden="true"
        />
        <span className="hidden sm:inline">Time Vault</span>
        <em className="font-serif text-[1.35rem]/none tracking-normal text-laiton-clair normal-case italic">
          2046
        </em>
      </Link>
      <nav className="flex gap-[1.1rem] sm:gap-8" aria-label="Navigation principale">
        <NavLink to="/" end viewTransition className={lien}>
          Le hall
        </NavLink>
        
        <NavLink to="/scanner" viewTransition className={lien}>
          <span className="sm:hidden">Scanner</span>
          <span className="hidden sm:inline">Truth Scanner</span>
        </NavLink>
        <NavLink to="/preuves" viewTransition className={lien}>
          <span className="sm:hidden">Preuves</span>
          <span className="hidden sm:inline">Evidence Map</span>
        </NavLink>
      </nav>
      <p
        className="hidden justify-self-end font-mono text-etiquette tracking-[0.12em] text-os-3 tabular-nums lg:block"
        aria-label="Heure du musée"
      >
        <span className={pointAllume} aria-hidden="true" />
        {heure}
      </p>
    </header>
  );
}
