import { Component, lazy, Suspense, useState, type ReactNode } from "react";
import Artefact from "../Artefact";
import type { IdInvention } from "./inventions";

// Three.js et React Three Fiber ne sont chargés que sur l'accueil, dans un fichier à part.
const HumanityCore = lazy(() => import("./HumanityCore"));

function webglDisponible() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Repli élégant : la sculpture CSS du musée, si la 3D est indisponible. */
function Repli({ message }: { message?: string }) {
  return (
    <div className="grid size-full place-items-center">
      <div className="grid justify-items-center gap-4">
        <Artefact id="humanity-core" taille="hero" />
        {message && <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">{message}</p>}
      </div>
    </div>
  );
}

class Garde extends Component<{ children: ReactNode }, { erreur: boolean }> {
  state = { erreur: false };
  static getDerivedStateFromError() {
    return { erreur: true };
  }
  render() {
    return this.state.erreur ? <Repli message="Vue 3D indisponible sur cet appareil" /> : this.props.children;
  }
}

interface Props {
  selection: IdInvention | null;
  inspection: IdInvention | null;
  onChoisir: (id: IdInvention) => void;
  onReinitialiser: () => void;
  calme: boolean;
  compact: boolean;
}

export default function Scene(props: Props) {
  const [webgl] = useState(webglDisponible);
  if (!webgl) return <Repli message="Vue 3D indisponible sur cet appareil" />;
  return (
    <Garde>
      <Suspense
        fallback={
          <div className="grid size-full place-items-center">
            <p className="animate-clignote font-mono text-micro tracking-catalogue text-cyan uppercase">Assemblage du Cœur de l’Humanité…</p>
          </div>
        }
      >
        <HumanityCore {...props} />
      </Suspense>
    </Garde>
  );
}
