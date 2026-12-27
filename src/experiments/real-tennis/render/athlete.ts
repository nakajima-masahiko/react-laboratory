/**
 * 選手の 3D モデル。関節の位置から、胴体・腕・脚の表面を毎フレーム張り直す。
 * 骨ごとの部品をつなぐ方式と違い、肘や膝を深く曲げても継ぎ目が出ない。
 */
import * as THREE from 'three';
import type { Vec3 } from '../motion/types';
import { add, cross, dot, lerp, mid, norm, scale, sub } from '../motion/vec';
import type { RigFrame } from './rig';

export interface Kit {
  skin: string; hair: string; shirt: string; trim: string; shorts: string; shoes: string; racket: string; band: string;
}

const AROUND = 14;

/** 断面の輪を並べた筒。輪の数は固定で、頂点だけを書き換える */
class Tube {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private nor: Float32Array;
  private readonly rings: number;
  private readonly geometry: THREE.BufferGeometry;

  constructor(rings: number, material: THREE.Material) {
    this.rings = rings;
    const count = rings * (AROUND + 1);
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    const index: number[] = [];
    for (let r = 0; r < rings - 1; r++) {
      for (let a = 0; a < AROUND; a++) {
        const i = r * (AROUND + 1) + a;
        const j = i + AROUND + 1;
        index.push(i, i + 1, j, i + 1, j + 1, j);
      }
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setIndex(index);
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** u, v は断面の 2 軸（長さが半径を兼ねる） */
  ring(r: number, c: Vec3, u: Vec3, v: Vec3, square = 1): void {
    const lu = Math.hypot(...u) || 1e-6;
    const lv = Math.hypot(...v) || 1e-6;
    for (let a = 0; a <= AROUND; a++) {
      const t = (a / AROUND) * Math.PI * 2;
      const cs = Math.cos(t);
      const sn = Math.sin(t);
      // square < 1 で角の丸い四角に近づく（胴体用）
      const cu = Math.sign(cs) * Math.abs(cs) ** square;
      const sv = Math.sign(sn) * Math.abs(sn) ** square;
      const o = (r * (AROUND + 1) + a) * 3;
      for (let k = 0; k < 3; k++) {
        this.pos[o + k] = c[k] + u[k] * cu + v[k] * sv;
        this.nor[o + k] = (u[k] / lu / lu) * cs + (v[k] / lv / lv) * sn;
      }
      const l = Math.hypot(this.nor[o], this.nor[o + 1], this.nor[o + 2]) || 1;
      this.nor[o] /= l; this.nor[o + 1] /= l; this.nor[o + 2] /= l;
    }
  }

  commit(): void {
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
  }

  get ringCount(): number {
    return this.rings;
  }
}

/** 2 本の骨に沿う滑らかな中心線。関節の前後だけ丸める */
function limbPoint(a: Vec3, b: Vec3, c: Vec3, t: number, round = 0.16): { p: Vec3; d: Vec3 } {
  const u = t * 2;
  const ab = sub(b, a);
  const bc = sub(c, b);
  if (Math.abs(u - 1) >= round) {
    return u < 1 ? { p: add(a, scale(ab, u)), d: norm(ab) } : { p: add(b, scale(bc, u - 1)), d: norm(bc) };
  }
  const p0 = add(a, scale(ab, 1 - round));
  const p2 = add(b, scale(bc, round));
  const s = (u - (1 - round)) / (2 * round);
  const p = add(add(scale(p0, (1 - s) ** 2), scale(b, 2 * s * (1 - s))), scale(p2, s * s));
  return { p, d: norm(add(scale(ab, 1 - s), scale(bc, s))) };
}

/** [骨に沿った位置 0..1, 半径, 後ろ側へのふくらみ] */
type Profile = [number, number, number?][];
function profileAt(p: Profile, t: number): [number, number] {
  let i = 0;
  while (i < p.length - 2 && p[i + 1][0] < t) i++;
  const [a, b] = [p[i], p[i + 1]];
  const u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  const e = u * u * (3 - 2 * u);
  return [a[1] + (b[1] - a[1]) * e, (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * e];
}

const ARM: Profile = [[0, 0.056], [0.14, 0.06], [0.3, 0.05], [0.42, 0.043], [0.5, 0.041], [0.6, 0.046], [0.75, 0.038], [0.93, 0.0275], [1, 0.028]];
const LEG: Profile = [[0, 0.09], [0.12, 0.092], [0.3, 0.079], [0.44, 0.06], [0.5, 0.057], [0.56, 0.053], [0.67, 0.061, 0.018], [0.8, 0.047, 0.01], [0.94, 0.035], [1, 0.036]];
const SLEEVE: Profile = [[0, 0.066], [0.08, 0.076], [0.2, 0.073], [0.3, 0.07]];
const SHORTS: Profile = [[0, 0.088], [0.1, 0.104], [0.26, 0.107], [0.38, 0.106]];

/** 胴体: [骨盤 → 首 の割合, 横の半径, 前後の半径, 前へのずれ] */
const SHIRT: [number, number, number, number][] = [
  [-0.02, 0.172, 0.13, 0], [0.05, 0.164, 0.122, 0], [0.16, 0.148, 0.106, 0.004], [0.32, 0.144, 0.102, 0.008], [0.52, 0.158, 0.111, 0.012],
  [0.7, 0.174, 0.116, 0.012], [0.84, 0.18, 0.106, 0.006], [0.93, 0.158, 0.088, 0], [0.99, 0.112, 0.071, -0.004], [1.04, 0.07, 0.06, -0.006], [1.05, 0.056, 0.054, -0.006],
];
const HIPS: [number, number, number, number][] = [
  [-0.26, 0.03, 0.03, 0], [-0.22, 0.13, 0.095, 0], [-0.14, 0.168, 0.12, 0], [-0.04, 0.166, 0.121, 0], [0.06, 0.152, 0.11, 0], [0.12, 0.13, 0.09, 0],
];

function headGroup(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: kit.skin, roughness: 0.62 });
  const hair = new THREE.MeshStandardMaterial({ color: kit.hair, roughness: 0.88 });
  const band = new THREE.MeshStandardMaterial({ color: kit.band, roughness: 0.8 });
  const skull = new THREE.SphereGeometry(1, 28, 22);
  const p = skull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    // 下半分を顎へ絞り、顔の面を少し平らにする（顔は -z）
    const low = Math.max(0, -y);
    const w = 1 - 0.36 * low ** 1.6;
    if (z < 0) z *= 0.94 + 0.05 * low;
    else z *= 1 - 0.32 * low;
    if (y < 0) y *= 1.1;
    p.setXYZ(i, x * 0.076 * w, y * 0.112, z * 0.098 * (1 - 0.1 * low));
  }
  skull.computeVertexNormals();
  g.add(new THREE.Mesh(skull, skin));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
  cap.scale.set(0.083, 0.115, 0.107);
  cap.position.set(0, 0.008, 0.009);
  cap.rotation.x = 0.42;
  g.add(cap);
  const head = new THREE.Mesh(new THREE.TorusGeometry(0.0885, 0.011, 8, 32), band);
  head.scale.set(0.93, 1.14, 1.9);
  head.rotation.x = Math.PI / 2 + 0.14;
  head.position.set(0, 0.042, 0.002);
  g.add(head);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.0125, 0.036, 8), skin);
  nose.position.set(0, -0.013, -0.096);
  nose.rotation.x = 0.3;
  g.add(nose);
  const white = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.3 });
  const iris = new THREE.MeshStandardMaterial({ color: '#2a1d16', roughness: 0.25 });
  const lip = new THREE.MeshStandardMaterial({ color: new THREE.Color(kit.skin).multiplyScalar(0.72), roughness: 0.6 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0118, 12, 10), white);
    eye.scale.set(1.15, 0.7, 0.6);
    eye.position.set(s * 0.029, 0.008, -0.0835);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 10, 8), iris);
    pupil.position.set(s * 0.0285, 0.008, -0.0885);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0032, 0.022, 3, 6), hair);
    brow.rotation.z = Math.PI / 2 - s * 0.12;
    brow.position.set(s * 0.03, 0.0245, -0.0875);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), skin);
    ear.scale.set(0.4, 1, 0.65);
    ear.position.set(s * 0.076, -0.002, 0.008);
    g.add(eye, pupil, brow, ear);
  }
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.0034, 0.026, 3, 6), lip);
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, -0.05, -0.0845);
  g.add(mouth);
  return g;
}

