import { RoundedBox } from '@react-three/drei';
import { DoubleSide, type CanvasTexture } from 'three';
import { HALL } from './palette';
import { Plant, RoomShell } from './primitives';
import { useInteriorMaterials } from './use-interior-materials';

type Vec3 = [number, number, number];

function Timber({ position, size, texture }: { position: Vec3; size: Vec3; texture?: CanvasTexture | null }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={texture ? HALL.white : HALL.frame} map={texture} roughness={0.76} />
    </mesh>
  );
}

function HallChair({ x, z, angle }: { x: number; z: number; angle: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, angle, 0]}>
      {[-0.22, 0.22].map(x => [-0.2, 0.2].map(z => (
        <Timber key={`${x}-${z}`} position={[x, 0.24, z]} size={[0.045, 0.48, 0.045]} />
      )))}
      <RoundedBox position={[0, 0.48, 0]} args={[0.55, 0.12, 0.52]} radius={0.045} smoothness={3} castShadow>
        <meshStandardMaterial color={HALL.upholstery} roughness={1} />
      </RoundedBox>
      {[-0.23, 0.23].map(x => <Timber key={x} position={[x, 0.75, 0.21]} size={[0.04, 0.56, 0.045]} />)}
      <RoundedBox position={[0, 0.87, 0.22]} args={[0.53, 0.36, 0.09]} radius={0.035} smoothness={3} castShadow>
        <meshStandardMaterial color={HALL.linen} roughness={0.96} />
      </RoundedBox>
    </group>
  );
}

function PlaceSetting({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0.825, z]}>
      <mesh receiveShadow>
        <cylinderGeometry args={[0.19, 0.17, 0.022, 32]} />
        <meshStandardMaterial color={HALL.porcelain} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.014, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.008, 32]} />
        <meshStandardMaterial color={HALL.linen} roughness={0.4} />
      </mesh>
      <mesh position={[0.26, 0.045, -0.09]} castShadow>
        <cylinderGeometry args={[0.052, 0.042, 0.08, 20, 1, true]} />
        <meshStandardMaterial color={HALL.porcelain} roughness={0.32} side={DoubleSide} />
      </mesh>
      {[-0.014, 0.014].map(x => (
        <Timber key={x} position={[0.01 + x, 0.012, 0.26]} size={[0.012, 0.012, 0.24]} />
      ))}
    </group>
  );
}

