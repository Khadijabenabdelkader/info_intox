import { RoundedBox } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";

/**
 * La main sculpturale : un squelette de métal bleu nuit, recouvert de fragments
 * d'inventions (engrenages, livres, circuits, roues, ampoules) répartis à la surface
 * par échantillonnage, et d'une double hélice d'ADN autour de l'avant-bras.
 * Tout est statique : les matrices sont calculées une seule fois au montage.
 */

const MAT_SQUELETTE = { color: "#111c36", metalness: 0.85, roughness: 0.32 };

// --------------------------------------------------------------------------- géométries de fragments

function geometrieEngrenage() {
  const dents = 10;
  const forme = new THREE.Shape();
  for (let i = 0; i < dents * 2; i++) {
    const r = i % 2 ? 0.5 : 0.68;
    const a0 = (i / (dents * 2)) * Math.PI * 2;
    const a1 = ((i + 1) / (dents * 2)) * Math.PI * 2;
    if (i === 0) forme.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
    forme.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
    forme.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
  }
  const trou = new THREE.Path();
  trou.absarc(0, 0, 0.2, 0, Math.PI * 2, true);
  forme.holes.push(trou);
  const g = new THREE.ExtrudeGeometry(forme, { depth: 0.22, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.scale(0.14, 0.14, 0.14);
  return g;
}

// setRandomGenerator existe dans three (MeshSurfaceSampler.js) mais manque aux types @types/three.
type Echantillonneur = MeshSurfaceSampler & { setRandomGenerator(f: () => number): MeshSurfaceSampler };

type Genre = "engrenage" | "livre" | "circuit" | "roue" | "ampoule";

const FRAGMENTS: Record<Genre, { part: number; geometrie: () => THREE.BufferGeometry; materiau: THREE.MeshStandardMaterialParameters }> = {
  engrenage: { part: 0.27, geometrie: geometrieEngrenage, materiau: { color: "#d6ad5f", metalness: 1, roughness: 0.28 } },
  livre: { part: 0.24, geometrie: () => new THREE.BoxGeometry(0.15, 0.06, 0.11), materiau: { color: "#c79a52", metalness: 0.55, roughness: 0.5 } },
  circuit: {
    part: 0.24,
    geometrie: () => new THREE.BoxGeometry(0.11, 0.012, 0.11),
    materiau: { color: "#0a1c2c", emissive: "#5fe3ff", emissiveIntensity: 0.22, metalness: 0.8, roughness: 0.3 },
  },
  roue: { part: 0.17, geometrie: () => new THREE.TorusGeometry(0.06, 0.017, 6, 16).rotateX(Math.PI / 2), materiau: { color: "#f1d08c", metalness: 1, roughness: 0.22 } },
  ampoule: { part: 0.08, geometrie: () => new THREE.SphereGeometry(0.042, 10, 10), materiau: { color: "#fff3cf", emissive: "#f1d08c", emissiveIntensity: 1.6 } },
};
const GENRES = Object.keys(FRAGMENTS) as Genre[];

/** Générateur pseudo-aléatoire déterministe : la sculpture est identique à chaque visite. */
function alea(graine: number) {
  let s = graine >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function aire(g: THREE.BufferGeometry) {
  const p = g.getAttribute("position");
  const idx = g.getIndex();
  const n = idx ? idx.count : p.count;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let s = 0;
  for (let i = 0; i < n; i += 3) {
    const [i0, i1, i2] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
    a.fromBufferAttribute(p, i0);
    b.fromBufferAttribute(p, i1);
    c.fromBufferAttribute(p, i2);
    s += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return s;
}

// --------------------------------------------------------------------------- squelette


/** Un doigt : phalanges chaînées, chacune légèrement recourbée vers la sphère. */
function Doigt({
  position,
  rotation = [0, 0, 0],
  longueurs,
  rayon,
  courbures,
  enregistrer,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  longueurs: number[];
  rayon: number;
  courbures: number[];
  enregistrer: (m: THREE.Mesh | null) => void;
}) {
  const segment = (i: number): ReactNode =>
    i >= longueurs.length ? null : (
      <group rotation={[courbures[i], 0, 0]}>
        <mesh ref={enregistrer} position={[0, 0, -longueurs[i] / 2]} rotation={[-Math.PI / 2, 0, 0]} userData={{ poids: 1.8 }}>
          <capsuleGeometry args={[rayon * (1 - i * 0.1), longueurs[i], 6, 14]} />
          <meshStandardMaterial {...MAT_SQUELETTE} />
        </mesh>
        <group position={[0, 0, -longueurs[i]]}>{segment(i + 1)}</group>
      </group>
    );
  return (
    <group position={position} rotation={rotation}>
      {segment(0)}
    </group>
  );
}

export default function Main({ compact = false }: { compact?: boolean }) {
  const racine = useRef<THREE.Group>(null);
  const surfaces = useRef<THREE.Mesh[]>([]);
  const instances = useRef<Partial<Record<Genre, THREE.InstancedMesh>>>({});
  const adn = useRef<THREE.InstancedMesh>(null);
  const total = compact ? 420 : 760;

  const enregistrer = (m: THREE.Mesh | null) => {
    if (m && !surfaces.current.includes(m)) surfaces.current.push(m);
  };

  const geometries = useMemo(
    () => Object.fromEntries(GENRES.map((g) => [g, FRAGMENTS[g].geometrie()])) as Record<Genre, THREE.BufferGeometry>,
    [],
  );
  const compte = useMemo(
    () => Object.fromEntries(GENRES.map((g) => [g, Math.round(total * FRAGMENTS[g].part)])) as Record<Genre, number>,
    [total],
  );

  // Avant-bras : du poignet vers le bas ; la main tournée, il file en bas à droite.
  const bras = useMemo(() => {
    const debut = new THREE.Vector3(0, 0.38, 0.7);
    const fin = new THREE.Vector3(0, -1.55, 1.85);
    const dir = fin.clone().sub(debut);
    const longueur = dir.length();
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    return { debut, dir, longueur, milieu: debut.clone().add(fin).multiplyScalar(0.5), q };
  }, []);

  // Fragments : échantillonnés une fois sur toutes les surfaces du squelette.
  useLayoutEffect(() => {
    const r = racine.current;
    if (!r) return;
    r.updateMatrixWorld(true);
    const versRacine = new THREE.Matrix4().copy(r.matrixWorld).invert();
    const hasard = alea(2046);
    const zones = surfaces.current.map((m) => {
      // Le sampler attend une géométrie non indexée : on la convertit nous-mêmes.
      const plate = new THREE.Mesh(m.geometry.index ? m.geometry.toNonIndexed() : m.geometry);
      return {
      m,
      aire: aire(plate.geometry) * ((m.userData.poids as number | undefined) ?? 1),
      echantillon: (new MeshSurfaceSampler(plate) as Echantillonneur).setRandomGenerator(hasard).build(),
      matrice: new THREE.Matrix4().multiplyMatrices(versRacine, m.matrixWorld),
      };
    });
    const somme = zones.reduce((s, z) => s + z.aire, 0);
    const p = new THREE.Vector3(), n = new THREE.Vector3(), haut = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion(), spin = new THREE.Quaternion(), echelle = new THREE.Vector3();
    const m4 = new THREE.Matrix4(), normale = new THREE.Matrix3();

    for (const g of GENRES) {
      const im = instances.current[g];
      if (!im) continue;
      for (let i = 0; i < compte[g]; i++) {
        let t = hasard() * somme;
        const z = zones.find((x) => (t -= x.aire) <= 0) ?? zones[zones.length - 1];
        z.echantillon.sample(p, n);
        p.applyMatrix4(z.matrice);
        n.applyMatrix3(normale.getNormalMatrix(z.matrice)).normalize();
        p.addScaledVector(n, 0.02);
        q.setFromUnitVectors(haut, n).multiply(spin.setFromAxisAngle(haut, hasard() * Math.PI * 2));
        echelle.setScalar(0.55 + hasard() * 0.45);
        im.setMatrixAt(i, m4.compose(p, q, echelle));
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
    }

    // Double hélice d'ADN autour de l'avant-bras.
    const h = adn.current;
    if (h) {
      const { debut, dir, longueur } = bras;
      const u = new THREE.Vector3(1, 0, 0);
      const v = new THREE.Vector3().crossVectors(dir, u).normalize();
      const paires = h.count / 2;
      for (let i = 0; i < paires; i++) {
        const t = i / paires;
        const centre = debut.clone().addScaledVector(dir, 0.15 + t * longueur * 0.85);
        const rayon = 0.4 - t * 0.06;
        for (let brin = 0; brin < 2; brin++) {
          const a = t * Math.PI * 9 + brin * Math.PI;
          const pos = centre.clone().addScaledVector(u, Math.cos(a) * rayon).addScaledVector(v, Math.sin(a) * rayon);
          h.setMatrixAt(i * 2 + brin, m4.compose(pos, q.identity(), echelle.setScalar(1)));
          h.setColorAt(i * 2 + brin, new THREE.Color(brin ? "#5fe3ff" : "#f1d08c"));
        }
      }
      h.instanceMatrix.needsUpdate = true;
      if (h.instanceColor) h.instanceColor.needsUpdate = true;
      // Les couleurs par instance apparaissent après coup : le shader doit être recompilé.
      (h.material as THREE.Material).needsUpdate = true;
    }
  }, [compte, bras]);

  return (
    <group rotation={[0.28, 0, 0]}>
    <group ref={racine} rotation={[0, Math.PI / 2, 0]}>
      {/* Paume */}
      <RoundedBox ref={enregistrer} args={[1.6, 0.42, 1.55]} radius={0.18} smoothness={4} position={[0, 0.5, 0]}>
        <meshStandardMaterial {...MAT_SQUELETTE} />
      </RoundedBox>

      {/* Quatre doigts, qui enveloppent la sphère par la gauche */}
      {[
        { x: -0.57, l: [0.5, 0.36, 0.3], c: [0.42, 0.55, 0.5] },
        { x: -0.19, l: [0.58, 0.42, 0.32], c: [0.38, 0.55, 0.52] },
        { x: 0.19, l: [0.56, 0.4, 0.31], c: [0.4, 0.55, 0.5] },
        { x: 0.56, l: [0.46, 0.33, 0.27], c: [0.46, 0.55, 0.48] },
      ].map((d, i) => (
        <Doigt key={i} position={[d.x, 0.56, -0.72]} longueurs={d.l} rayon={0.16} courbures={d.c} enregistrer={enregistrer} />
      ))}

      {/* Pouce, qui remonte devant la sphère */}
      <Doigt position={[-0.8, 0.5, 0.28]} rotation={[0.3, 0.4, -0.2]} longueurs={[0.48, 0.38]} rayon={0.18} courbures={[0.5, 0.45]} enregistrer={enregistrer} />

      {/* Avant-bras */}
      <mesh ref={enregistrer} position={bras.milieu} quaternion={bras.q} userData={{ poids: 0.25 }}>
        <cylinderGeometry args={[0.34, 0.42, bras.longueur, 24, 1]} />
        <meshStandardMaterial {...MAT_SQUELETTE} />
      </mesh>

      {/* Fragments d'inventions */}
      {GENRES.map((g) => (
        <instancedMesh
          key={g}
          ref={(m) => {
            if (m) instances.current[g] = m;
          }}
          args={[geometries[g], undefined, compte[g]]}
        >
          <meshStandardMaterial {...FRAGMENTS[g].materiau} />
        </instancedMesh>
      ))}

      {/* ADN */}
      <instancedMesh ref={adn} args={[undefined, undefined, compact ? 60 : 96]}>
        <sphereGeometry args={[0.038, 10, 10]} />
        {/* Couleur par instance (or / cyan) ; plus d’émissif blanc, qui la délavait. */}
        <meshStandardMaterial metalness={0.55} roughness={0.28} toneMapped={false} />
      </instancedMesh>
    </group>
    </group>
  );
}
