import { AnimatePresence, m } from "framer-motion";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { pointAllume } from "../styles";
import { NOMS } from "../textes";

function heureDuCoffre() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `2046.${p(d.getMonth() + 1)}.${p(d.getDate())} — ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const LIENS = [
  { vers: "/musee", nom: NOMS.musee, sous: "La galerie des pièces" },
  { vers: "/preuves", nom: NOMS.archives, sous: NOMS.carte },
  { vers: "/scanner", nom: NOMS.analyseur, sous: "Le laboratoire" },
  { vers: "/challenge", nom: NOMS.defi, sous: "Salle en préparation" },
];

/** Lien de navigation : un filet lumineux se déroule sous le lien survolé ou actif. */
const lien =
  "relative font-mono text-[0.72rem] uppercase tracking-etiquette text-os-2 transition-colors duration-300 hover:text-os [&.active]:text-cyan-pale after:absolute after:inset-x-0 after:-bottom-[0.4rem] after:h-px after:origin-right after:scale-x-0 after:bg-[linear-gradient(90deg,var(--color-cyan),var(--color-laiton))] after:transition-transform after:duration-500 after:ease-doux hover:after:origin-left hover:after:scale-x-100 [&.active]:after:origin-left [&.active]:after:scale-x-100";

export default function Entete() {
  const [heure, setHeure] = useState(heureDuCoffre);
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setHeure(heureDuCoffre()), 15000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!ouvert) return;
    const fermer = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [ouvert]);

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 grid grid-cols-[1fr_auto] items-center gap-4 bg-[linear-gradient(to_bottom,rgb(5_7_13/0.97)_0%,rgb(5_7_13/0.88)_55%,rgb(5_7_13/0)_100%)] px-marge pt-5 pb-9 [view-transition-name:entete] lg:grid-cols-[1fr_auto_1fr]">
        <Link
          to="/"
          viewTransition
          onClick={() => setOuvert(false)}
          className="group/marque inline-flex items-baseline gap-[0.45rem] justify-self-start font-mono text-xs font-medium tracking-[0.2em] uppercase"
          aria-label={`${NOMS.site}, retour au Cœur de l’Humanité`}
        >
          <span
            className="relative size-[0.7rem] self-center rounded-full border border-cyan shadow-[0_0_12px_rgb(95_227_255/0.6)] after:absolute after:inset-0.5 after:rounded-full after:bg-cyan after:transition-transform after:duration-600 after:ease-doux group-hover/marque:after:scale-30"
            aria-hidden="true"
          />
          <span>Time Vault</span>
          <em className="font-serif text-[1.35rem]/none tracking-normal text-laiton-clair normal-case italic">2046</em>
        </Link>

        <nav className="hidden gap-8 lg:flex" aria-label="Navigation principale">
          {LIENS.map((l) => (
            <NavLink key={l.vers} to={l.vers} viewTransition className={lien}>
              {l.nom}
            </NavLink>
          ))}
        </nav>

        <p className="hidden justify-self-end font-mono text-etiquette tracking-[0.12em] text-os-3 tabular-nums lg:block" aria-label="Heure du musée">
          <span className={pointAllume} aria-hidden="true" />
          {heure}
        </p>

        <button
          type="button"
          onClick={() => setOuvert((o) => !o)}
          aria-expanded={ouvert}
          aria-controls="menu-mobile"
          className="inline-flex cursor-pointer items-center gap-2 justify-self-end border border-trait px-3 py-2 font-mono text-micro tracking-catalogue text-os-2 uppercase transition-colors hover:border-cyan hover:text-os lg:hidden"
        >
          {ouvert ? <X size={14} aria-hidden="true" /> : <Menu size={14} aria-hidden="true" />}
          {ouvert ? "Fermer" : "Menu"}
        </button>
      </header>

      {/* Menu plein écran (mobile et tablette) */}
      <AnimatePresence>
        {ouvert && (
          <m.nav
            id="menu-mobile"
            aria-label="Navigation principale"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="fixed inset-0 z-30 flex flex-col justify-center bg-onyx/95 px-marge backdrop-blur-xl lg:hidden"
          >
            <ol className="grid gap-2">
              {LIENS.map((l, i) => (
                <m.li
                  key={l.vers}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.06 * i, duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
                >
                  <NavLink
                    to={l.vers}
                    viewTransition
                    onClick={() => setOuvert(false)}
                    className="group flex items-baseline gap-4 border-b border-trait py-4 [&.active]:text-cyan-pale"
                  >
                    <span className="font-mono text-micro text-cyan">0{i + 1}</span>
                    <span className="font-serif text-[2.6rem]/none">{l.nom}</span>
                    <span className="ml-auto hidden font-mono text-micro tracking-catalogue text-os-3 uppercase sm:inline">{l.sous}</span>
                  </NavLink>
                </m.li>
              ))}
            </ol>
            <p className="mt-10 font-mono text-micro tracking-catalogue text-os-3 tabular-nums">
              <span className={pointAllume} aria-hidden="true" />
              {heure}
            </p>
          </m.nav>
        )}
      </AnimatePresence>
    </>
  );
}
