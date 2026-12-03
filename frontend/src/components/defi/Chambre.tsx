import { Edges, Sparkles } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ORDRE_ZONES, ZONES, type Nature, type Zone } from "./architecte";

/**
 * LA CHAMBRE DES PREUVES — salle circulaire monumentale en 3D.
 * Chargée à part (import paresseux) : Three.js n'alourdit pas le reste du site.
 *
 * Modes :
 * - intro / salle : la chambre seule, la caméra s'approche ;
 * - decouverte : les fragments de preuve (une source réelle chacun) flottent autour du noyau ;
 * - architecture : les fragments rejoignent la colonne de leur zone justifiée (révélation).
 */

export type ModeChambre = "intro" | "salle" | "decouverte" | "architecture";

export interface FragmentChambre {
  id: string;
  nature: Nature;
  couleur: string;
  /** Zone justifiée par la fiche — utilisée seulement en mode architecture. */
  zone?: Zone;
}

interface Props {
  mode: ModeChambre;
  fragments: FragmentChambre[];
  survol: string | null;
  selection: string | null;
  onSurvol?: (id: string | null) => void;
  onChoisir?: (id: string) => void;
  /** prefers-reduced-motion : aucune animation autonome, transitions instantanées. */
  calme: boolean;
  interactif: boolean;
}

const RAYON = 2.6;
const SOL = -1.4;
const COLONNE_X: Record<Zone, number> = { soutient: -2.7, insuffisant: 0, contredit: 2.7 };

// ------------------------------------------------------------------ noyau holographique
function Noyau({ mode, calme }: { mode: ModeChambre; calme: boolean }) {
  const groupe = useRef<THREE.Group>(null);
  const coquille = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { couleur: { value: new THREE.Color("#5fe3ff") } },
        vertexShader: /* glsl */ `
          varying vec3 vNormale; varying vec3 vVue;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormale = normalize(normalMatrix * normal);
            vVue = -mv.xyz * inversesqrt(max(dot(mv.xyz, mv.xyz), 1e-12));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 couleur; varying vec3 vNormale; varying vec3 vVue;
          void main() {
            float f = pow(clamp(1.0 - abs(dot(vNormale, vVue)), 0.0, 1.0), 2.4);
            gl_FragColor = vec4(couleur * (0.1 + f * 1.4), 0.05 + f * 0.8);
          }`,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => coquille.dispose(), [coquille]);

  const cible = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    const g = groupe.current;
    if (!g) return;
    const archi = mode === "architecture";
    cible.set(0, archi ? 3.6 : 0.15, archi ? -2 : 0);
    const k = calme ? 1 : 1 - Math.exp(-dt * 2);
    g.position.lerp(cible, k);
    const s = archi ? 0.32 : 1;
    g.scale.lerp(cible.set(s, s, s), k);
    if (!calme) {
      g.rotation.y += dt * 0.15;
      g.children[1].rotation.x = Math.sin(state.clock.elapsedTime * 0.3) * 0.2;
    }
  });

  return (
    <group ref={groupe}>
      <mesh material={coquille}>
        <sphereGeometry args={[1, 48, 48]} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[1.18, 2]} />
        <meshBasicMaterial color="#5fe3ff" wireframe transparent opacity={0.16} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.22, 24, 24]} />
        <meshStandardMaterial color="#d6ad5f" emissive="#f1d08c" emissiveIntensity={1.4} />
      </mesh>
      <pointLight color="#5fe3ff" intensity={6} distance={9} />
    </group>
  );
}

