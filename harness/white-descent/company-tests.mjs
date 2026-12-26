// The friends in red scarves that run ahead of the skier on the secret
// courses (company.ts): company where a run would be quiet, and never a hazard.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines } from "./course-lines.mjs";

const { Descent, courses, mateAt, wayAt, clearOf, leadAt, catchAt } = core;
// The secret courses and those of the world tour.
const secret = courses.filter((c) => c.secret || c.world);
const end = (m) => m.way[m.way.length - 1].z;
const run = (c, name, each) => {
  const r = new Descent(147, {}, undefined, c),
    policy = lines[name](c, 147);
  r.start();
  while (r.phase === "skiing") {
    r.step(policy(r));
    each?.(r);
  }
  return r;
};

test("every secret course and every one of the world tour has company, of a kind that no other course has; the open courses have none", () => {
  const kinds = secret.map((c) => [...new Set(c.company.map((m) => m.kind))]);
  assert.equal(new Set(kinds.flat()).size, kinds.flat().length, JSON.stringify(kinds));
  for (const c of courses.filter((c) => !secret.includes(c))) assert.deepEqual([c.company, c.fishers], [undefined, undefined], c.id);
});

test("they keep to open snow: clear of trees, rocks, holes, bears, cliffs and what stands about", () => {
  for (const c of secret) {
    const r = new Descent(147, {}, undefined, c);
    const still = [
      ...c.obstacles(147).map((o) => ({ ...o, room: 1.7 })),
      ...(c.bears ?? []).map((o) => ({ ...o, room: 3 })),
      ...(c.pits ?? []).map((o) => ({ ...o, room: (o.r ?? 1.5) + 1 })),
      ...(c.snowmen ?? []).map((o) => ({ ...o, room: 2 })),
      ...(c.reindeer ?? []).map((o) => ({ ...o, room: 2.5 })),
      ...(c.sleepers ?? []).map((o) => ({ ...o, room: 4 })),
      ...(c.fishers ?? []).map((o) => ({ ...o, room: 3 })),
      ...(c.sights ?? []).filter((o) => o.x !== undefined).map((o) => ({ ...o, room: 2.5 })),
    ];
    c.company.forEach((m, i) => {
      for (let z = m.way[0].z; z <= end(m); z += 0.5) {
        const x = wayAt(m, z),
          where = `${c.id} ${m.kind} ${i} at ${x.toFixed(1)}, ${z}`;
        for (const o of still) assert.ok(Math.hypot(o.x - x, o.z - z) > o.room, `${where}: ${JSON.stringify(o)}`);
        // No step and no wall under it.
        for (const [a, b] of [[0, 0.5], [0.8, 0], [-0.8, 0]]) assert.ok(Math.abs(r.ground(x + a, z + b) - r.ground(x, z)) < 0.9, where);
        // It never runs sideways.
        assert.ok(Math.abs(wayAt(m, z + 0.5) - x) < 0.45, `${where} turns too hard`);
      }
    });
  }
});

test("one waits, sets off before the skier is there, runs without a jump, and comes to rest", () => {
  for (const c of secret)
    for (const m of c.company) {
      const from = m.way[0].z,
        to = end(m);
      assert.equal(mateAt(m, from - m.lead - 13), from);
      let last = from;
      for (let z = from - 60; z < to + 60; z += 0.25) {
        const at = mateAt(m, z);
        assert.ok(at >= last - 1e-9 && at - last < 0.26, `${c.id} ${m.kind} ${z}`);
        if (z < to - m.lead - 13 && z > from) assert.ok(at - z >= Math.min(m.lead, 12) - 1e-6, `${c.id} ${m.kind} ${z} ${at}`);
        last = at;
      }
      assert.ok(Math.abs(last - to) < 1e-6);
    }
});

test("one makes way for a skier beside it, whichever side they are on", () => {
  for (let x = -5; x <= 5; x += 0.25)
    for (let d = -6; d <= 6; d += 1) assert.ok(Math.abs(clearOf(x, 100, { x: 0, z: 100 + d }) - 0) >= 3.5);
  assert.equal(clearOf(9, 100, { x: 0, z: 100 }), 9);
  assert.equal(clearOf(1, 100, { x: 0, z: 60 }), 1);
});

test("they change nothing about a run", () => {
  for (const c of secret) {
    const bare = { ...c, company: undefined, fishers: undefined };
    for (const name of ["fast", "safe"]) {
      const [a, b] = [run(c, name), run(bare, name)];
      assert.deepEqual([a.tick, a.x, a.speed, a.bumps, a.falls], [b.tick, b.x, b.speed, b.bumps, b.falls], `${c.id} ${name}`);
    }
  }
});

test("the sleigh is beaten to the finish by a fast skier, and beats a slow one", () => {
  const c = secret.find((c) => c.id === "reindeer-pass"),
    [m] = c.company;
  const gap = (speed) => mateAt(m, c.length, leadAt(m, c.length, speed)) - c.length;
  assert.ok(gap(28) < -4 && gap(20) > 4);
  assert.ok(end(m) > c.length + 20);
});

// How far to each side a phone held upright shows, this far ahead.
const inView = (off, ahead) => ahead > 2 && ahead < 60 && Math.abs(off) < 0.25 * (ahead + 7);

test("on a phone too, there is company from the first second", () => {
  for (const c of secret)
    for (const name of ["fast", "safe"]) {
      let first = null,
        alone = 0,
        longest = 0;
      run(c, name, (r) => {
        const seen = c.company.some((m) => {
          const z = mateAt(m, r.z, leadAt(m, r.z, r.speed));
          return inView(clearOf(wayAt(m, z), z, r) - r.x, z - r.z);
        });
        if (seen && first === null) first = r.time;
        if (r.time < 5) longest = Math.max(longest, (alone = seen ? 0 : alone + r.time - (r.last ?? r.time)));
        r.last = r.time;
      });
      assert.ok(first !== null && first < 1, `${c.id} ${name} first seen at ${first}`);
      assert.ok(longest < 1.5, `${c.id} ${name} alone for ${longest} s at the start`);
    }
});

test("a fox pulls its trout out while the skier comes past, and holds it up", () => {
  const c = secret.find((c) => c.id === "mirror-lake");
  for (const f of c.fishers) {
    assert.deepEqual([catchAt(f, f.z - 60), catchAt(f, f.z)], [0, 1]);
    assert.ok(catchAt(f, f.z - 26) > 0.4 && catchAt(f, f.z - 26) < 0.6);
  }
});
