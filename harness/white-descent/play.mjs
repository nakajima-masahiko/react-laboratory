import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { loadCore } from "./load-core.mjs";
import { seeds } from "./trial-inputs.mjs";
import { digest } from "./runner.mjs";
const { Descent, height } = loadCore();
const out = process.argv[2];
mkdirSync(out, { recursive: true });
function run(seed, policy) {
  const r = new Descent(seed, {}, { variant: "sound", layout: "play" });
  r.start();
  const trace = [],
    inputs = [],
    events = [];
  let minFox = Infinity;
  let last = "",
    peak = 0,
    rock = null,
    arrived = false,
    returned = false;
  const jumps = new Set();
  const gate = policy === "early" ? 32 : policy === "late" ? -1 : 9;
  while (r.phase === "skiing" && r.tick < 10800) {
    const steer =
      policy === "detour"
        ? 0.42
        : policy === "left"
          ? -0.42
          : policy === "edge"
            ? 0.32
            : policy === "boundary"
              ? 1
              : 0;
    const targets = [
      "jump",
      "early",
      "late",
      "slow",
      "coast",
      "fox",
      "hit",
    ].includes(policy)
      ? [
          100 - gate,
          ...(policy === "hit" ? [] : [185]),
          ...(policy === "fox" ? [258] : []),
        ]
      : [];
    const target = targets.find((z) => r.z >= z && !jumps.has(z));
    if (target !== undefined) jumps.add(target);
    const input = {
      steer: r.tick < 375 ? steer : r.tick < 550 ? -steer : 0,
      brake: policy === "slow" && r.z >= 68 && r.z < 85 && r.speed > 8,
      tuck: !["coast", "idle"].includes(policy),
      jump: target !== undefined || (policy === "spam" && r.tick % 24 === 0),
    };
    if (JSON.stringify(input) !== last) {
      inputs.push([r.tick, input]);
      last = JSON.stringify(input);
    }
    const before = r.z;
    r.step(input);
    const h = r.y - height(r.x, r.z, r.seed);
    minFox = Math.min(minFox, Math.hypot(r.x - r.fox.x, r.z - 270));
    if (r.z >= 100 && r.z < 110 && Math.abs(r.x) < 10) {
      assert.ok(!r.grounded && (r.plungeTicks > 0 || h > 0));
    }
    if (before < 100 && r.z >= 100) {
      events.push(["lip", r.tick, r.x, r.z, r.speed, h]);
      arrived = true;
    }
    if (r.z < before) {
      assert.ok(
        r.drops &&
          r.z === 66 &&
          before >= 100 &&
          before < 110 &&
          Math.abs(r.x) === 15,
      );
      returned = true;
    }
    if (!rock && r.z >= 195) rock = [r.x, h, r.grounded];
    peak = Math.max(peak, h);
    const frame = [r.tick, r.x, r.y, r.z, r.speed, h, r.fox.x, r.grounded];
    if (r.tick % 6 === 0) trace.push(frame);
    for (const e of r.snapshot().events)
      if (e.tick === r.tick) events.push([e.type, ...frame]);
    if (r.tick === 1300) {
      r.pause();
      const snap = r.snapshot();
      r.step(input);
      assert.deepEqual(r.snapshot(), snap);
      r.resume();
    }
  }
  assert.ok(arrived);
  assert.ok(minFox > 1.95, JSON.stringify({ seed, policy, minFox }));
  assert.equal(
    r.finishCount,
    1,
    JSON.stringify([seed, policy, r.z, r.x, r.drops, r.strikes]),
  );
  assert.equal(returned, r.drops > 0);
  const end = r.snapshot();
  r.step({ steer: 0, tuck: true, brake: false });
  assert.deepEqual(r.snapshot(), end);
  return {
    seed,
    policy,
    minFox,
    tick: r.tick,
    seconds: r.tick / 120,
    peak,
    drops: r.drops,
    rock,
    strikes: r.strikes,
    startled: r.startled,
    inputs,
    events,
    trace,
  };
}
const rows = [];
for (const seed of [
  ...seeds,
  ...Array.from({ length: 20 }, (_, i) => 31031 + 7919 * i),
]) {
  for (const p of [
    "idle",
    "tuck",
    "jump",
    "coast",
    "early",
    "late",
    "slow",
    "detour",
    "left",
    "edge",
    "boundary",
    "spam",
    "fox",
    "hit",
  ]) {
    const a = run(seed, p);
    if (p === "jump") assert.equal(digest(a), digest(run(seed, p)));
    rows.push(a);
  }
}
const summary = rows.map(({ trace, ...rest }) => ({
  ...rest,
  trajectory: digest(trace),
}));
writeFileSync(out + "/runs.json.gz", gzipSync(JSON.stringify(rows)));
writeFileSync(out + "/summary.json", JSON.stringify(summary, null, 2) + "\n");
for (const policy of new Set(rows.map((t) => t.policy))) {
  const a = rows.filter((t) => t.policy === policy);
  console.log(
    policy,
    Math.min(...a.map((t) => t.minFox)),
    a.length,
    a.filter((t) => t.drops).length,
    a.filter((t) => t.strikes).length,
    a.filter((t) => t.startled).length,
    a.reduce((n, t) => n + t.seconds, 0) / a.length,
  );
}
const sample = (p) => rows.find((t) => t.seed === 147 && t.policy === p);
assert.equal(sample("tuck").drops, 1);
assert.ok(sample("jump").rock[1] > 0.65 && !sample("jump").rock[2]);
assert.equal(sample("jump").strikes, 0);
assert.equal(sample("hit").strikes, 1);
assert.equal(sample("jump").startled, true);
assert.equal(sample("detour").startled, false);
assert.ok(sample("jump").seconds < sample("detour").seconds);
assert.equal(sample("detour").drops, 0);
assert.equal(sample("early").drops, 1);
assert.equal(sample("late").drops, 1);
for (const row of rows) {
  if (["jump", "fox", "detour", "left"].includes(row.policy))
    assert.equal(row.drops + row.strikes, 0);
  if (row.policy === "fox") assert.equal(row.startled, false);
  if (row.policy === "hit") assert.equal(row.strikes, 1);
  if (["early", "late", "slow", "tuck"].includes(row.policy))
    assert.equal(row.drops, 1);
}
