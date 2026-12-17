// Out-of-sample thumb motion, held out from the 15-point tuning path.
// Angles, radial range, tremor and direction are shared by all methods.
import { loadCore } from "../../harness/white-descent/load-core.mjs";
import { provenance } from "../../harness/white-descent/provenance.mjs";
import { digest } from "../../harness/white-descent/runner.mjs";
const { resolvePad, neutralPad } = loadCore();
const samples = [];
let seed = 162147;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
for (let i = 0; i < 1000; i++) {
  const direction = random() < 0.5 ? 1 : -1;
  const drift = random() * 0.56;
  const jitter = () => (random() - 0.5) * 0.16;
  // Sweep across the pad, tuck, hold near the boundary, brake and release.
  const trace = [];
  for (let j = 0; j < 16; j++) {
    const angle = (Math.PI * j) / 15;
    trace.push([
      direction * Math.cos(angle),
      drift * Math.sin(angle) + jitter(),
      0,
    ]);
  }
  for (const sign of [-1, 1]) {
    trace.push([0.44, sign * 0.82, sign]);
    for (let j = 0; j < 12; j++) {
      trace.push([0.63 * Math.sin(j), sign * (0.53 + jitter()), sign]);
    }
  }
  trace.push([0, 0, 0]);
  samples.push(trace);
}
// Sensitivity probe only. Include true diagonal braking at limited thumb reach.
const sensitivity = [];
for (const gate of [0.58, 0.62, 0.66, 0.7]) {
  const failed = [];
  for (const [index, trace] of samples.entries()) {
    const at = trace.findIndex(([, y, target]) => !target && y >= gate);
    if (at !== -1) failed.push({ index, at, position: trace[at] });
  }
  const diagonal = Array.from({ length: 21 }, (_, i) => 0.8 + i * 0.01);
  sensitivity.push({
    gate,
    sweepsWithBrake: failed.length,
    first: failed[0],
    diagonalRadii: diagonal.length,
    engaged: diagonal.filter((r) => r / Math.SQRT2 >= gate).length,
  });
}
const measurements = {};
for (const [name, fn] of Object.entries({
  hard: (x, y) => ({
    steer: Math.abs(x) < 0.4 ? 0 : Math.sign(x),
    tuck: y <= -0.4,
    brake: y >= 0.4,
  }),
  simple: (x, y) => ({ steer: x, tuck: y <= -0.48, brake: y >= 0.62 }),
  cross: resolvePad,
})) {
  let falseBrakeSamples = 0,
    sweepsWithBrake = 0,
    wrongMode = 0,
    stuck = 0,
    mixed = 0;
  for (const trace of samples) {
    let state = neutralPad(),
      braked = false;
    for (const [x, y, target] of trace) {
      state = fn(x, y, state);
      if (state.brake && state.tuck) mixed++;
      if (state.brake && !target) {
        falseBrakeSamples++;
        braked = true;
      }
      if ((state.brake ? 1 : state.tuck ? -1 : 0) !== target) wrongMode++;
    }
    if (braked) sweepsWithBrake++;
    if (state.steer || state.tuck || state.brake) stuck++;
  }
  measurements[name] = {
    falseBrakeSamples,
    sweepsWithBrake,
    wrongMode,
    stuck,
    mixed,
  };
}
console.log(
  JSON.stringify(
    {
      provenance: provenance(),
      traces: samples.length,
      samplesPerTrace: samples[0].length,
      input: digest(samples),
      sensitivity,
      measurements,
    },
    null,
    2,
  ),
);
