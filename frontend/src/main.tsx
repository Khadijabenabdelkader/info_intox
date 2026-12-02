import { domMax, LazyMotion } from "framer-motion";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      {/* Framer Motion en mode léger (domMax : animations de mise en page incluses, pour les ouvertures de fiches). */}
      <LazyMotion features={domMax} strict>
        <App />
      </LazyMotion>
    </BrowserRouter>
  </StrictMode>,
);
