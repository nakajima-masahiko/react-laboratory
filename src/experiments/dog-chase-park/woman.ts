import * as THREE from 'three';
import { D2R, TAU, V, aim, clamp, ease, ellipsoid, keyframe, lerp, material, mesh, taper, twoBoneIK, wrapAngle } from './util';
import type { Keyframes, PathSampler } from './util';

export type GaitMode = 'auto' | 'walk' | 'jog';

/* 体の寸法（m）。hotel-concierge.glb の骨の長さに合わせている */
export const THIGH = 0.3754, SHIN = 0.3991, HIP_HALF_WIDTH = 0.0712, TOE_OUT = 6 * D2R;
const FOOT_X = 0.085, ANKLE_HEIGHT = 0.126, PROCEDURAL_SHOE_OFFSET = 0.041;

interface GaitParams {
  T: number; v: number; sf: number; zIC: number; lift: number; liftK: number; zK: number; hip: number; vy: number; lat: number; roll: number;
  yawP: number; yawT: number; lean: number; arm: number; armM: number; el0: number; el1: number; pitch: Keyframes;
}
/** 歩き：1周期32コマ、小走り：20コマ（30fps）。足部の角度は周期の中の位相で決める */
const WALK: GaitParams = {
  T: 32 / 30, v: 1.0, sf: 19 / 32, zIC: 0.25, lift: 0.05, liftK: 0.8, zK: 1.0, hip: 0.89, vy: 0.033, lat: 0.024, roll: 3.4, yawP: 4.8, yawT: 4.3, lean: 3, arm: 22, armM: 2, el0: 20, el1: 9.5,
  pitch: [[0, 17], [0.1, 0], [0.34, 0], [0.47, -7], [0.594, -36], [0.7, -18], [0.85, 3], [0.95, 12], [1, 17]],
};
/** タイトスカートとパンプスでも無理のない、控えめな小走り */
const JOG: GaitParams = {
  T: 20 / 30, v: 1.5, sf: 7 / 20, zIC: 0.13, lift: 0.05, liftK: 1.0, zK: 1.0, hip: 0.885, vy: 0.049, lat: 0.012, roll: 3.1, yawP: 6.3, yawT: 6, lean: 7.5, arm: 26, armM: 2, el0: 74, el1: 10,
  pitch: [[0, 8], [0.06, 0], [0.15, 0], [0.27, -14], [0.35, -28], [0.5, -20], [0.68, -6], [0.86, 2], [0.95, 8], [1, 8]],
};
type NumericKey = Exclude<keyof GaitParams, 'pitch'>;

export const WALK_PHASES: [number, string][] = [[0.03, '初期接地'], [0.125, '荷重応答期'], [0.34, '立脚中期'], [0.5, '立脚終期'], [0.625, '前遊脚期'], [0.78, '遊脚初期'], [0.875, '遊脚中期'], [1.01, '遊脚終期']];
export const JOG_PHASES: [number, string][] = [[0.05, '接地'], [0.2, '沈み込み'], [0.35, '蹴り出し'], [0.5, '滞空'], [0.85, '脚の回収'], [1.01, '滞空']];

/** 靴底の最低点を床に合わせたときの足首の高さ（かかと・つま先で転がる） */
export function ankleHeight(pitch: number) {
  const c = Math.cos(pitch), s = Math.sin(pitch);
  return -Math.min(-ANKLE_HEIGHT * c - 0.06 * s, -ANKLE_HEIGHT * c + 0.14 * s);
}
/** ロッカー（かかと→足首→前足部）による足首の前後移動 */
export function rockerOffset(pitch: number) {
  return pitch > 0 ? 0.06 * Math.cos(pitch) - ANKLE_HEIGHT * Math.sin(pitch) - 0.06 : 0.14 - ANKLE_HEIGHT * Math.sin(pitch) - 0.14 * Math.cos(pitch);
}

