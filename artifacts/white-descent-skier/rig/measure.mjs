// #153 (skeleton and IK): joint angles of the full course's skier in each
// state, from the same solvePose the scene draws. Run from the repo root:
//   node artifacts/white-descent-skier/rig/measure.mjs > artifacts/white-descent-skier/rig/angles.json
// Angles are drawing settings for this skier, in degrees; positions in m.
import { loadCore } from "../../../harness/white-descent/load-core.mjs";
const { solvePose } = loadCore();
const base = { lean: 0, flex: 0, tuck: 0, brake: 0, grounded: true, camber: 0, plant: [0, 0] };
const states = {
  stand: {},
  tuck: { flex: 0.25, tuck: 1 },
  "turn (lean 0.9, +x inside)": { lean: 0.9, flex: 0.21, plant: [0, 1] },
  "snowplough": { brake: 1 },
  air: { flex: 0.22, grounded: false },
  "side slope (camber 0.2)": { camber: 0.2 },
  finish: { cheer: 1 },
};
const deg = (v) => (Array.isArray(v) ? v.map(deg) : Math.round(v * 573) / 10);
const out = {};
for (const [name, over] of Object.entries(states)) {
  const p = solvePose({ ...base, ...over });
  out[name] = {
    ...Object.fromEntries(Object.entries(p.angles).map(([k, v]) => [k, deg(v)])),
    pelvis: p.pelvis.at.map((v) => Math.round(v * 1000) / 1000),
  };
}
console.log(JSON.stringify(out, null, 1));
