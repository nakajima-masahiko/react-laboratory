// #153 phase 6: whole Free Ride runs of one habit, for free-tests.mjs and the
// report in artifacts/white-descent-free.
import { loadCore } from "./load-core.mjs";
const { Descent, FreeRide } = loadCore();
export const none = { steer: 0, tuck: false, brake: false };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const start = (course, options = {}) => {
  const r = new Descent(147, options, undefined, course), free = new FreeRide(r);
  r.onStep = (i) => free.follow(i);
  free.switch(true);
  r.start();
  return { r, free, judge: free.judge };
};
// The middle of the way that can be skied hands off: x = 0, but where only
// ledges can be stood on it is the wide way round them.
export const middle = (r) => {
  if (!r.course.narrows) return 0;
  return (r.course.routes.safe.find((p) => p.z > r.z + 8) ?? { x: 0 }).x;
};
// Steering down the line x; a press of a key between two times in the air.
export const hold = (r, x = middle(r)) => clamp((x - r.x) * 0.05 - r.heading, -1, 1);
export const press = (key, a, b, v = true) => (t) => (t > a && t < b ? { [key]: v } : {});
// Whole runs of a habit: what pays is variety, not one trick over and over.
export const habit = (course, tricks) => {
  const s = start(course), { r, judge } = s;
  let n = 0, wait = 0;
  while (r.phase === "skiing" && r.tick < 120 * 300) {
    if (r.grounded) {
      wait++;
      const go = wait > 60 && !r.fallRemaining && r.speed > 8;
      if (go) { wait = 0; n++; }
      r.step({ ...none, steer: hold(r), jump: go });
    } else r.step({ ...none, ...tricks[(n - 1) % tricks.length](r.airTime) });
  }
  return { score: judge.score, time: r.time, done: r.phase === "finished" };
};
const spin = press("steer", 0.1, 0.3, 1), grab = press("tuck", 0.1, 0.6), spread = press("brake", 0.1, 0.6);
const both = (a, b) => (t) => ({ ...a(t), ...b(t) });
export const habits = {
  hop: [() => none],
  "360": [spin],
  "360 grab": [both(spin, grab)],
  mixed: [spin, grab, spread, both(spin, grab), both(spin, spread)],
};