function shoe(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const upper = new THREE.MeshStandardMaterial({ color: kit.shoes, roughness: 0.55 });
  const sole = new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.7 });
  const accent = new THREE.MeshStandardMaterial({ color: kit.trim, roughness: 0.6 });
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.1);
  shape.bezierCurveTo(0.045, 0.1, 0.056, 0.055, 0.05, 0);
  shape.bezierCurveTo(0.05, -0.05, 0.043, -0.09, 0, -0.095);
  shape.bezierCurveTo(-0.043, -0.09, -0.05, -0.05, -0.05, 0);
  shape.bezierCurveTo(-0.056, 0.055, -0.045, 0.1, 0, 0.1);
  const base = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 8 }), sole);
  base.scale.set(0.9, 1.45, 1);
  base.rotation.x = -Math.PI / 2;
  base.position.set(0, -0.082, -0.048);
  const body = new THREE.SphereGeometry(1, 18, 12);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const y = p.getY(i);
    // つま先（-z）へ低くなる甲
    const high = 0.062 + 0.03 * Math.max(-0.7, z);
    p.setXYZ(i, p.getX(i) * 0.046, Math.max(-0.5, y) * high, z * 0.14);
  }
  body.computeVertexNormals();
  const top = new THREE.Mesh(body, upper);
  top.position.set(0, -0.03, -0.047);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.012, 0.03), accent);
  stripe.position.set(0, -0.034, -0.03);
  stripe.rotation.x = 0.5;
  g.add(base, top, stripe);
  return g;
}

