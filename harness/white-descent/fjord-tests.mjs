// FJORD RUN (fjord-run.ts), the third course of the world tour.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, fjordRun: course, fjordLane, RACK, QUAY, TROLL, cairns, fjordJump, whaleAt, wayAt } = core;

test("the game lists it with the world tour, and its scenery is on no other course", () => {
  assert.ok(courses.includes(course) && course.world && !course.secret);
  for (const o of courses) assert.equal(Boolean(o.fjord), o === course, o.id);
});

test("every line comes to the finish, the clean ones without a fall in about 53 seconds", () => {
  for (const seed of [147, 23, 9001])
    for (const name of Object.keys(lines)) {
      const o = ride(course, seed, name);
      assert.ok(o.finished, `${name} ${seed}`);
      if (["fast", "safe"].includes(name)) assert.equal(o.falls + o.strikes + o.missed, 0, JSON.stringify(o));
    }
  const { time } = ride(course, 147, "fast");
  assert.ok(time > 48 && time < 58, String(time));
});

test("the ropes keep one on the ridge, between the posts of the rack and above the sea", () => {
  for (const steer of [-1, 1]) {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    while (r.phase === "skiing" && r.tick < 240 * 90) {
      r.step({ steer, tuck: false, brake: false });
      const [left, right] = fjordLane(r.z);
      assert.ok(r.x >= left - 1e-9 && r.x <= right + 1e-9);
      if (r.z > RACK.from && r.z < RACK.to) assert.ok(Math.abs(r.x) <= RACK.half + 0.1, `${r.x} ${r.z}`);
      assert.ok(r.ground(r.x, r.z) > 2, String(r.z));
    }
    assert.equal(r.phase, "finished");
  }
  // The land ends in the sea on every side.
  const r = new Descent(147, {}, undefined, course);
  for (let z = 0; z < QUAY; z += 20) for (const s of [-1, 1]) assert.ok(r.ground(s * 399, z) < 0, String(z));
  assert.ok(r.ground(0, QUAY + 10) < 0);
});

test("the eagle and the elk go round every rock, and the whale leaps twice on the way", () => {
  const r = new Descent(147, {}, undefined, course),
    clear = { eagle: 2.5, moose: 1 };
  for (const m of course.company) for (let z = m.way[0].z; z <= m.way.at(-1).z; z += 0.5) for (const o of r.obstacles) assert.ok(Math.hypot(o.x - wayAt(m, z), o.z - z) > o.radius + clear[m.kind], `${m.kind} ${z}`);
  let leaps = 0;
  for (let z = 0; z < course.length + 20; z++) if (whaleAt(z) >= 0.5 && whaleAt(z - 1) < 0.5) leaps++;
  assert.equal(leaps, 2);
});

test("there is a way between the feet of the troll and round it, and past the stone men", () => {
  const all = new Descent(147, {}, undefined, course).obstacles,
    feet = all.filter((o) => Math.abs(o.z - TROLL.z) < 6);
  assert.equal(feet.length, 2);
  const [a, b] = feet.sort((p, q) => p.x - q.x),
    [left, right] = fjordLane(TROLL.z);
  assert.ok(b.x - b.radius - (a.x + a.radius) > 11 && a.x - a.radius - left > 8 && right - b.x - b.radius > 8);
  for (const c of cairns) {
    const o = all.find((o) => o.x === c.x && o.z === c.z),
      [l, r] = fjordLane(c.z);
    assert.ok(o && Math.max(c.x - o.radius - l, r - c.x - o.radius) >= 7, String(c.z));
    // On the knife the sea is close on both sides, and yet the ropes hold on snow.
    const run = new Descent(147, {}, undefined, course);
    for (const s of [l, r]) assert.ok(run.ground(0, c.z) - run.ground(s, c.z) < 3, String(c.z));
    for (const s of [-34, 34]) assert.ok(run.ground(0, c.z) - run.ground(s, c.z) > 20, String(c.z));
    assert.ok(c.z < fjordJump - 60);
  }
});
