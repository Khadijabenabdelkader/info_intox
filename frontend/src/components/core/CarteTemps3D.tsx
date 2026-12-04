import { Canvas, useFrame } from "@react-three/fiber";
import { useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, CatmullRomCurve3, Group, MathUtils, Mesh, OrthographicCamera, SRGBColorSpace, Vector3 } from "three";

const debut = 2006;
const points = Array.from({ length: 41 }, (_, i) => {
  const rang = Math.floor(i / 7);
  const colonne = rang % 2 ? 6 - i % 7 : i % 7;
  return new Vector3((colonne - 3) * 2.65, 0, (rang - 2.5) * 2.8);
});
const chemin = new CatmullRomCurve3(points);

function Etiquette({ annee, active, archive }: { annee: number; active: boolean; archive: boolean }) {
  const texture = useMemo(() => {
    const toile = document.createElement("canvas");
    toile.width = 160;
    toile.height = 58;
    const ctx = toile.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#10192c";
      ctx.fillRect(0, 0, toile.width, toile.height);
      ctx.strokeStyle = active ? "#b2f6ff" : archive ? "#efc477" : "#344964";
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, toile.width - 4, toile.height - 4);
      ctx.font = "600 37px Segoe UI, sans-serif";
      ctx.fillStyle = active ? "#e5f6ff" : archive ? "#ffe0a4" : "#aebed4";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(annee), 80, 29);
    }
    const tex = new CanvasTexture(toile);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }, [active, annee, archive]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <sprite position={[0, 0.77, 0.24]} scale={[1.34, 0.49, 1]} renderOrder={1}><spriteMaterial map={texture} depthWrite={false} /></sprite>;
}

