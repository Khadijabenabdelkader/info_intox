/**
 * Motifs de classes Tailwind partagés entre plusieurs composants.
 * Ce sont des chaînes complètes (et non construites) pour que Tailwind les détecte.
 */

/** Étiquette de catalogue : mono, capitales, très espacée. */
export const surtitreBase = "font-mono text-etiquette/[1.4] font-medium uppercase tracking-etiquette";
export const surtitre = `${surtitreBase} text-laiton`;

/** Ligne d'inventaire d'un cartel (N° à gauche, mention à droite). */
export const cartelInv =
  "flex justify-between font-mono text-[0.68rem] uppercase tracking-catalogue text-os-3";

/** Élément révélé au défilement : useRevelations() lui ajoute .is-in. */
export const revele =
  "translate-y-9 opacity-0 transition-[opacity,translate] duration-[1s,1.3s] ease-doux [&.is-in]:translate-y-0 [&.is-in]:opacity-100 motion-reduce:translate-y-0";

/** Bloc du hall qui apparaît après l'ouverture du coffre. */
export const arrivee = "opacity-0 entree:animate-apparaitre";

export const chargement =
  "animate-clignote py-16 font-mono text-[0.8rem] uppercase tracking-[0.12em] text-os-3";

const point = "mr-[0.6em] inline-block size-1.5 rounded-full align-[0.1em]";
export const pointAllume = `${point} animate-pouls bg-laiton-clair`;
export const pointEteint = `${point} bg-vermillon`;

export const retour =
  "font-mono text-etiquette uppercase tracking-catalogue text-os-2 transition-colors duration-300 hover:text-laiton-clair";

/** Lien « Entrer » : un rideau couleur os monte sous le texte au survol. */
export const entrer =
  "group relative isolate mt-10 flex items-center justify-between overflow-hidden border-y border-trait py-[1.1rem] font-mono text-xs font-medium uppercase tracking-etiquette before:absolute before:inset-0 before:-z-10 before:translate-y-[101%] before:bg-os before:transition-transform before:duration-600 before:ease-doux hover:before:translate-y-0 focus-visible:before:translate-y-0";
export const entrerTexte =
  "relative transition-[color,translate] duration-[0.4s,0.6s] ease-doux group-hover:translate-x-[0.9rem] group-hover:text-onyx group-focus-visible:text-onyx";
export const entrerFleche =
  "relative font-sans text-[1.1rem] transition-[color,translate] duration-[0.4s,0.6s] ease-doux group-hover:-translate-x-[0.9rem] group-hover:text-onyx group-focus-visible:text-onyx";
