// Gate layout check on the shared engine: straight tuck vs steering for
// each gate (optionally via unscored detour waypoints), per seed and speed
// cap. Run from the repo root:
//   node artifacts/white-descent-gates/sim.mjs <gates-json> <half> [detours-json]
import { loadCore } from "../../harness/white-descent/load-core.mjs";
const { Descent } = loadCore();
const gates = JSON.parse(process.argv[2]);
const HALF = Number(process.argv[3] ?? 5);
// Optional unscored waypoints steered through on the way (detours).
const route = [...gates.map((g) => ({ ...g, gate: true })), ...JSON.parse(process.argv[4] ?? "[]")].sort((a, b) => a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function run(seed, policy, vmax = 99) {
  const r = new Descent(seed);
  r.start();
  let wi = 0, gi = 0, passed = 0, missed = [], px = r.x, pz = r.z;
  for (let t = 0; t < 120 * 200 && r.phase === "skiing"; t++) {
    let input;
    if (policy === "straight") input = { steer: 0, tuck: true, brake: false };
    else {
      while (wi < route.length && r.z >= route[wi].z) wi++;
      const g = route[wi] ?? { x: 0, z: 1800 };
      const ahead = Math.max(14, g.z - r.z);
      const want = Math.atan2(g.x - r.x, ahead);
      const err = want - r.heading;
      input = { steer: clamp(err * 2.5, -1, 1), tuck: Math.abs(err) < 0.12 && r.speed < vmax, brake: r.speed > vmax + 3 };
    }
    r.step(input);
    while (gi < gates.length && r.z >= gates[gi].z) {
      const g = gates[gi];
      const f = (g.z - pz) / Math.max(1e-6, r.z - pz);
      const x = px + (r.x - px) * f;
      if (Math.abs(x - g.x) <= HALF) passed++; else missed.push(gi + 1);
      gi++;
    }
    px = r.x; pz = r.z;
  }
  return { seed, policy, vmax, time: +r.time.toFixed(2), finished: r.phase === "finished", passed, missed: missed.join(","), falls: r.falls, strikes: r.strikes, drops: r.drops, top: Math.round(r.topSpeed * 3.6) };
}
const rows = [];
const seeds = process.env.SEEDS ? JSON.parse(process.env.SEEDS) : [147, 1, 23, 100041, 339056];
for (const seed of seeds) {
  rows.push(run(seed, "straight"));
  for (const v of [99, 24, 18]) rows.push(run(seed, "gates", v));
}
console.table(rows);