export interface WomanLeg {
  side: 1 | -1; thigh: THREE.Group; shank: THREE.Group; foot: THREE.Group; toe: THREE.Group; upper: THREE.Group; fore: THREE.Group;
  stance: boolean; anchor: THREE.Vector3; forward: THREE.Vector3; liftFrom: THREE.Vector3; stanceAtLift: number; local: THREE.Vector3;
  prev: number; yaw: number; pitch: number; t: number; ph: number;
  hip: THREE.Vector3; knee: THREE.Vector3; ankle: THREE.Vector3; thighDir: THREE.Vector3;
}
export interface ArmDirections { upper: THREE.Vector3; fore: THREE.Vector3; upperFront: THREE.Vector3; foreFront: THREE.Vector3 }
export interface WomanPose {
  pelvis: THREE.Vector3; qPelvis: THREE.Quaternion; qThorax: THREE.Quaternion; qNeck: THREE.Quaternion; qHead: THREE.Quaternion;
  spine: THREE.Vector3[]; neckBase: THREE.Vector3; headPos: THREE.Vector3; arms: THREE.Vector3[][]; armDirs: ArmDirections[];
}
export interface DogInfo { gap: number; waiting: boolean; position: THREE.Vector3 }

function faceTexture(open: boolean) {
  const S = 512, canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  if (!g) return texture;
  const X = (x: number) => (x + 0.85) / 1.7 * S, Y = (y: number) => (0.7 - y) / 1.7 * S, R = (r: number) => r / 1.7 * S;
  g.fillStyle = '#f2ccbc'; g.fillRect(0, 0, S, S);
  for (const s of [1, -1]) {
    const blush = g.createRadialGradient(X(s * 0.47), Y(-0.36), 0, X(s * 0.47), Y(-0.36), R(0.2));
    blush.addColorStop(0, 'rgba(238,140,140,0.4)'); blush.addColorStop(1, 'rgba(238,140,140,0)');
    g.fillStyle = blush; g.fillRect(0, 0, S, S);
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of [1, -1]) {
    const cx = X(s * 0.35), cy = Y(-0.05), w = R(0.33), h = R(0.25);
    g.strokeStyle = '#6e4c3c'; g.lineWidth = R(0.032);
    g.beginPath(); g.moveTo(X(s * 0.17), Y(0.17)); g.quadraticCurveTo(X(s * 0.36), Y(0.26), X(s * 0.56), Y(0.16)); g.stroke();
    if (open) {
      g.save(); g.beginPath(); g.ellipse(cx, cy, w / 2, h / 2, 0, 0, TAU); g.clip();
      g.fillStyle = '#fbf7f4'; g.fillRect(cx - w, cy - h, 2 * w, 2 * h);
      const ir = R(0.105), iy = cy + R(0.012);
      const iris = g.createRadialGradient(cx, iy - ir * 0.35, ir * 0.1, cx, iy, ir);
      iris.addColorStop(0, '#b07a52'); iris.addColorStop(0.55, '#6e432b'); iris.addColorStop(1, '#3a2016');
      g.fillStyle = iris; g.beginPath(); g.arc(cx, iy, ir, 0, TAU); g.fill();
      g.fillStyle = '#24150f'; g.beginPath(); g.arc(cx, iy, ir * 0.42, 0, TAU); g.fill();
      g.fillStyle = 'rgba(80,45,35,0.28)'; g.fillRect(cx - w, cy - h / 2, 2 * w, h * 0.24);
      g.restore();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(cx + R(0.03), cy - R(0.025), R(0.024), 0, TAU); g.fill();
      g.beginPath(); g.arc(cx - R(0.035), cy + R(0.045), R(0.011), 0, TAU); g.fill();
      g.strokeStyle = '#2a1a14'; g.lineWidth = R(0.03);
      g.beginPath(); g.ellipse(cx, cy, w / 2, h / 2, 0, Math.PI * 1.03, Math.PI * 1.97); g.stroke();
      g.beginPath(); g.moveTo(cx + s * w * 0.47, cy - h * 0.12); g.lineTo(cx + s * w * 0.58, cy - h * 0.26); g.stroke();
      g.strokeStyle = 'rgba(120,80,64,0.7)'; g.lineWidth = R(0.01);
      g.beginPath(); g.ellipse(cx, cy, w / 2, h / 2, 0, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
      g.strokeStyle = 'rgba(170,115,100,0.8)'; g.lineWidth = R(0.009);
      g.beginPath(); g.ellipse(cx, cy - h * 0.14, w * 0.5, h * 0.6, 0, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
    } else {
      g.strokeStyle = '#2a1a14'; g.lineWidth = R(0.028);
      g.beginPath(); g.ellipse(cx, cy - h * 0.05, w / 2, h * 0.22, 0, Math.PI * 0.05, Math.PI * 0.95); g.stroke();
    }
  }
  g.strokeStyle = 'rgba(200,140,122,0.9)'; g.lineWidth = R(0.014);
  g.beginPath(); g.moveTo(X(0.03), Y(-0.27)); g.quadraticCurveTo(X(0.05), Y(-0.34), X(0), Y(-0.36)); g.stroke();
  g.fillStyle = '#d98587'; g.beginPath(); g.ellipse(X(0), Y(-0.565), R(0.085), R(0.024), 0, 0, TAU); g.fill();
  g.fillStyle = '#e39595'; g.beginPath(); g.ellipse(X(0), Y(-0.605), R(0.075), R(0.034), 0, 0, TAU); g.fill();
  g.strokeStyle = '#b8646b'; g.lineWidth = R(0.01);
  g.beginPath(); g.moveTo(X(-0.085), Y(-0.575)); g.quadraticCurveTo(X(0), Y(-0.6), X(0.085), Y(-0.575)); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(X(0.02), Y(-0.6), R(0.025), R(0.008), 0, 0, TAU); g.fill();
  texture.needsUpdate = true;
  return texture;
}

/**
 * 歩行分析の考え方で歩く女性。骨盤（移動・傾き・回旋）、2本の骨のIK、
 * 3つのロッカー、体幹の段階的なひねりを計算し、簡易モデルの部品を動かす。
 * 計算した姿勢（WomanPose）はリポジトリのモデルの骨を動かすのにも使う。
 */
export function createWoman(scene: THREE.Scene, path: PathSampler) {
  const root = new THREE.Group(); scene.add(root);
  const mat = {
    skin: material(0xf2ccbc), hair: material(0x4a362e, { side: THREE.DoubleSide, roughness: 0.6 }), vest: material(0x2c3350, { roughness: 0.9 }),
    blouse: material(0xf3ecdf, { roughness: 0.85 }), skirt: material(0x2c3350, { roughness: 0.9, side: THREE.DoubleSide }), bow: material(0xd98a92, { roughness: 0.6 }),
    button: material(0x1d2236, { roughness: 0.4 }), badge: material(0xc9a55a, { roughness: 0.35, metalness: 0.6 }), legs: material(0xe8c6b0, { roughness: 0.55 }),
    shoe: material(0x1f2436, { roughness: 0.35 }), face: new THREE.MeshStandardMaterial({ roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  };
  const part = (...children: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...children); root.add(g); return g; };

  /* 骨盤とタイトスカート（1枚の筒を毎フレーム太ももに合わせて変形） */
  const pelvisPart = part(ellipsoid(0.135, 0.095, 0.105, mat.skirt));
  const SKIRT = { seg: 44, rows: 12, length: 0.43, top: 0.04 };
  const skirtGeometry = new THREE.CylinderGeometry(1, 1, 1, SKIRT.seg, SKIRT.rows, true, Math.PI, TAU);
  const skirtPos = skirtGeometry.attributes.position;
  const skirtBase: [number, number][] = [];
  for (let i = 0; i < skirtPos.count; i++) {
    const col = i % (SKIRT.seg + 1), t = 0.5 - skirtPos.getY(i);
    let theta = Math.PI + col / SKIRT.seg * TAU;
    if (t > 0.8 && (col === 0 || col === SKIRT.seg)) theta += (col === 0 ? 1 : -1) * 0.13 * (t - 0.8) / 0.2; // 後ろのスリット
    skirtBase.push([theta, t]);
  }
  pelvisPart.add(mesh(skirtGeometry, mat.skirt));

  /* ベスト・ブラウス・リボン */
  const hem = mesh(new THREE.CylinderGeometry(0.1, 0.138, 0.09, 28), mat.vest); hem.position.y = -0.04; hem.scale.z = 0.85;
  const chest = part(ellipsoid(0.128, 0.1, 0.088, mat.vest));
  for (const s of [1, -1]) { const bust = ellipsoid(0.056, 0.052, 0.05, mat.vest); bust.position.set(s * 0.05, -0.025, 0.052); bust.rotation.set(0.25, s * 0.25, 0); chest.add(bust); }
  const vee = ellipsoid(0.042, 0.06, 0.02, mat.blouse); vee.position.set(0, 0.07, 0.074);
  const badge = mesh(new THREE.BoxGeometry(0.045, 0.011, 0.004), mat.badge); badge.position.set(0.075, 0.04, 0.076); badge.rotation.y = 0.5;
  const topButton = mesh(new THREE.SphereGeometry(0.006, 8, 6), mat.button); topButton.position.set(0, -0.05, 0.084);
  chest.add(vee, badge, topButton);
  const belly = part(ellipsoid(0.108, 0.09, 0.082, mat.vest));
  for (const y of [0.03, -0.035]) { const b = mesh(new THREE.SphereGeometry(0.006, 8, 6), mat.button); b.position.set(0, y, 0.083); belly.add(b); }
  const torso = [part(ellipsoid(0.1, 0.08, 0.08, mat.vest), hem), belly, chest];
  const neckGeometry = new THREE.CylinderGeometry(0.03, 0.034, 0.09, 12); neckGeometry.translate(0, 0.045, 0);
  const neck = part(mesh(neckGeometry, mat.skin));
  const collarRing = mesh(new THREE.TorusGeometry(0.052, 0.016, 8, 20), mat.blouse); collarRing.rotation.x = Math.PI / 2;
  const collar = part(collarRing);
  const knot = ellipsoid(0.016, 0.014, 0.012, mat.bow); knot.position.set(0, -0.01, 0.062); collar.add(knot);
  for (const s of [1, -1]) {
    const loop = ellipsoid(0.032, 0.018, 0.012, mat.bow); loop.position.set(s * 0.03, -0.006, 0.058); loop.rotation.z = s * 0.25;
    const tail = mesh(new THREE.BoxGeometry(0.02, 0.06, 0.006), mat.bow); tail.position.set(s * 0.014, -0.045, 0.066); tail.rotation.z = s * 0.3;
    collar.add(loop, tail);
  }

  /* 頭：ハーフアップの髪と、描いた顔（まばたき用に2枚） */
  const head = part(ellipsoid(0.108, 0.118, 0.106, mat.skin, 28));
  const hairCap = mesh(new THREE.SphereGeometry(0.118, 32, 16, 0, TAU, 0, Math.PI * 0.56), mat.hair); hairCap.position.set(0, 0.016, -0.008);
  const hairBack = mesh(new THREE.CylinderGeometry(0.12, 0.135, 0.27, 32, 1, true, Math.PI * 0.28, Math.PI * 1.44), mat.hair); hairBack.position.set(0, -0.1, -0.012);
  const twist = mesh(new THREE.TorusGeometry(0.035, 0.014, 8, 16), mat.hair); twist.position.set(0, 0.02, -0.118);
  const twistBand = ellipsoid(0.05, 0.022, 0.02, mat.hair); twistBand.position.set(0, 0.035, -0.115);
  const bangs = ellipsoid(0.1, 0.04, 0.045, mat.hair); bangs.position.set(0.018, 0.075, 0.078); bangs.rotation.set(-0.35, 0, -0.2);
  head.add(hairCap, hairBack, twist, twistBand, bangs);
  for (const s of [1, -1]) { const lock = ellipsoid(0.022, 0.11, 0.03, mat.hair); lock.position.set(s * 0.1, -0.045, 0.045); lock.rotation.z = s * 0.08; head.add(lock); }
  const faceOpen = faceTexture(true), faceClosed = faceTexture(false);
  mat.face.map = faceOpen;
  const faceGeometry = new THREE.SphereGeometry(1, 40, 32, Math.PI / 2 - 1.15, 2.3, 0.7, Math.PI - 0.75);
  const facePos = faceGeometry.attributes.position, faceUv = faceGeometry.attributes.uv;
  for (let i = 0; i < facePos.count; i++) faceUv.setXY(i, (facePos.getX(i) + 0.85) / 1.7, (facePos.getY(i) + 1) / 1.7);
  const face = new THREE.Mesh(faceGeometry, mat.face); face.scale.set(0.108, 0.118, 0.106).multiplyScalar(1.002); head.add(face);

  /* 脚と腕 */
  const legs: WomanLeg[] = ([1, -1] as const).map(side => {
    const thigh = part(taper(0.062, 0.048, 0, THIGH, mat.legs));
    const calf = ellipsoid(0.048, 0.085, 0.05, mat.legs); calf.position.set(0, -0.12, -0.01);
    const shank = part(ellipsoid(0.048, 0.048, 0.048, mat.legs), taper(0.046, 0.042, 0, 0.17, mat.legs), calf, taper(0.042, 0.03, 0.17, SHIN, mat.legs));
    const toe = new THREE.Group(); toe.position.set(0, -0.06, 0.115);
    const toeUpper = ellipsoid(0.037, 0.022, 0.055, mat.shoe); toeUpper.position.set(0, -0.004, 0.022);
    const toeSole = mesh(new THREE.BoxGeometry(0.07, 0.012, 0.08), mat.shoe); toeSole.position.set(0, -0.019, 0.035);
    toe.add(toeUpper, toeSole);
    const vamp = ellipsoid(0.042, 0.03, 0.085, mat.shoe); vamp.position.set(0, -0.05, 0.025);
    const heel = mesh(new THREE.BoxGeometry(0.04, 0.05, 0.035), mat.shoe); heel.position.set(0, -0.06, -0.045);
    const sole = mesh(new THREE.BoxGeometry(0.07, 0.012, 0.12), mat.shoe); sole.position.set(0, -0.06, 0.055); sole.rotation.x = -0.2;
    const foot = part(vamp, heel, sole, toe);
    foot.children.forEach(o => { o.position.y -= PROCEDURAL_SHOE_OFFSET; });
    const upper = part(ellipsoid(0.046, 0.046, 0.046, mat.blouse), taper(0.042, 0.038, 0, 0.27, mat.blouse));
    const hand = ellipsoid(0.025, 0.04, 0.02, mat.skin); hand.position.y = -0.265;
    const fore = part(ellipsoid(0.039, 0.039, 0.039, mat.blouse), taper(0.038, 0.044, 0, 0.19, mat.blouse), taper(0.034, 0.032, 0.19, 0.225, mat.blouse), hand);
    return {
      side, thigh, shank, foot, toe, upper, fore, stance: true, anchor: V(), forward: V(), liftFrom: V(), stanceAtLift: 0.6, local: V(),
      prev: 0, yaw: 0, pitch: 0, t: 0, ph: 0, hip: V(), knee: V(), ankle: V(), thighDir: V(0, -1, 0),
    };
  });

  const parts: THREE.Object3D[] = [pelvisPart, ...torso, neck, collar, head, ...legs.flatMap(l => [l.thigh, l.shank, l.foot, l.upper, l.fore])];
  const materials: THREE.Material[] = Object.values(mat);

  const state = { phase: 0, blend: 0, blendTarget: 0, distance: 0, heading: 0, time: 0, smile: 0.85, open: 0.05, tilt: 0, pelvisHeight: 0.85 };

  function updateSkirt() {
    for (let i = 0; i < skirtPos.count; i++) {
      const [theta, t] = skirtBase[i];
      const nx = Math.sin(theta), nz = Math.cos(theta), y = SKIRT.top - t * SKIRT.length;
      let r = (0.112 + 0.036 * Math.sin(Math.min(t / 0.32, 1) * Math.PI / 2) - 0.02 * Math.max(0, t - 0.32)) * (1 - 0.09 * nz * nz);
      for (const leg of legs) {
        const d = Math.max(0, -y), along = Math.min(THIGH * 0.95, d / Math.max(0.3, -leg.thighDir.y));
        const cx = leg.side * HIP_HALF_WIDTH + leg.thighDir.x * along, cz = leg.thighDir.z * along;
        const need = cx * nx + cz * nz + lerp(0.062, 0.048, clamp(along / THIGH, 0, 1)) + 0.012;
        r = 0.5 * (r + need + Math.sqrt((r - need) * (r - need) + 0.0006)); // なめらかな max
      }
      skirtPos.setXYZ(i, r * nx, y, r * nz);
    }
    skirtPos.needsUpdate = true; skirtGeometry.computeVertexNormals(); skirtGeometry.computeBoundingSphere();
  }

  function place(distance: number) {
    state.distance = distance;
    const p = path(distance); state.heading = p.heading;
    root.position.set(p.p.x, 0, p.p.y); root.rotation.y = state.heading; root.updateMatrixWorld();
    const forward = V(Math.sin(state.heading), 0, Math.cos(state.heading));
    legs.forEach(leg => {
      const ph = leg.side > 0 ? 0 : 0.5, z = WALK.zIC - WALK.v * WALK.T * ph;
      leg.prev = ph; leg.stance = true; leg.forward.copy(forward);
      const w = root.localToWorld(V(leg.side * FOOT_X, 0, z));
      leg.anchor.set(w.x, 0, w.z);
      leg.local.set(leg.side * FOOT_X, ankleHeight(keyframe(WALK.pitch, ph) * D2R), z);
    });
  }

  const armDir = (swing: number, abduct: number) => V(0, -1, 0).applyEuler(new THREE.Euler(-swing, 0, abduct, 'ZYX'));
  const armFront = (swing: number, abduct: number) => V(0, 0, 1).applyEuler(new THREE.Euler(-swing, 0, abduct, 'ZYX'));

  function step(dt: number, mode: GaitMode, dog: DogInfo): WomanPose {
    if (mode === 'auto') { if (dog.gap > 2.2) state.blendTarget = 1; else if (dog.gap < 1.4) state.blendTarget = 0; }
    else state.blendTarget = mode === 'jog' ? 1 : 0;
    state.blend += clamp(state.blendTarget - state.blend, -dt * 0.7, dt * 0.7);
    const g = ease(state.blend), P = (k: NumericKey) => lerp(WALK[k], JOG[k], g);
    state.phase = (state.phase + dt / P('T')) % 1; state.distance += P('v') * dt;
    const p = path(state.distance);
    state.heading += wrapAngle(p.heading - state.heading) * Math.min(1, dt * 8);
    root.position.set(p.p.x, 0, p.p.y); root.rotation.y = state.heading; root.updateMatrixWorld();
    const forward = V(Math.sin(state.heading), 0, Math.cos(state.heading)), stanceEnd = P('sf');

    /* 足：接地中は床に固定、遊脚は次の接地位置へ */
    legs.forEach((leg, i) => {
      const ph = (state.phase + (i ? 0.5 : 0)) % 1;
      const pitch = lerp(keyframe(WALK.pitch, ph), keyframe(JOG.pitch, ph), g) * D2R;
      const wrapped = ph < leg.prev - 0.5;
      if (!leg.stance && wrapped) {
        leg.stance = true;
        const w = root.localToWorld(leg.local.clone());
        leg.forward.copy(forward); leg.anchor.set(w.x, 0, w.z).addScaledVector(forward, -rockerOffset(pitch));
      } else if (leg.stance && ph >= stanceEnd && !wrapped) { leg.stance = false; leg.liftFrom.copy(leg.local); leg.stanceAtLift = stanceEnd; }
      leg.prev = ph; leg.pitch = pitch; leg.ph = ph;
      if (leg.stance) {
        const w = leg.anchor.clone().addScaledVector(leg.forward, rockerOffset(pitch)); w.y = ankleHeight(pitch);
        leg.local.copy(root.worldToLocal(w));
        leg.yaw = wrapAngle(Math.atan2(leg.forward.x, leg.forward.z) - state.heading) + leg.side * TOE_OUT; leg.t = 0;
      } else {
        const t = clamp((ph - leg.stanceAtLift) / (1 - leg.stanceAtLift), 0, 1); leg.t = t;
        leg.local.set(
          lerp(leg.liftFrom.x, leg.side * FOOT_X, ease(t)),
          ankleHeight(pitch) + P('lift') * Math.sin(Math.PI * Math.pow(t, P('liftK'))),
          lerp(leg.liftFrom.z, P('zIC'), ease(Math.pow(t, P('zK')))),
        );
        leg.yaw = lerp(leg.yaw, leg.side * TOE_OUT, Math.min(1, dt * 10));
      }
    });

    /* 骨盤：移動と回転を別々に。支持脚が届かなければ下げる */
    const ph = state.phase;
    let pelvisY = P('hip') + lerp(-0.5 * WALK.vy * Math.cos(2 * TAU * ph), -0.5 * JOG.vy * Math.cos(2 * TAU * (ph - 0.12)), g);
    const lateral = P('lat') * Math.sin(TAU * (ph + 0.09)), roll = P('roll') * D2R * Math.sin(TAU * (ph + 0.06)), yawPelvis = -P('yawP') * D2R * Math.cos(TAU * ph);
    const qPelvis = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawPelvis, roll, 'YXZ'));
    const reach = (THIGH + SHIN) * 0.995;
    legs.forEach(leg => {
      if (!leg.stance) return;
      const o = V(leg.side * HIP_HALF_WIDTH, 0, 0).applyQuaternion(qPelvis);
      const hx = lateral + o.x - leg.local.x, hz = o.z - leg.local.z, hh = hx * hx + hz * hz;
      if (hh < reach * reach) pelvisY = Math.min(pelvisY, leg.local.y + Math.sqrt(reach * reach - hh) - o.y);
    });
    state.pelvisHeight = pelvisY;
    const pelvis = V(lateral, pelvisY, 0);
    pelvisPart.position.copy(pelvis); pelvisPart.quaternion.copy(qPelvis);
    const qPelvisInv = qPelvis.clone().invert();

    /* 脚：IKで膝を求める */
    legs.forEach(leg => {
      leg.hip.copy(pelvis).add(V(leg.side * HIP_HALF_WIDTH, 0, 0).applyQuaternion(qPelvis));
      const ik = twoBoneIK(leg.hip, leg.local, THIGH, SHIN, V(Math.sin(leg.yaw) + leg.side * 0.08, 0, Math.cos(leg.yaw)));
      leg.knee.copy(ik.mid); leg.ankle.copy(ik.end);
      aim(leg.thigh, leg.hip, leg.knee); aim(leg.shank, leg.knee, leg.ankle);
      leg.foot.position.copy(leg.ankle); leg.foot.rotation.set(-leg.pitch, leg.yaw, 0, 'YXZ');
      const toeBend = clamp(-leg.pitch, 0, 50 * D2R) * (leg.stance ? 1 : Math.max(0, 1 - leg.t * 2.5));
      leg.toe.rotation.x = -toeBend;
      leg.thighDir.copy(leg.knee).sub(leg.hip).normalize().applyQuaternion(qPelvisInv);
    });
    updateSkirt();

    /* 体幹：骨盤→胸郭へ段階的にひねりを配る */
    const yawThorax = P('yawT') * D2R * Math.cos(TAU * ph), lean = (P('lean') + lerp(0.6, 1.5, g) * Math.cos(2 * TAU * ph)) * D2R;
    const qThorax = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, yawThorax, -0.4 * roll, 'YXZ'));
    const weights = [0.15, 0.45, 0.8], offsets = [0.085, 0.12, 0.13];
    const cursor = pelvis.clone(), spine = [pelvis.clone()];
    torso.forEach((piece, i) => {
      const q = qPelvis.clone().slerp(qThorax, weights[i]);
      cursor.add(V(0, offsets[i], 0).applyQuaternion(q));
      piece.position.copy(cursor); piece.quaternion.copy(q); spine.push(cursor.clone());
    });
    const chestPos = cursor.clone();
    const neckBase = chestPos.clone().add(V(0, 0.095, 0).applyQuaternion(qThorax));
    collar.position.copy(neckBase); collar.quaternion.copy(qThorax);
    const level = new THREE.Quaternion();
    const qNeck = qThorax.clone().slerp(level, 0.36), qHead = qThorax.clone().slerp(level, 0.75);

    /* 気持ち：追いかけるのが楽しい笑顔。小走りでは息まじりに笑い、イヌが待っていると声を出して笑い首をかしげる */
    state.time += dt;
    const smile = dog.waiting ? 1 : g > 0.5 ? 0.95 : 0.85;
    const open = dog.waiting ? 0.28 + 0.16 * Math.abs(Math.sin(state.time * 7)) : g > 0.5 ? 0.16 + 0.1 * Math.max(0, Math.sin(state.time * 9)) : 0.05 + 0.03 * Math.sin(state.time * 2);
    state.smile = lerp(state.smile, smile, Math.min(1, dt * 3)); state.open = lerp(state.open, open, Math.min(1, dt * 10));
    state.tilt = lerp(state.tilt, dog.waiting ? 1 : 0, Math.min(1, dt * 2.5));
    qHead.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03 * state.tilt, 0, 0.11 * state.tilt)));
    neck.position.copy(neckBase); neck.quaternion.copy(qNeck);
    const toDog = root.worldToLocal(dog.position.clone()); // 顔はイヌを追う
    qHead.premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), clamp(Math.atan2(toDog.x, toDog.z), -0.7, 0.7) * 0.6));
    const headPos = neckBase.clone().add(V(0, 0.075, 0).applyQuaternion(qNeck)).add(V(0, 0.105, 0).applyQuaternion(qHead));
    head.position.copy(headPos); head.quaternion.copy(qHead);

    /* 腕：反対側の脚と同時に前へ */
    const c = Math.cos(TAU * ph), arms: THREE.Vector3[][] = [], armDirs: ArmDirections[] = [];
    legs.forEach(leg => {
      const swing = (P('armM') - leg.side * P('arm') * c) * D2R, elbow = (P('el0') - leg.side * P('el1') * c) * D2R, abduct = leg.side * 0.18;
      const shoulder = chestPos.clone().add(V(leg.side * 0.148, 0.06, -0.008).applyQuaternion(qThorax));
      const upper = armDir(swing, abduct).applyQuaternion(qThorax), fore = armDir(swing + elbow, abduct * 0.6).applyQuaternion(qThorax);
      armDirs.push({ upper, fore, upperFront: armFront(swing, abduct).applyQuaternion(qThorax), foreFront: armFront(swing + elbow, abduct * 0.6).applyQuaternion(qThorax) });
      const elbowPos = shoulder.clone().addScaledVector(upper, 0.27), wrist = elbowPos.clone().addScaledVector(fore, 0.22);
      aim(leg.upper, shoulder, elbowPos); aim(leg.fore, elbowPos, wrist);
      arms.push([shoulder, elbowPos, wrist]);
    });

    return { pelvis, qPelvis, qThorax, qNeck, qHead, spine, neckBase, headPos, arms, armDirs };
  }

  return { root, legs, parts, materials, face: { material: mat.face, open: faceOpen, closed: faceClosed }, state, place, step };
}
export type Woman = ReturnType<typeof createWoman>;
