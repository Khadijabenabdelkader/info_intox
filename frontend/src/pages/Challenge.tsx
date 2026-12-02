import { m } from "framer-motion";
import { ArrowRight, Brain, Lock } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { surtitre } from "../styles";
import { NOMS, titrePage } from "../textes";

/**
 * Challenge Your Brain : la salle existe dans le parcours, mais le module n'est pas
 * encore développé. Elle l'annonce honnêtement, sans quiz factice.
 */
export default function Challenge() {
  useEffect(() => {
    document.title = titrePage(NOMS.defi);
  }, []);

  return (
    <main id="contenu" className="relative z-1 grid min-h-svh place-items-center overflow-hidden px-marge pt-28 pb-20">
      {/* Anneaux holographiques en rotation lente */}
      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-1/2" aria-hidden="true">
        {[34, 48, 64].map((t, i) => (
          <m.span
            key={t}
            className={`absolute top-1/2 left-1/2 block -translate-1/2 rounded-full border ${i === 1 ? "border-dashed border-laiton/30" : "border-cyan/20"}`}
            style={{ width: `${t}rem`, height: `${t}rem` }}
            animate={{ rotate: i % 2 ? -360 : 360 }}
            transition={{ duration: 60 + i * 30, repeat: Infinity, ease: "linear" }}
          />
        ))}
      </div>

      <m.section
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative max-w-2xl text-center"
        aria-labelledby="challenge-titre"
      >
        <span className="mx-auto grid size-20 place-items-center rounded-full border border-cyan/50 bg-onyx/60 text-cyan shadow-[0_0_50px_rgb(95_227_255/0.25)]">
          <Brain size={30} strokeWidth={1.3} aria-hidden="true" />
        </span>
        <p className={`${surtitre} mt-8`}>Défiez votre esprit critique · Niveau −1</p>
        <h1 id="challenge-titre" className="mt-4 font-serif text-salle">
          La salle des <em className="text-laiton-clair">défis</em>
        </h1>
        <p className="mx-auto mt-6 max-w-lg text-os-2">
          Ici, le visiteur s’entraînera à distinguer une affirmation documentée d’une promesse sans preuve. La salle est en
          cours d’aménagement : aucun défi n’est encore ouvert.
        </p>
        <p className="mt-8 inline-flex items-center gap-2 border border-trait px-4 py-2 font-mono text-micro tracking-catalogue text-os-3 uppercase">
          <Lock size={12} aria-hidden="true" /> Salle en préparation
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <Link
            to="/scanner"
            viewTransition
            className="group inline-flex items-center gap-3 border border-cyan/60 px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette text-cyan-pale uppercase transition-colors duration-500 hover:bg-cyan/10"
          >
            En attendant : examiner une affirmation
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>
      </m.section>
    </main>
  );
}
