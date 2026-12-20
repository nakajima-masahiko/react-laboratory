// #153: the lines compared on every course, on the shared engine with the
// same seed and tick budget. Used by course-tests.mjs and the report script
// in artifacts/white-descent-courses.
import { loadCore } from "./load-core.mjs";
const core = loadCore();
const { Descent, GATE_PENALTY } = core;
export { core };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const BUDGET = 120 * 240;
// Steering toward a target point; lead aims at the gate's inside edge with
// an eye on the next one (the fast line), vmax brakes above a speed.
function follower(course, { vmax = 99, lead = 0, brake = true, assist = 2.5, tuck = 0.12 }) {
  let wi = 0;
  return (r) => {
    const g = course.gates;
    while (wi < g.length && r.z >= g[wi].z) wi++;
    const t = g[wi] ?? { x: 0, z: course.length };
    const next = g[wi + 1];
    const x = next ? t.x + clamp(next.x - t.x, -1, 1) * lead : t.x;
    const err = Math.atan2(x - r.x, Math.max(14, t.z - r.z)) - r.heading;
    return {
      steer: clamp(err * assist, -1, 1),
      tuck: Math.abs(err) < tuck && r.speed < vmax,
      brake: brake && r.speed > vmax + 3,
    };
  };
}
function random(seed) {
  let s = seed >>> 0, held = { steer: 0, tuck: false, brake: false };
  return (r) => {
    if (r.tick % 120 === 0) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const a = s / 2 ** 32;
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const b = s / 2 ** 32;
      held = { steer: a * 2 - 1, tuck: b < 0.6, brake: false };
    }
    return held;
  };
}
export const lines = {
  straight: () => () => ({ steer: 0, tuck: false, brake: false }),
  tuck: () => () => ({ steer: 0, tuck: true, brake: false }),
  "no-brake": (c) => follower(c, { brake: false, vmax: 99 }),
  boundary: () => (r) => ({ steer: clamp((64 - r.x) * 0.05, -1, 1), tuck: true, brake: false }),
  safe: (c) => follower(c, { vmax: 22 }),
  // Tucked through the turns on the inside line.
  fast: (c) => follower(c, { lead: 2, assist: 4, tuck: 1 }),
  // The same, cutting closer to the inside pole than the gate allows.
  "over-cut": (c) => follower(c, { lead: 3, tuck: 1 }),
  random: (_c, seed) => random(seed),
};
export function ride(course, seed, name, options = {}) {
  const r = new Descent(seed, options, undefined, course);
  const policy = lines[name](course, seed);
  r.start();
  let air = 0, maxImpact = 0;
  while (r.phase === "skiing" && r.tick < BUDGET) {
    r.step(policy(r));
    if (!r.grounded) air = Math.max(air, r.y - r.ground(r.x, r.z));
    maxImpact = Math.max(maxImpact, r.lastImpactSpeed);
  }
  const missed = r.missed.length + (r.phase === "finished" ? 0 : course.gates.length - r.gate);
  return {
    course: course.id, seed, line: name,
    finished: r.phase === "finished",
    time: +r.time.toFixed(2),
    score: +(r.time + missed * GATE_PENALTY).toFixed(2),
    missed, falls: r.falls, strikes: r.strikes, drops: r.drops,
    crests: r.crests, air: +air.toFixed(2), impact: +maxImpact.toFixed(2),
    top: Math.round(r.topSpeed * 3.6),
  };
}
