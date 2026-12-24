// SECRET VALLEY: its own mesh, the drops and the way back up, the hare on
// the clock, the birch wood, the snowfield, and a safe way past everything
// hard that a novice always gets down.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, STEP, courses, secretValley: c, valleyPath, valleyCrevasse, valleyCentre } = core;
const { birchWoods, birchRide, birchCut, valleyDrop, valleyKicker, conditions, weatherOrder } = core;
const { medal, gridCells, playTape, Recorder, readTape } = core;
const seeds = [147, 1, 23, 100041, 339056];
const none = { steer: 0, tuck: false, brake: false };
const descent = (seed = 147, options = {}) => new Descent(seed, options, undefined, c);
const slopeAt = (r, x, z) => (Math.atan2(r.ground(x, z) - r.ground(x, z + 1), 1) * 180) / Math.PI;
// On the snow at (x, z), under way.
const put = (r, x, z, speed) => {
  r.start();
  Object.assign(r, { x, z, speed, y: r.ground(x, z) });
};

test("no ordinary course has a mesh of its own, drops or a hare; of the hidden ones only SECRET VALLEY a hare", () => {
  for (const o of courses.filter((o) => o !== c && !o.secret)) {
    assert.deepEqual([o.grid, o.narrows, o.hare, o.secret], [undefined, undefined, undefined, undefined]);
    const r = new Descent(147, {}, undefined, o);
    assert.equal(r.overDrop(0, 300), null);
    assert.equal(r.snapshot().valley, undefined);
  }
  for (const o of courses.filter((o) => o !== c)) assert.equal(o.hare, undefined);
  assert.ok(c.secret && c.length === 1300);
});

test("the skier stands on the very triangles that are drawn", () => {
  const { columns, rows, centres } = c.grid;
  for (const list of [columns, rows])
    assert.ok(list.every((v, i) => !i || v > list[i - 1]), "ascending, no double");
  assert.equal(centres.length, rows.length);
  for (const seed of [147, 23]) {
    const r = descent(seed);
    let seen = 0;
    for (const [a, b, d, e] of gridCells(c.grid)) {
      if (a[1] < 0 || a[1] >= c.length || Math.abs(a[0]) > 70) continue;
      seen++;
      for (const corners of [[a, d, b], [b, d, e]]) {
        const v = corners.map(([x, z]) => [x, c.terrain(x, z, seed), z]);
        for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.7, 0.2, 0.1], [0.1, 0.15, 0.75]]) {
          const [x, y, z] = [0, 1, 2].map((k) => v.reduce((s, p, i) => s + p[k] * w[i], 0));
          assert.ok(Math.abs(r.ground(x, z) - y) < 1e-6, `${seed} ${x},${z}`);
        }
        const [p, q] = [1, 2].map((i) => v[i].map((n, k) => n - v[0][k]));
        const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
        const len = Math.hypot(...n);
        const mid = [0, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3);
        const { normal } = r.surface(...mid);
        [normal.x, normal.y, normal.z].forEach((m, i) => assert.ok(Math.abs(m - n[i] / len) < 1e-6));
      }
    }
    assert.ok(seen > 2500);
  }
});

test("32-35 degrees at the start; the path is 11 m wide, level and winding, with a cliff on each side", () => {
  for (const seed of seeds) {
    const r = descent(seed);
    for (let z = 2; z < 84; z += 4) {
      const s = slopeAt(r, 0, z);
      assert.ok(s > 31.8 && s < 35.3, `${seed} ${z}: ${s}`);
    }
    for (let z = valleyPath.start + 15; z < valleyPath.end - 15; z += 3) {
      const m = valleyCentre(z), y = r.ground(m, z);
      for (const d of [-5.4, 0, 5.4]) {
        assert.ok(Math.abs(r.ground(m + d, z) - y) < 0.3, `${z} ${d}`);
        assert.equal(r.overDrop(m + d, z), null);
      }
      for (const d of [-7.1, 7.1]) {
        assert.ok(y - r.ground(m + d, z) > 25, `${z} ${d}`);
        assert.ok(r.overDrop(m + d, z));
        assert.ok(Math.abs(r.rim(m + d, z) - y) < 0.3);
      }
      // The way round: 20 m and more, no drop.
      for (let d = -36; d <= -16.1; d += 1) assert.equal(r.overDrop(m + d, z), null);
    }
  }
  const x = Array.from({ length: 160 }, (_, i) => valleyCentre(180 + i));
  assert.ok(Math.max(...x) > 5 && Math.min(...x) < -5);
});

