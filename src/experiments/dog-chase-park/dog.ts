import * as THREE from 'three';
import { TAU, V, aim, clamp, ease, ellipsoid, lerp, material, mesh, taper, twoBoneIK, wrapAngle, wrapPhase } from './util';
import type { PathSampler } from './util';

type DogGait = 'walk' | 'trot' | 'gallop';
interface GaitParams { f: number; duty: number; off: number[]; bob: number; flex: number; pitch: number; lift: [number, number] }

/** 足の順：0 左後ろ、1 左前、2 右後ろ、3 右前。off は各足の位相のずれ */
const GAITS: Record<DogGait, GaitParams> = {
  walk: { f: 1.5, duty: 0.65, off: [0, 0.25, 0.5, 0.75], bob: 0.006, flex: 0, pitch: 0, lift: [0.05, 0.05] },
  trot: { f: 2.3, duty: 0.45, off: [0, 0.5, 0.5, 0], bob: 0.014, flex: 0.02, pitch: 0.01, lift: [0.07, 0.07] },
  gallop: { f: 2.9, duty: 0.3, off: [0, 0.42, 0.1, 0.52], bob: 0.03, flex: 0.2, pitch: 0.05, lift: [0.1, 0.12] },
};
const RUN_SPEED = 2.7, BODY_HEIGHT = 0.39, PAW_Y = 0.022;

interface DogLeg {
  side: 1 | -1; front: boolean; root: THREE.Vector3; a: number; b: number; c: number;
  upper: THREE.Group; lower: THREE.Group; foot: THREE.Group; paw: THREE.Group;
  ph: number; prev: number; stance: boolean; dutyAtLift: number; t: number;
  anchor: THREE.Vector3; liftFrom: THREE.Vector3; local: THREE.Vector3;
}

/**
 * 前足は肩・肘・手首、後ろ足は股関節・膝・飛節の3関節。
 * 接地中の足は地面に固定し、速さに応じて歩き→速歩→駆け足を切り替える。
 */
