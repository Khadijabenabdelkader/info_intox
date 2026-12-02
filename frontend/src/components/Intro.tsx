import { useEffect, useState } from "react";

/** Ouverture du coffre : le compteur remonte jusqu'en 2046, puis la porte s'efface. */
export default function Intro({ onFin }: { onFin: () => void }) {
  const [annee, setAnnee] = useState(2026);
  const [ouverte, setOuverte] = useState(false);

  useEffect(() => {
    const debut = performance.now();
    let raf = 0;
    const tic = (t: number) => {
      const k = Math.min(1, (t - debut) / 1700);
      setAnnee(2026 + Math.round((1 - (1 - k) ** 3) * 20));
      if (k < 1) raf = requestAnimationFrame(tic);
      else setOuverte(true);
    };
    raf = requestAnimationFrame(tic);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!ouverte) return;
    const t = window.setTimeout(onFin, 1700);
    return () => window.clearTimeout(t);
  }, [ouverte, onFin]);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") onFin();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onFin]);

  return (
    // L'iris : un masque radial dont le rayon (--trou) s'ouvre à la fin du compte.
    <div
      className={`fixed inset-0 z-100 grid place-items-center bg-onyx [-webkit-mask:radial-gradient(circle_at_50%_50%,transparent_var(--trou),#000_calc(var(--trou)_+_1px))] [mask:radial-gradient(circle_at_50%_50%,transparent_var(--trou),#000_calc(var(--trou)_+_1px))] ${
        ouverte ? "animate-ouvrir" : ""
      }`}
    >
      <div className="relative grid aspect-square w-[min(74vmin,560px)] place-items-center" aria-hidden="true">
        <span
          className={`absolute inset-0 rounded-full border border-trait transition-[scale,rotate,opacity] duration-[1.6s,1.6s,1.2s] ease-theatral ${
            ouverte ? "scale-150 rotate-40 opacity-0" : ""
          }`}
        />
        <span
          className={`absolute inset-[16%] rounded-full border border-dashed border-laiton/35 transition-[scale,rotate,opacity] duration-[1.6s,1.6s,1.2s] ease-theatral ${
            ouverte ? "scale-180 -rotate-120 opacity-0" : ""
          }`}
        />
        <span className="absolute inset-[5%] animate-tourner-lent rounded-full bg-[repeating-conic-gradient(var(--color-os-3)_0_0.35deg,transparent_0.35deg_6deg)] [-webkit-mask:radial-gradient(closest-side,transparent_92%,#000_93%)] [mask:radial-gradient(closest-side,transparent_92%,#000_93%)]" />
        <span
          className={`absolute inset-[9%] rounded-full border-2 ${
            ouverte
              ? "scale-140 border-laiton opacity-0 transition-[scale,opacity] duration-1000 ease-theatral"
              : "animate-tourner-arc border-transparent border-t-laiton"
          }`}
        />
        <div className="grid justify-items-center gap-[0.6rem] text-center">
          <span className="font-mono text-etiquette tracking-[0.2em] text-os-3 uppercase">
            Ouverture du coffre
          </span>
          <span className="font-serif text-compteur tabular-nums">{annee}</span>
          <span
            className="h-px w-28 origin-left bg-laiton"
            style={{ transform: `scaleX(${(annee - 2026) / 20})` }}
          />
        </div>
      </div>
      <p className="absolute bottom-10 left-marge font-mono text-etiquette tracking-[0.2em] text-os-3 uppercase">
        Niveau −3 · Accès visiteurs · Nuit de l’Info
      </p>
      <button
        className="absolute right-marge bottom-8 cursor-pointer border-b border-trait py-[0.6rem] font-mono text-etiquette tracking-etiquette text-os-2 uppercase transition-colors duration-300 hover:border-laiton hover:text-os"
        onClick={onFin}
      >
        Passer l’ouverture
      </button>
    </div>
  );
}
