import { useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Search } from "lucide-react";
import VaultVerifier from "./VaultVerifier";

/** Bouton flottant du Conservateur de la Vérité : ouvre le dialogue d'analyse, sur toutes les pages. */
export default function ConservateurButton() {
  const [open, setOpen] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={bouton} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        className="vault-launcher fixed right-6 bottom-6 z-50 inline-flex items-center gap-2 border border-gold bg-ink/90 px-4 py-3 font-sans text-sm font-medium leading-tight text-ivory shadow-[0_0_20px_#c9a96133] backdrop-blur transition-shadow hover:shadow-[0_0_33px_#c9a96175] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e6ca88]">
        <Search size={17} aria-hidden="true" /> Le Conservateur
      </button>
      {/* Le focus revient au bouton une fois le dialogue réellement fermé (après l'animation de
          sortie) : tant que le dialogue modal est ouvert, le reste de la page est inerte. */}
      <AnimatePresence onExitComplete={() => bouton.current?.focus()}>
        {open && <VaultVerifier onClose={() => setOpen(false)} />}
      </AnimatePresence>
    </>
  );
}
