import * as THREE from 'three';
import type { PerchSite } from './environment';
import { TAU, V, createRandom, ellipsoid, lerp, material, mesh, wrapAngle } from './util';

const SCALE = 1.3, FOOT = 0.04 * SCALE;

interface Sparrow {
  root: THREE.Group; head: THREE.Group; tail: THREE.Mesh; wings: THREE.Group[]; legs: THREE.Mesh[];
  p: THREE.Vector3; v: THREE.Vector3; yaw: number; yawTarget: number; pitch: number; perched: boolean;
  hop: number; hopTimer: number; look: number; lookTimer: number; phase: number;
}

/**
 * 3羽のスズメ。群れで広場の上を飛び、女性とイヌから遠い止まり場所に並んで降りる。
 * 近づかれると一斉に飛び立つ。
 */
export function createSparrows(scene: THREE.Scene, sites: PerchSite[]) {
  const rnd = createRandom(29);
  const brown = material(0x8a5a3b), light = material(0xe6dccb), cap = material(0x7a3f22), white = material(0xf7f3ea);
  const black = material(0x1b1512, { roughness: 0.4 }), wingMat = material(0x6b4a32), beak = material(0x3a2c24, { roughness: 0.4 }), legMat = material(0xb08a78);

  const birds: Sparrow[] = [];
  for (let i = 0; i < 3; i++) {
    const root = new THREE.Group(); root.scale.setScalar(SCALE);
    const body = ellipsoid(0.032, 0.03, 0.05, brown, 14);
    const belly = ellipsoid(0.028, 0.024, 0.04, light, 12); belly.position.set(0, -0.01, 0.006);
    const head = new THREE.Group(); head.position.set(0, 0.03, 0.04);
    head.add(ellipsoid(0.024, 0.023, 0.024, cap, 12));
    for (const k of [1, -1]) {
      const cheek = ellipsoid(0.011, 0.011, 0.006, white, 8); cheek.position.set(k * 0.018, -0.006, 0.008); cheek.rotation.y = k * 0.9;
      const spot = ellipsoid(0.004, 0.004, 0.002, black, 6); spot.position.set(k * 0.0225, -0.006, 0.006);
      const eye = ellipsoid(0.0035, 0.0035, 0.0035, black, 6); eye.position.set(k * 0.013, 0.005, 0.018);
      head.add(cheek, spot, eye);
    }
    const bib = ellipsoid(0.011, 0.009, 0.006, black, 8); bib.position.set(0, -0.017, 0.017);
    const bill = mesh(new THREE.ConeGeometry(0.0055, 0.014, 6), beak); bill.rotation.x = Math.PI / 2; bill.position.set(0, -0.003, 0.028);
    head.add(bib, bill);
    const tail = mesh(new THREE.BoxGeometry(0.022, 0.004, 0.05), wingMat); tail.position.set(0, 0.004, -0.065); tail.rotation.x = -0.25;
    const wings = [1, -1].map(k => {
      const pivot = new THREE.Group(); pivot.position.set(k * 0.024, 0.012, 0.006);
      const wing = ellipsoid(0.032, 0.005, 0.044, wingMat, 10); wing.position.set(k * 0.02, 0, -0.012);
      pivot.add(wing); return pivot;
    });
    const legs = [1, -1].map(k => { const leg = mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.02, 5), legMat); leg.position.set(k * 0.008, -0.03, 0.004); return leg; });
    root.add(body, belly, head, tail, ...wings, ...legs);
    scene.add(root);
    birds.push({ root, head, tail, wings, legs, p: V(2, 2.5, 2), v: V(), yaw: 0, yawTarget: 0, pitch: 0, perched: false, hop: 0, hopTimer: rnd() * 2, look: 0, lookTimer: 0, phase: rnd() * TAU });
  }

  const flock = { state: 'fly' as 'fly' | 'land' | 'perch', time: 0, stateTime: 0, site: sites[0] };
  const distanceTo = (site: PerchSite, a: THREE.Vector3, b: THREE.Vector3) => Math.min(site.center.distanceTo(a), site.center.distanceTo(b));
  const pickSite = (a: THREE.Vector3, b: THREE.Vector3) => {
    let best = sites[0], bestDistance = -1;
    for (const site of sites) {
      if (site === flock.site) continue;
      const d = distanceTo(site, a, b);
      if (d > bestDistance) { bestDistance = d; best = site; }
    }
    return best;
  };

  function step(dt: number, woman: THREE.Vector3, dog: THREE.Vector3) {
    flock.time += dt; flock.stateTime += dt;
    const T = flock.time;
    if (flock.state === 'fly' && flock.stateTime > 7) { flock.state = 'land'; flock.site = pickSite(woman, dog); flock.stateTime = 0; }
    if (flock.state === 'land' && birds.every(b => b.perched)) { flock.state = 'perch'; flock.stateTime = 0; }
    if (flock.state === 'perch' && (distanceTo(flock.site, woman, dog) < 1.8 || flock.stateTime > 9)) {
      flock.state = 'fly'; flock.stateTime = 0;
      birds.forEach(b => { b.perched = false; b.v.y += 1.2; });
    }
    const cx = 4.2 * Math.sin(T * 0.35), cz = 3.2 * Math.cos(T * 0.35), cy = 2.3 + 0.35 * Math.sin(T * 1.7);

    birds.forEach((b, i) => {
      let target: THREE.Vector3;
      if (flock.state === 'fly') { const a = T * 0.9 + i * 2.1; target = V(cx + 0.32 * Math.cos(a), cy + 0.15 * Math.sin(T * 2.3 + i * 1.7), cz + 0.32 * Math.sin(a)); }
      else target = flock.site.points[i].clone().add(V(0, FOOT, 0));

      if (b.perched) { b.p.copy(target); b.v.set(0, 0, 0); }
      else {
        const d = target.clone().sub(b.p), dist = d.length(), landing = flock.state !== 'fly';
        if (landing && dist < 0.03) { b.perched = true; b.p.copy(target); b.v.set(0, 0, 0); }
        else {
          const speed = landing ? Math.min(3.2, dist * 2.8 + 0.15) : Math.min(4, dist * 2.5 + 1.6);
          const want = d.normalize().multiplyScalar(speed);
          if (landing && dist < 1.2) want.y += 0.4 * dist;
          birds.forEach(o => {
            if (o === b) return;
            const q = b.p.clone().sub(o.p), l = q.length();
            if (l < 0.16 && l > 1e-4) want.addScaledVector(q.normalize(), (0.16 - l) * 14);
          });
          b.v.lerp(want, Math.min(1, dt * (landing && dist < 0.6 ? 6 : 3.2)));
          b.p.addScaledVector(b.v, dt);
        }
      }
      b.root.position.copy(b.p);

      if (b.perched) {
        // 止まっている間：ときどき跳ねて向きを変え、首をかしげる。地面ではついばむ
        b.hopTimer -= dt;
        if (b.hopTimer < 0) { b.hopTimer = 1.2 + rnd() * 2.5; b.hop = 1; b.yawTarget = b.yaw + (rnd() - 0.5) * 1.4; }
        b.hop = Math.max(0, b.hop - dt * 4);
        b.root.position.y += 0.03 * Math.sin(Math.PI * b.hop);
        b.yaw += wrapAngle(b.yawTarget - b.yaw) * Math.min(1, dt * 8);
        b.pitch = lerp(b.pitch, 0, Math.min(1, dt * 6));
        b.lookTimer -= dt;
        if (b.lookTimer < 0) { b.lookTimer = 0.5 + rnd() * 1.2; b.look = (rnd() - 0.5) * 1.6; }
        b.head.rotation.y += (b.look - b.head.rotation.y) * Math.min(1, dt * 12);
        const peck = flock.site.type === 'ground' ? Math.max(0, Math.sin(T * 5 + i * 2)) : 0;
        b.head.rotation.x = 0.9 * peck * peck;
        b.tail.rotation.x = -0.25 - 0.25 * Math.max(0, Math.sin(T * 3 + i)) ** 8;
        b.wings.forEach(w => { w.rotation.z = 0; });
        b.legs.forEach(l => { l.visible = true; });
      } else {
        if (b.v.length() > 0.05) {
          b.yaw += wrapAngle(Math.atan2(b.v.x, b.v.z) - b.yaw) * Math.min(1, dt * 6);
          b.yawTarget = b.yaw;
          b.pitch = lerp(b.pitch, -Math.atan2(b.v.y, Math.hypot(b.v.x, b.v.z)) * 0.6, Math.min(1, dt * 6));
        }
        b.head.rotation.set(0, 0, 0); b.tail.rotation.x = -0.1;
        // 羽ばたきと滑空をくり返す波状飛行
        const flapping = flock.state !== 'fly' || Math.sin(T * 2.6 + b.phase) > -0.35;
        const angle = flapping ? 0.55 + 0.6 * Math.sin(T * 42 + b.phase) : -0.05;
        b.wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * angle; });
        b.legs.forEach(l => { l.visible = flock.state !== 'fly'; });
      }
      b.root.rotation.set(b.pitch, b.yaw, 0, 'YXZ');
    });
  }

  return { step };
}