function hand(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: kit.skin, roughness: 0.62 });
  // y = 握った物の軸, -z = 指の付け根の向き
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), skin);
  palm.scale.set(0.029, 0.045, 0.034);
  palm.position.z = 0.012;
  g.add(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0088, 7, 12, Math.PI * 1.45), skin);
    f.rotation.x = Math.PI / 2;
    f.rotation.z = 0.5;
    f.position.set(0, 0.03 - i * 0.0195, -0.008);
    g.add(f);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0098, 0.034, 4, 8), skin);
  thumb.position.set(-0.02, 0.03, -0.014);
  thumb.rotation.set(-0.7, 0, 0.35);
  g.add(thumb);
  return g;
}

function racketGroup(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: kit.racket, roughness: 0.3, metalness: 0.25 });
  const grip = new THREE.MeshStandardMaterial({ color: '#23262b', roughness: 0.9 });
  // +y = ヘッドの向き, +z = 打球面
  const headY = 0.52;
  const curve = new THREE.EllipseCurve(0, headY, 0.127, 0.166, 0, Math.PI * 2);
  const pts = curve.getPoints(48).slice(0, 48).map((p) => new THREE.Vector3(p.x, p.y, 0));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, 0.0105, 8, true), frame));
  for (const s of [-1, 1]) {
    const arm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.007, 0.13, 0), new THREE.Vector3(s * 0.022, 0.24, 0), new THREE.Vector3(s * 0.062, 0.33, 0), new THREE.Vector3(s * 0.098, 0.414, 0),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(arm, 14, 0.0095, 7), frame));
  }
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0145, 0.09, 8), frame);
  shaft.position.y = 0.115;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0158, 0.0168, 0.21, 8), grip);
  handle.position.y = -0.02;
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.0195, 0.014, 8), frame);
  butt.position.y = -0.128;
  g.add(shaft, handle, butt);
  const lines: number[] = [];
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.0158;
    const h = 0.16 * Math.sqrt(Math.max(0, 1 - (x / 0.121) ** 2));
    lines.push(x, headY - h, 0, x, headY + h, 0);
  }
  for (let i = -9; i <= 9; i++) {
    const y = i * 0.0165;
    const w = 0.121 * Math.sqrt(Math.max(0, 1 - (y / 0.16) ** 2));
    lines.push(-w, headY + y, 0, w, headY + y, 0);
  }
  const string = new THREE.BufferGeometry();
  string.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  g.add(new THREE.LineSegments(string, new THREE.LineBasicMaterial({ color: '#f5f3df', transparent: true, opacity: 0.75 })));
  return g;
}

const M = new THREE.Matrix4();
function orient(o: THREE.Object3D, p: Vec3, x: Vec3, y: Vec3, z: Vec3): void {
  M.set(x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1);
  o.quaternion.setFromRotationMatrix(M);
  o.position.set(...p);
}
/** 前 (-z) と上のおおよその向きから姿勢を決める */
function face(o: THREE.Object3D, p: Vec3, forward: Vec3, up: Vec3): void {
  const z = scale(norm(forward), -1);
  const x = norm(cross(up, z));
  orient(o, p, x, cross(z, x), z);
}

