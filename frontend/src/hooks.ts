import { useEffect, type RefObject } from "react";

const borne = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Écrit la progression de défilement d'un élément dans la variable CSS --p (0 → 1).
 * « traverse » : de l'entrée par le bas à la sortie par le haut.
 * « epingle »  : pendant qu'un enfant sticky reste épinglé.
 */
export function useProgression(
  ref: RefObject<HTMLElement | null>,
  mode: "traverse" | "epingle" = "traverse",
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const maj = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p =
        mode === "traverse"
          ? (vh - r.top) / (vh + r.height)
          : -r.top / Math.max(1, r.height - vh);
      el.style.setProperty("--p", borne(p).toFixed(4));
    };
    const demande = () => {
      if (!raf) raf = requestAnimationFrame(maj);
    };
    maj();
    window.addEventListener("scroll", demande, { passive: true });
    window.addEventListener("resize", demande);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", demande);
      window.removeEventListener("resize", demande);
    };
  }, [ref, mode]);
}

/** Révèle chaque [data-reveal] lorsqu'il entre dans le champ, y compris ceux ajoutés plus tard. */
export function useRevelations() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entrees) => {
        for (const e of entrees) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    const scanner = () =>
      document
        .querySelectorAll("[data-reveal]:not(.is-in)")
        .forEach((el) => io.observe(el));
    scanner();
    const mo = new MutationObserver(scanner);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);
}