// ------------------------------------------------------------------ architecture de la salle
function Salle() {
  const colonnes = useMemo(() => Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2), []);
  return (
    <group>
      {/* Sol métallique et cercles concentriques */}
      <mesh rotation-x={-Math.PI / 2} position-y={SOL}>
        <circleGeometry args={[11, 64]} />
        <meshStandardMaterial color="#070b16" metalness={0.7} roughness={0.45} />
      </mesh>
      {[1.6, 3.1, 4.8, 6.8, 9].map((r, i) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position-y={SOL + 0.01}>
          <ringGeometry args={[r, r + (i % 2 ? 0.012 : 0.025), 96]} />
          <meshBasicMaterial color={i % 2 ? "#d6ad5f" : "#5fe3ff"} transparent opacity={i % 2 ? 0.28 : 0.22} />
        </mesh>
      ))}
      {/* Mur circulaire */}
      <mesh position-y={2.5}>
        <cylinderGeometry args={[11.5, 11.5, 10, 64, 1, true]} />
        <meshBasicMaterial color="#060a14" side={THREE.BackSide} />
      </mesh>
      {/* Anneaux lumineux suspendus */}
      {[
        { y: 0.6, r: 10.8, c: "#5fe3ff", o: 0.35 },
        { y: 3.6, r: 10.8, c: "#d6ad5f", o: 0.45 },
        { y: 4.6, r: 4.2, c: "#d6ad5f", o: 0.3 },
      ].map((a) => (
        <mesh key={a.y} position-y={a.y} rotation-x={Math.PI / 2}>
          <torusGeometry args={[a.r, 0.018, 8, 160]} />
          <meshBasicMaterial color={a.c} transparent opacity={a.o} />
        </mesh>
      ))}
      {/* Colonnes de la rotonde */}
      {colonnes.map((a) => (
        <mesh key={a} position={[Math.cos(a) * 10.6, 2, Math.sin(a) * 10.6]} rotation-y={-a}>
          <boxGeometry args={[0.05, 7.5, 0.05]} />
          <meshBasicMaterial color="#123247" />
        </mesh>
      ))}
    </group>
  );
}

// ------------------------------------------------------------------ fragments de preuve
const GEOMETRIES: Record<Nature, () => THREE.BufferGeometry> = {
  etude: () => new THREE.OctahedronGeometry(0.36, 0),
  encyclopedie: () => new THREE.BoxGeometry(0.46, 0.6, 0.12),
  institution: () => new THREE.CylinderGeometry(0.36, 0.36, 0.08, 6).rotateX(Math.PI / 2),
  presse: () => new THREE.BoxGeometry(0.62, 0.42, 0.05),
  document: () => new THREE.BoxGeometry(0.42, 0.56, 0.03),
};

interface PropsFragment {
  f: FragmentChambre;
  rang: number;
  n: number;
  /** Rang dans la colonne de sa zone (mode architecture). */
  etage: number;
  mode: ModeChambre;
  survole: boolean;
  choisi: boolean;
  calme: boolean;
  interactif: boolean;
  onSurvol?: (id: string | null) => void;
  onChoisir?: (id: string) => void;
  registre: Map<string, THREE.Object3D>;
}