function Voyageur({ annee, ouverte, reduit }: { annee: number; ouverte: boolean; reduit: boolean }) {
  const personnage = useRef<Group>(null);
  const brasG = useRef<Group>(null);
  const brasD = useRef<Group>(null);
  const jambeG = useRef<Group>(null);
  const jambeD = useRef<Group>(null);
  const anneau = useRef<Mesh>(null);
  const voyage = useRef((annee - debut) / 40);
  const zoom = useRef(0);
  const position = useMemo(() => new Vector3(), []);
  const direction = useMemo(() => new Vector3(), []);
  const regard = useMemo(() => new Vector3(), []);

  useFrame(({ camera, clock, size, invalidate }, elapsed) => {
    const dt = Math.min(elapsed, 0.08);
    const arrivee = (annee - debut) / 40;
    const ecart = arrivee - voyage.current;
    const marche = !reduit && Math.abs(ecart) > 0.001;
    voyage.current = marche ? MathUtils.damp(voyage.current, arrivee, 2.65, dt) : arrivee;
    const cibleZoom = Number(ouverte);
    const zoomEnCours = !reduit && Math.abs(cibleZoom - zoom.current) > 0.002;
    zoom.current = zoomEnCours ? MathUtils.damp(zoom.current, cibleZoom, 4, dt) : cibleZoom;
    if (marche || zoomEnCours) invalidate();
    chemin.getPoint(voyage.current, position);
    if (personnage.current) {
      personnage.current.position.copy(position);
      personnage.current.position.y = 0.17 + (marche ? Math.abs(Math.sin(clock.elapsedTime * 10)) * 0.07 : 0);
      chemin.getTangent(voyage.current, direction);
      if (ecart < 0) direction.negate();
      if (marche) personnage.current.rotation.y = Math.atan2(direction.x, direction.z);
    }
    if (brasG.current && brasD.current && jambeG.current && jambeD.current) {
      const pas = marche ? Math.sin(clock.elapsedTime * 10) * 0.47 : 0;
      brasG.current.rotation.x = jambeD.current.rotation.x = pas;
      brasD.current.rotation.x = jambeG.current.rotation.x = -pas;
    }
    if (anneau.current) {
      anneau.current.position.set(position.x, 0.155, position.z);
    }
    regard.set(position.x * zoom.current, 0.35 * zoom.current, position.z * zoom.current);
    camera.position.set(regard.x + MathUtils.lerp(3.4, 5.8, zoom.current), MathUtils.lerp(25, 15, zoom.current), regard.z + 16);
    camera.lookAt(regard);
    const ortho = camera as OrthographicCamera;
    const largeur = MathUtils.lerp(23.8, 10.3, zoom.current);
    const hauteur = MathUtils.lerp(19.7, 9.4, zoom.current);
    ortho.zoom = Math.min(size.width / largeur, size.height / hauteur);
    ortho.updateProjectionMatrix();
  });

  return <>
    <mesh ref={anneau} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[0.43, 0.48, 48]} /><meshBasicMaterial color="#9bf5ff" />
    </mesh>
    <group ref={personnage} scale={1.02}>
      <mesh position={[0, 1.1, 0]} castShadow scale={[0.34, 0.37, 0.2]}>
        <sphereGeometry args={[1, 24, 20]} /><meshStandardMaterial color="#34486b" metalness={0.4} roughness={0.53} />
      </mesh>
      <mesh position={[0, 1.35, 0]} castShadow>
        <torusGeometry args={[0.14, 0.036, 10, 28]} /><meshStandardMaterial color="#6f82ac" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[0, 1.2, -0.19]} castShadow><boxGeometry args={[0.37, 0.39, 0.15]} /><meshStandardMaterial color="#544b77" roughness={0.62} /></mesh>
      <mesh position={[0, 1.33, -0.27]}><boxGeometry args={[0.21, 0.035, 0.01]} /><meshStandardMaterial color="#b6f8ff" emissive="#71d9ff" emissiveIntensity={2.1} /></mesh>
      <mesh position={[0, 1.62, 0.018]} castShadow scale={[0.143, 0.192, 0.145]}>
        <sphereGeometry args={[1, 22, 18]} /><meshStandardMaterial color="#ae8271" roughness={0.66} />
      </mesh>
      <mesh position={[0, 1.7, -0.03]} scale={[0.149, 0.128, 0.138]} castShadow>
        <sphereGeometry args={[1, 20, 16]} /><meshStandardMaterial color="#242033" roughness={0.84} />
      </mesh>
      <mesh position={[0, 1.64, 0.145]} scale={[0.124, 0.045, 0.037]}>
        <sphereGeometry args={[1, 20, 12]} /><meshPhysicalMaterial color="#a2d9f5" metalness={0.72} roughness={0.19} clearcoat={1} />
      </mesh>
      {[-1, 1].map((cote) => (
        <group key={cote}>
          <group ref={cote < 0 ? brasG : brasD} position={[cote * 0.29, 1.25, 0]} rotation-z={cote * 0.17}>
            <mesh position={[0, -0.22, 0]} castShadow><capsuleGeometry args={[0.075, 0.31, 5, 10]} /><meshStandardMaterial color="#293650" roughness={0.75} /></mesh>
            <mesh position={[0, -0.45, 0]}><sphereGeometry args={[0.064, 12, 10]} /><meshStandardMaterial color="#ae8271" /></mesh>
          </group>
          <group ref={cote < 0 ? jambeG : jambeD} position={[cote * 0.13, 0.76, 0]}>
            <mesh position={[0, -0.31, 0]} castShadow><capsuleGeometry args={[0.098, 0.47, 5, 12]} /><meshStandardMaterial color="#252c42" roughness={0.7} /></mesh>
            <mesh position={[0, -0.69, 0.06]} castShadow><boxGeometry args={[0.18, 0.12, 0.27]} /><meshStandardMaterial color="#1c253a" roughness={0.62} /></mesh>
          </group>
        </group>
      ))}
    </group>
  </>;
}

interface Props {
  annee: number;
  ouverte: boolean;
  archives: ReadonlySet<number>;
  choisir: (annee: number) => void;
}