test("the autopilot on the safe way: 55-70 s, every gate, no fall, on every seed; the fast way gains 3-8 s", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds) {
      for (const name of ["safe", "no-brake", "fast"]) {
        const r = ride(c, seed, name, { assistance }), at = `${assistance} ${seed} ${name}`;
        assert.ok(r.finished, at);
        assert.deepEqual([r.falls, r.strikes, r.drops, r.missed], [0, 0, 0, 0], at);
        assert.ok(r.time > 55 && r.time < 70, `${at} ${r.time}`);
        assert.equal(medal(r.score, c.medals), name === "fast" ? "gold" : "silver", `${at} ${r.score}`);
      }
      const gain = ride(c, seed, "safe", { assistance }).time - ride(c, seed, "fast", { assistance }).time;
      assert.ok(gain > 3 && gain < 8, `${assistance} ${seed} ${gain}`);
      // Hands off, or into the crevasse without a jump: late, never lost.
      for (const name of ["straight", "tuck", "no-jump"]) {
        const r = ride(c, seed, name, { assistance });
        assert.ok(r.finished && r.drops > 0 && r.drops <= 3, `${assistance} ${seed} ${name}`);
      }
    }
});

test("over the edge: down, then back before the path, the second time before the way round", () => {
  const [path] = c.narrows;
  for (const seed of seeds) {
    const r = descent(seed);
    put(r, 0, 170, 14);
    for (const back of [...path.back, path.back[1]]) {
      const drops = r.drops;
      while (r.drops === drops) r.step({ ...none, steer: 1 });
      const { x, y } = r;
      assert.ok(r.snapshot().valley.slipping);
      while (!r.fallRemaining) {
        r.step({ ...none, jump: true });
        assert.ok(r.y <= y + 1e-9 || r.fallRemaining, "never up again");
      }
      assert.ok(Math.abs(x) < 60);
      assert.deepEqual([r.x, r.z, r.grounded, r.speed], [back.x, back.z, true, 0]);
      assert.equal(r.y, r.ground(back.x, back.z));
      assert.ok(back.z < path.start);
      while (r.fallRemaining) r.step(none);
      // From here on toward the drop again.
      Object.assign(r, { x: 0, z: 170, speed: 14, y: r.ground(0, 170) });
    }
    assert.deepEqual([r.falls, r.drops], [3, 3]);
    // A new run starts with the first place again.
    put(r, 0, 170, 14);
    while (!r.fallRemaining) r.step({ ...none, steer: 1 });
    assert.equal(r.x, path.back[0].x);
  }
});

test("near an edge simple steering points the tips back in, expert steering does not", () => {
  const drift = (assistance) => {
    const r = descent(147, { assistance });
    put(r, valleyCentre(250) + 4.5, 250, 10);
    r.step(none);
    return r.heading;
  };
  assert.ok(drift("beginner") < -0.005);
  assert.equal(drift("expert"), 0);
});

test("the crevasse: a jump clears it, too early or none does not; snow bridges it on the left", () => {
  const over = (from, x = 0, speed = 14) => {
    const r = descent();
    put(r, x, 365, speed);
    while (r.phase === "skiing" && r.z < 400 && !r.drops)
      r.step({ ...none, jump: r.z >= from && r.z < from + 3 });
    return r;
  };
  for (const speed of [9, 14, 20]) for (const from of [383, 385]) assert.equal(over(from, 0, speed).drops, 0, `${speed} ${from}`);
  for (const from of [368, 999]) assert.equal(over(from).drops, 1, `${from}`);
  assert.equal(over(999, -20).drops, 0);
  const r = descent();
  assert.ok(r.rim(0, 389) - r.ground(0, 389) > 14);
  assert.ok(valleyCrevasse.end - valleyCrevasse.start === 6);
  // Set back, there is room to gain the speed for it.
  put(r, c.narrows[1].back[0].x, c.narrows[1].back[0].z, 0);
  while (r.z < 400 && !r.drops) r.step({ ...none, jump: r.z >= 383 });
  assert.equal(r.drops, 0);
});