function Fragment({ f, rang, n, etage, mode, survole, choisi, calme, interactif, onSurvol, onChoisir, registre }: PropsFragment) {
  const groupe = useRef<THREE.Group>(null);
  const materiau = useRef<THREE.MeshStandardMaterial>(null);
  const geometrie = useMemo(() => GEOMETRIES[f.nature](), [f.nature]);
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  useEffect(() => {
    const g = groupe.current;
    if (g) registre.set(f.id, g);
    return () => {
      registre.delete(f.id);
    };
  }, [f.id, registre]);
  // Le curseur revient à la normale si le fragment disparaît pendant un survol.
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const angle = (rang / Math.max(1, n)) * Math.PI * 2 + Math.PI / 2;
  const cible = useMemo(() => new THREE.Vector3(), []);
  const echelle = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, dt) => {
    const g = groupe.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    if (mode === "architecture" && f.zone) cible.set(COLONNE_X[f.zone], SOL + 0.75 + etage * 0.85, 1.2);
    else if (mode === "decouverte") cible.set(Math.cos(angle) * RAYON, 0.2 + (calme ? 0 : Math.sin(t * 0.8 + rang * 1.7) * 0.12), Math.sin(angle) * RAYON);
    else cible.set(Math.cos(angle) * RAYON * 1.8, 4, Math.sin(angle) * RAYON * 1.8); // hors champ
    const k = calme ? 1 : 1 - Math.exp(-dt * 2.6);
    g.position.lerp(cible, k);
    const s = choisi ? 1.35 : survole ? 1.18 : 1;
    g.scale.lerp(echelle.set(s, s, s), calme ? 1 : 1 - Math.exp(-dt * 8));
    if (!calme) g.rotation.y += dt * (choisi ? 0.9 : 0.35);
    if (materiau.current) materiau.current.emissiveIntensity = choisi ? 1.4 : survole ? 1.1 : 0.35;
  });

  const survoler = (e: ThreeEvent<PointerEvent>, actif: boolean) => {
    if (!interactif) return;
    e.stopPropagation();
    onSurvol?.(actif ? f.id : null);
    document.body.style.cursor = actif ? "pointer" : "";
  };

  return (
    <group ref={groupe} position={[Math.cos(angle) * RAYON * 1.8, 4, Math.sin(angle) * RAYON * 1.8]}>
      <mesh
        geometry={geometrie}
        onPointerOver={(e) => survoler(e, true)}
        onPointerOut={(e) => survoler(e, false)}
        onClick={(e) => {
          if (!interactif) return;
          e.stopPropagation();
          onChoisir?.(f.id);
        }}
      >
        <meshStandardMaterial ref={materiau} color={f.couleur} emissive={f.couleur} emissiveIntensity={0.35} metalness={0.4} roughness={0.3} transparent opacity={0.82} />
        <Edges color={f.couleur} threshold={15} />
      </mesh>
      {(survole || choisi) && (
        <mesh rotation-x={-Math.PI / 2} position-y={-0.55}>
          <ringGeometry args={[0.44, 0.47, 64]} />
          <meshBasicMaterial color={f.couleur} transparent opacity={choisi ? 0.55 : 0.35} />
        </mesh>
      )}
    </group>
  );
}

