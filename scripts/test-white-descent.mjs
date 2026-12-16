import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
const out = mkdtempSync(resolve(".white-descent-tests-"));
writeFileSync(join(out, "package.json"), '{"type":"commonjs"}');
execFileSync(process.execPath, [
  resolve("node_modules/typescript/bin/tsc"),
  "src/experiments/white-descent/engine.ts",
  "--ignoreConfig",
  "--target",
  "ES2022",
  "--module",
  "commonjs",
  "--skipLibCheck",
  "--outDir",
  out,
]);
const { Descent, STEP, LENGTH, height, vertexHeight } = createRequire(
  import.meta.url,
)(join(out, "engine.js"));
after(() => rmSync(out, { recursive: true, force: true }));
const empty = { steer: 0, tuck: false, brake: false };
function run(r, seconds, input = empty) {
  for (let i = 0; i < seconds / STEP; i++) r.step(input);
}
function started(seed) {
  const r = new Descent(seed);
  r.start();
  return r;
}
test("gravity accelerates naturally; braking stops and holds without reversing", () => {
  const r = started();
  run(r, 8);
  assert.ok(r.speed > 10);
  const z = r.z;
  run(r, 5, { ...empty, brake: true });
  assert.equal(r.speed, 0);
  assert.ok(r.z > z);
  const stopped = r.z;
  run(r, 3, { ...empty, brake: true });
  assert.equal(r.z, stopped);
});
test("same seeded input is deterministic, different seed changes terrain", () => {
  const a = started(23),
    b = started(23),
    c = started(24);
  for (let i = 0; i < 8000; i++) {
    const input = { ...empty, steer: Math.sin(i / 1000), tuck: i % 700 < 400 };
    a.step(input);
    b.step(input);
    c.step(input);
  }
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.notEqual(a.y, c.y);
});
test("finite, bounded, nonpenetrating state across seed/input fuzz and mesh triangles", () => {
  for (const seed of [0, 1, 147, 4294967295]) {
    const r = started(seed);
    for (let i = 0; i < 20000; i++) {
      r.step({
        steer: Math.sin(i) * 2,
        tuck: i % 400 > 200,
        brake: i % 2000 > 1700,
      });
      for (const v of [r.x, r.y, r.z, r.speed, r.heading, r.time])
        assert.ok(Number.isFinite(v));
      assert.ok(Math.abs(r.x) <= 65 && r.speed >= 0 && r.speed <= 28);
      assert.equal(r.y, height(r.x, r.z, seed));
    }
    const a = vertexHeight(0, 0, seed),
      b = vertexHeight(10, 0, seed),
      c = vertexHeight(0, 10, seed),
      d = vertexHeight(10, 10, seed);
    assert.ok(
      Math.abs(height(2, 3, seed) - (a + 0.2 * (b - a) + 0.3 * (c - a))) < 1e-9,
    );
    assert.ok(
      Math.abs(height(8, 7, seed) - (d + 0.2 * (c - d) + 0.3 * (b - d))) < 1e-9,
    );
  }
});
test("left/right turns, tuck, and finish follow actual input; run is 60–120 seconds", () => {
  const a = started();
  run(a, 5, { ...empty, steer: -1 });
  assert.ok(a.x < -1 && a.heading < 0);
  run(a, 8, { ...empty, steer: 1 });
  assert.ok(a.heading > 0);
  const r = started();
  run(r, 120);
  assert.equal(r.phase, "finished");
  assert.equal(r.z, LENGTH);
  assert.ok(r.time >= 60 && r.time <= 120);
  const t = started();
  run(t, 120, { ...empty, tuck: true });
  assert.ok(t.time < r.time);
  const before = r.snapshot();
  run(r, 10);
  assert.deepEqual(r.snapshot(), before);
  r.reset();
  assert.equal(r.phase, "ready");
  assert.equal(r.z, 0);
  assert.equal(r.time, 0);
});
test("pause freezes; delta spikes and invalid values cannot run unbounded work", () => {
  const a = started(),
    b = started();
  a.advance(1000, empty);
  b.advance(0.1, empty);
  assert.deepEqual(a.snapshot(), b.snapshot());
  for (const d of [NaN, Infinity, -1]) a.advance(d, empty);
  assert.deepEqual(a.snapshot(), b.snapshot());
  a.pause();
  const s = a.snapshot();
  a.advance(3, empty);
  run(a, 3);
  assert.deepEqual(a.snapshot(), s);
  a.resume();
  a.advance(STEP, empty);
  assert.ok(a.time > s.time);
  const c = started(),
    d = started();
  for (let i = 0; i < 100; i++) c.advance(1 / 30, empty);
  for (let i = 0; i < 400; i++) d.advance(STEP, empty);
  assert.deepEqual(c.snapshot(), d.snapshot());
});
