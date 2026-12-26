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
// an eye on the next one (the fast line), vmax brakes above a speed. A
// route adds the course's unscored waypoints (its safe or fast line through
// the obstacles); jumps take off at those z.
function follower(
  course,
  { vmax = 99, lead = 0, brake = true, assist = 2.5, tuck = 0.12, route = [], jumps = [] },
) {
  const points = [...course.gates.map((g) => ({ ...g, gate: true })), ...route].sort(
    (a, b) => a.z - b.z,
  );
  let wi = 0,
    ji = 0;
  return (r) => {
    while (wi < points.length && r.z >= points[wi].z) wi++;
    const t = points[wi] ?? { x: 0, z: course.length };
    const next = points[wi + 1];
    const x = next && t.gate ? t.x + clamp(next.x - t.x, -1, 1) * lead : t.x;
    const err = Math.atan2(x - r.x, Math.max(14, t.z - r.z)) - r.heading;
    let jump = false;
    while (ji < jumps.length && r.z >= jumps[ji]) {
      jump = true;
      ji++;
    }
    return {
      steer: clamp(err * assist, -1, 1),
      tuck: Math.abs(err) < tuck && r.speed < vmax,
      brake: brake && r.speed > vmax + 3,
      ...(jump ? { jump } : {}),
    };
  };
}
const safeRoute = (c) => ({ route: c.routes?.safe ?? [] });
const fastRoute = (c, jumping = true) => ({
  route: c.routes?.fast ?? [],
  jumps: jumping ? (c.routes?.jumps ?? []) : [],
});
// Into the nearest obstacle ahead, again and again: no strike may trap the
// skier (a dead end) or keep it from the finish.
function crash(course) {
  return (r) => {
    const o = r.obstacles
      .filter((o) => o.z > r.z + 2 && o.z < r.z + 60 && o.height > 1)
      .sort((a, b) => a.z - b.z || Math.abs(a.x - r.x) - Math.abs(b.x - r.x))[0];
    const x = o ? o.x : 0;
    const err = Math.atan2(x - r.x, Math.max(8, (o?.z ?? course.length) - r.z)) - r.heading;
    return { steer: clamp(err * 3, -1, 1), tuck: true, brake: false };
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
  "no-brake": (c) => follower(c, { brake: false, vmax: 99, ...safeRoute(c) }),
  boundary: () => (r) => ({ steer: clamp((r.half - 1 - r.x) * 0.05, -1, 1), tuck: true, brake: false }),
  safe: (c) => follower(c, { vmax: 22, ...safeRoute(c) }),
  // Tucked through the turns on the inside line (jumping where it jumps).
  fast: (c) => follower(c, { lead: 2, assist: 4, tuck: 1, ...fastRoute(c) }),
  // The same, cutting closer to the inside pole than the gate allows.
  "over-cut": (c) => follower(c, { lead: 3, tuck: 1, ...fastRoute(c) }),
  // The fast line without its jumps.
  "no-jump": (c) => follower(c, { lead: 2, assist: 4, tuck: 1, ...fastRoute(c, false) }),
  random: (_c, seed) => random(seed),
  crash: (c) => crash(c),
};
export function ride(course, seed, name, options = {}, budget = BUDGET) {
  const r = new Descent(seed, options, undefined, course);
  const policy = lines[name](course, seed);
  r.start();
  let air = 0, maxImpact = 0;
  while (r.phase === "skiing" && r.tick < budget) {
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
