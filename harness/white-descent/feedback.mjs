// Input transducer comparisons. No renderer, clock correction or physics overrides.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadCore } from "./load-core.mjs";
import { digest } from "./runner.mjs";
import { provenance } from "./provenance.mjs";
import { seeds, actions as schedule } from "./trial-inputs.mjs";

const root = process.argv[2];
mkdirSync(root);
const {
  resolvePad,
  neutralPad,
  SkiSession,
  sunward,
  sampleRate,
  randomSequence,
} = loadCore();
// A right-to-left sweep with natural downward drift, then a deliberate
// diagonal brake, tremor at the threshold and a switch back to tuck.
const gestures = [
  [0.05, -0.04, 0, "neutral"],
  [0.48, 0.21, 0.45, "neutral"],
  [0.75, 0.43, 0.77, "neutral"],
  [-0.72, 0.52, -0.74, "neutral"],
  [-0.57, -0.68, -0.56, "tuck"],
  [0.58, -0.47, 0.57, "tuck"],
  [0.63, -0.49, 0.63, "tuck"],
  [0.6, -0.41, 0.6, "tuck"],
  [0.06, -0.02, 0, "neutral"],
  [0.43, 0.73, 0.39, "brake"],
  [0.79, 0.59, 0.82, "brake"],
  [-0.6, 0.65, -0.6, "brake"],
  [-0.59, 0.48, -0.58, "brake"],
  [-0.57, -0.62, -0.56, "tuck"],
  [0, 0, 0, "neutral"],
];
const comparisons = {};
for (const [name, fn] of Object.entries({
  digital: (x, y) => ({
    steer: Math.abs(x) >= 0.4 ? Math.sign(x) : 0,
    tuck: y <= -0.4,
    brake: y >= 0.4,
  }),
  threshold: (x, y) => ({ steer: x, tuck: y <= -0.48, brake: y >= 0.62 }),
  cross: resolvePad,
})) {
  let state = neutralPad(),
    falseBrakes = 0,
    modeErrors = 0,
    absolute = 0,
    changes = 0;
  const outputs = [];
  for (const [x, y, target, mode] of gestures) {
    const next = fn(x, y, state);
    assert.ok(!(next.brake && next.tuck));
    if (next.brake && mode !== "brake") falseBrakes++;
    if ((next.brake ? "brake" : next.tuck ? "tuck" : "neutral") !== mode)
      modeErrors++;
    if (next.brake !== state.brake || next.tuck !== state.tuck) changes++;
    absolute += Math.abs(next.steer - target);
    outputs.push(next);
    state = next;
  }
  comparisons[name] = {
    falseBrakes,
    modeErrors,
    changes,
    meanAbsError: absolute / gestures.length,
    outputs,
  };
}
assert.equal(comparisons.cross.modeErrors, 0);
assert.equal(comparisons.digital.falseBrakes, 2);
assert.ok(comparisons.threshold.modeErrors > 0);
assert.ok(comparisons.cross.meanAbsError < 0.03);
assert.deepEqual(comparisons.cross.outputs.at(-1), neutralPad());
assert.deepEqual(resolvePad(NaN, 1, neutralPad()), neutralPad());
for (const why of [
  "blur",
  "hidden",
  "resize",
  "pointercancel",
  "pause",
  "retry",
]) {
  const s = new SkiSession(147);
  s.dispatch("start");
  s.cross(1, resolvePad(-1, -1, neutralPad()));
  s.cross(2, resolvePad(1, 1, neutralPad()));
  assert.deepEqual(s.input, { steer: -1, tuck: true, brake: false });
  s.touch(3, "jump", 1);
  s.touch(4, "edge", 1);
  assert.ok(s.input.jump && s.race.jumpQueued && s.input.edge);
  s.dispatch(why);
  assert.deepEqual(s.input, neutralPad());
  assert.ok(!s.race.jumpQueued);
}

