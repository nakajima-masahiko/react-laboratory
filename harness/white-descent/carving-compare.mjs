import { loadCore } from "./load-core.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { digest } from "./runner.mjs";
import { violation } from "./oracle.mjs";
import { provenance } from "./provenance.mjs";
const root = process.argv[2];
if (!root) throw Error("Provide a new evidence directory");
mkdirSync(root);
const { Descent, randomSequence } = loadCore();
const maxTicks = 21600;
const seeds = [1, 23, 42, 147, 2026, 65537];
const programs = [
  "straight",
  "carve",
  "brake",
  "avoid",
  "jump",
  "alternating",
  "upright",
];
function program(seed, policy) {
  const random = randomSequence(seed ^ 0xdeadbeef);
  let held = 0;
  // Open-loop left/right sweeps approach and leave the obstacle lanes.
  // Never read a candidate's position when scheduling a correction.
  return Array.from({ length: maxTicks }, (_, i) => {
    if (i % 105 === 0) held = random() * 2 - 1;
    const steer =
      policy === "carve"
        ? Math.sin(i / 98) * 0.84
        : policy === "avoid"
          ? Math.sin((i - 720) / 175) * 0.89
          : policy === "alternating"
            ? ((i / 480) | 0) % 2
              ? 0.65
              : -0.65
            : policy === "random"
              ? held
              : 0;
    const input = {
      steer,
      tuck: policy === "straight",
      brake: policy === "brake" && i >= 960,
      jump: policy === "jump" && i % 720 === 360,
    };
    if (policy === "random") {
      input.brake = i % 1300 > 1240;
      input.jump = i % 797 === 396;
    }
    if (policy === "carve" && i % 616 >= 308) input.edge = 1;
    return input;
  });
}
const median = (a) =>
  a.length ? a.sort((x, y) => x - y)[a.length >> 1] : null;
function attempt(model, assistance, seed, policy, inputs, inputDigest) {
  const r = new Descent(seed, { model, assistance });
  r.start();
  let maxSpeed = 0,
    path = 0,
    problem = null,
    slipSum = 0,
    speedSum = 0,
    count = 0,
    stopAt = null,
    startBrake = null,
    peakClearance = 0,
    peakImpact = 0,
    peakAngle = 0,
    earlySpeed = 0;
  const radius = [];
  let before = r.snapshot();
  for (let i = 0; i < maxTicks && r.phase === "skiing"; i++) {
    const input = inputs[i];
    if (i === 960) startBrake = path;
    r.step(input);
    const s = r.snapshot();
    problem = violation(s, before, input);
    if (problem) break;
    if (i === 599) earlySpeed = s.speed;
    maxSpeed = Math.max(maxSpeed, s.speed);
    const distance = Math.hypot(s.x - before.x, s.z - before.z);
    path += distance;
    if (policy === "brake" && startBrake !== null && s.speed === 0)
      stopAt ??= path - startBrake;
    peakClearance = Math.max(peakClearance, s.y - s.ground.height);
    peakImpact = Math.max(peakImpact, s.lastImpactSpeed);
    peakAngle = Math.max(peakAngle, s.lastLandingAngle);
    if (i >= 1200 && i < 7200) {
      speedSum += s.speed;
      slipSum += Math.abs(s.slipAngle);
      count++;
      if (s.speed > 5 && s.grounded && before.grounded && Math.abs(s.x) < 64) {
        const angle = Math.atan2(s.velocity.x, s.velocity.z);
        const delta = Math.abs(
          angle - Math.atan2(before.velocity.x, before.velocity.z),
        );
        if (delta > 0.0001) radius.push(distance / delta);
      }
    }
    before = s;
  }
  const s = r.snapshot();
  const termination = problem
    ? "violation"
    : s.phase === "finished"
      ? "finished"
      : "tick-limit";
  const failed =
    Boolean(problem) ||
    (policy === "brake"
      ? termination !== "tick-limit" || stopAt === null || s.speed !== 0
      : termination !== "finished");
  if (failed) {
    const events = [{ at: 0, action: "start" }];
    for (let i = 0; i < inputs.length; i++)
      if (
        i === 0 ||
        JSON.stringify(inputs[i]) !== JSON.stringify(inputs[i - 1])
      )
        events.push({ at: i, action: "input", input: inputs[i] });
    writeFileSync(
      join(root, [model, assistance, seed, policy].join("-") + ".fixture.json"),
      JSON.stringify({
        schemaVersion: 1,
        seed,
        model,
        assistance,
        maxTicks,
        events,
      }),
    );
  }
  return {
    model,
    assistance,
    seed,
    policy,
    inputDigest,
    termination,
    problem,
    failed,
    time: s.time,
    maxSpeed,
    meanSpeed: count ? speedSum / count : null,
    meanSlip: count ? slipSum / count : null,
    accelerationFirst5s: earlySpeed / 5,
    path,
    falls: s.falls,
    strikes: s.collisions.strikes,
    boundaries: s.collisions.boundaryContacts,
    jumps: s.jumps,
    crests: s.crests,
    landings: s.landings,
    peakImpact,
    peakAngle,
    peakClearance,
    stopAt,
    medianTurnRadius: median(radius),
    stateDigest: digest(s),
  };
}
const start = performance.now(),
  results = [];
function paired(seed, policy) {
  const inputs = program(seed, policy),
    hash = digest(inputs);
  for (const model of ["sidecut", "relaxation"])
    for (const assistance of ["beginner", "expert"])
      results.push(attempt(model, assistance, seed, policy, inputs, hash));
}
for (const seed of seeds) for (const p of programs) paired(seed, p);
if (!process.argv.includes("--fixed"))
  for (let seed = 100000; seed < 100100; seed++) paired(seed, "random");
for (const r of results.filter((r) => r.policy === "carve")) {
  const ref = results.find(
    (v) =>
      v.seed === r.seed &&
      v.model === r.model &&
      v.assistance === r.assistance &&
      v.policy === "upright",
  );
  r.speedLoss = ref.meanSpeed - r.meanSpeed;
}
const braking = [];
for (const seed of seeds)
  for (const model of ["sidecut", "relaxation"])
    for (const snow of ["packed", "powder", "ice"]) {
      const r = new Descent(seed, { model });
      r.start();
      const input = { steer: 0, tuck: false, brake: false };
      for (let i = 0; i < 960; i++) r.step(input);
      const initial = r.speed,
        at = r.z;
      r.pause();
      r.configure({ snow });
      r.resume();
      for (let i = 0; i < 2400 && r.speed > 0; i++)
        r.step({ ...input, brake: true });
      if (r.speed !== 0) throw Error("Did not stop");
      braking.push({ seed, model, snow, initial, distance: r.z - at });
    }
const failures = results.filter((r) => r.failed).length;
const report = {
  runId: process.env.WD_RUN_ID,
  provenance: provenance(),
  maxTicks,
  failures,
  processMs: performance.now() - start,
  braking,
  results,
};
writeFileSync(
  join(root, "comparison.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log({ root, attempts: results.length, failures });
if (failures) process.exitCode = 2;