export function createDog(scene: THREE.Scene, path: PathSampler) {
  const fur = material(0xd8995a, { roughness: 0.95 }), cream = material(0xf5e6cc, { roughness: 0.95 });
  const dark = material(0x1e1612, { roughness: 0.35 }), tongueMat = material(0xf08a96), collarMat = material(0xd33d5c, { roughness: 0.5 });

  const root = new THREE.Group(); scene.add(root);
  const pivot = new THREE.Group(); root.add(pivot);
  const fore = new THREE.Group(), rear = new THREE.Group(); pivot.add(fore, rear);

  const chest = ellipsoid(0.11, 0.115, 0.17, fur); chest.position.set(0, 0.01, 0.08);
  const breast = ellipsoid(0.085, 0.09, 0.09, cream); breast.position.set(0, -0.04, 0.17);
  fore.add(chest, breast);
  const hindBody = ellipsoid(0.1, 0.1, 0.16, fur); hindBody.position.set(0, 0.005, -0.1);
  const belly = ellipsoid(0.07, 0.05, 0.13, cream); belly.position.set(0, -0.065, -0.03);
  rear.add(hindBody, belly);

  const head = new THREE.Group(); head.position.set(0, 0.12, 0.26); fore.add(head);
  const skull = ellipsoid(0.1, 0.092, 0.105, fur);
  const snout = ellipsoid(0.052, 0.046, 0.075, cream); snout.position.set(0, -0.03, 0.1);
  const nose = ellipsoid(0.02, 0.016, 0.014, dark, 10); nose.position.set(0, -0.012, 0.172);
  const collar = mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 20), collarMat); collar.position.set(0, -0.07, -0.03); collar.rotation.x = Math.PI / 2 + 0.4;
  const tongue = mesh(new THREE.BoxGeometry(0.03, 0.006, 0.05), tongueMat); tongue.position.set(0, -0.07, 0.13); tongue.rotation.x = 0.5;
  head.add(skull, snout, nose, collar, tongue);
  for (const k of [1, -1]) {
    const eye = ellipsoid(0.013, 0.015, 0.008, dark, 10); eye.position.set(k * 0.045, 0.022, 0.09);
    const ear = mesh(new THREE.ConeGeometry(0.038, 0.085, 4), fur); ear.position.set(k * 0.055, 0.095, -0.005); ear.rotation.set(-0.1, Math.PI / 4, k * -0.25);
    head.add(eye, ear);
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.07, -0.24); rear.add(tail);
  const curl = mesh(new THREE.TorusGeometry(0.055, 0.024, 8, 14, Math.PI * 1.35), fur); curl.rotation.set(0, Math.PI / 2, Math.PI * 0.35); curl.position.set(0, 0.05, 0);
  const tip = ellipsoid(0.024, 0.024, 0.024, cream, 10); tip.position.set(0, 0.1, 0.02);
  tail.add(curl, tip);

  const segment = (r0: number, r1: number, length: number, m: THREE.Material, extra: THREE.Object3D[] = []) => {
    const g = new THREE.Group(); g.add(taper(r0, r1, 0, length, m), ...extra); root.add(g); return g;
  };
  const legs: DogLeg[] = [];
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? 1 : -1, front = i % 2 === 1;
    const paw = new THREE.Group();
    const pad = ellipsoid(0.028, 0.02, 0.038, cream, 10); pad.position.set(0, 0, 0.01); paw.add(pad); root.add(paw);
    const common = { side: side as 1 | -1, front, paw, ph: 0, prev: 0, stance: true, dutyAtLift: 0.65, t: 0, anchor: V(), liftFrom: V(), local: V() };
    if (front) {
      const shoulder = ellipsoid(0.05, 0.07, 0.055, fur); shoulder.position.y = -0.03;
      legs.push({ ...common, root: V(side * 0.065, -0.03, 0.17), a: 0.14, b: 0.165, c: 0.055,
        upper: segment(0.045, 0.032, 0.14, fur, [shoulder]), lower: segment(0.027, 0.022, 0.165, cream), foot: segment(0.021, 0.019, 0.055, cream) });
    } else {
      const ham = ellipsoid(0.055, 0.08, 0.06, fur); ham.position.set(0, -0.05, -0.01);
      legs.push({ ...common, root: V(side * 0.06, -0.02, -0.19), a: 0.14, b: 0.15, c: 0.09,
        upper: segment(0.05, 0.036, 0.14, fur, [ham]), lower: segment(0.032, 0.022, 0.15, fur), foot: segment(0.02, 0.018, 0.09, cream) });
    }
  }

  const state = { distance: 0, speed: 0, running: true, ph: 0, time: 0, heading: 0, gait: 'walk' as DogGait, flex: 0, pitch: 0, bob: 0 };

  /** 体の傾きと背骨の曲げを考えた、肩・股関節の位置 */
  const jointRoot = (local: THREE.Vector3, front: boolean) => {
    const angle = state.pitch + (front ? state.flex : -state.flex), c = Math.cos(angle), s = Math.sin(angle);
    return V(local.x, local.y * c - local.z * s + BODY_HEIGHT + state.bob, local.y * s + local.z * c);
  };

  function place(distance: number) {
    state.distance = distance;
    const p = path(distance); state.heading = p.heading;
    root.position.set(p.p.x, 0, p.p.y); root.rotation.y = state.heading; root.updateMatrixWorld();
    legs.forEach((leg, i) => {
      leg.ph = leg.prev = GAITS.walk.off[i]; leg.stance = true;
      leg.local.set(leg.side * 0.06, PAW_Y, leg.root.z);
      leg.anchor.copy(root.localToWorld(leg.local.clone()));
    });
  }

  /** womanDistance は女性の道のり。イヌとの差（何m先にいるか）を返す */
  function step(dt: number, womanDistance: number, womanPosition: THREE.Vector3) {
    const gap = state.distance - womanDistance;
    if (state.running && gap > 3.2) state.running = false;
    else if (!state.running && gap < 1.2) state.running = true;
    state.speed += clamp((state.running ? RUN_SPEED : 0) - state.speed, -dt * 4, dt * 2.5);
    state.distance += state.speed * dt; state.time += dt;
    const v = state.speed;
    state.gait = v > 1.9 || (state.gait === 'gallop' && v > 1.7) ? 'gallop' : v > 0.95 || (state.gait === 'trot' && v > 0.8) ? 'trot' : 'walk';
    const G = GAITS[state.gait];
    const f = v < 0.08 ? 0 : G.f * (state.gait === 'walk' ? clamp(v / 0.8, 0.45, 1.1) : 1);
    const stride = f > 0 ? v / f : 0;

    const p = path(state.distance);
    state.heading += wrapAngle(p.heading - state.heading) * Math.min(1, dt * 8);
    root.position.set(p.p.x, 0, p.p.y); root.rotation.y = state.heading; root.updateMatrixWorld();
    state.ph = (state.ph + f * dt) % 1;

    const k = Math.min(1, dt * 6), moving = f > 0 ? 1 : 0, gallop = state.gait === 'gallop';
    const bob = moving * G.bob * Math.cos(TAU * 2 * (state.ph - 0.1)) * (gallop ? 0.5 : 1) + moving * (gallop ? G.bob * 0.6 * Math.cos(TAU * (state.ph - 0.85)) : 0);
    state.bob = lerp(state.bob, bob, k * 2);
    state.flex = lerp(state.flex, moving * G.flex * Math.cos(TAU * (state.ph - 0.65)), k * 2);
    state.pitch = lerp(state.pitch, moving * G.pitch * Math.sin(TAU * state.ph), k);
    fore.rotation.x = state.pitch + state.flex; rear.rotation.x = state.pitch - state.flex; pivot.position.y = BODY_HEIGHT + state.bob;

    legs.forEach((leg, i) => {
      if (f > 0) leg.ph = (leg.ph + f * dt + wrapPhase(state.ph + G.off[i] - leg.ph) * Math.min(1, dt * 3) + 1) % 1;
      else if (!leg.stance) leg.ph = (leg.ph + dt * 2.2) % 1; // 止まるときは浮いている足だけ着地させる
      const ph = leg.ph, wrapped = ph < leg.prev - 0.5;
      if (!leg.stance && wrapped) { leg.stance = true; leg.anchor.copy(root.localToWorld(leg.local.clone())); leg.anchor.y = PAW_Y; }
      else if (leg.stance && f > 0 && ph >= G.duty && !wrapped) { leg.stance = false; leg.liftFrom.copy(leg.local); leg.dutyAtLift = G.duty; }
      leg.prev = ph;
      if (leg.stance) { leg.local.copy(root.worldToLocal(leg.anchor.clone())); leg.t = 0; }
      else {
        const t = clamp((ph - leg.dutyAtLift) / (1 - leg.dutyAtLift), 0, 1), e = ease(t);
        const landZ = leg.root.z + Math.max(stride, 0.25) * G.duty * 0.55;
        leg.t = t;
        leg.local.set(lerp(leg.liftFrom.x, leg.side * 0.06, e), PAW_Y + G.lift[leg.front ? 1 : 0] * Math.sin(Math.PI * Math.pow(t, 0.75)), lerp(leg.liftFrom.z, landZ, e));
      }
      const pawPos = leg.local, top = jointRoot(leg.root, leg.front);
      let ankle: THREE.Vector3, ik: { mid: THREE.Vector3; end: THREE.Vector3 };
      if (leg.front) {
        // 前足：肘は後ろ向き。浮いている間は手首を折りたたむ
        const c = leg.stance ? 0.15 + 0.25 * clamp((leg.local.z - leg.root.z) * -3, 0, 1) : 0.15 - 1.9 * Math.sin(Math.PI * Math.pow(leg.t, 0.7));
        ankle = pawPos.clone().add(V(0, leg.c * Math.cos(c), -leg.c * Math.sin(c)));
        ik = twoBoneIK(top, ankle, leg.a, leg.b, V(0, 0, -1));
      } else {
        // 後ろ足：膝は前、飛節は後ろに折れる
        const e = leg.stance ? 0.35 + 0.3 * clamp((leg.root.z - pawPos.z) * 3, 0, 1) : 0.6 + 0.5 * Math.sin(Math.PI * leg.t);
        ankle = pawPos.clone().add(V(0, leg.c * Math.cos(e), -leg.c * Math.sin(e)));
        ik = twoBoneIK(top, ankle, leg.a, leg.b, V(0, 0, 1));
      }
      aim(leg.upper, top, ik.mid); aim(leg.lower, ik.mid, ik.end); aim(leg.foot, ik.end, pawPos);
      leg.paw.position.copy(pawPos); leg.paw.rotation.set(leg.stance ? 0 : -0.6 * Math.sin(Math.PI * leg.t), 0, 0);
    });

    tail.rotation.y = Math.sin(state.time * (state.running ? 10 : 16)) * (state.running ? 0.25 : 0.6);
    const w = root.worldToLocal(womanPosition.clone());
    const look = state.running ? 0 : clamp(Math.atan2(w.x, w.z), -1.2, 1.2) * 0.8;
    head.rotation.y += (look - head.rotation.y) * Math.min(1, dt * 5);
    head.rotation.x = state.running ? -state.pitch - state.flex * 0.8 + 0.05 * Math.sin(TAU * 2 * state.ph) : -0.1 + 0.08 * Math.sin(state.time * 4);
    tongue.visible = v / RUN_SPEED > 0.4;
    return gap;
  }

  return { root, state, place, step };
}
export type Dog = ReturnType<typeof createDog>;
