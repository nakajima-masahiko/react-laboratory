// Read the archive independently of the engine. Literal boundaries from the 02.7 course.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
const rows = JSON.parse(gunzipSync(readFileSync(process.argv[2])));
assert.equal(rows.length, 364);
const summary = {};
for (const r of rows) {
  const { trace, events, policy } = r;
  const sampledMin = Math.min(
    ...trace.map(([, x, , z, , , fox]) => Math.hypot(x - fox, z - 270)),
  );
  assert.ok(r.minFox > 1.95 && r.minFox <= sampledMin);
  assert.equal(events.filter(([e]) => e === "finish").length, 1);
  assert.equal(events.at(-1)[4], 360);
  assert.equal(events.at(-1)[1], r.tick);
  const failures = events.filter(([e]) => e === "plunge");
  assert.equal(failures.length, r.drops);
  assert.equal(events.filter(([e]) => e === "impact").length, r.strikes);
  for (const [, tick] of failures) {
    const reset = events.find(([e, t]) => e === "fall" && t === tick + 54);
    assert.equal(reset[4], 66);
    assert.equal(Math.abs(reset[2]), 15);
    assert.ok(events.some(([e, t]) => e === "recover" && t >= tick + 222));
  }
  for (const [, x, , z, , , fox, grounded] of trace) {
    assert.ok(Number.isFinite(fox) && Math.abs(x) <= 65);
    if (Math.abs(x) < 10 && z >= 100 && z < 110) assert.equal(grounded, false);
  }
  const lip = events.find(([e]) => e === "lip");
  if (["jump", "fox"].includes(policy)) {
    assert.ok(Math.abs(lip[2]) < 10 && lip[5] > 0);
    assert.ok(
      events.some(
        ([e, , x, , z]) =>
          e === "land" && Math.abs(x) < 10 && z >= 110 && z < 180,
      ),
    );
    assert.ok(r.rock[1] > 0.65 && !r.rock[2]);
  }
  if (["left", "detour"].includes(policy)) assert.ok(Math.abs(lip[2]) >= 10);
  if (policy === "fox") {
    assert.equal(r.startled, false);
    assert.ok(
      trace.some(
        ([, x, , z, , h]) =>
          Math.abs(x) < 2 && Math.abs(z - 270) < 1 && h > 0.9,
      ),
    );
  }
  const a = (summary[policy] ??= {
    n: 0,
    drop: 0,
    strike: 0,
    fox: 0,
    total: 0,
  });
  a.n++;
  a.drop += r.drops;
  a.strike += r.strikes;
  a.fox += +r.startled;
  a.total += r.seconds;
}
for (const a of Object.values(summary)) {
  assert.equal(a.n, 26);
  a.mean = +(a.total / a.n).toFixed(3);
  delete a.total;
}
console.log(JSON.stringify(summary, null, 2));