function DiningGroup({ x, wood, linen }: { x: number; wood: CanvasTexture | null; linen: CanvasTexture | null }) {
  return (
    <group position={[x, 0, -0.25]}>
      {[-0.9, 0.9].map(x => [-0.42, 0.42].map(z => (
        <Timber key={`${x}-${z}`} position={[x, 0.4, z]} size={[0.075, 0.8, 0.075]} texture={wood} />
      )))}
      <RoundedBox position={[0, 0.78, 0]} args={[2.3, 0.075, 1.25]} radius={0.025} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial map={wood} roughness={0.65} />
      </RoundedBox>
      <mesh position={[0, 0.822, 0]} receiveShadow>
        <boxGeometry args={[2.26, 0.009, 0.25]} />
        <meshStandardMaterial color={HALL.runner} map={linen} roughness={1} />
      </mesh>
      {[-0.58, 0.58].map(x => (
        <group key={x}>
          <HallChair x={x} z={1.04} angle={0} />
          <HallChair x={x} z={-1.04} angle={Math.PI} />
          <PlaceSetting x={x} z={0.36} />
          <group rotation={[0, Math.PI, 0]}><PlaceSetting x={x} z={0.36} /></group>
        </group>
      ))}
      <mesh position={[0, 0.92, 0]} castShadow>
        <cylinderGeometry args={[0.065, 0.09, 0.19, 24]} />
        <meshStandardMaterial color={HALL.porcelain} roughness={0.35} />
      </mesh>
      {[-0.1, 0.04, 0.13].map((x, i) => (
        <group key={x} position={[x / 2, 1.1, 0]} rotation={[0, i, x * 2]}>
          <Timber position={[0, 0, 0]} size={[0.009, 0.3, 0.009]} />
          <mesh position={[0.045, 0.1, 0]} scale={[0.08, 0.025, 0.045]}>
            <sphereGeometry args={[1, 10, 6]} />
            <meshStandardMaterial color={HALL.leaf} roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function HallWindows() {
  return (
    <group>
      {[-2.85, 0, 2.85].map(x => (
        <group key={x} position={[x, 0, -3.51]}>
          <mesh position={[0, 1.65, 0]}>
            <planeGeometry args={[2.4, 1.65]} />
            <meshStandardMaterial color={HALL.garden} roughness={0.85} emissive={HALL.garden} emissiveIntensity={0.12} />
          </mesh>
          {[-1.22, 0, 1.22].map(x => <Timber key={x} position={[x, 1.65, 0.06]} size={[0.045, 1.74, 0.07]} />)}
          {[0.8, 2.5].map(y => <Timber key={y} position={[0, y, 0.06]} size={[2.5, 0.06, 0.1]} />)}
          {[-1, 1].map(side => Array.from({ length: 6 }, (_, i) => (
            <mesh key={`${side}-${i}`} position={[side * (1.04 - i * 0.065), 1.62, 0.17 + Math.sin(i * 1.5) * 0.035]}>
              <boxGeometry args={[0.085, 1.86, 0.025]} />
              <meshStandardMaterial color={HALL.linen} transparent opacity={0.65} depthWrite={false} roughness={1} />
            </mesh>
          )))}
        </group>
      ))}
      <directionalLight position={[-2, 5, -2]} intensity={1.25} color={HALL.daylight} castShadow
        shadow-mapSize={[1024, 1024]} shadow-camera-left={-7} shadow-camera-right={7}
        shadow-camera-top={6} shadow-camera-bottom={-6} shadow-bias={-0.0004} />
    </group>
  );
}

/** An intimate 12-seat dining arrangement; the hall's capacity depends on layout. */
export function BanquetInterior() {
  const { oak, linen } = useInteriorMaterials();
  return (
    <group>
      <RoomShell width={10} depth={7.2} height={2.9} windows="none" />
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[9.9, 7.1]} />
        <meshStandardMaterial map={oak} roughness={0.83} />
      </mesh>
      <HallWindows />
      {[-3, 0, 3].map(x => <DiningGroup key={x} x={x} wood={oak} linen={linen} />)}
      {/* Slim ceiling beams and linen pendants leave the cutaway easy to read. */}
      {[-2.5, 1.8].map(z => <Timber key={z} position={[0, 2.85, z]} size={[9.9, 0.1, 0.12]} texture={oak} />)}
      {[-3, 0, 3].map(x => (
        <group key={x} position={[x, 0, -0.25]}>
          <Timber position={[0, 2.66, 0]} size={[0.015, 0.46, 0.015]} />
          <mesh position={[0, 2.3, 0]}>
            <cylinderGeometry args={[0.22, 0.37, 0.25, 32, 1, true]} />
            <meshStandardMaterial color={HALL.linen} map={linen} emissive={HALL.lamp} emissiveIntensity={0.22} side={DoubleSide} />
          </mesh>
          <pointLight position={[0, 2.15, 0]} color={HALL.lamp} intensity={0.65} distance={4} decay={2} />
        </group>
      ))}
      <Timber position={[0, 0.1, -3.47]} size={[9.85, 0.16, 0.08]} texture={oak} />
      <Timber position={[0, 0.63, -2.98]} size={[2.5, 0.07, 0.5]} texture={oak} />
      {[-1.1, 1.1].map(x => <Timber key={x} position={[x, 0.32, -2.98]} size={[0.065, 0.6, 0.42]} texture={oak} />)}
      {/* Retracted meeting screen on the side wall, clear of dining circulation. */}
      <group position={[-4.93, 2.48, 0]} rotation={[0, Math.PI / 2, 0]}>
        <Timber position={[0, 0, 0]} size={[2.1, 0.1, 0.12]} />
        <mesh position={[0, -0.15, 0.07]}>
          <planeGeometry args={[1.95, 0.22]} />
          <meshStandardMaterial color={HALL.linen} roughness={1} side={DoubleSide} />
        </mesh>
      </group>
      <Plant position={[-4.35, 0, -2.7]} />
      <Plant position={[4.35, 0, -2.7]} />
    </group>
  );
}