const runs = [];
for (const plan of ["stress", "arc"])
  for (const seed of [
    ...seeds,
    ...Array.from({ length: 64 }, (_, i) => 910007 + i * 7919),
  ]) {
    const s = [0, 1].map(
      () => new SkiSession(seed, { layout: "grove", variant: "B0" }),
    );
    for (const r of s) r.dispatch("start");
    let pad = neutralPad();
    const arc = schedule("arc", seed, randomSequence);
    const actions = [],
      states = [[], []];
    for (let tick = 0; tick < 5400 && s[0].race.phase === "skiing"; tick++) {
      const turn = arc.find((e) => e.at === tick);
      if (plan === "arc" ? turn : tick % 60 === 0) {
        const fixed = seeds.includes(seed);
        const x =
          turn && plan === "arc"
            ? Math.sign(turn.steer) * (0.1 + 0.84 * Math.abs(turn.steer))
            : fixed
              ? gestures[(tick / 60) % gestures.length][0]
              : Math.sin((seed + tick) * 0.0047);
        const y =
          plan === "arc"
            ? -0.8
            : fixed
              ? gestures[(tick / 60) % gestures.length][1]
              : Math.sin((seed - tick) * 0.0081);
        pad = resolvePad(x, y, pad);
        if (plan === "arc")
          assert.ok(
            Math.abs(pad.steer - turn.steer) < 1e-12 && pad.tuck && !pad.brake,
          );
        s[0].cross(1, pad);
        s[1].touch(1, "steer", pad.steer);
        s[1].touch(2, "tuck", pad.tuck ? 1 : null);
        s[1].touch(3, "brake", pad.brake ? 1 : null);
        actions.push([tick, x, y, pad]);
        assert.deepEqual(s[0].input, s[1].input);
      }
      for (let j = 0; j < 2; j++) {
        const r = s[j].race;
        r.step(s[j].input);
        states[j].push([
          r.tick,
          r.x,
          r.y,
          r.z,
          r.speed,
          r.travelHeading,
          r.edgeAngle,
          r.strikes,
        ]);
      }
    }
    const hashes = states.map(digest);
    assert.equal(hashes[0], hashes[1]);
    assert.deepEqual(s[0].snapshot(), s[1].snapshot());
    if (plan === "arc") {
      assert.equal(s[0].race.phase, "finished");
      assert.equal(s[0].race.z, 360);
      s[0].cross(1, null);
      assert.deepEqual(s[0].input, neutralPad());
    }
    runs.push({
      seed,
      plan,
      input: digest(actions),
      hashes,
      phase: s[0].race.phase,
      tick: s[0].race.tick,
    });
  }
const samples = sunward();
const wave = Buffer.alloc(44 + samples.length * 2);
wave.write("RIFF");
wave.writeUInt32LE(wave.length - 8, 4);
wave.write("WAVEfmt ", 8);
wave.writeUInt32LE(16, 16);
wave.writeUInt16LE(1, 20);
wave.writeUInt16LE(1, 22);
wave.writeUInt32LE(sampleRate, 24);
wave.writeUInt32LE(sampleRate * 2, 28);
wave.writeUInt16LE(2, 32);
wave.writeUInt16LE(16, 34);
wave.write("data", 36);
wave.writeUInt32LE(wave.length - 44, 40);
let peak = 0,
  energy = 0,
  maxStep = 0;
for (const [i, v] of samples.entries()) {
  peak = Math.max(peak, Math.abs(v));
  energy += v * v;
  if (i) maxStep = Math.max(maxStep, Math.abs(v - samples[i - 1]));
  wave.writeInt16LE(Math.round(v * 32767), 44 + 2 * i);
}
const seam = Math.abs(samples.at(-1) - samples[0]),
  rms = Math.sqrt(energy / samples.length);
assert.ok(peak < 1 && rms > 0.02 && seam < 0.01 && seam < maxStep);
const score = {
  seconds: samples.length / sampleRate,
  sampleRate,
  peak,
  rms,
  maxStep,
  seam,
};
writeFileSync(join(root, "sunward.wav"), wave);
writeFileSync(
  join(root, "report.json"),
  JSON.stringify(
    { provenance: provenance(), gestures, comparisons, runs, score },
    null,
    2,
  ) + "\n",
);
console.log("Matched", runs.length, "pairs. Music", score);