export default function CarteTemps3D({ annee, ouverte, archives, choisir }: Props) {
  const reduit = Boolean(useReducedMotion());
  return (
    <Canvas frameloop="demand" dpr={[1, 1.4]} orthographic shadows camera={{ position: [3.4, 25, 16], near: 0.1, far: 90 }}>
      <color attach="background" args={["#070b1a"]} />
      <fog attach="fog" args={["#070b1a", 28, 48]} />
      <hemisphereLight args={["#c4d8ff", "#39324d", 1.7]} />
      <directionalLight position={[-9, 16, 4]} color="#bfccff" intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} shadow-bias={-0.0002} />
      <pointLight position={[7, 4, -5]} color="#7654ff" intensity={54} />
      <pointLight position={[-8, 3, 5]} color="#22c5f5" intensity={35} />
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.23, 0]} receiveShadow>
        <planeGeometry args={[80, 80]} /><meshStandardMaterial color="#0c172a" roughness={0.74} />
      </mesh>
      <gridHelper args={[50, 50, "#2a3b5b", "#192942"]} position={[0, -0.21, 0]} />
      <mesh position={[0, -0.32, 0]} receiveShadow>
        <boxGeometry args={[20.2, 0.42, 17.4]} /><meshStandardMaterial color="#15213a" roughness={0.64} metalness={0.35} />
      </mesh>
      <mesh position={[0, -0.22, 0]}>
        <boxGeometry args={[20.24, 0.035, 17.44]} />
        <meshBasicMaterial color="#495889" />
      </mesh>
      {Array.from({ length: 6 }, (_, rang) => (
        <group key={rang} position={[0, -0.09, (rang - 2.5) * 2.8]}>
          <mesh receiveShadow>
            <boxGeometry args={[18.2, 0.17, 1.98]} />
            <meshStandardMaterial color={rang % 2 ? "#212744" : "#192d43"} metalness={0.55} roughness={0.42} />
          </mesh>
          {[-1, 1].map((cote) => (
            <mesh key={cote} position={[0, 0.1, cote * 0.97]}>
              <boxGeometry args={[18.2, 0.022, 0.022]} />
              <meshBasicMaterial color={rang % 2 ? "#6557a5" : "#397a9e"} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 0.05, 0]}>
        <tubeGeometry args={[chemin, 224, 0.029, 6, false]} /><meshBasicMaterial color="#80bbef" />
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <tubeGeometry args={[chemin, 224, 0.092, 8, false]} />
        <meshBasicMaterial color="#6a79ff" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      {points.map((point, i) => {
        const year = debut + i;
        const active = year === annee;
        const archive = archives.has(year);
        return <group key={year} position={point} onClick={(event) => { event.stopPropagation(); choisir(year); }}>
          <mesh position={[0, 0.065, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.58, 0.67, 0.22, 6]} />
            <meshStandardMaterial color={active ? "#5388a9" : "#253657"} metalness={0.6} roughness={0.36} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.185, 0]}>
            <ringGeometry args={[0.46, 0.51, 32]} /><meshBasicMaterial color={active ? "#b1f8ff" : archive ? "#efc477" : "#665c91"} />
          </mesh>
          {active && <mesh rotation-x={-Math.PI / 2} position={[0, 0.185, 0]}>
            <ringGeometry args={[0.65, 0.79, 48]} />
            <meshBasicMaterial color="#64dcff" transparent opacity={0.38} depthWrite={false} />
          </mesh>}
          {archive && <group position={[0, 0.18, -0.46]}>
            <mesh position={[0, 0.43, 0]} rotation-y={Math.PI / 4}>
              <octahedronGeometry args={[0.31]} />
              <meshStandardMaterial color="#ffd98a" metalness={0.45} roughness={0.25} emissive="#d38d39" emissiveIntensity={0.6} />
            </mesh>
            <mesh position={[0, 0.06, 0]}>
              <cylinderGeometry args={[0.32, 0.4, 0.12, 8]} /><meshStandardMaterial color="#976b3d" metalness={0.6} roughness={0.4} />
            </mesh>
          </group>}
          <Etiquette annee={year} active={active} archive={archive} />
        </group>;
      })}
      <Voyageur annee={annee} ouverte={ouverte} reduit={reduit} />
    </Canvas>
  );
}