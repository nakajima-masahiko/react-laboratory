// Weather and time of day on every course (#153). A file of its own, apart
// from course-tests.mjs, so that the two run side by side: together they grow
// with every course, and the stage has a time limit.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { conditions, weatherOrder } = core;
test("clear weather is the very same course; conditions change only snow and medals (#153)", () => {
  for (const c of core.courses) {
    assert.equal(conditions(c, "clear"), c);
    for (const w of weatherOrder.slice(1)) {
      const k = conditions(c, w);
      assert.equal(conditions(c, w), k);
      const { weather, snow, medals, ...rest } = k;
      const base = { ...c };
      delete base.snow;
      delete base.medals;
      assert.equal(weather, w);
      assert.deepEqual(rest, base);
      assert.equal(medals.length, c.medals.length);
      for (let z = 0; z < c.length; z += 7)
        for (let x = -60; x <= 60; x += 6) {
          const was = c.snow(x, z), now = snow(x, z);
          if (w === "dusk") assert.equal(now, was);
          // New snow leaves no ice; frost never turns powder to ice.
          if (w === "snowfall") assert.notEqual(now, "ice");
          if (w === "night" && was === "powder") assert.equal(now, "powder");
        }
    }
  }
});
test("snowfall drifts and night ice always leave a way past on the groomed run (#153)", () => {
  for (const [w, kind] of [["snowfall", "powder"], ["night", "ice"]])
    for (const c of core.courses) {
      const k = conditions(c, w);
      let changed = 0;
      for (let z = 0; z < c.length; z += 5) {
        const row = [];
        let differs = false;
        // Across the groomed run, wherever its middle is.
        const mid = c.centre?.(z) ?? 0;
        for (let x = mid - 30; x <= mid + 30; x += 2) {
          if (c.snow(x, z) === "packed") row.push(k.snow(x, z));
          if (k.snow(x, z) === kind && c.snow(x, z) !== kind) differs = true;
        }
        if (differs) changed++;
        if (row.length) assert.ok(row.includes("packed"), `${c.id} ${w} z ${z}`);
      }
      assert.ok(changed > 20, `${c.id} ${w}: ${changed}`);
    }
});
for (const w of weatherOrder.slice(1))
  test(`${w}: every line finishes on every course; the fast line wins, straight loses (#153)`, () => {
    for (const c of core.courses)
      for (const seed of [147, 23, 339056]) {
        const k = conditions(c, w);
        const by = Object.fromEntries(
          Object.keys(lines).map((name) => [name, ride(k, seed, name)]),
        );
        const at = `${c.id} ${w} ${seed}`;
        for (const r of Object.values(by)) {
          // Beside a drop, whoever keeps steering over the edge is set back
          // before it every time: these two lines aim at it on purpose.
          // (AVALANCHE RUN has a single drop: past it one must come down.)
          if (c.narrows && c !== core.avalancheRun && ["boundary", "crash"].includes(r.line)) assert.ok(r.drops > 5, `${at} ${r.line}`);
          else assert.ok(r.finished, `${at} ${r.line}`);
        }
        for (const name of ["safe", "fast"])
          assert.equal(by[name].falls + by[name].strikes + by[name].missed, 0, `${at} ${name}`);
        assert.ok(by.fast.score < by.safe.score, at);
        for (const name of ["straight", "tuck", "boundary", "random"])
          assert.ok(by.safe.score < by[name].score, `${at} ${name}`);
        // The fast line earns gold, the safe line a medal.
        assert.ok(by.fast.score <= k.medals[0][1], `${at} gold ${by.fast.score}`);
        assert.ok(by.safe.score <= k.medals.at(-1)[1], `${at} bronze ${by.safe.score}`);
      }
  });
test("a condition is reproducible, and snow or frost shows in the time (#153)", () => {
  for (const c of core.courses) {
    const time = (w) => ride(conditions(c, w), 147, "fast").time;
    assert.deepEqual(
      ride(conditions(c, "night"), 147, "random"),
      ride(conditions(c, "night"), 147, "random"),
    );
    assert.equal(time("dusk"), time("clear"));
    assert.ok(time("snowfall") > time("clear") + 0.5, c.id);
    assert.notEqual(time("night"), time("clear"));
  }
});
