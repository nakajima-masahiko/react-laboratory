import { Suspense, useEffect, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { BackSide, SRGBColorSpace } from "three";
import { palette, tanks, type TankDefinition } from "./data";
import { MarineLife } from "./MarineLife";
import { ExhibitLife } from "./ExhibitLife";
import { PlayerController } from "./PlayerController";
import { useAquariumControls } from "./control-store";
function Tank({ tank }: { tank: TankDefinition }) {
  const illuminated = useAquariumControls((s) => s.currentTank === tank.id);
  const cached = useTexture(tank.texture);
  const backdrop = useMemo(() => {
    const t = cached.clone();
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [cached]);
  useEffect(() => () => backdrop.dispose(), [backdrop]);
  const x = tank.side * 7;
  const front = tank.side * 4.3;
  return (
    <group>
      <mesh
        position={[tank.side * 9.7, 3.15, tank.z]}
        rotation={[0, (-tank.side * Math.PI) / 2, 0]}
      >
        <planeGeometry args={[14, 6]} />
        <meshBasicMaterial
          map={backdrop}
          color={tank.id === "deep" ? tank.light : palette.white}
        />
      </mesh>
      <mesh position={[x, 0.22, tank.z]}>
        <boxGeometry args={[5.6, 0.4, 14]} />
        <meshStandardMaterial
          color={tank.id === "deep" ? palette.frame : palette.sand}
          roughness={0.9}
        />
      </mesh>
      <group position={[x, 0, tank.z]}>
        <MarineLife theme={tank.id} />
        <ExhibitLife theme={tank.id} />
      </group>
      {tank.id !== "jelly" && (
        <mesh position={[x, 3.2, tank.z]}>
          <boxGeometry args={[5.5, 6, 14]} />
          <meshBasicMaterial
            color={tank.light}
            opacity={0.035}
            transparent
            side={BackSide}
            depthWrite={false}
          />
        </mesh>
      )}
      {tank.id === "jelly" &&
        [-3.8, 0, 3.8].map((z) => (
          <group key={z} position={[x, 0, tank.z + z]}>
            <mesh position={[0, 2.7, 0]}>
              <cylinderGeometry args={[1.65, 1.65, 4.9, 40, 1, true]} />
              <meshBasicMaterial
                color={tank.light}
                transparent
                opacity={0.06}
                depthWrite={false}
                side={2}
              />
            </mesh>
            {[0.3, 5.15].map((y) => (
              <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[1.65, 0.065, 8, 40]} />
                <meshBasicMaterial color={tank.light} />
              </mesh>
            ))}
          </group>
        ))}
      {[0.18, 6.18].map((y) => (
        <mesh key={y} position={[front, y, tank.z]}>
          <boxGeometry args={[0.4, 0.36, 14.5]} />
          <meshStandardMaterial color={palette.frame} />
        </mesh>
      ))}
      {[-7.1, 7.1].map((z) => (
        <mesh key={z} position={[front, 3.2, tank.z + z]}>
          <boxGeometry args={[0.45, 6.5, 0.35]} />
          <meshStandardMaterial color={palette.frame} />
        </mesh>
      ))}
      <mesh position={[front - tank.side * 0.22, 0.43, tank.z]}>
        <boxGeometry args={[0.035, 0.025, 13.7]} />
        <meshBasicMaterial color={tank.light} />
      </mesh>
      {illuminated && (
        <>
          <pointLight
            position={[x, 4.2, tank.z]}
            color={tank.light}
            intensity={38}
            distance={12}
            decay={2}
          />
          <pointLight
            position={[tank.side * 3.7, 2, tank.z]}
            color={tank.light}
            intensity={7}
            distance={8}
            decay={2}
          />
        </>
      )}
    </group>
  );
}
function Ready({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
}
function Hall() {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[20, 52]} />
        <meshStandardMaterial
          color={palette.wall}
          roughness={0.28}
          metalness={0.35}
        />
      </mesh>
      <mesh position={[0, 6.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[20, 52]} />
        <meshStandardMaterial color={palette.night} />
      </mesh>
      {[-26, 26].map((z) => (
        <mesh key={z} position={[0, 3.3, z]}>
          <boxGeometry args={[20, 6.6, 0.3]} />
          <meshStandardMaterial color={palette.wall} />
        </mesh>
      ))}
      {[-24, -8, 8, 24].map((z) => (
        <group key={z}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 4.45, 3.3, z]}>
              <boxGeometry args={[0.55, 6.6, 1.6]} />
              <meshStandardMaterial color={palette.wall} />
            </mesh>
          ))}
          <mesh position={[0, 6.3, z]}>
            <boxGeometry args={[9, 0.25, 0.3]} />
            <meshStandardMaterial color={palette.frame} />
          </mesh>
          <mesh position={[0, 6.12, z]}>
            <boxGeometry args={[7.9, 0.025, 0.045]} />
            <meshBasicMaterial color={palette.brass} />
          </mesh>
        </group>
      ))}
      {[-3.8, 3.8].map((x) => (
        <mesh key={x} position={[x, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.035, 49]} />
          <meshBasicMaterial color={palette.brass} />
        </mesh>
      ))}
      {Array.from({ length: 25 }, (_, i) => (
        <mesh
          key={i}
          position={[0, 0.008, i * 2 - 24]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[8, 0.016]} />
          <meshBasicMaterial color={palette.frame} />
        </mesh>
      ))}
      {tanks.map((tank) => (
        <Tank key={tank.id} tank={tank} />
      ))}
    </>
  );
}
export default function AquariumScene({ onReady }: { onReady: () => void }) {
  return (
    <Canvas
      camera={{ position: [0, 2.1, 17.4], fov: 67, near: 0.1, far: 85 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      fallback={
        <div className="walk-aquarium-loading">
          3D表示にはWebGL対応のブラウザが必要です。館内案内から展示の解説をご覧いただけます。
        </div>
      }
    >
      <color attach="background" args={[palette.night]} />
      <fog attach="fog" args={[palette.night, 22, 65]} />
      <ambientLight color={palette.white} intensity={0.65} />
      <hemisphereLight args={[palette.white, palette.night, 0.6]} />
      <Suspense fallback={null}>
        <Hall />
        <Ready onReady={onReady} />
      </Suspense>
      <PlayerController />
    </Canvas>
  );
}
