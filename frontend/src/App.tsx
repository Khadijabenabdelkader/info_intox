import { useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Ambiance from "./components/Ambiance";
import Entete from "./components/Entete";
import PiedDePage from "./components/PiedDePage";
import Intro from "./components/Intro";
import { useRevelations } from "./hooks";
import { mouvementReduit } from "./outils";
import Home from "./pages/Home";
import Perdu from "./pages/Perdu";
import Salle from "./pages/Salle";
import Scanner from "./pages/Scanner";
import Musee from "./pages/Musee";
import ExpositionPersonnelle from "./pages/ExpositionPersonnelle";
import MuseeArchive from "./pages/MuseeArchive";
import Challenge from "./pages/Challenge";
import Archives from "./pages/Archives";
import Preuves from "./pages/Preuves";
import ConservateurButton from "./components/ConservateurButton";
import CarteInventions from "./pages/CarteInventions";
import Visite from "./pages/Visite";

/** /challenge → /defi, avec la même sélection (?fiche=…&affirmation=…). */
function VersDefi() {
  const { search } = useLocation();
  return <Navigate to={`/defi${search}`} replace />;
}

const CLE_ENTREE = "tv2046-entree";

export default function App() {
  const [intro, setIntro] = useState(
    () => !sessionStorage.getItem(CLE_ENTREE) && !mouvementReduit(),
  );
  const { pathname, hash } = useLocation();
  useRevelations();

  const entrer = useCallback(() => {
    sessionStorage.setItem(CLE_ENTREE, "1");
    setIntro(false);
  }, []);

  // Les animations d'arrivée du hall attendent que la porte s'ouvre.
  useEffect(() => {
    document.documentElement.dataset.entree = intro ? "attente" : "ok";
  }, [intro]);

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <>
      <a
        href="#contenu"
        className="fixed top-3 left-3 z-200 translate-y-[-200%] bg-os px-4 py-[0.6rem] font-mono text-xs font-medium uppercase tracking-[0.12em] text-onyx focus:translate-y-0"
      >
        Aller au contenu
      </a>
      <Ambiance />
      <Entete />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/musee" element={<Musee />} />
        <Route path="/musee/visite" element={<CarteInventions />} />
        <Route path="/musee/visite/:id" element={<Visite />} />
        
        <Route path="/musee/exposition/:id" element={<ExpositionPersonnelle />} />
        <Route path="/musee/musees/:id" element={<MuseeArchive />} />
        <Route path="/scanner" element={<Scanner />} />
        <Route path="/defi" element={<Challenge />} />
        {/* Ancienne adresse de la salle des défis : redirigée, paramètres conservés. */}
        <Route path="/challenge" element={<VersDefi />} />
        <Route path="/archives" element={<Archives />} />
        <Route path="/archives/:id" element={<Archives />} />
        <Route path="/preuves" element={<Preuves />} />
        <Route path="/preuves/:id" element={<Preuves />} />
        <Route path="/salle/:id" element={<Salle />} />
        <Route path="*" element={<Perdu />} />
      </Routes>
      <PiedDePage />
<ConservateurButton />
      {intro && <Intro onFin={entrer} />}    </>);
}
