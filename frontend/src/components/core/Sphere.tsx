import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { IdInvention } from "./inventions";

/** Coquille holographique : lumière de bord (Fresnel), additive, sans écrire la profondeur. */
function Coquille() {
  const materiau = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { couleur: { value: new THREE.Color("#5fe3ff") } },
        vertexShader: /* glsl */ `
          varying vec3 vNormale; varying vec3 vVue;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormale = normalize(normalMatrix * normal);
            // Normalisation sûre : si la caméra coïncide avec le sommet, -mv.xyz est nul
            // et normalize() diviserait par zéro. Résultat identique dans tous les autres cas.
            vVue = -mv.xyz * inversesqrt(max(dot(mv.xyz, mv.xyz), 1e-12));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 couleur; varying vec3 vNormale; varying vec3 vVue;
          void main() {
            // pow() n'est pas défini pour une base négative : l'arrondi peut porter |dot| au-delà de 1.
            float f = pow(clamp(1.0 - abs(dot(vNormale, vVue)), 0.0, 1.0), 2.6);
            gl_FragColor = vec4(couleur * (0.12 + f * 1.5), 0.06 + f * 0.85);
          }`,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  return (
    <mesh material={materiau}>
      <sphereGeometry args={[1, 64, 48]} />
    </mesh>
  );
}

// Matériaux des miniatures : un hologramme doré et cyan, lumineux par lui-même.
const OR = { color: "#f1d08c", emissive: "#d6ad5f", emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.3 };
const CYAN = { color: "#bff4ff", emissive: "#5fe3ff", emissiveIntensity: 0.9, metalness: 0.2, roughness: 0.4 };

const FORMES: Record<IdInvention, ReactNode> = {
  fusee: (
    <group scale={0.95}>
      <mesh><cylinderGeometry args={[0.05, 0.05, 0.22, 16]} /><meshStandardMaterial {...OR} /></mesh>
      <mesh position={[0, 0.15, 0]}><coneGeometry args={[0.05, 0.1, 16]} /><meshStandardMaterial {...CYAN} /></mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[Math.cos((i * 2 * Math.PI) / 3) * 0.06, -0.09, Math.sin((i * 2 * Math.PI) / 3) * 0.06]} rotation={[0, -(i * 2 * Math.PI) / 3, 0]}>
          <boxGeometry args={[0.05, 0.07, 0.008]} />
          <meshStandardMaterial {...OR} />
        </mesh>
      ))}
      <mesh position={[0, -0.15, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.035, 0.08, 12]} /><meshStandardMaterial {...CYAN} /></mesh>
    </group>
  ),
  architecture: (
    <group>
      <mesh position={[0, -0.09, 0]}><boxGeometry args={[0.26, 0.025, 0.16]} /><meshStandardMaterial {...OR} /></mesh>
      {[-0.09, -0.03, 0.03, 0.09].map((x) => (
        <mesh key={x} position={[x, 0, 0.04]}><cylinderGeometry args={[0.012, 0.012, 0.16, 10]} /><meshStandardMaterial {...CYAN} /></mesh>
      ))}
      <mesh position={[0, 0.1, 0]} rotation={[0, 0, 0]} scale={[1, 0.45, 0.62]}>
        <cylinderGeometry args={[0.15, 0.15, 0.26, 3, 1]} />
        <meshStandardMaterial {...OR} />
      </mesh>
    </group>
  ),
  microscope: (
    <group>
      <mesh position={[0, -0.1, 0]}><boxGeometry args={[0.14, 0.022, 0.1]} /><meshStandardMaterial {...OR} /></mesh>
      <mesh position={[-0.04, -0.01, 0]} rotation={[0, 0, 0.25]}><boxGeometry args={[0.025, 0.18, 0.04]} /><meshStandardMaterial {...OR} /></mesh>
      <mesh position={[0.02, 0.04, 0]} rotation={[0, 0, -0.35]}><cylinderGeometry args={[0.022, 0.03, 0.17, 14]} /><meshStandardMaterial {...CYAN} /></mesh>
      <mesh position={[0.03, -0.045, 0]}><boxGeometry args={[0.09, 0.01, 0.07]} /><meshStandardMaterial {...CYAN} /></mesh>
    </group>
  ),
  satellite: (
    <group rotation={[0.3, 0, 0.2]}>
      <mesh><boxGeometry args={[0.07, 0.07, 0.09]} /><meshStandardMaterial {...OR} /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.13, 0, 0]}><boxGeometry args={[0.16, 0.005, 0.07]} /><meshStandardMaterial {...CYAN} /></mesh>
      ))}
      <mesh position={[0, 0.07, 0]}><cylinderGeometry args={[0.004, 0.004, 0.08, 6]} /><meshStandardMaterial {...OR} /></mesh>
      <mesh position={[0, 0.11, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.035, 0.025, 16, 1, true]} /><meshStandardMaterial {...OR} side={THREE.DoubleSide} /></mesh>
    </group>
  ),
  ordinateur: (
    <group>
      <mesh position={[0, 0.03, 0]}><boxGeometry args={[0.2, 0.13, 0.015]} /><meshStandardMaterial {...OR} /></mesh>
      <mesh position={[0, 0.03, 0.009]}><planeGeometry args={[0.175, 0.105]} /><meshStandardMaterial {...CYAN} /></mesh>
      <mesh position={[0, -0.06, 0]}><boxGeometry args={[0.03, 0.05, 0.02]} /><meshStandardMaterial {...OR} /></mesh>
      <mesh position={[0, -0.09, 0.05]}><boxGeometry args={[0.18, 0.012, 0.07]} /><meshStandardMaterial {...OR} /></mesh>
    </group>
  ),
};