test("the hare keeps to the clock, whoever is on the run; a brush costs speed once", () => {
  const a = descent(1), b = descent(23);
  a.start();
  b.start();
  let shown = 0;
  while (a.time < 13) {
    a.step({ ...none, tuck: true });
    b.step({ ...none, brake: a.tick % 3 === 0, steer: 0.4 });
    assert.deepEqual(a.hare, b.hare);
    assert.deepEqual(a.hare, c.hare(a.time));
    if (!a.hare) continue;
    shown++;
    assert.ok(a.time >= 6.5 && a.time <= 12);
    assert.ok(a.hare.z > 130 && a.hare.z < valleyPath.start);
  }
  assert.ok(shown * STEP > 3);
  // In sight for more than two seconds before it is in the way.
  let first = 0, middle = 0;
  for (let t = 0; t < 13 && !middle; t += STEP) {
    const h = c.hare(t);
    if (h && !first) first = t;
    if (h && h.x > -4) middle = t;
  }
  assert.ok(first && middle - first > 2, `${middle - first}`);
  assert.ok(!a.startled, "straight down in a tuck it passes ahead");
  const r = descent();
  put(r, 0, 100, 15);
  r.time = 9;
  Object.assign(r, { ...c.hare(9 + STEP), speed: 15 });
  r.y = r.ground(r.x, r.z);
  r.step(none);
  assert.ok(r.startled && r.speed < 10 && !r.falls);
  const { speed } = r;
  r.step(none);
  assert.ok(r.speed > speed * 0.95);
});

test("the ghost of a run with a fall waits and is set back; over the crevasse it flies level", () => {
  const r = descent(), tape = new Recorder(), policy = lines["no-jump"](c, 147);
  const seen = [];
  r.onStep = (i) => tape.sample(r, i);
  r.start();
  while (r.phase === "skiing") {
    r.step(policy(r));
    seen.push([r.tick, r.x, r.z]);
  }
  assert.ok(r.drops > 0);
  const t = readTape(JSON.parse(JSON.stringify(tape.tape(1, r.time))), c.length);
  const ground = (x, z) => r.ground(x, z);
  for (const [tick, x, z] of seen) {
    const f = playTape(t, tick, ground);
    // Between the two places it is at one of them, never in between.
    const near = (s) => s && Math.hypot(f.x - s[1], f.z - s[2]) < 1.5;
    assert.ok(near([0, x, z]) || near(seen[tick - 13]), `${tick}`);
    assert.ok(f.speed < 40);
  }
  const q = descent(), clean = new Recorder(), fast = lines.fast(c, 147), high = [];
  q.onStep = (i) => clean.sample(q, i);
  q.start();
  while (q.phase === "skiing") {
    q.step(fast(q));
    high.push(q.y);
  }
  const flight = clean.tape(1, q.time);
  high.forEach((y, i) => {
    const f = playTape(flight, i + 1, ground);
    assert.ok(Math.abs(f.y - y) < 0.35, `${i} ${f.z}: ${f.y - y}`);
  });
});

test("the wood: a broad ride and a short cut clear of trees; no tree traps a skier", () => {
  assert.equal(c.woods, "birch");
  const trees = c.obstacles().filter((o) => o.type === "tree");
  assert.ok(trees.length > 350);
  assert.ok(trees.every((t) => birchWoods.some((w) => t.z > w.start && t.z < w.end)));
  let ride = 0, cut = 0;
  for (const w of birchWoods)
    for (let z = w.start; z < w.end; z++) {
      ride += Math.hypot(1, birchRide(z + 1) - birchRide(z));
      cut += Math.hypot(1, birchCut(z + 1) - birchCut(z));
    }
  assert.ok(ride > cut + 10, `${ride} ${cut}`);
  for (const t of trees) {
    assert.ok(Math.abs(t.x - birchRide(t.z)) >= 11, `ride ${t.x},${t.z}`);
    assert.ok(Math.abs(t.x - birchCut(t.z)) >= 4, `cut ${t.x},${t.z}`);
    for (const o of trees) assert.ok(o === t || Math.hypot(o.x - t.x, o.z - t.z) > 3, `${t.id} ${o.id}`);
  }
  // Straight into the trees, wherever: knocked down, never stuck.
  for (const x of [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50]) {
    const r = descent();
    put(r, x, 470, 15);
    while (r.phase === "skiing" && r.time < 120) r.step(none);
    assert.equal(r.phase, "finished", `${x} stuck at ${r.x},${r.z}`);
  }
});

