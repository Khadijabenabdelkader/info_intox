import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { mouvementReduit } from "../outils";

type Taille = "hero" | "salle" | "vitrine";

/** Côté de la scène 3D selon l'emplacement, du mobile au grand écran. */
const TAILLES: Record<Taille, string> = {
  hero: "[--s:min(86vw,480px)] lg:[--s:min(64vh,46vw,620px)]",
  salle: "[--s:min(80vw,420px)] lg:[--s:min(54vh,40vw,470px)]",
  vitrine: "[--s:min(74vw,420px)] lg:[--s:min(56vh,36vw,520px)]",
};

interface Forme {
  ailettes: number[];
  anneaux: number[];
  depart: number;
}

/** Chaque pièce reçoit une sculpture unique, dérivée de son identifiant. */
function formeDepuis(id: string): Forme {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const r = (k: number) => ((h >>> k) & 0xff) / 255;
  const n = 10 + Math.round(r(3) * 8);
  const freq = 1 + r(11) * 2.5;
  const phase = r(19) * Math.PI;
  return {
    ailettes: Array.from({ length: n }, (_, i) =>
      +(0.34 + 0.46 * ((Math.sin((i / n) * Math.PI * 2 * freq + phase) + 1) / 2)).toFixed(3),
    ),
    anneaux: r(5) > 0.5 ? [0.3, 0.62] : [0.22, 0.48, 0.7],
    depart: Math.round(r(27) * 360),
  };
}

export default function Artefact({
  id,
  taille = "salle",
  manipulable = false,
}: {
  id: string;
  taille?: Taille;
  manipulable?: boolean;
}) {
  const forme = useMemo(() => formeDepuis(id), [id]);
  const scene = useRef<HTMLDivElement>(null);
  const rotor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scene.current;
    const ro = rotor.current;
    if (!el || !ro) return;
    const calme = mouvementReduit();
    let ry = forme.depart;
    let rx = -16;
    let cibleX = -16;
    let elan = 0;
    let visible = true;
    let raf = 0;
    let saisie: { x: number; y: number; ry: number; rx: number; dernierX: number } | null = null;

    const boucle = () => {
      raf = requestAnimationFrame(boucle);
      if (!visible) return;
      if (!saisie) {
        ry += (calme ? 0 : 0.1) + elan;
        elan *= 0.94;
      }
      rx += (cibleX - rx) * 0.07;
      ro.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    };
    raf = requestAnimationFrame(boucle);

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(el);

    const survol = (e: PointerEvent) => {
      if (saisie || e.pointerType !== "mouse") return;
      cibleX = -16 + (e.clientY / window.innerHeight - 0.5) * -14;
    };
    const presse = (e: PointerEvent) => {
      saisie = { x: e.clientX, y: e.clientY, ry, rx: cibleX, dernierX: e.clientX };
      el.setPointerCapture(e.pointerId);
      el.classList.add("is-saisi");
    };
    const glisse = (e: PointerEvent) => {
      if (!saisie) return;
      ry = saisie.ry + (e.clientX - saisie.x) * 0.45;
      cibleX = Math.max(-48, Math.min(18, saisie.rx - (e.clientY - saisie.y) * 0.3));
      elan = (e.clientX - saisie.dernierX) * 0.25;
      saisie.dernierX = e.clientX;
    };
    const lache = () => {
      saisie = null;
      el.classList.remove("is-saisi");
    };
    const clavier = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") elan -= 3;
      else if (e.key === "ArrowRight") elan += 3;
      else if (e.key === "ArrowUp") cibleX = Math.max(-48, cibleX - 6);
      else if (e.key === "ArrowDown") cibleX = Math.min(18, cibleX + 6);
      else return;
      e.preventDefault();
    };

    window.addEventListener("pointermove", survol, { passive: true });
    if (manipulable) {
      el.addEventListener("pointerdown", presse);
      el.addEventListener("pointermove", glisse);
      el.addEventListener("pointerup", lache);
      el.addEventListener("pointercancel", lache);
      el.addEventListener("keydown", clavier);
    }
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("pointermove", survol);
      el.removeEventListener("pointerdown", presse);
      el.removeEventListener("pointermove", glisse);
      el.removeEventListener("pointerup", lache);
      el.removeEventListener("pointercancel", lache);
      el.removeEventListener("keydown", clavier);
    };
  }, [forme, manipulable]);

  const n = forme.ailettes.length;
  // --s : côté de la scène, dont découlent toutes les mesures de la sculpture.
  const accessibilite = manipulable
    ? {
        tabIndex: 0,
        role: "img",
        "aria-label":
          "Pièce exposée en 3D. Faites-la pivoter en la faisant glisser ou avec les flèches du clavier.",
      }
    : { "aria-hidden": true };

  return (
    <div
      ref={scene}
      className={`relative size-(--s) touch-pan-y select-none perspective-[calc(var(--s)*3.2)] [--r:calc(var(--s)*0.27)] ${TAILLES[taille]} ${
        manipulable ? "cursor-grab [&.is-saisi]:cursor-grabbing" : ""
      }`}
      {...accessibilite}
    >
      <div className="absolute inset-0 animate-halo bg-[radial-gradient(circle_at_50%_58%,rgb(201_166_107/0.2),transparent_58%)]" />
      <div className="absolute inset-0 transform-3d transform-[rotateX(-16deg)]" ref={rotor}>
        {forme.ailettes.map((hauteur, i) => (
          <span
            key={i}
            className="absolute bottom-[20%] left-1/2 ml-[calc(-0.0425*var(--s))] h-[calc(var(--s)*var(--h)*0.8)] w-[calc(var(--s)*0.085)] origin-bottom animate-respirer border border-b-0 border-[rgb(232_205_150/0.32)] bg-[linear-gradient(to_top,rgb(201_166_107/0.55),rgb(236_230_216/0.1)_72%,rgb(236_230_216/0))] transform-[rotateY(var(--a))_translateZ(var(--r))] [animation-delay:calc(var(--i)*-0.55s)]"
            style={{ "--i": i, "--h": hauteur, "--a": `${(i * 360) / n}deg` } as CSSProperties}
          />
        ))}
        {forme.anneaux.map((y, i) => (
          <span
            key={`a${i}`}
            className="absolute bottom-[calc(20%+var(--y)*64%)] left-1/2 mb-[calc(-0.32*var(--s))] ml-[calc(-0.32*var(--s))] aspect-square w-[calc(var(--s)*0.64)] rounded-full border border-laiton/40 transform-[rotateX(90deg)]"
            style={{ "--y": y } as CSSProperties}
          />
        ))}
        {/* Noyau vermillon : deux plans croisés pour rester visible sous tous les angles */}
        <span className="absolute bottom-[20%] left-1/2 h-[62%] w-px bg-[linear-gradient(to_top,var(--color-vermillon),rgb(228_81_47/0))] shadow-[0_0_14px_rgb(228_81_47/0.7)] transform-3d after:absolute after:inset-0 after:[background:inherit] after:transform-[rotateY(90deg)]" />
      </div>
      <div className="absolute bottom-[12%] left-1/2 h-[16%] w-[82%] -translate-x-1/2 rounded-[50%] border border-os/9 bg-[radial-gradient(ellipse_at_center,rgb(232_205_150/0.22),transparent_68%)]" />
    </div>
  );
}
