import { Environment, Float, Lightformer, Line, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Hand, Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import * as THREE from "three";
import { ETIQUETTES, INVENTIONS, type IdInvention } from "./inventions";
import Main from "./Main";
import SphereMemoire from "./Sphere";

// Centre de la sphère dans le repère des étiquettes (groupe décalé de -0.2 en y).
const CENTRE_SPHERE: [number, number, number] = [0, 1.58, -0.12];
const VISEE = new THREE.Vector3(0.25, 0.95, 0);
const POSITION_INITIALE = new THREE.Vector3(0.4, 2.1, 8.6);
const DISTANCE_INITIALE = POSITION_INITIALE.distanceTo(VISEE);
const DISTANCE_CHOIX = 3.3;
const DISTANCE_INSPECTION = 1.7;
const ZOOM_MIN = 0.62;
const ZOOM_MAX = 1.25;
const REPRISE_AUTO_MS = 4000;

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;

/** Parallaxe douce : la sculpture suit le pointeur, avec amortissement. */
function Parallaxe({ children, calme, actif }: { children: ReactNode; calme: boolean; actif: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame((etat, dt) => {
    if (!g.current || calme) return;
    const k = actif ? 1 : 0;
    g.current.rotation.y = THREE.MathUtils.damp(g.current.rotation.y, etat.pointer.x * 0.12 * k, 3, dt);
    g.current.rotation.x = THREE.MathUtils.damp(g.current.rotation.x, -etat.pointer.y * 0.04 * k, 3, dt);
  });
  return <group ref={g}>{children}</group>;
}

/** Lumière de proximité : la main s'éclaire quand le curseur s'en approche. */
function LumiereDeProximite({ calme }: { calme: boolean }) {
  const lumiere = useRef<THREE.PointLight>(null);
  const centre = useRef(new THREE.Vector3());
  useFrame(({ pointer, camera }, dt) => {
    const l = lumiere.current;
    if (!l) return;
    centre.current.set(0, 0.6, 0.3).project(camera);
    const d = Math.hypot(pointer.x - centre.current.x, pointer.y - centre.current.y);
    const cible = calme ? 0 : Math.max(0, 1 - d / 0.55) * 9;
    l.intensity = THREE.MathUtils.damp(l.intensity, cible, 5, dt);
  });
  return <pointLight ref={lumiere} position={[0.2, 0.9, 1.4]} color="#9fefff" intensity={0} distance={4} decay={2} />;
}

/** Socle holographique : anneaux concentriques d'où s'élève l'avant-bras. */
function Socle() {
  return (
    <group position={[0.85, -1.62, 0]}>
      {[1.3, 1.85, 2.4].map((r, i) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[r, r + (i === 0 ? 0.03 : 0.012), 96]} />
          <meshBasicMaterial color={i === 1 ? "#f1d08c" : "#5fe3ff"} transparent opacity={0.5 - i * 0.12} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.3, 64]} />
        <meshBasicMaterial color="#5fe3ff" transparent opacity={0.06} />
      </mesh>
    </group>
  );
}

type Paire = [THREE.Object3D | null, HTMLElement | null];

/** Projette des points 3D sur l'écran et y place des éléments DOM, à chaque image. */
function Projecteur({ paires }: { paires: () => Paire[] }) {
  const [v] = useState(() => new THREE.Vector3());
  useFrame(({ camera, size }) => {
    for (const [o, el] of paires()) {
      if (!el) continue;
      if (!o || !o.visible) {
        el.style.opacity = "0";
        continue;
      }
      o.getWorldPosition(v).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = v.z < 1 ? "1" : "0";
    }
  });
  return null;
}

/**
 * Régie de caméra : vol amorti vers l'invention choisie, plus près en inspection,
 * retour à la vue d'ensemble, zoom par boutons. Elle ne travaille que lorsqu'une
 * consigne change, puis rend la main aux contrôles du visiteur.
 */
function Regie({
  controles,
  cible,
  distance,
  version,
  retour,
  calme,
}: {
  controles: RefObject<OrbitControlsImpl | null>;
  cible: () => THREE.Vector3 | null;
  distance: number;
  version: number;
  retour: boolean;
  calme: boolean;
}) {
  const { camera } = useThree();
  const anime = useRef(false);
  const vue = useRef(-1);
  const [direction] = useState(() => new THREE.Vector3());
  const [destination] = useState(() => new THREE.Vector3());
  useFrame((_, dt) => {
    const c = controles.current;
    if (!c) return;
    if (vue.current !== version) {
      vue.current = version;
      anime.current = true;
    }
    if (!anime.current) return;
    const t = cible() ?? VISEE;
    // Retour : direction d'origine ; sinon on garde l'angle de vue choisi par le visiteur.
    if (retour) direction.copy(POSITION_INITIALE).sub(VISEE).normalize();
    else direction.copy(camera.position).sub(c.target).normalize();
    destination.copy(t).addScaledVector(direction, distance);
    const k = calme ? 1 : 1 - Math.exp(-3.2 * dt);
    c.target.lerp(t, k);
    camera.position.lerp(destination, k);
    c.update();
    if (c.target.distanceTo(t) < 0.005 && camera.position.distanceTo(destination) < 0.01) anime.current = false;
  });
  return null;
}

interface Props {
  selection: IdInvention | null;
  inspection: IdInvention | null;
  onChoisir: (id: IdInvention) => void;
  /** Libère l'invention choisie (appelé par « Réinitialiser la vue »). */
  onReinitialiser: () => void;
  calme: boolean;
  compact: boolean;
}

/** La scène 3D : main sculpturale, sphère de mémoire, étiquettes, socle, commandes. */
export default function HumanityCore({ selection, inspection, onChoisir, onReinitialiser, calme, compact }: Props) {
  const conteneur = useRef<HTMLDivElement>(null);
  const controles = useRef<OrbitControlsImpl | null>(null);
  const [visible, setVisible] = useState(true);
  const aller = useNavigate();

  // Commandes du visiteur
  const [explorer, setExplorer] = useState(!compact); // sur mobile, activé à la demande
  const [autoRotation, setAutoRotation] = useState(!calme);
  const [zoom, setZoom] = useState(1);
  const [retour, setRetour] = useState(true);
  const [version, setVersion] = useState(0);
  const reprise = useRef<number | undefined>(undefined);

  // Ancres 3D et éléments DOM associés (étiquettes + infobulle de survol).
  const ancres = useRef<(THREE.Object3D | null)[]>([]);
  const elements = useRef<(HTMLElement | null)[]>([]);
  const ancreInfo = useRef<THREE.Object3D | null>(null);
  const bulle = useRef<HTMLDivElement | null>(null);
  const miniatures = useRef(new Map<IdInvention, THREE.Object3D>());
  const paires = useCallback(
    (): Paire[] => [...ETIQUETTES.map((_, i): Paire => [ancres.current[i] ?? null, elements.current[i] ?? null]), [ancreInfo.current, bulle.current]],
    [],
  );
  const [survol, setSurvol] = useState<IdInvention | null>(null);
  const [etiquetteActive, setEtiquetteActive] = useState<string | null>(null);

  // Cible de la caméra : l'invention choisie (position réelle dans la scène), sinon la sculpture.
  const vise = selection ?? inspection;
  const cible = useCallback(() => {
    if (!vise) return null;
    const o = miniatures.current.get(vise);
    return o ? o.getWorldPosition(new THREE.Vector3()) : null;
  }, [vise]);
  const distance = inspection ? DISTANCE_INSPECTION : selection ? DISTANCE_CHOIX : DISTANCE_INITIALE * zoom;

  // Chaque changement de consigne relance un vol de caméra.
  const relancer = (retourVue = false) => {
    setRetour(retourVue);
    setVersion((v) => v + 1);
  };
  const [consigne, setConsigne] = useState(`${selection}|${inspection}`);
  if (consigne !== `${selection}|${inspection}`) {
    setConsigne(`${selection}|${inspection}`);
    setRetour(!selection && !inspection);
    setVersion((v) => v + 1);
  }

  // Pas d'auto-rotation pendant une sélection ; reprise après un temps d'inactivité.
  useEffect(() => {
    const c = controles.current;
    if (c) c.autoRotate = autoRotation && !selection && !calme;
  }, [autoRotation, selection, calme, explorer]);
  const debutInteraction = () => {
    window.clearTimeout(reprise.current);
    if (controles.current) controles.current.autoRotate = false;
  };
  const finInteraction = () => {
    window.clearTimeout(reprise.current);
    reprise.current = window.setTimeout(() => {
      if (controles.current) controles.current.autoRotate = autoRotation && !selection && !calme;
    }, REPRISE_AUTO_MS);
  };
  useEffect(() => () => window.clearTimeout(reprise.current), []);

  // On ne rend la scène que lorsqu'elle est à l'écran et que l'onglet est actif.
  useEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    let aLEcran = true;
    const maj = () => setVisible(aLEcran && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      aLEcran = e.isIntersecting;
      maj();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", maj);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", maj);
    };
  }, []);

  const changerZoom = (pas: number) => {
    setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, +(z + pas).toFixed(2))));
    relancer(false);
  };
  const reinitialiser = () => {
    setZoom(1);
    onReinitialiser();
    relancer(true);
  };

  const ouvrirEtiquette = (vers: string, id: string) => {
    setEtiquetteActive(id);
    window.setTimeout(() => aller(vers, { viewTransition: true }), calme ? 0 : 420);
  };

  const bouton =
    "grid size-9 cursor-pointer place-items-center border border-cyan/40 bg-onyx/70 text-cyan-pale backdrop-blur-sm transition-[background-color,border-color,box-shadow] duration-300 hover:border-cyan hover:bg-cyan/10 hover:shadow-[0_0_18px_rgb(95_227_255/0.35)] disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div ref={conteneur} className="relative size-full">
      <Canvas
        frameloop={visible ? "always" : "never"}
        dpr={[1, compact ? 1.5 : 1.75]}
        camera={{ position: POSITION_INITIALE.toArray(), fov: 38 }}
        gl={{ antialias: true, powerPreference: "high-performance", alpha: true }}
        onCreated={({ camera }) => camera.lookAt(VISEE)}
        onPointerMissed={() => (document.body.style.cursor = "")}
        style={{ touchAction: explorer ? "none" : "pan-y" }}
      >
        <ambientLight intensity={0.35} color="#8fb4ff" />
        <directionalLight position={[-3.5, 5, 4]} intensity={2.4} color="#ffe2b0" />
        <directionalLight position={[4, 2.5, -3.5]} intensity={2.2} color="#5fe3ff" />
        <LumiereDeProximite calme={calme} />
        {/* Reflets métalliques : environnement généré localement, sans fichier HDR distant. */}
        <Environment resolution={128}>
          <Lightformer intensity={2.2} color="#5fe3ff" position={[4, 2, -3]} scale={[6, 1.2, 1]} />
          <Lightformer intensity={1.8} color="#f1d08c" position={[-4, 3, 3]} scale={[4, 4, 1]} />
          <Lightformer intensity={0.6} color="#3b5bff" position={[0, -3, 2]} scale={[8, 1, 1]} />
        </Environment>

        {explorer && (
          <OrbitControls
            ref={controles}
            target={VISEE.toArray()}
            enablePan={false}
            enableZoom={compact}
            enableDamping
            dampingFactor={0.08}
            rotateSpeed={0.55}
            minDistance={1.4}
            maxDistance={DISTANCE_INITIALE * ZOOM_MAX}
            minPolarAngle={Math.PI * 0.22}
            maxPolarAngle={Math.PI * 0.62}
            autoRotateSpeed={0.35}
            onStart={debutInteraction}
            onEnd={finInteraction}
          />
        )}
        <Regie controles={controles} cible={cible} distance={distance} version={version} retour={retour} calme={calme} />

        <Parallaxe calme={calme} actif={!selection}>
          <group position={[0, -0.2, 0]}>
            <Main compact={compact} />
            <SphereMemoire
              selection={selection}
              inspection={inspection}
              onChoisir={onChoisir}
              onSurvol={(id, objet) => {
                ancreInfo.current = objet;
                setSurvol(id);
              }}
              enregistrer={(id, o) => {
                if (o) miniatures.current.set(id, o);
              }}
              calme={calme}
              compact={compact}
            />
            <Socle />
            {!compact &&
              ETIQUETTES.map((e, i) => (
                <group key={e.id} visible={!selection}>
                  <Line points={[e.position, CENTRE_SPHERE]} color="#5fe3ff" lineWidth={1} transparent opacity={0.22} dashed dashSize={0.08} gapSize={0.08} />
                  <Float speed={calme ? 0 : 1.4} rotationIntensity={0} floatIntensity={calme ? 0 : 0.6} floatingRange={[-0.08, 0.08]}>
                    <object3D
                      position={e.position}
                      ref={(o) => {
                        ancres.current[i] = o;
                      }}
                    />
                  </Float>
                </group>
              ))}
          </group>
        </Parallaxe>
        <Projecteur paires={paires} />
      </Canvas>

      {/* Calque DOM : étiquettes flottantes et infobulle, placées par projection. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {!compact &&
          ETIQUETTES.map((e, i) => {
            const active = etiquetteActive === e.id;
            return (
              <button
                key={e.id}
                ref={(el) => {
                  elements.current[i] = el;
                }}
                type="button"
                data-etiquette={e.id}
                aria-pressed={active}
                aria-describedby={`etiquette-${e.id}`}
                onClick={() => ouvrirEtiquette(e.vers, e.id)}
                className={`group pointer-events-auto absolute top-0 left-0 w-max cursor-pointer text-left opacity-0 transition-opacity duration-500 ${
                  selection ? "invisible" : ""
                }`}
              >
                <span
                  className={`block border px-4 py-2.5 backdrop-blur-md transition-[border-color,box-shadow,background-color,translate] duration-500 ease-doux group-hover:-translate-y-1 group-hover:border-cyan group-hover:shadow-[0_0_40px_rgb(95_227_255/0.45)] group-focus-visible:border-cyan ${
                    active
                      ? "border-cyan bg-cyan/15 shadow-[0_0_50px_rgb(95_227_255/0.6)]"
                      : "border-cyan/45 bg-onyx/60 shadow-[0_0_30px_rgb(95_227_255/0.18)]"
                  }`}
                >
                  <span className="block font-mono text-[10px] tracking-[0.28em] text-cyan/80 uppercase">
                    0{i + 1} · {active ? "Ouverture…" : e.legende}
                  </span>
                  <span className="mt-0.5 block font-serif text-[22px] leading-none text-os italic group-hover:text-cyan-pale">{e.titre}</span>
                </span>
                {/* Petite fenêtre holographique au survol */}
                <span
                  id={`etiquette-${e.id}`}
                  className="mt-2 block max-w-60 translate-y-1 border-l border-cyan/60 bg-onyx/80 px-3 py-2 text-[12px]/snug text-os-2 opacity-0 backdrop-blur-sm transition-[opacity,translate] duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
                >
                  {e.description}
                </span>
              </button>
            );
          })}
        <div
          ref={bulle}
          role="status"
          className="absolute top-0 left-0 w-max -translate-y-10 border border-cyan/60 bg-onyx/85 px-3 py-1.5 font-mono text-[11px] tracking-[0.14em] text-cyan-pale uppercase opacity-0 shadow-[0_0_24px_rgb(95_227_255/0.35)] backdrop-blur-sm transition-opacity duration-200"
        >
          {survol && (
            <>
              {INVENTIONS[survol].nom}
              <span className="ml-2 text-cyan/70">{selection === survol ? "· sélectionnée" : "· cliquer pour explorer"}</span>
            </>
          )}
        </div>
      </div>

      {/* Commandes de la vue 3D */}
      <div className="absolute right-marge bottom-6 z-10 flex items-center gap-2 lg:right-auto lg:bottom-9 lg:left-[calc(var(--spacing-marge)-30vw)]" role="toolbar" aria-label="Commandes de la vue 3D">
        {compact && (
          <button
            type="button"
            onClick={() => setExplorer((e) => !e)}
            aria-pressed={explorer}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 border px-3 font-mono text-micro tracking-catalogue uppercase backdrop-blur-sm transition-colors ${
              explorer ? "border-cyan bg-cyan/15 text-cyan-pale" : "border-cyan/40 bg-onyx/70 text-os-2"
            }`}
          >
            <Hand size={14} aria-hidden="true" />
            {explorer ? "Exploration 3D active" : "Explorer en 3D"}
          </button>
        )}
        {!compact && (
          <>
            <button type="button" className={bouton} onClick={() => changerZoom(-0.12)} disabled={!!selection || zoom <= ZOOM_MIN} aria-label="Rapprocher la vue" title="Rapprocher">
              <Plus size={15} aria-hidden="true" />
            </button>
            <button type="button" className={bouton} onClick={() => changerZoom(0.12)} disabled={!!selection || zoom >= ZOOM_MAX} aria-label="Éloigner la vue" title="Éloigner">
              <Minus size={15} aria-hidden="true" />
            </button>
          </>
        )}
        {!calme && (
          <button
            type="button"
            className={bouton}
            onClick={() => setAutoRotation((a) => !a)}
            aria-pressed={autoRotation}
            aria-label={autoRotation ? "Suspendre la rotation automatique" : "Reprendre la rotation automatique"}
            title={autoRotation ? "Suspendre la rotation" : "Reprendre la rotation"}
          >
            {autoRotation ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          </button>
        )}
        <button type="button" className={`${bouton} group`} onClick={reinitialiser} aria-label="Réinitialiser la vue 3D" title="Réinitialiser la vue">
          <RotateCcw size={14} className="transition-transform duration-500 group-hover:-rotate-180" aria-hidden="true" />
        </button>
        {!compact && (
          <p className="ml-3 hidden font-mono text-micro tracking-catalogue text-os-3 uppercase xl:block">
            Glissez pour tourner · cliquez une invention
          </p>
        )}
      </div>
    </div>
  );
}
