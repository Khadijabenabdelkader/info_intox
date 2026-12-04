import { useEffect, useState } from "react";
import { changementAnalyses, lireAnalyses, type AnalyseSauvegardee } from "./analysesSauvegardees";

function lire(): AnalyseSauvegardee[] {
  try { return lireAnalyses(); } catch { return []; }
}

export function useAnalysesSauvegardees() {
  const [analyses, setAnalyses] = useState(lire);
  useEffect(() => {
    const actualiser = () => setAnalyses(lire());
    window.addEventListener(changementAnalyses, actualiser);
    window.addEventListener("storage", actualiser);
    return () => {
      window.removeEventListener(changementAnalyses, actualiser);
      window.removeEventListener("storage", actualiser);
    };
  }, []);
  return analyses;
}