const BONE_LINKS: [keyof RigFrame['s'], keyof RigFrame['s']][] = [
  ['pelvis', 'neck'], ['neck', 'head'], ['neck', 'shoulderL'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['neck', 'shoulderR'],
  ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['pelvis', 'hipL'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['pelvis', 'hipR'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'],
];

export class Athlete {
  readonly group = new THREE.Group();
  readonly racket: THREE.Group;
  private readonly body = new THREE.Group();
  private readonly overlay = new THREE.Group();
  private readonly shirt: Tube;
  private readonly hips: Tube;
  private readonly neck: Tube;
  private readonly arms: [Tube, Tube];
  private readonly sleeves: [Tube, Tube];
  private readonly legs: [Tube, Tube];
  private readonly shorts: [Tube, Tube];
  private readonly socks: [Tube, Tube];
  private readonly wrist: Tube;
  private readonly head: THREE.Group;
  private readonly hands: [THREE.Group, THREE.Group];
  private readonly shoes: [THREE.Group, THREE.Group];
  private readonly lines: THREE.LineSegments;
  private readonly joints: THREE.InstancedMesh;

  constructor(kit: Kit) {
    const mat = (color: string, roughness: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness, side });
    const skin = mat(kit.skin, 0.6);
    const shirt = mat(kit.shirt, 0.82, THREE.DoubleSide);
    const shorts = mat(kit.shorts, 0.85, THREE.DoubleSide);
    const pair = (rings: number, m: THREE.Material): [Tube, Tube] => [new Tube(rings, m), new Tube(rings, m)];
    this.shirt = new Tube(SHIRT.length * 2 - 1, shirt);
    this.hips = new Tube(HIPS.length, shorts);
    this.neck = new Tube(4, skin);
    this.arms = pair(26, skin);
    this.sleeves = pair(8, shirt);
    this.legs = pair(28, skin);
    this.shorts = pair(9, shorts);
    this.socks = pair(5, mat('#f4f4f4', 0.9));
    this.wrist = new Tube(4, mat(kit.band, 0.9));
    this.head = headGroup(kit);
    this.racket = racketGroup(kit);
    this.hands = [hand(kit), hand(kit)];
    this.shoes = [shoe(kit), shoe(kit)];
    const tubes = [this.shirt, this.hips, this.neck, this.wrist, ...this.arms, ...this.sleeves, ...this.legs, ...this.shorts, ...this.socks];
    this.body.add(...tubes.map((t) => t.mesh), this.head, this.racket, ...this.hands, ...this.shoes);
    this.body.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BONE_LINKS.length * 6), 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#7df9ff', depthTest: false, transparent: true }));
    this.joints = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe45c', depthTest: false, transparent: true }), 16);
    this.lines.frustumCulled = false;
    this.joints.frustumCulled = false;
    this.lines.renderOrder = 10;
    this.joints.renderOrder = 11;
    this.overlay.add(this.lines, this.joints);
    this.overlay.visible = false;
    this.group.add(this.body, this.overlay);
  }

  /** 骨格を重ねて表示する。体は半透明にする */
  setSkeleton(on: boolean): void {
    if (this.overlay.visible === on) return;
    this.overlay.visible = on;
    this.body.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        o.material.transparent = on;
        o.material.opacity = on ? 0.42 : 1;
        o.material.needsUpdate = true;
      }
    });
  }

  private limb(tube: Tube, a: Vec3, b: Vec3, c: Vec3, profile: Profile, front: Vec3, from = 0, to = 1, grow = 0): void {
    const last = tube.ringCount - 1;
    for (let i = 0; i <= last; i++) {
      const t = from + ((to - from) * i) / last;
      const { p, d } = limbPoint(a, b, c, t);
      const f = norm(sub(front, scale(d, dot(front, d))));
      const u = cross(f, d);
      const [r, bulge] = profileAt(profile, t);
      const taper = i === 0 && from === 0 ? 0.6 : 1;
      tube.ring(i, add(p, scale(f, -bulge)), scale(u, (r + grow) * taper), scale(f, (r + grow) * taper));
    }
    tube.commit();
  }

  update({ s, footL, footR, gaze, racket }: RigFrame): void {
    const spine = sub(s.neck, s.pelvis);
    const up = norm(spine);
    const hipX = norm(sub(s.hipR, s.hipL));
    const shX = norm(sub(s.shoulderR, s.shoulderL));
    const across = (t: number): Vec3 => {
      const k = Math.max(0, Math.min(1, (t - 0.05) / 0.75));
      const v = lerp(hipX, shX, k * k * (3 - 2 * k));
      return norm(sub(v, scale(up, dot(v, up))));
    };
    const forwardOf = (x: Vec3) => cross(up, x);
    const torso = (tube: Tube, table: [number, number, number, number][], sub2: number) => {
      const last = tube.ringCount - 1;
      for (let i = 0; i <= last; i++) {
        const k = Math.min(table.length - 2, Math.floor(i / sub2));
        const f = (i - k * sub2) / sub2;
        const v = table[k].map((a, j) => a + (table[k + 1][j] - a) * f);
        const x = across(v[0]);
        // 断面の並びを腕・脚と同じ向き（下から上）にそろえる
        const fw = forwardOf(x);
        const c = add(add(s.pelvis, scale(spine, v[0])), scale(fw, v[3]));
        tube.ring(i, c, scale(x, v[1]), scale(fw, v[2]), 0.82);
      }
      tube.commit();
    };
    torso(this.shirt, SHIRT, 2);
    torso(this.hips, HIPS, 1);

    // 首と頭
    const headUp = norm(sub(s.head, s.neck));
    const gz = norm(gaze);
    const skull = add(s.head, add(scale(headUp, 0.045), scale(gz, 0.012)));
    for (let i = 0; i < 4; i++) {
      const c = lerp(add(s.neck, scale(up, -0.02)), add(skull, scale(headUp, -0.05)), i / 3);
      const x = across(1);
      this.neck.ring(i, c, scale(x, 0.058 - i * 0.002), scale(forwardOf(x), 0.056 - i * 0.002));
    }
    this.neck.commit();
    face(this.head, skull, gz, headUp);

    const chest = forwardOf(across(0.9));
    const sides = [
      { k: 'L', sh: s.shoulderL, el: s.elbowL, wr: s.wristL, h: s.handL, hip: s.hipL, kn: s.kneeL, an: s.ankleL, foot: footL },
      { k: 'R', sh: s.shoulderR, el: s.elbowR, wr: s.wristR, h: s.handR, hip: s.hipR, kn: s.kneeR, an: s.ankleR, foot: footR },
    ];
    sides.forEach((q, i) => {
      const sh = add(q.sh, scale(up, -0.045));
      this.limb(this.arms[i], sh, q.el, q.wr, ARM, chest);
      this.limb(this.sleeves[i], sh, q.el, q.wr, SLEEVE, chest, 0, 0.3);
      this.limb(this.legs[i], q.hip, q.kn, q.an, LEG, q.foot, 0.22);
      this.limb(this.shorts[i], q.hip, q.kn, q.an, SHORTS, q.foot, 0, 0.38);
      this.limb(this.socks[i], q.hip, q.kn, q.an, LEG, q.foot, 0.87, 1, 0.005);
      face(this.shoes[i], q.an, q.foot, norm(sub(q.kn, q.an)));
    });
    // リストバンド（利き手）
    this.limb(this.wrist, add(s.shoulderR, scale(up, -0.045)), s.elbowR, s.wristR, ARM, chest, 0.86, 0.95, 0.006);

    const side = cross(racket.shaft, racket.face);
    orient(this.racket, s.handR, side, racket.shaft, racket.face);
    const grip = (g: THREE.Group, h: Vec3, w: Vec3) => {
      const y = racket.shaft;
      let z = sub(w, h);
      z = norm(sub(z, scale(y, dot(z, y))));
      orient(g, h, cross(y, z), y, z);
    };
    grip(this.hands[1], s.handR, s.wristR);
    grip(this.hands[0], s.handL, s.wristL);

    if (this.overlay.visible) {
      const a = this.lines.geometry.attributes.position as THREE.BufferAttribute;
      BONE_LINKS.forEach(([p, q], i) => { a.setXYZ(i * 2, ...s[p]); a.setXYZ(i * 2 + 1, ...s[q]); });
      a.needsUpdate = true;
      const pts: Vec3[] = [s.pelvis, s.neck, s.head, s.shoulderL, s.elbowL, s.wristL, s.shoulderR, s.elbowR, s.wristR, s.hipL, s.kneeL, s.ankleL, s.hipR, s.kneeR, s.ankleR, mid(s.pelvis, s.neck)];
      pts.forEach((p, i) => this.joints.setMatrixAt(i, M.makeTranslation(...p)));
      this.joints.instanceMatrix.needsUpdate = true;
    }
  }
}
