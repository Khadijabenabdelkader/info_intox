import { m } from "framer-motion";
import { Component, lazy, Suspense, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ModeChambre, FragmentChambre } from "./Chambre";

// Three.js n'est chargé que si la chambre 3D est réellement affichée.
const Chambre = lazy(() => import("./Chambre"));

/** Décor de repli : les anneaux orbitaux de la salle des défis, en CSS. */
export function AnneauxCSS({ intensite = 1 }: { intensite?: number }) {
  return (
    <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-1/2" aria-hidden="true" style={{ opacity: intensite }}>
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
  );
}

class Garde extends Component<{ children: ReactNode }, { erreur: boolean }> {
  state = { erreur: false };
  static getDerivedStateFromError() {
    return { erreur: true };
  }
  render() {
    return this.state.erreur ? <AnneauxCSS /> : this.props.children;
  }
}

interface Props {
  troisD: boolean;
  mode: ModeChambre;
  fragments: FragmentChambre[];
  survol: string | null;
  selection: string | null;
  onSurvol?: (id: string | null) => void;
  onChoisir?: (id: string) => void;
  calme: boolean;
  interactif: boolean;
  /** Atténue la chambre derrière une interface dense (classement, rapport). */
  voile?: number;
}

/**
 * La chambre, en fond plein écran : 3D si possible, anneaux CSS sinon. Rendue dans <body>
 * (portail) : aucun ancêtre animé (transform, filter) ne peut décaler ce calque fixe.
 */
export default function FondChambre({ troisD, voile = 0, ...props }: Props) {
  return createPortal(
    <div className="fixed inset-0 z-0" style={{ pointerEvents: props.interactif && troisD ? "auto" : "none" }}>
      {troisD ? (
        <Garde>
          <Suspense fallback={<AnneauxCSS />}>
            <Chambre {...props} />
          </Suspense>
        </Garde>
      ) : (
        <AnneauxCSS />
      )}
      <div className="pointer-events-none absolute inset-0 bg-onyx transition-opacity duration-700" style={{ opacity: voile }} aria-hidden="true" />
    </div>,
    document.body,
  );
}