test("1.3 km at about 20 degrees; the snowfield is open and never flat; from a standstill the skier gets going", () => {
  const mean = (Math.atan(valleyDrop(c.length) / c.length) * 180) / Math.PI;
  assert.ok(Math.abs(mean - 20) < 1.5, `${mean}`);
  assert.ok(Math.abs(valleyDrop(c.length) - c.stats.drop) < 5);
  assert.ok(c.obstacles().every((o) => o.z < 945));
  const r = descent();
  for (let z = 1000; z < c.length - 10; z += 5)
    if (Math.abs(z - valleyKicker) > 15)
      for (const x of [-40, 0, 40]) assert.ok(slopeAt(r, x, z) > 8, `${x},${z}`);
  for (let z = 10; z < c.length - 10; z += 20)
    for (const x of [-30, 0, 30]) {
      if (c.narrows.some((n) => z > n.start - 10 && z < n.end + 10)) continue;
      const q = descent();
      put(q, x, z, 0);
      for (let i = 0; i < 360; i++) q.step(none);
      assert.ok(q.z - z > 4 || q.falls, `${x},${z}`);
    }
});

// Keys on or off, a third of a second late, ten looks a second, at a
// point that wanders up to `wobble` metres from where it should be.
function novice(seed, wobble, weather) {
  let a = seed * 7919 + 13;
  const random = () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const points = [...c.gates, ...c.routes.safe].sort((p, q) => p.z - q.z);
  const r = new Descent(seed, { assistance: "beginner" }, undefined, conditions(c, weather));
  const seen = [];
  let aim = 0, steer = 0;
  r.start();
  while (r.phase === "skiing" && r.time < 240) {
    if (r.tick % 60 === 0) aim = (random() * 2 - 1) * wobble;
    if (r.tick % 12 === 0) {
      const t = points.find((p) => p.z > r.z + 4) ?? { x: 0, z: c.length + 20 };
      const err = Math.atan2(t.x + aim - r.x, Math.max(14, t.z - r.z)) - r.heading;
      seen.push(Math.abs(err) < 0.07 ? 0 : Math.sign(err));
      if (seen.length > 3) steer = seen.shift();
    }
    r.step({ ...none, steer });
  }
  return r;
}
test("a novice with keys, late and unsteady, always gets down the safe way", () => {
  for (const weather of weatherOrder)
    for (const wobble of [3, 5])
      for (let seed = 1; seed <= 20; seed++) {
        const r = novice(seed, wobble, weather), at = `${weather} ${wobble} ${seed}`;
        assert.equal(r.phase, "finished", at);
        // In the wind and the falling snow one of them once goes over the edge.
        assert.ok(r.drops <= 1, at);
        assert.ok(r.falls <= 4 && r.missed.length <= 2 && r.time < 100, `${at} ${r.falls} ${r.missed} ${r.time}`);
      }
});

test("a run saved when the course was 450 m long can still be watched, marked as of old", () => {
  const { MoveRecorder, Replay, readSaved, older, emptyInput, ENGINE_VERSION } = core;
  const saved = (length) => {
    const r = new Descent(147, {}, undefined, { ...c, length }), tape = new Recorder(), moves = new MoveRecorder();
    const policy = lines.fast(c, 147);
    r.onStep = (i) => {
      tape.sample(r, i);
      moves.sample(r, null);
    };
    r.start();
    while (r.phase === "skiing") r.step(policy(r));
    const run = { score: r.time, time: r.time, missed: 0, topSpeed: 80, falls: 0, splits: [] };
    return {
      v: 1, at: 1, engine: ENGINE_VERSION, course: c.id, weather: "clear", seed: 147,
      mode: "race", run, tricks: 0, tape: tape.tape(r.time, r.time), moves: moves.moves,
    };
  };
  const [old, now] = [450, c.length].map((l) => readSaved(structuredClone(saved(l))));
  assert.ok(old && now);
  assert.deepEqual([older(old), older(now)], [true, false]);
  assert.equal(readSaved(saved(700)), null);
  const race = descent(), replay = new Replay(old, race, emptyInput());
  replay.seek(replay.end);
  assert.ok(Math.abs(race.z - 450) < 1 && race.phase === "finished");
});
