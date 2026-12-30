import * as T from 'three';
import { frame, type Run } from './engine';
import type { Kit } from './detail';
import { paint } from './morning';

const ease = (x: number) => T.MathUtils.smootherstep(x, 0, 1);
const { sin, cos, PI } = Math;
// Integrated linear speed ramp, measured in metres.
function travel(t: number, length: number, speed: number) {
  const ramp = 0.48,
    end = length / speed + ramp;
  if (t <= 0) return 0;
  if (t >= end) return length;
  if (t < ramp) return (speed * t * t) / (2 * ramp);
  if (t > end - ramp) return length - (speed * (end - t) ** 2) / (2 * ramp);
  return (t - ramp / 2) * speed;
}

export function commuters(kit: Kit, world: T.Group) {
  const cloth = new T.MeshLambertMaterial();
  function pool(geo: T.BufferGeometry) {
    const mesh = new T.InstancedMesh(geo, cloth, 420);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    world.add(mesh);
    return mesh;
  }
  const soft = pool(kit.ball),
    flat = pool(kit.round),
    limb = pool(new T.CapsuleGeometry(0.5, 1.9, 3, 8).scale(1, 1 / 2.9, 1));
  const farSoft = pool(new T.SphereGeometry(0.5, 6, 4));
  const farLimb = pool(new T.CapsuleGeometry(0.5, 1.9, 1, 5).scale(1, 1 / 2.9, 1));
  let distant = false;
  const tex = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#142031ac');
    g.addColorStop(1, '#18243400');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const shade = new T.InstancedMesh(
    new T.PlaneGeometry(0.95, 0.67).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    12,
  );
  world.add(shade);
  const pools = [soft, flat, limb, farSoft, farLimb, shade];
  const bounds = new T.Sphere(new T.Vector3(), 1.35);
  // Instances share world coordinates. A fixed bound covers all platform paths.
  for (const mesh of pools) mesh.boundingSphere = new T.Sphere(new T.Vector3(3950, 2, -8), 90);
  const cache = Array.from({ length: 7 }, () => ({
    stamp: NaN,
    far: false,
    parts: [] as { mesh: T.InstancedMesh; matrix: T.Matrix4; color: number }[],
  }));
  let entry = cache[0],
    record = false,
    partIndex = 0;
  function emit(mesh: T.InstancedMesh, m: T.Matrix4, c: number) {
    mesh.setMatrixAt(mesh.count, m);
    mesh.setColorAt(mesh.count++, color.setHex(c));
  }
  const part = new T.Object3D(),
    root = new T.Object3D(),
    color = new T.Color();
  function add(
    mesh: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    tilt = 0,
    yaw = 0,
  ) {
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.rotation.set(0, yaw, tilt, 'YXZ');
    part.updateMatrix();
    if (distant) mesh = mesh === soft ? farSoft : mesh === limb ? farLimb : mesh;
    part.matrix.premultiply(root.matrix);
    if (record) {
      const saved = (entry.parts[partIndex] ??= { mesh, matrix: new T.Matrix4(), color: c });
      saved.matrix.copy(part.matrix);
      saved.mesh = mesh;
      partIndex++;
    }
    emit(mesh, part.matrix, c);
  }
  const skin = 0xe1ad88,
    ink = 0x242530,
    white = 0xf4f1de;
  const coats = [0x273448, 0xb67941, 0x927867, 0x4a6671, 0x283455, 0x993f32, 0x203752];
  return (run: Run, time: number, camera?: T.Camera, frustum?: T.Frustum, density = 1) => {
    for (const mesh of pools) mesh.count = 0;
    function pose(i: number, x: number, z: number, yaw: number, d = 0, motion = 0, y = 1.046) {
      bounds.center.set(x, y + 0.89, z);
      const distance = camera ? bounds.center.distanceTo(camera.position) : 0;
      if (distance > 26 && frustum && !frustum.intersectsSphere(bounds)) return;
      entry = cache[i];
      distant = distance > (entry.far ? 38 : 44) * density;
      entry.far = distant;
      record = i === 0 || i === 1 || i === 2 || i === 6;
      partIndex = 0;
      const hz = distant ? 8 : distance > 18 * density ? 24 : 0;
      const stamp = hz ? Math.floor(time * hz) / hz : time;
      const size = [1, 0.94, 0.91, 1.02, 0.93, 0.96, 0.99][i],
        coat = coats[i],
        hair = i === 2 ? 0xa69d92 : 0x302426;
      const sit = i === 2,
        bag = i === 0 || i === 5,
        pack = i === 4 || i === 3;
      const sway = sin(time * 1.42 + i * 4),
        look = Math.pow(Math.max(0, sin(time * 0.39 + i)), 6) * (1 - motion);
      const phase = d / (1.12 * size);
      const hip = sit ? 0.54 : 0.944 - motion * (0.05 + 0.023 * cos(4 * PI * phase));
      const shift = 0.017 * sway * (1 - motion),
        pants = i === 3 ? 0x967858 : 0x303747;
      root.position.set(x, y, z);
      root.rotation.y = yaw;
      root.scale.setScalar(size);
      root.updateMatrix();
      shade.setMatrixAt(shade.count++, root.matrix);
      if (record && hz && entry.stamp === stamp && entry.parts.length) {
        for (const p of entry.parts) emit(p.mesh, p.matrix, p.color);
        return;
      }
      entry.stamp = stamp;
      add(soft, 0, hip + 0.05, shift, 0.274, 0.32, 0.369, coat);
      add(limb, 0.008, hip + 0.296, shift, 0.265, 0.64, 0.377, coat, -0.04);
      add(soft, 0.014, hip + 0.452, shift, 0.268, 0.235, 0.48, coat);
      add(flat, 0.15, hip + 0.38, shift, 0.018, 0.258, 0.086, white);
      if (i === 0 || i === 6 || i === 4)
        add(flat, 0.166, hip + 0.34, shift, 0.017, 0.24, 0.04, i === 4 ? 0x893d36 : 0x345576);
      add(limb, 0.028, hip + 0.56, shift, 0.123, 0.193, 0.122, skin);
      const turn = 0.5 * look + 0.13 * sway;
      add(soft, 0.05, hip + 0.697, shift, 0.202, 0.255, 0.18, skin, -0.13, turn);
      add(soft, 0.016, hip + 0.767, shift, 0.238, 0.165, 0.21, hair, 0.22, turn);
      add(soft, -0.039, hip + 0.69, shift, 0.113, i === 1 || i === 5 ? 0.31 : 0.176, 0.195, hair);
      add(soft, 0.15 - 0.05 * turn * turn, hip + 0.68, shift - 0.1 * turn, 0.035, 0.041, 0.028, skin);
      if (i === 6) {
        add(flat, 0.087, hip + 0.779, 0, 0.257, 0.021, 0.21, ink);
        add(soft, 0.025, hip + 0.818, 0, 0.25, 0.099, 0.251, coat);
        add(flat, 0.15, hip + 0.814, 0, 0.012, 0.03, 0.041, 0xeabb58);
      }
      if (pack) {
        add(flat, -0.173, hip + 0.278, shift, 0.18, 0.414, 0.32, 0x32303a, 0.07 + sway * 0.035);
        add(flat, -0.26, hip + 0.226, shift, 0.058, 0.217, 0.276, 0x514849);
      }
      if (i === 1) {
        add(flat, -0.014, hip + 0.322, 0.215, 0.051, 0.47, 0.04, 0x594139, 0.32);
        add(flat, 0.05, hip + 0.062, 0.245, 0.3, 0.23, 0.113, 0x754b36);
      }
      for (const side of [-1, 1]) {
        const u = (phase + (side === 1 ? 0.5 : 0)) % 1;
        const dx = sit
          ? 0.43
          : motion * (0.28 - u * 1.12 + (u > 0.5 ? 0.56 * (1 - cos((u - 0.5) * 2 * PI)) : 0)) +
            0.045 * side * (1 - motion);
        const foot = 0.091 + motion * 0.103 * Math.max(0, -sin(2 * PI * u)),
          zLeg = side * 0.094;
        const a = Math.atan2(dx, hip - foot),
          bend = Math.acos(Math.min(1, Math.hypot(dx, hip - foot) / 0.865));
        add(
          limb,
          0.216 * sin(a + bend),
          hip - 0.216 * cos(a + bend),
          zLeg,
          0.154,
          0.529,
          0.157,
          pants,
          a + bend,
        );
        add(
          limb,
          dx - 0.216 * sin(a - bend),
          foot + 0.216 * cos(a - bend),
          zLeg,
          0.123,
          0.522,
          0.124,
          pants,
          a - bend,
        );
        add(soft, dx + 0.052, foot - 0.032, zLeg, 0.264, 0.128, 0.12, ink);
        add(flat, dx + 0.049, foot - 0.074, zLeg, 0.25, 0.034, 0.114, i === 3 ? white : ink);
        if (pack) add(limb, 0.125, hip + 0.4, side * 0.144, 0.048, 0.293, 0.044, ink, 0.1);
        const gesture = side < 0 && (i === 0 || i === 1 || i === 6) ? look : 0;
        const arm = -dx * 0.94 - 0.1 + 0.36 * gesture,
          elbow = arm + (sit ? 1.85 : 0.23) + gesture * 1.91;
        const ex = 0.3 * sin(arm),
          ey = hip + 0.469 - 0.3 * cos(arm),
          az = side * 0.224 + shift;
        add(limb, ex / 2, ey + 0.15 * cos(arm), az, 0.125, 0.387, 0.129, coat, arm);
        const hx = ex + 0.27 * sin(elbow),
          hy = ey - 0.27 * cos(elbow);
        add(limb, (ex + hx) / 2, (ey + hy) / 2, az, 0.101, 0.321, 0.099, coat, elbow);
        add(soft, hx, hy, az, 0.097, 0.131, 0.081, skin, elbow);
        if (side < 0 && i === 1) add(flat, hx + 0.022, hy, az, 0.023, 0.154, 0.078, ink, elbow);
        if (side === 1 && bag) {
          for (const k of [-1, 1]) add(flat, hx + k * 0.068, hy - 0.088, az, 0.016, 0.17, 0.022, ink);
          add(flat, hx, hy - 0.255, az, 0.395, 0.252, 0.119, i === 5 ? 0xa5794b : 0x392f2d, 0.065 * sway);
        }
      }
    }
    pose(0, 3924, -8.88, 1.7);
    pose(1, 3943, -6.79, -1.1);
    pose(2, 3950, -7.25, -PI / 2);
    pose(6, 3960, -6.75, 2.28);
    const loop = (time + 4) % 104,
      back = loop >= 52,
      walk = loop % 52;
    const dist = travel(walk, 61, 1.21);
    pose(
      3,
      3919 + (back ? 61 - dist : dist),
      -5.95,
      (back ? PI : 0) + PI * ease(walk - 51),
      dist,
      ease(walk / 0.55) * ease((51 - walk) / 0.55),
    );
    const local = run.trains.find((t) => t.s.waitFor)!;
    const arrival = run.events.find((e) => e.station === 2 && e.id === local.s.id && e.kind === '着')!.time;
    const t = time - arrival,
      f = frame(local, time);
    const offset = f ? f.x + f.v * (time % 1) - 4000 : Infinity;
    for (const boarding of [false, true]) {
      const elapsed = t - (boarding ? 6.6 : 1.15);
      const distance = travel(elapsed, 3.42, 1.16);
      const inside = boarding ? distance >= 3.42 : distance === 0;
      if (inside && Math.abs(offset) > 65) continue;
      const onward = boarding ? 0 : travel(elapsed - 3.48, 63.2, 1.31);
      const turn = ease((elapsed - 3) / 0.95);
      const motion =
        ease(elapsed / 0.5) * ease((3.44 - elapsed) / 0.5) +
        (!boarding ? ease((elapsed - 3.48) / 0.5) * ease((52.21 - elapsed) / 0.5) : 0);
      const path = boarding ? distance : 3.42 - distance;
      pose(
        boarding ? 5 : 4,
        3936 + (inside ? offset : 0) + onward + (boarding ? 0.88 * (1 - ease(distance / 1.45)) : 0),
        -8.45 - path - (boarding ? 0 : 0.76 * (1 - ease(path / 1.25))),
        boarding ? PI / 2 + 0.48 * (1 - ease(distance / 1.45)) : (-PI / 2) * (1 - turn),
        distance + onward,
        motion,
        1.046 + 0.047 * ease((path - 1.93) / 0.42),
      );
    }
    for (const mesh of pools) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.visible = mesh.count > 0;
    }
  };
}