// ------------------------------------------------------------------ colonnes de l'architecture finale
function Colonnes({ fragments, calme }: { fragments: FragmentChambre[]; calme: boolean }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const cible = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    ORDRE_ZONES.forEach((z, i) => {
      const m = refs.current[i];
      if (!m) return;
      const nb = fragments.filter((f) => f.zone === z).length;
      const h = Math.max(0.05, nb * 0.85 + 0.3);
      m.scale.lerp(cible.set(1, h, 1), calme ? 1 : 1 - Math.exp(-dt * 1.8));
      m.position.y = SOL + m.scale.y / 2;
    });
  });
  return (
    <group>
      {ORDRE_ZONES.map((z, i) => (
        <group key={z}>
          <mesh
            ref={(m) => {
              refs.current[i] = m;
            }}
            position={[COLONNE_X[z], SOL, 1.2]}
            scale={[1, 0.05, 1]}
          >
            <cylinderGeometry args={[0.55, 0.55, 1, 6, 1, true]} />
            <meshBasicMaterial color={ZONES[z].trait} transparent opacity={0.1} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[COLONNE_X[z], SOL + 0.02, 1.2]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.62, 0.7, 6]} />
            <meshBasicMaterial color={ZONES[z].trait} transparent opacity={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ------------------------------------------------------------------ caméra
function Regie({ mode, selection, calme, registre }: { mode: ModeChambre; selection: string | null; calme: boolean; registre: Map<string, THREE.Object3D> }) {
  const { camera } = useThree();
  const pos = useMemo(() => new THREE.Vector3(0, 2.6, 13), []);
  const regard = useMemo(() => new THREE.Vector3(), []);
  const vise = useMemo(() => new THREE.Vector3(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const balancier = calme ? 0 : Math.sin(t * 0.11) * 0.6;
    if (mode === "intro") pos.set(balancier, 2.8, 13.5);
    else if (mode === "salle") pos.set(balancier, 1.9, 9);
    else if (mode === "architecture") pos.set(balancier * 0.4, 1.3, 9.4);
    else pos.set(balancier * 0.6, 1.4, 7);
    vise.set(0, mode === "architecture" ? 0.4 : 0.1, 0);
    const choisi = selection ? registre.get(selection) : undefined;
    if (mode === "decouverte" && choisi) {
      // On se rapproche sans plonger : le fragment, amené devant à gauche, reste hors du panneau.
      choisi.getWorldPosition(tmp);
      vise.lerp(tmp, 0.35);
      pos.set(-0.3, 1.35, 6.8);
    }
    if (mode === "intro") vise.set(0, 1.4, 0);
    const k = calme ? 1 : 1 - Math.exp(-dt * 1.4);
    camera.position.lerp(pos, k);
    regard.lerp(vise, k);
    camera.lookAt(regard);
  });
  return null;
}

// ------------------------------------------------------------------ scène
function Anneau({ fragments, mode, calme, ...reste }: Omit<Props, "interactif"> & { interactif: boolean; registre: Map<string, THREE.Object3D> }) {
  const groupe = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = groupe.current;
    if (!g) return;
    // L'anneau des fragments tourne lentement ; il s'arrête sur une sélection et pour l'architecture finale.
    const choisi = fragments.findIndex((f) => f.id === reste.selection);
    if (mode === "architecture") g.rotation.y = calme ? 0 : g.rotation.y * Math.exp(-dt * 3);
    else if (mode === "decouverte" && choisi >= 0) {
      // angle monde = angle local − rotation : on vise « devant, un peu à gauche » (le panneau occupe la droite).
      const local = (choisi / Math.max(1, fragments.length)) * Math.PI * 2 + Math.PI / 2;
      const cible = local - (Math.PI / 2 + 0.55);
      const ecart = ((((cible - g.rotation.y) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      g.rotation.y += calme ? ecart : ecart * (1 - Math.exp(-dt * 3));
    } else if (!calme && !reste.survol) g.rotation.y += dt * 0.06;
  });
  const etages = useMemo(() => {
    const compte: Partial<Record<Zone, number>> = {};
    return fragments.map((f) => {
      const z = f.zone ?? "insuffisant";
      compte[z] = (compte[z] ?? 0) + 1;
      return compte[z]! - 1;
    });
  }, [fragments]);
  return (
    <group ref={groupe}>
      {fragments.map((f, i) => (
        <Fragment
          key={f.id}
          f={f}
          rang={i}
          n={fragments.length}
          etage={etages[i]}
          mode={mode}
          survole={reste.survol === f.id}
          choisi={reste.selection === f.id}
          calme={calme}
          interactif={reste.interactif}
          onSurvol={reste.onSurvol}
          onChoisir={reste.onChoisir}
          registre={reste.registre}
        />
      ))}
    </group>
  );
}

export default function Chambre(props: Props) {
  const registre = useMemo(() => new Map<string, THREE.Object3D>(), []);
  const { mode, calme, fragments, interactif } = props;
  return (
    <Canvas
      dpr={[1, 1.6]}
      camera={{ position: [0, 2.8, 13.5], fov: 42, near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ pointerEvents: interactif ? "auto" : "none" }}
      aria-hidden="true"
    >
      <fog attach="fog" args={["#05070d", 9, 24]} />
      <ambientLight intensity={0.35} />
      <spotLight position={[0, 9, 2]} angle={0.6} penumbra={0.8} intensity={40} color="#f1d08c" />
      <Salle />
      <Noyau mode={mode} calme={calme} />
      {mode === "architecture" && <Colonnes fragments={fragments} calme={calme} />}
      <Anneau {...props} registre={registre} interactif={interactif && mode === "decouverte"} />
      {!calme && <Sparkles count={70} scale={[14, 6, 14]} size={2.4} speed={0.25} color="#5fe3ff" opacity={0.6} position={[0, 1.5, 0]} />}
      <Regie mode={mode} selection={props.selection} calme={calme} registre={registre} />
    </Canvas>
  );
}