const ORDRE: IdInvention[] = ["fusee", "satellite", "microscope", "ordinateur", "architecture"];

/** Points lumineux en orbite autour de la sphère (un seul objet Points, très léger). */
function Orbites({ compact, calme }: { compact: boolean; calme: boolean }) {
  const groupe = useRef<THREE.Points>(null);
  const geometrie = useMemo(() => {
    const n = compact ? 140 : 260;
    const pos = new Float32Array(n * 3);
    const couleurs = new Float32Array(n * 3);
    const cyan = new THREE.Color("#5fe3ff"), or = new THREE.Color("#f1d08c");
    const plans = [new THREE.Euler(0.4, 0, 0.2), new THREE.Euler(-0.5, 0.6, 0), new THREE.Euler(1.2, -0.3, 0.4)];
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const plan = plans[i % plans.length];
      const a = (i / n) * Math.PI * 2 * 7 + i * 0.37;
      const r = 1.32 + ((i * 37) % 23) / 100;
      v.set(Math.cos(a) * r, Math.sin(i * 1.7) * 0.03, Math.sin(a) * r).applyEuler(plan);
      pos.set([v.x, v.y, v.z], i * 3);
      (i % 4 === 0 ? or : cyan).toArray(couleurs, i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(couleurs, 3));
    return g;
  }, [compact]);
  useFrame((_, dt) => {
    if (groupe.current && !calme) groupe.current.rotation.y += dt * 0.05;
  });
  return (
    <points ref={groupe} geometry={geometrie}>
      <pointsMaterial size={0.035} vertexColors transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
}

function Miniature({
  id,
  angle,
  hauteur,
  active,
  inspectee,
  masquee,
  onChoisir,
  onSurvol,
  enregistrer,
}: {
  id: IdInvention;
  angle: number;
  hauteur: number;
  active: boolean;
  inspectee: boolean;
  masquee: boolean;
  onChoisir: (id: IdInvention) => void;
  onSurvol: (id: IdInvention | null, objet: THREE.Object3D | null) => void;
  enregistrer: (id: IdInvention, objet: THREE.Object3D | null) => void;
}) {
  const [survol, setSurvol] = useState(false);
  const objet = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    const o = objet.current;
    if (!o) return;
    o.rotation.y += dt * (inspectee ? 0.9 : 0.6);
    const cible = inspectee ? 2.4 : survol || active ? 1.45 : 1;
    o.scale.setScalar(THREE.MathUtils.damp(o.scale.x, cible, 6, dt));
    const h = halo.current;
    if (h) {
      const visible = survol || active;
      const m = h.material as THREE.MeshBasicMaterial;
      m.opacity = THREE.MathUtils.damp(m.opacity, visible ? 0.85 : 0, 8, dt);
      h.rotation.z += dt * 1.2;
      h.scale.setScalar(o.scale.x);
    }
  });
  return (
    <group position={[Math.cos(angle) * 0.56, hauteur, Math.sin(angle) * 0.56]} visible={!masquee}>
      {/* Halo lumineux de survol et de sélection */}
      <mesh ref={halo}>
        <torusGeometry args={[0.19, 0.006, 8, 64]} />
        <meshBasicMaterial color="#5fe3ff" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <group
        ref={(o) => {
          objet.current = o;
          enregistrer(id, o);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setSurvol(true);
          onSurvol(id, objet.current);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setSurvol(false);
          onSurvol(null, null);
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          e.stopPropagation();
          onChoisir(id);
        }}
      >
        {FORMES[id]}
        {/* Zone de clic plus large que la miniature */}
        <mesh visible={false}>
          <sphereGeometry args={[0.16, 8, 8]} />
        </mesh>
      </group>
    </group>
  );
}

