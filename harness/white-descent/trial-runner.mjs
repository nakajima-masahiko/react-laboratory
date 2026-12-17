import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { performance } from "node:perf_hooks";
import { digest } from "./runner.mjs";
import { loadCore } from "./load-core.mjs";
import { provenance } from "./provenance.mjs";
import { violation } from "./oracle.mjs";
import { actions, budget, fixed, original as referencePolicies, seeds, variants } from "./trial-inputs.mjs";

// Closest point, independent of the engine's quadratic intersection.
// Only consider the portion of the segment below the obstacle top.
export function missed(a, b, o) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    dy = b.y - a.y;
  const h = o.base + o.height;
  if (Math.min(a.y, b.y) > h) return false;
  const lo = dy < 0 ? Math.max(0, (h - a.y) / dy) : 0;
  const hi = dy > 0 ? Math.min(1, (h - a.y) / dy) : 1;
  const t = Math.min(
    hi,
    Math.max(
      lo,
      ((o.x - a.x) * dx + (o.z - a.z) * dz) / (dx * dx + dz * dz || 1),
    ),
  );
  return (
    Math.hypot(a.x + t * dx - o.x, a.z + t * dz - o.z) < o.radius + 0.42 - 1e-8
  );
}
const round = (x) => Math.round(x * 1000) / 1000;
export function statusOf(problem, race, brake) {
  if (problem) return "violation";
  if (race.phase === "finished")
    return race.boundaryContacts ? "excursion" : "valid";
  return race.speed === 0 && brake ? "stopped" : "timeout";
}
export function attempt(core, seed, policy, layout, variant, events) {
  const race = new core.Descent(seed, {}, { layout, variant });
  race.start();
  let previous = race.snapshot(),
    idx = 0,
    peak = 0,
    loss = 0,
    absoluteSlip = 0,
    contact = 0,
    problem = null,
    stable = 0,
    recovery = null,
    exit = 0;
  const log = [],
    prefix = [],
    radius = [];
  const recoverAt = {
    counter: 108,
    drift: 108,
    absorb: 148,
    brake: 395,
    "tuck-brake": 395,
    correct: 230,
    wrong: 230,
    early: 589,
    late: 779,
    over: 677,
  }[policy];
  while (race.phase === "skiing" && race.tick < budget) {
    if (events[idx + 1]?.at === race.tick) idx++;
    const input = events[idx];
    race.step(input);
    const s = race.snapshot();
    problem = violation(s, previous, input, undefined, 360);
    if (
      !problem &&
      !previous.fallRemaining &&
      previous.collisions.obstacle === null &&
      previous.collisions.strikes === s.collisions.strikes
    ) {
      for (const o of race.obstacles) {
        if (Math.abs(o.z - s.z) < 4 && missed(previous, s, o)) {
          problem = "missed-impact";
          break;
        }
      }
    }
    const v = s.phase === "finished" ? race.exitSpeed : s.speed;
    if (!(v >= 0 && v <= 28)) problem = "exit-speed";
    peak = Math.max(peak, v);
    loss += Math.max(0, previous.speed - v);
    absoluteSlip += Math.abs(s.slipAngle);
    if (s.grounded) contact++;
    if (s.z >= 155 && previous.z < 155) exit = v;
    const delta = Math.abs(s.travelHeading - previous.travelHeading);
    if (delta > 0.0001 && v > 5 && s.grounded && previous.grounded)
      radius.push(Math.hypot(s.x - previous.x, s.z - previous.z) / delta);
    if (s.tick > recoverAt && recovery === null) {
      stable =
        s.grounded &&
        !s.fallRemaining &&
        Math.abs(s.travelHeading) < 0.08 &&
        Math.abs(s.slipAngle) < 0.07 &&
        v >= 14
          ? stable + 1
          : 0;
      if (stable === 24) recovery = (s.tick - recoverAt) / 120;
    }
    if (s.phase !== "finished")
      prefix.push([
        s.x,
        s.y,
        s.z,
        s.speed,
        s.heading,
        s.travelHeading,
        s.edgeAngle,
        s.falls,
      ]);
    if (
      s.tick === 1 ||
      s.tick % 24 === 0 ||
      s.phase === "finished" ||
      s.events.some((e) => e.tick === s.tick) ||
      problem
    )
      log.push([
        s.tick,
        round(s.x),
        round(s.y),
        round(s.z),
        round(v),
        round(s.slipAngle),
        Number(s.grounded),
        s.collisions.strikes,
        s.collisions.boundaryContacts,
      ]);
    previous = s;
    if (problem) break;
  }
  radius.sort((a, b) => a - b);
  const status = statusOf(problem, race, events[idx].brake);
  return {
    seed,
    policy,
    layout,
    variant,
    status,
    problem,
    ticks: race.tick,
    time: race.phase === "finished" ? race.tick / 120 : null,
    peak,
    exit155: exit || null,
    finishSpeed: race.phase === "finished" ? race.exitSpeed : null,
    loss,
    meanSlip: absoluteSlip / race.tick,
    radius: radius[radius.length >> 1] ?? null,
    groundTicks: contact,
    strikes: race.strikes,
    falls: race.falls,
    boundary: race.boundaryContacts,
    recovery,
    prefix: digest(prefix),
    state: digest(previous),
    trajectory: digest(log),
    log,
  };
}
export function trialMatrix(root, quick = false) {
  const start = performance.now();
  mkdirSync(root);
  const reference = JSON.parse(
    readFileSync(
      "harness/white-descent/fixtures/rolling-reference.json",
      "utf8",
    ),
  );
  const core = loadCore();
  const results = [],
    traces = {},
    programs = {},
    failures = [];
  function group(seed, policy, layout, candidates, set) {
    const events = actions(policy, seed, core.randomSequence),
      hash = digest(events);
    programs[hash] = events;
    let base;
    for (const variant of candidates) {
      const { log, ...row } = attempt(
        core,
        seed,
        policy,
        layout,
        variant,
        events,
      );
      traces[row.trajectory] = log;
      if (variant === "B0") base = row;
      const errors = [];
      if (row.problem) errors.push(row.problem);
      if (layout === "open" && referencePolicies.includes(policy)) {
        const original = reference.find(
          (v) => v.seed === seed && v.policy === policy,
        );
        if (
          !original ||
          original.input !== hash ||
          row.prefix !== original.prefix ||
          row.time !== original.time
        )
          errors.push("baseline-drift");
      }
      if (
        ["spray", "sound", "camera", "C"].includes(variant) &&
        (row.prefix !== base.prefix ||
          row.state !== base.state ||
          row.trajectory !== base.trajectory)
      )
        errors.push("presentation-drift");
      if (policy === "stop" && row.status !== "stopped")
        errors.push("negative-control");
      if (
        policy === "arc" &&
        set === "fixed" &&
        layout === "grove" &&
        variant === "B0" &&
        !(row.status === "valid" && row.time >= 12 && row.time <= 18)
      )
        errors.push("reference-line");
      if (policy === "tuck" && layout === "grove" && row.status !== "valid")
        errors.push("restart-trap");
      if (errors.length)
        failures.push({ seed, policy, layout, variant, errors, hash });
      results.push({ ...row, input: hash, set });
    }
  }
  for (const seed of seeds) {
    for (const p of fixed) group(seed, p, "open", ["B0"], "fixed");
    for (const p of fixed) group(seed, p, "grove", variants, "fixed");
  }
  if (!quick)
    for (let i = 0; i < 64; i++)
      for (const p of ["variable", "random", "tuck", "arc"])
        group(910007 + i * 7919, p, "grove", variants, "exploration");
  const wins = seeds.filter((seed) => {
    const find = (p) =>
      results.find(
        (r) =>
          r.seed === seed &&
          r.policy === p &&
          r.variant === "B0" &&
          r.layout === "grove",
      );
    return find("arc").time < find("tuck").time;
  });
  if (wins.length <= seeds.length / 2)
    failures.push({ reason: "straight-dominance", wins });
  const meta = {
    runId: process.env.WD_RUN_ID ?? root,
    provenance: provenance(),
    budget,
    quick,
    wins,
    failures,
    columns: [
      "tick",
      "x",
      "y",
      "z",
      "speed",
      "slip",
      "grounded",
      "strikes",
      "boundary",
    ],
    recordsHash: digest(results),
    count: results.length,
    processMs: performance.now() - start,
  };
  writeFileSync(
    join(root, "runs.json.gz"),
    gzipSync(JSON.stringify({ results, traces, programs })),
  );
  writeFileSync(
    join(root, "summary.json"),
    JSON.stringify(meta, null, 2) + "\n",
  );
  console.log(
    meta.count,
    meta.recordsHash,
    meta.processMs,
    "ms",
    failures.length,
    "failures",
    failures.slice(0, 3),
  );
  if (failures.length) process.exitCode = 2;
}
