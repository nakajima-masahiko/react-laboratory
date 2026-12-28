import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, InstancedMesh, Object3D } from "three";
import { palette, exhibitPalette, type TankTheme } from "./data";
import { useAquariumControls } from "./control-store";

// One draw call for the school; deterministic positions keep the exhibit reproducible.
export function SilverSchool() {
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const time = useRef(0);
  useFrame((_, delta) => {
    if (!mesh.current) return;
    if (!useAquariumControls.getState().reducedMotion)
      time.current += Math.min(delta, 0.05);
    for (let i = 0; i < 280; i++) {
      const angle = i * 2.39996 + time.current * 0.22;
      const radius = 1.2 + (i % 13) * 0.17;
      dummy.position.set(
        Math.sin(angle) * radius * 0.38,
        2.7 + Math.cos(i * 1.72) * 1.15,
        Math.cos(angle) * radius * 1.55,
      );
      dummy.rotation.set(
        0,
        Math.atan2(Math.sin(angle) * 1.55, Math.cos(angle) * 0.38),
        Math.sin(angle) * 0.12,
      );
      dummy.scale.set(0.18, 0.047, 0.035);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, 280]}
      frustumCulled={false}
    >
      <sphereGeometry args={[1, 8, 4]} />
      <meshStandardMaterial
        color={palette.white}
        metalness={0.7}
        roughness={0.25}
      />
    </instancedMesh>
  );
}
function WhaleShark() {
  const group = useRef<Group>(null);
  const tail = useRef<Group>(null);
  const time = useRef(0);
  useFrame((_, delta) => {
    if (!useAquariumControls.getState().reducedMotion)
      time.current += Math.min(delta, 0.05);
    const t = time.current * 0.17;
    if (group.current) {
      group.current.position.set(
        Math.sin(t) * 0.6,
        3.25 + Math.sin(t * 1.4) * 0.25,
        Math.cos(t) * 1.6,
      );
      group.current.rotation.y = Math.PI / 2 + Math.sin(t) * 0.2;
    }
    if (tail.current) tail.current.rotation.y = Math.sin(t * 7) * 0.18;
  });
  return (
    <group ref={group} rotation={[0, Math.PI / 2, 0]} position={[0, 3.25, 1.6]}>
      <mesh scale={[2.35, 0.56, 0.83]}>
        <sphereGeometry args={[1, 32, 20]} />
        <meshStandardMaterial
          color={exhibitPalette.sharkBack}
          roughness={0.48}
        />
      </mesh>
      <mesh position={[0, -0.27, 0]} scale={[2.05, 0.28, 0.76]}>
        <sphereGeometry args={[1, 24, 12]} />
        <meshStandardMaterial color={palette.white} />
      </mesh>
      <mesh position={[1.7, 0, 0]} scale={[0.68, 0.4, 0.76]}>
        <sphereGeometry args={[1, 24, 12]} />
        <meshStandardMaterial color={exhibitPalette.sharkHead} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[1.9, 0.12, side * 0.57]}>
            <sphereGeometry args={[0.065, 10, 8]} />
            <meshBasicMaterial color={palette.black} />
          </mesh>
          <mesh
            position={[0.1, -0.12, side * 1.05]}
            rotation={[0, side * 0.45, 0]}
            scale={[0.9, 0.07, 0.87]}
          >
            <octahedronGeometry />
            <meshStandardMaterial color={exhibitPalette.sharkBack} />
          </mesh>
        </group>
      ))}
      <mesh position={[-0.4, 0.65, 0]} scale={[0.5, 0.65, 0.07]}>
        <octahedronGeometry />
        <meshStandardMaterial color={exhibitPalette.sharkBack} />
      </mesh>
      <group ref={tail} position={[-2.15, 0, 0]}>
        <mesh position={[-0.45, 0, 0]} scale={[0.8, 0.22, 0.26]}>
          <sphereGeometry args={[1, 12, 8]} />
          <meshStandardMaterial color={exhibitPalette.sharkBack} />
        </mesh>
        <mesh
          position={[-1.05, 0.18, 0]}
          scale={[0.45, 0.98, 0.08]}
          rotation={[0, 0, -0.3]}
        >
          <octahedronGeometry />
          <meshStandardMaterial color={exhibitPalette.sharkBack} />
        </mesh>
      </group>
      {Array.from({ length: 64 }, (_, i) => {
        const x = -1.7 + (i % 16) * 0.22;
        const a = 0.5 + Math.floor(i / 16) * 0.7;
        const r = Math.sqrt(1 - (x / 2.5) ** 2);
        return (
          <mesh
            key={i}
            position={[x, Math.sin(a) * 0.565 * r, Math.cos(a) * 0.835 * r]}
          >
            <sphereGeometry args={[0.036, 5, 4]} />
            <meshBasicMaterial color={palette.white} />
          </mesh>
        );
      })}
    </group>
  );
}
function SeaForest() {
  const group = useRef<Group>(null);
  const time = useRef(0);
  useFrame((_, delta) => {
    if (!useAquariumControls.getState().reducedMotion)
      time.current += Math.min(delta, 0.05);
    if (group.current)
      group.current.rotation.z = Math.sin(time.current * 0.5) * 0.04;
  });
  return (
    <group ref={group}>
      {Array.from({ length: 18 }, (_, i) => (
        <group
          key={i}
          position={[Math.sin(i * 2.4) * 1.5, 0.3, Math.cos(i * 2.4) * 5]}
          rotation={[0, i, Math.sin(i) * 0.13]}
        >
          <mesh position={[0, 1.3, 0]}>
            <cylinderGeometry args={[0.018, 0.04, 2.6, 5]} />
            <meshStandardMaterial color={exhibitPalette.kelpStem} />
          </mesh>
          {Array.from({ length: 6 }, (_, j) => (
            <mesh
              key={j}
              position={[Math.sin(j) * 0.15, 0.5 + j * 0.43, 0]}
              rotation={[0.2, j, 0.5]}
              scale={[0.18, 0.5, 0.035]}
            >
              <sphereGeometry args={[1, 8, 6]} />
              <meshStandardMaterial
                color={
                  j % 2 ? exhibitPalette.kelpLight : exhibitPalette.kelpDark
                }
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
function CoralGarden() {
  return (
    <>
      {Array.from({ length: 16 }, (_, i) => (
        <group
          key={i}
          position={[Math.sin(i * 2.4) * 1.4, 0.4, Math.cos(i * 2.4) * 5]}
          scale={0.5 + (i % 4) * 0.15}
        >
          {[-1, 0, 1].map((branch) => (
            <mesh
              key={branch}
              position={[branch * 0.18, 0.4, 0]}
              rotation={[0, i, branch * -0.5]}
            >
              <cylinderGeometry args={[0.055, 0.12, 1.1, 6]} />
              <meshStandardMaterial
                color={
                  [
                    exhibitPalette.coralRose,
                    exhibitPalette.coralGold,
                    exhibitPalette.coralBlue,
                  ][i % 3]
                }
              />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}
function SpiderCrab() {
  return (
    <group position={[0, 0.75, 0]} rotation={[0, Math.PI / 2, 0]}>
      <mesh scale={[0.45, 0.28, 0.48]}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshStandardMaterial color={exhibitPalette.crab} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const side = i < 4 ? -1 : 1;
        const z = ((i % 4) - 1.5) * 0.4;
        return (
          <group
            key={i}
            position={[side * 0.3, 0, z]}
            rotation={[0, z * 0.6, side * -0.65]}
          >
            <mesh position={[side * 0.65, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.035, 0.06, 1.3, 6]} />
              <meshStandardMaterial color={exhibitPalette.crab} />
            </mesh>
            <mesh
              position={[side * 1.25, -0.4, 0]}
              rotation={[0, 0, side * 0.3]}
            >
              <cylinderGeometry args={[0.035, 0.012, 1.25, 6]} />
              <meshStandardMaterial color={exhibitPalette.crab} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
export function ExhibitLife({ theme }: { theme: TankTheme }) {
  if (theme === "tropical") return <WhaleShark />;
  if (theme === "ocean") return <SilverSchool />;
  if (theme === "temperate") return <SeaForest />;
  if (theme === "coral") return <CoralGarden />;
  if (theme === "deep") return <SpiderCrab />;
  return null;
}