export default function SphereMemoire({
  selection,
  inspection,
  onChoisir,
  onSurvol,
  enregistrer,
  calme,
  compact,
}: {
  selection: IdInvention | null;
  /** Invention observée de près : elle grandit, les autres s'effacent. */
  inspection: IdInvention | null;
  onChoisir: (id: IdInvention) => void;
  onSurvol: (id: IdInvention | null, objet: THREE.Object3D | null) => void;
  enregistrer: (id: IdInvention, objet: THREE.Object3D | null) => void;
  calme: boolean;
  compact: boolean;
}) {
  const interieur = useRef<THREE.Group>(null);
  const anneaux = useRef<THREE.Group>(null);
  const maille = useMemo(() => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.01, 2)), []);
  useFrame((_, dt) => {
    if (calme) return;
    // La sphère se fige quand une invention est choisie : elle reste face à la caméra.
    if (interieur.current && !selection) interieur.current.rotation.y += dt * 0.16;
    if (anneaux.current) {
      anneaux.current.rotation.y -= dt * 0.08;
      anneaux.current.rotation.z += dt * 0.03;
    }
  });

  return (
    <group position={[0, 1.78, -0.12]}>
      <Coquille />
      <lineSegments geometry={maille}>
        <lineBasicMaterial color="#5fe3ff" transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>

      <group ref={anneaux}>
        <mesh rotation={[Math.PI / 2.3, 0, 0]}>
          <torusGeometry args={[1.14, 0.0045, 8, 160]} />
          <meshBasicMaterial color="#f1d08c" transparent opacity={0.75} />
        </mesh>
        <mesh rotation={[0.4, 0.9, 0]}>
          <torusGeometry args={[1.24, 0.003, 8, 160]} />
          <meshBasicMaterial color="#5fe3ff" transparent opacity={0.55} />
        </mesh>
      </group>
      <Orbites compact={compact} calme={calme} />

      {/* Noyau lumineux de la mémoire */}
      <mesh visible={!inspection}>
        <sphereGeometry args={[0.1, 24, 24]} />
        <meshBasicMaterial color="#e9fbff" />
      </mesh>
      <pointLight color="#5fe3ff" intensity={7} distance={4.5} decay={2} />

      <group ref={interieur}>
        {ORDRE.map((id, i) => (
          <Miniature
            key={id}
            id={id}
            angle={(i / ORDRE.length) * Math.PI * 2}
            hauteur={[0.28, -0.05, 0.22, -0.3, 0.02][i]}
            active={selection === id}
            inspectee={inspection === id}
            masquee={!!inspection && inspection !== id}
            onChoisir={onChoisir}
            onSurvol={onSurvol}
            enregistrer={enregistrer}
          />
        ))}
      </group>

      {!calme && <Sparkles count={compact ? 30 : 60} scale={1.7} size={2.2} speed={0.35} color="#5fe3ff" opacity={0.8} />}
    </group>
  );
}
