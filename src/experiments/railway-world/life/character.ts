import * as T from 'three';
export type Role =
  | 'suit'
  | 'staff'
  | 'student'
  | 'child'
  | 'college'
  | 'shopper'
  | 'tourist'
  | 'parent'
  | 'senior'
  | 'walker'
  | 'runner'
  | 'fisher'
  | 'delivery';
export type Action =
  'walk' | 'sit' | 'talk' | 'phone' | 'photo' | 'wait' | 'sea' | 'browse' | 'cycle' | 'carry';
const dark = 0x232936,
  ink = 0x26202a;
const palette = [0xf6dfb6, 0x577889, 0xb14e38, 0x759279, 0xb18145, 0x805a66, 0xe5e9e8];
// One shared rig, facing local +X. Write directly to fixed GPU buffers.
export function studio(world: T.Scene) {
  const cloth = new T.MeshLambertMaterial();
  function pool(g: T.BufferGeometry, n: number, mat: T.Material = cloth) {
    const mesh = new T.InstancedMesh(g, mat, n);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.receiveShadow = true;
    world.add(mesh);
    return mesh;
  }
  const box = pool(new T.BoxGeometry(), 2400),
    soft = pool(new T.SphereGeometry(0.5, 9, 6), 1200),
    joint = pool(new T.CapsuleGeometry(0.5, 1.8, 2, 7).scale(1, 1 / 2.8, 1), 1400),
    ring = pool(new T.TorusGeometry(0.31, 0.026, 5, 20), 60),
    lamp = pool(new T.BoxGeometry(), 160, new T.MeshBasicMaterial()),
    shadow = pool(
      new T.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2),
      150,
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.27, depthWrite: false, color: 0x131827 }),
    );
  const pools = [box, soft, joint, ring, lamp, shadow];
  const root = new T.Object3D(),
    part = new T.Object3D(),
    color = new T.Color();
  function place(x: number, y: number, z: number, yaw: number, size = 1, tilt = 0) {
    root.position.set(x, y, z);
    root.rotation.set(0, yaw, tilt, 'YXZ');
    root.scale.setScalar(size);
    root.updateMatrix();
  }
  function add(x: number, y: number, z: number, w: number, h: number, d: number, c: number, r = 0, m = box) {
    if (m.count >= m.instanceMatrix.count) return;
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.rotation.z = r;
    part.updateMatrix();
    m.setMatrixAt(m.count, part.matrix.premultiply(root.matrix));
    m.setColorAt(m.count++, color.setHex(c));
  }
  function bone(x: number, y: number, u: number, v: number, z: number, w: number, c: number) {
    add(
      (x + u) / 2,
      (y + v) / 2,
      z,
      w,
      Math.hypot(x - u, y - v) + w * 0.55,
      w,
      c,
      Math.atan2(x - u, v - y),
      joint,
    );
  }
  function person(
    role: Role,
    seed: number,
    action: Action,
    metres: number,
    t: number,
    lod: number,
    floor?: (foot: number) => number,
  ) {
    const bike = action === 'cycle',
      sit = action === 'sit',
      walking = action === 'walk' || action === 'carry',
      running = role === 'runner';
    const skin = seed % 3 ? 0xedb58f : 0xcb916b,
      hair = seed % 4 ? ink : 0x58372b;
    const shirt =
      role === 'student'
        ? seed % 4
          ? 0xeaf0f4
          : 0x34435b
        : role === 'suit'
          ? [0x2c374b, 0x38373a, 0x273951][seed % 3]
          : role === 'fisher'
            ? 0x316989
            : role === 'delivery'
              ? 0x276057
              : palette[seed % palette.length];
    const pants = role === 'fisher' ? 0xd28139 : seed % 3 ? dark : 0x514953;
    const stride = running ? 1.92 : 1.28;
    const phase = bike ? -metres / 4.1 : metres / stride + seed * 0.317;
    const hip = bike
      ? 0.94
      : sit
        ? 0.71
        : walking
          ? 0.889 - 0.025 * Math.cos(4 * Math.PI * phase)
          : 0.9 + 0.004 * Math.sin(t * 2 + seed);
    const lean = bike ? 0.16 : running ? 0.1 : 0.025;
    add(0, 0.016, 0, sit ? 0.9 : 0.68, 1, 0.47, 0, 0, shadow);
    if (lod === 2) {
      add(0, 0.76, 0, 0.31, 1.38, 0.4, shirt);
      add(0, 1.56, 0, 0.22, 0.26, 0.23, hair);
      return;
    }
    add(lean * 0.5, hip + 0.255, 0, 0.316, 0.67, 0.45, shirt, -lean * 1.65, joint);
    add(lean, hip + 0.686, 0, 0.22, 0.275, 0.224, skin, 0, soft);
    add(
      lean - 0.024,
      hip + 0.768,
      0,
      0.239,
      0.173 + (seed % 3) * 0.025,
      0.24,
      role === 'senior' ? 0x938881 : hair,
      0,
      soft,
    );
    if (!lod) {
      if (seed % 3 === 1) add(lean - 0.105, hip + 0.68, 0, 0.116, 0.216, 0.219, hair, 0, soft);
      for (const k of [-1, 1]) add(lean + 0.101, hip + 0.697, 0.047 * k, 0.018, 0.018, 0.018, dark, 0, soft);
      add(lean, hip + 0.54, 0, 0.113, 0.16, 0.118, skin, 0, joint);
      if (['runner', 'child', 'fisher', 'delivery', 'tourist'].includes(role))
        add(lean + 0.055, hip + 0.777, 0, 0.342, 0.058, 0.251, role === 'child' ? 0xffbc25 : shirt, 0, soft);
      if (role === 'suit' || role === 'student')
        add(0.174, hip + 0.335, 0, 0.018, 0.25, 0.049, role === 'student' ? 0x334574 : 0xa76a58);
      if (['student', 'college', 'child', 'tourist'].includes(role))
        add(-0.177, hip + 0.29, 0, 0.18, 0.383, 0.312, role === 'child' ? 0xae303b : dark, -0.08);
      if (action === 'carry') add(0.366, hip + 0.16, 0, 0.38, 0.27, 0.47, 0xba864d);
    }
    for (const side of [-1, 1]) {
      const p = (phase + (side === 1 ? 0 : 0.5)) % 1;
      const swing = p < 0.5 ? 0 : Math.sin((p - 0.5) * Math.PI * 2);
      const foot = bike
        ? 0.18 * Math.cos(2 * Math.PI * p)
        : sit
          ? 0.427
          : walking
            ? stride * (p < 0.5 ? 0.25 - p : -0.25 * Math.cos((p - 0.5) * Math.PI * 2))
            : side * 0.06;
      const ankle = bike
        ? 0.4 + 0.18 * Math.sin(2 * Math.PI * p)
        : sit
          ? 0.16
          : 0.093 + (floor?.(foot) ?? 0) + swing * (running ? 0.24 : 0.14);
      const l = Math.hypot(foot, hip - ankle),
        bend = Math.sqrt(Math.max(0.001, 0.427 ** 2 - l * l * 0.25));
      const kx = foot / 2 + ((hip - ankle) * bend) / l,
        ky = (hip + ankle) / 2 + (foot * bend) / l;
      const z = side * 0.102;
      if (lod) add(foot / 2, (hip + ankle) / 2, z, 0.147, l, 0.14, pants, Math.atan2(foot, hip - ankle));
      else {
        bone(0, hip, kx, ky, z, 0.172, pants);
        bone(kx, ky, foot, ankle, z, 0.137, pants);
        add(foot + 0.053, ankle - 0.035, z, 0.268, 0.117, 0.143, running ? 0xfaf8ed : ink, 0, soft);
      }
      const raised =
        action === 'photo' || action === 'phone' || ((action === 'talk' || action === 'browse') && side > 0);
      const wrist = bike
        ? 0.527
        : raised || sit || action === 'carry'
          ? 0.32
          : walking
            ? -foot * 0.81
            : 0.052;
      const height = bike
        ? 1.16
        : raised
          ? hip + (action === 'photo' ? 0.64 : 0.39 + 0.05 * Math.sin(t * 3))
          : hip + (sit || action === 'carry' ? 0.15 : running ? 0.225 : -0.08 + Math.abs(wrist) * 0.4);
      const ex = (lean + wrist) / 2 - 0.068,
        ey = hip + 0.165;
      bone(lean, hip + 0.416, ex, ey, side * 0.218, 0.127, shirt);
      bone(ex, ey, wrist, height, side * 0.218, 0.103, shirt);
      if (lod) continue;
      add(wrist, height, side * 0.218, 0.098, 0.137, 0.094, skin, 0, soft);
      if (raised && side === 1 && (action === 'photo' || action === 'phone'))
        add(wrist, height + 0.047, 0.15, 0.063, 0.145, 0.11, dark);
      if (side < 0 && !raised && !bike && !sit && (role === 'shopper' || role === 'suit'))
        add(wrist, height - 0.2, -0.294, 0.354, 0.339, 0.135, role === 'suit' ? 0x543733 : 0xe9c185);
    }
  }
  return {
    place,
    add,
    person,
    ring,
    lamp,
    soft,
    shadow,
    begin() {
      for (const m of pools) m.count = 0;
    },
    end() {
      for (const m of pools) {
        m.visible = m.count > 0;
        if (!m.visible) continue;
        for (const attr of [m.instanceMatrix, m.instanceColor!]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, m.count * attr.itemSize);
          attr.needsUpdate = true;
        }
      }
    },
  };
}
export type Studio = ReturnType<typeof studio>;
