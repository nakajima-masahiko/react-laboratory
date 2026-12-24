import * as T from "three";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { pitOpen } from "./traps";

// The bears and the pits of a course (traps.ts), drawn from the run itself:
// what is seen is what can be touched.
const RINGS = [0, 0.3, 0.55, 0.78, 0.94, 1];
const ROUND = 18;

export function trapScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const bears = r.trial ? [] : (r.course.bears ?? []);
  const pits = r.trial ? [] : (r.course.pits ?? []);
  if (!bears.length && !pits.length) return null;
  const steps = [bearScenery(), pitScenery()];

  function bearScenery() {
    const ball = new T.SphereGeometry(1, 14, 10);
    const paint = (color: string) => {
      const m = new T.MeshLambertMaterial({ color });
      materials.push(m);
      return m;
    };
    const fur = paint(p.bear),
      pale = paint(p.muzzle),
      dark = paint(p.dark);
    const part = (
      to: T.Object3D,
      m: T.Material,
      [x, y, z]: number[],
      [a, b, c]: number[],
    ) => {
      const o = new T.Mesh(ball, m);
      o.position.set(x, y, z);
      o.scale.set(a, b, c);
      to.add(o);
      return o;
    };
    // Upright on its hind legs, facing up the hill (-z), arms spread wide.
    const all = bears.map((b, i) => {
      const g = new T.Group();
      // Tall enough to be seen over the skier in front of the camera.
      g.scale.setScalar(1.35);
      scene.add(g);
      const legs = [-1, 1].map((side) => {
        const hip = new T.Group();
        hip.position.set(side * 0.46, 0.85, 0);
        g.add(hip);
        part(hip, fur, [0, -0.35, 0], [0.36, 0.6, 0.4]);
        part(hip, dark, [0, -0.78, -0.2], [0.32, 0.14, 0.44]);
        return hip;
      });
      const top = new T.Group();
      top.position.y = 0.9;
      g.add(top);
      part(top, fur, [0, 0.5, 0], [0.88, 1, 0.72]);
      part(top, pale, [0, 0.45, -0.3], [0.58, 0.7, 0.5]);
      const head = new T.Group();
      head.position.set(0, 1.72, -0.12);
      top.add(head);
      part(head, fur, [0, 0, 0], [0.55, 0.5, 0.5]);
      part(head, pale, [0, -0.12, -0.42], [0.27, 0.21, 0.28]);
      part(head, dark, [0, -0.04, -0.68], [0.1, 0.08, 0.07]);
      for (const side of [-1, 1]) {
        part(head, fur, [side * 0.4, 0.42, 0.04], [0.2, 0.2, 0.12]);
        part(head, pale, [side * 0.4, 0.42, -0.05], [0.11, 0.11, 0.06]);
        part(head, dark, [side * 0.21, 0.1, -0.44], [0.065, 0.075, 0.05]);
      }
      const arms = [-1, 1].map((side) => {
        const arm = new T.Group();
        arm.position.set(side * 0.68, 1.12, 0);
        top.add(arm);
        part(arm, fur, [side * 0.5, 0, 0], [0.66, 0.27, 0.28]);
        part(arm, dark, [side * 1.08, 0, -0.06], [0.2, 0.22, 0.2]);
        return arm;
      });
      return { b, g, legs, top, head, arms, x: b.x, walk: i };
    });
    return () => {
      for (const o of all) {
        const { b, g } = o;
        g.visible = b.z > r.z - 25 && b.z < r.z + 260;
        if (!g.visible) continue;
        const x = r.bearX(b),
          still = r.options.lowMotion;
        // It walks as far as it moves.
        o.walk += (x - o.x) * 2.4;
        const moving = Math.min(1, Math.abs(x - o.x) * 12);
        o.x = x;
        const t = still ? 0 : r.time * 3 + b.x;
        const since = r.sinceBear(b);
        // Run into, it sits down with a bump, and gets up again.
        const down = since === null || since > 2.4 ? 0 : Math.sin(Math.PI * Math.min(1, since / 2.4)) ** 0.5;
        g.position.set(x, r.ground(x, b.z) - 0.55 * down, b.z);
        g.rotation.y = Math.max(-0.7, Math.min(0.7, Math.atan2(x - r.x, Math.max(4, b.z - r.z))));
        o.top.rotation.set(0.3 * down, 0, 0.07 * Math.sin(t) * (1 - down));
        o.head.rotation.set(0.15 * Math.sin(t * 0.7), 0, 0.16 * Math.sin(t * 0.9 + 1));
        o.legs.forEach((l, k) => {
          l.rotation.x = -1.35 * down;
          l.rotation.z = (k ? 1 : -1) * 0.3 * moving * Math.sin(o.walk);
        });
        o.arms.forEach((a, k) => {
          const side = k ? 1 : -1;
          a.rotation.z = side * (0.45 + 0.28 * Math.sin(t * 1.4 + k * 1.3) + 0.5 * down * Math.sin(t * 6));
        });
      }
    };
  }

  function pitScenery() {
    if (!pits.length) return () => {};
    const at: number[] = [],
      index: number[] = [],
      each = 1 + (RINGS.length - 1) * ROUND + ROUND;
    pits.forEach((pit, n) => {
      const from = n * each;
      const put = (share: number, k: number, up: number) => {
        const a = (k / ROUND) * 2 * Math.PI,
          x = pit.x + Math.cos(a) * pit.r * share,
          z = pit.z + Math.sin(a) * pit.r * share;
        at.push(x, r.ground(x, z) + up, z);
      };
      put(0, 0, 0.04);
      for (const s of RINGS.slice(1)) for (let k = 0; k < ROUND; k++) put(s, k, s === 1 ? 0.2 : 0.04);
      // A low bank of snow round it, seen from afar while the lid holds.
      for (let k = 0; k < ROUND; k++) put(1.28, k, 0);
      for (let k = 0; k < ROUND; k++) {
        const on = (k + 1) % ROUND;
        index.push(from, from + 1 + on, from + 1 + k);
        for (let j = 0; j < RINGS.length - 1; j++) {
          const a = from + 1 + j * ROUND;
          index.push(a + k, a + on, a + ROUND + k, a + on, a + ROUND + on, a + ROUND + k);
        }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    const paint = new T.Float32BufferAttribute(new Float32Array(at.length), 3);
    g.setAttribute("color", paint);
    g.setIndex(index);
    const m = new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    materials.push(m);
    scene.add(new T.Mesh(g, m));
    const lid = new T.Color(p.sky),
      bank = new T.Color(p.white),
      snow = new T.Color(p.snow),
      wall = new T.Color(p.cerulean),
      deep = new T.Color(p.pit),
      c = new T.Color();
    // The unlit colours follow the light of the hour.
    const dim = { clear: 1, snowfall: 0.92, dusk: 0.72, night: 0.42 }[r.course.weather ?? "clear"];
    const seen = pits.map(() => -1);
    return () => {
      let fresh = false;
      pits.forEach((pit, n) => {
        const open = pitOpen(pit, r.z);
        if (open === seen[n]) return;
        seen[n] = open;
        fresh = true;
        for (let v = 0; v < each; v++) {
          const ring = v ? Math.floor((v - 1) / ROUND) + 1 : 0,
            a = v ? (((v - 1) % ROUND) / ROUND) * 2 * Math.PI : 0;
          if (ring === RINGS.length) c.copy(snow);
          else if (ring === RINGS.length - 1) c.copy(bank);
          else {
            // It falls in from the middle. Seen from above and behind, the
            // far wall shows, lit at the top; the near one does not.
            const share = RINGS[ring],
              gone = Math.max(0, Math.min(1, (open * 1.3 - share) / 0.3));
            const far = Math.max(0, Math.sin(a)) * share ** 2;
            c.copy(deep).lerp(wall, far * 0.85);
            c.lerp(lid, 1 - gone);
          }
          c.multiplyScalar(dim);
          paint.setXYZ(n * each + v, c.r, c.g, c.b);
        }
      });
      if (fresh) paint.needsUpdate = true;
    };
  }
  return () => steps.forEach((step) => step());
}
