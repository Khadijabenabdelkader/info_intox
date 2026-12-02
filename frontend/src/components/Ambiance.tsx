import { useEffect, useRef } from "react";
import { mouvementReduit } from "../outils";

/** Poussière en suspension dans les faisceaux de lumière, et lumière qui suit le visiteur. */
export default function Ambiance() {
  const toile = useRef<HTMLCanvasElement>(null);
  const lumiere = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = toile.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const calme = mouvementReduit();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    let raf = 0;
    const grains = Array.from({ length: window.innerWidth < 700 ? 34 : 70 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.4 + Math.random() * 1.3,
      v: 0.00004 + Math.random() * 0.00012,
      o: Math.random() * Math.PI * 2,
    }));
    const dimension = () => {
      w = c.width = Math.round(window.innerWidth * dpr);
      h = c.height = Math.round(window.innerHeight * dpr);
      if (calme) dessiner(0);
    };
    const dessiner = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const g of grains) {
        if (!calme) {
          g.y -= g.v;
          g.x += Math.sin(t * 0.0002 + g.o) * 0.00006;
          if (g.y < -0.02) {
            g.y = 1.02;
            g.x = Math.random();
          }
        }
        const a = 0.16 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.0012 + g.o));
        // Poussière mêlée : or métallique et lumière cyan.
        ctx.fillStyle = g.o > Math.PI ? `rgba(95, 227, 255, ${(a * 0.9).toFixed(3)})` : `rgba(241, 208, 140, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(g.x * w, g.y * h, g.r * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const boucle = (t: number) => {
      dessiner(t);
      raf = requestAnimationFrame(boucle);
    };
    dimension();
    if (!calme) raf = requestAnimationFrame(boucle);
    const visibilite = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !calme) raf = requestAnimationFrame(boucle);
    };
    window.addEventListener("resize", dimension);
    document.addEventListener("visibilitychange", visibilite);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", dimension);
      document.removeEventListener("visibilitychange", visibilite);
    };
  }, []);

  useEffect(() => {
    const l = lumiere.current;
    if (!l || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    const bouge = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          l.style.setProperty("--mx", `${x}px`);
          l.style.setProperty("--my", `${y}px`);
          l.classList.add("is-active");
        });
    };
    window.addEventListener("pointermove", bouge, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", bouge);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
      {/* Faisceaux de lumière tombant des puits du plafond */}
      <div className="absolute inset-x-[-20%] inset-y-[-10%] animate-balancement bg-[linear-gradient(104deg,transparent_32%,rgb(95_227_255/0.05)_39%,transparent_47%),linear-gradient(97deg,transparent_58%,rgb(241_208_140/0.03)_63%,transparent_69%)] mask-[linear-gradient(to_bottom,#000_10%,transparent_85%)]" />
      <canvas ref={toile} className="absolute inset-0 size-full" />
      {/* Lumière qui suit le visiteur ; le JS ajoute .is-active au premier mouvement */}
      <div
        ref={lumiere}
        className="absolute inset-0 bg-[radial-gradient(560px_circle_at_var(--mx,50%)_var(--my,50%),rgb(214_173_95/0.085),transparent_65%)] opacity-0 transition-opacity duration-1200 [&.is-active]:opacity-100"
      />
    </div>
  );
}
