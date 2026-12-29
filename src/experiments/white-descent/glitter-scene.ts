import * as T from "three";
import type { Descent } from "./engine";
import type { Crystal } from "./crystals";
import type { Highlights } from "./highlights";
import { crystalModel, flakeGeometry } from "./crystal-model";
import { alpine as p } from "./palette";

// What makes the snow feel alive under the skis, in a few draw calls: the
// crystals to pick up (crystal-model.ts), one pool of flying snow and sparks, and drift that lies
// still in the air so that the speed can be seen on the blankest slope.
// Everything runs on the run's own clock, so a pause freezes it.
const SPARKS = 150;
const DRIFT = 84;
const AHEAD = 64;
const WIDE = 30;
const SEEN = 130;
// Seconds a crystal just picked up is still seen.
const WON = 0.42;
// Left and right of its place, so that those behind show past the first.
const sway = (c: Crystal) => (c.last ? 0 : 0.8 * Math.sin((c.step * Math.PI) / 2));

export function glitterScene(scene: T.Scene, race: Descent, show: Highlights | null, night: boolean) {
  // The list is the same for a whole course; empty while the setting is off.
  let crystals = show?.crystals ?? [];
  const gems = crystalModel(scene, 40, night);
  const blue = new T.Color(p.cerulean),
    amber = new T.Color(p.amber),
    pale = new T.Color(p.white),
    ice = blue.clone().lerp(pale, 0.25),
    puff = new T.Color(p.haze).lerp(pale, 0.45);
  const flake = flakeGeometry(0.12);
  const dust = new T.MeshBasicMaterial({ color: p.white });
  const cloud = new T.InstancedMesh(flake, dust, SPARKS);
  cloud.setColorAt(0, pale);
  cloud.frustumCulled = false;
  cloud.count = 0;
  const thread = new T.BoxGeometry(0.025, 0.025, 1);
  const breath = new T.MeshBasicMaterial({ color: night ? p.sky : p.shadow, transparent: true, opacity: 0.42, depthWrite: false });
  const drift = new T.InstancedMesh(thread, breath, DRIFT);
  drift.frustumCulled = false;
  drift.count = 0;
  for (const m of [cloud, drift]) {
    m.visible = false;
    scene.add(m);
  }
  const dummy = new T.Object3D();
  type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number; life: number; size: number; colour: T.Color };
  let sparks: Spark[] = [];
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const throwUp = (n: number, at: { x: number; y: number; z: number }, wide: number, high: number, on: number, size: number, colour: T.Color, life = 0.7) => {
    for (let i = 0; i < n; i++) {
      const a = random() * Math.PI * 2,
        r = wide * (0.35 + 0.65 * random());
      sparks.push({ ...at, vx: Math.cos(a) * r, vy: high * (0.45 + 0.55 * random()), vz: Math.sin(a) * r + on, left: life, life: life * (0.7 + 0.3 * random()), size: size * (0.6 + 0.8 * random()), colour });
    }
    if (sparks.length > SPARKS) sparks = sparks.slice(-SPARKS);
  };
  let grounded = true,
    fallen = false,
    height = 0,
    sink = 0,
    gate = 0,
    missed = 0,
    close = 0;
  const taken = new Set<number>();
  let won: { i: number; left: number }[] = [];
  /** Back to how it is at the start line. */
  const clear = () => {
    sparks = [];
    won = [];
    grounded = true;
    fallen = false;
    height = sink = gate = missed = close = 0;
    taken.clear();
  };
  return {
    /** Returns how hard the skier has just come down (m/s), or 0. */
    update(dt: number, low: boolean, share: number) {
      crystals = show?.crystals ?? [];
      const riding = race.phase === "skiing" || race.phase === "paused";
      let hard = 0;
      const feet = { x: race.x, y: race.y + 0.1, z: race.z },
        on = race.speed * 0.55;
      const air = race.y - race.rim(race.x, race.z);
      // A jump of the clock is no movement: a replay sent somewhere else.
      if (dt > 0 && dt < 0.25) {
        if (!race.grounded) sink = Math.max(0, (height - air) / dt);
        else if (!grounded && !race.fallRemaining && race.sunk === null) {
          hard = Math.min(9, sink);
          if (!low && hard > 1.5) throwUp(Math.round((8 + hard * 4) * share), feet, 2.6 + hard * 0.45, 0.8 + hard * 0.2, on, 0.6, puff);
          sink = 0;
        }
        if (race.fallRemaining > 0 && !fallen && !low) throwUp(Math.round(44 * share), feet, 4, 3.6, 2, 0.8, puff, 1);
      }
      height = air;
      grounded = race.grounded;
      fallen = race.fallRemaining > 0;
      if (show?.on && riding) {
        for (const i of show.taken) {
          if (taken.has(i)) continue;
          taken.add(i);
          const c = crystals[i];
          if (!low && c && Math.abs(c.z - race.z) < 8) won.push({ i, left: WON });
          if (!low && c && Math.abs(c.z - race.z) < 8)
            throwUp(c.last ? 26 : 12, { x: c.x, y: race.y + 1, z: race.z + 0.6 }, 2.4, 2.8, race.speed * 0.85, 0.42, c.last ? amber : ice, 0.55);
        }
        if (race.gate !== gate) {
          const g = race.course.gates[race.gate - 1];
          if (g && !low && race.scoring && race.missed.length === missed)
            for (const side of [-1, 1]) {
              const x = g.x + side * g.half;
              throwUp(Math.round(13 * share), { x, y: race.ground(x, g.z) + 2.2, z: g.z + 1 }, 2.6, 3.4, race.speed * 0.8, 1.1, amber, 0.85);
            }
          gate = race.gate;
          missed = race.missed.length;
        }
        if (show.counts.close > close && !low) throwUp(Math.round(18 * share), { ...feet, y: feet.y + 1.6 }, 2.4, 0.8, on, 0.9, pale, 0.8);
        close = show.counts.close;
      }
      // The crystals near ahead, swaying so that their facets play in the light.
      gems.begin(low ? 0 : race.time);
      if (show?.on && race.phase !== "finished") {
        for (let i = 0; i < crystals.length; i++) {
          const c = crystals[i];
          if (c.z < race.z - 5 || c.z > race.z + SEEN || show.taken.has(i)) continue;
          // Small in the distance, where they stand close together, it opens
          // on the way up to it.
          const near = Math.max(0, Math.min(1, (40 - (c.z - race.z)) / 31)),
            far = Math.min(1, (race.z + SEEN - c.z) / 25) * (0.36 + 0.64 * near * near * (3 - 2 * near)),
            t = low ? 0 : race.time;
          dummy.position.set(c.x + sway(c), race.rim(c.x, c.z) + c.up + 1.05 + 0.08 * Math.sin(t * 2.6 + i), c.z);
          dummy.rotation.set(0.12 * Math.sin(t * 1.7 + i), 0.62 * Math.sin(t * 1.9 + i * 0.55), t * 0.5 + i * 0.35);
          dummy.scale.setScalar(far * (c.last ? 0.95 : 0.72));
          dummy.updateMatrix();
          gems.add(dummy, c.last, c.string, i);
        }
        // One just picked up spins away to the counter.
        won = won.filter((w) => crystals[w.i] && (w.left -= Math.min(dt, 0.1)) > 0);
        for (const w of won) {
          const k = 1 - w.left / WON,
            c = crystals[w.i];
          dummy.position.set(c.x + sway(c) - 2.6 * k * k, race.y + 1.4 + 4.6 * k, race.z + 1.5 + 4 * k);
          dummy.rotation.set(0, k * 9, k * 2);
          dummy.scale.setScalar((c.last ? 0.95 : 0.72) * (k < 0.2 ? 1 + k : 1.2 * (1 - (k - 0.2) / 0.8)));
          dummy.updateMatrix();
          gems.add(dummy, c.last, c.string, w.i, 1);
        }
      }
      gems.end();
      // What flies, falls and melts away.
      const step = Math.min(dt, 0.1);
      sparks = sparks.filter((s) => (s.left -= step) > 0);
      sparks.forEach((s, i) => {
        s.vy -= 7.5 * step;
        s.x += s.vx * step;
        s.y += s.vy * step;
        s.z += s.vz * step;
        const drag = Math.exp(-step * 1.6);
        s.vx *= drag;
        s.vz *= drag;
        dummy.position.set(s.x, Math.max(s.y, race.rim(s.x, s.z) + 0.03), s.z);
        dummy.rotation.set(s.left * 6 + i, s.left * 5, 0);
        dummy.scale.setScalar(s.size * Math.min(1, (s.left / s.life) * 1.6));
        dummy.updateMatrix();
        cloud.setMatrixAt(i, dummy.matrix);
        cloud.setColorAt(i, s.colour);
      });
      cloud.count = sparks.length;
      cloud.visible = sparks.length > 0;
      if (cloud.visible) {
        cloud.instanceMatrix.needsUpdate = true;
        cloud.instanceColor!.needsUpdate = true;
      }
      // The drift: every thread keeps its place in the world until it is
      // passed, and comes back at the far end.
      const felt = race.speed * Math.sqrt(race.pace),
        rush = Math.max(0, Math.min(1, (felt - 11) / 15));
      drift.count = low || !riding ? 0 : Math.floor(DRIFT * share * rush);
      drift.visible = drift.count > 0;
      for (let i = 0; i < drift.count; i++) {
        const a = (i * 0.61803) % 1,
          b = (i * 0.75487) % 1,
          lap = Math.ceil((race.z - 6 - a * AHEAD) / AHEAD),
          z = (a + lap) * AHEAD,
          // Somewhere else across the slope on every lap.
          x0 = ((b + lap * 0.381966) % 1) * WIDE,
          x = race.x + (((((x0 - race.x) % WIDE) + WIDE * 1.5) % WIDE) - WIDE / 2),
          up = 0.12 + ((i * 0.5698) % 1) ** 2 * 2.6;
        // Never through the skier or the eye behind.
        const clearOf = Math.min(1, Math.max(0, Math.abs(x - race.x) - 1.1));
        dummy.position.set(x, race.rim(x, z) + up, z);
        dummy.rotation.set(Math.atan(race.rim(x, z - 1) - race.rim(x, z)), 0, 0);
        dummy.scale.set(clearOf, clearOf, 0.25 + rush * 1.5);
        dummy.updateMatrix();
        drift.setMatrixAt(i, dummy.matrix);
      }
      if (drift.visible) drift.instanceMatrix.needsUpdate = true;
      return hard;
    },
    clear,
    dispose() {
      for (const o of [flake, thread, dust, breath, gems, cloud, drift]) o.dispose();
    },
  };
}
