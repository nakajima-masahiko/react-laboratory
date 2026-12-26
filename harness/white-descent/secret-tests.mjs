// SECRET VALLEY: its own mesh, the drops and the way back up, the
// lanes and their rungs with hares on them, the birch wood with its ramps,
// owls and bells, the avenue with its logs, and a safe way past everything
// hard that a novice always gets down.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, STEP, courses, secretValley: c, valleyPath, valleyCrevasse, valleyCentre } = core;
const { birchWoods, birchWay, birchBells, birchOwls, onWay, avenueLogs, logRows, ramps, wideEdge, lanes, rungs, laneSnow, valleyDrop, valleyKicker, conditions, weatherOrder } = core;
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

test("no ordinary course has a mesh of its own, drops or a hare on the clock", () => {
  for (const o of courses.filter((o) => o !== c && !o.secret && !o.world)) {
    assert.deepEqual([o.grid, o.narrows, o.hare, o.secret], [undefined, undefined, undefined, undefined]);
    const r = new Descent(147, {}, undefined, o);
    assert.equal(r.overDrop(0, 300), null);
    assert.equal(r.snapshot().valley, undefined);
  }
  for (const o of courses) assert.equal(o.hare, undefined);
  assert.ok(c.secret && c.length === 1650);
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

test("32-35 degrees at the start; four lanes 11 m wide, level and winding, with cliffs between", () => {
  assert.equal(lanes.length, 4);
  for (const seed of seeds) {
    const r = descent(seed);
    for (let z = 2; z < 84; z += 4) {
      const s = slopeAt(r, 0, z);
      assert.ok(s > 31.8 && s < 35.3, `${seed} ${z}: ${s}`);
    }
    for (let z = valleyPath.start + 15; z < valleyPath.end - 15; z += 3) {
      const m = valleyCentre(z), y = r.ground(m + lanes[0], z);
      lanes.forEach((lane, i) => {
        for (const d of [-5.4, 0, 5.4]) {
          assert.ok(Math.abs(r.ground(m + lane + d, z) - y) < 0.35, `${z} ${lane} ${d}`);
          assert.equal(r.overDrop(m + lane + d, z), null);
        }
        // To the next lane: a drop, but where a rung leads across.
        const x = m + lane + 7.1,
          rung = rungs.find((g) => g.from === i && z > g.a - 3 && z < g.b + 3);
        if (rung) return void (z > rung.a + 1 && z < rung.b - 1 && assert.ok(!r.overDrop(m + lane + 8.5, z), `${z} ${lane}`));
        assert.ok(y - r.ground(m + lane + 8.5, z) > 25, `${z} ${lane}`);
        assert.ok(r.overDrop(x, z));
        assert.ok(Math.abs(r.rim(x, z) - y) < 0.35);
      });
      // The way round: 24 m and more, no drop.
      for (let d = -46; d <= wideEdge - 0.1; d += 1) assert.equal(r.overDrop(m + d, z), null);
    }
  }
  const x = Array.from({ length: valleyPath.end - valleyPath.start }, (_, i) => valleyCentre(valleyPath.start + i));
  assert.ok(Math.max(...x) > 5 && Math.min(...x) < -5);
});

test("from every lane one can cross again and again; each lane changes its snow, and the snow the speed", () => {
  // Ways down: over a rung or past it, from every lane to every lane.
  const reach = (from) => {
    let at = new Set([from]);
    for (const g of [...rungs].sort((p, q) => p.a - q.a)) {
      const next = new Set(at);
      if (at.has(g.from)) next.add(g.from + 1);
      if (at.has(g.from + 1)) next.add(g.from);
      at = next;
    }
    return at;
  };
  lanes.forEach((_, i) => assert.equal(reach(i).size, 4, `${i}`));
  assert.ok(rungs.length >= 9 && rungs.every((g) => g.b - g.a >= 40));
  const speeds = {};
  lanes.forEach((lane, i) => {
    const kinds = new Set();
    for (let z = valleyPath.start + 5; z < valleyPath.end; z += 5) kinds.add(laneSnow(lane, z));
    assert.ok(kinds.size >= 2, `lane ${i}`);
  });
  // At least two kinds side by side all the way, and ice in some lane of most.
  let iced = 0, all = 0;
  for (let z = valleyPath.start + 20; z < valleyPath.end; z += 5) {
    const kinds = lanes.map((lane) => laneSnow(lane, z));
    assert.ok(new Set(kinds).size >= 2, `${z} ${kinds}`);
    all++;
    if (kinds.includes("ice")) iced++;
  }
  assert.ok(iced / all > 0.8, `${iced / all}`);
  for (const kind of ["ice", "packed", "powder"]) {
    let best = null;
    lanes.forEach((lane) => {
      for (let z = valleyPath.start + 10; z < valleyPath.end - 60; z += 5) {
        let to = z;
        while (to < valleyPath.end - 10 && laneSnow(lane, to) === kind) to += 5;
        if (!best || to - z > best.long) best = { lane, z, long: to - z };
      }
    });
    const r = descent();
    put(r, valleyCentre(best.z) + best.lane, best.z, 22);
    while (r.z < best.z + Math.min(best.long, 100) - 3) {
      const t = valleyCentre(r.z + 14) + best.lane;
      r.step({ ...none, tuck: true, steer: Math.max(-1, Math.min(1, (Math.atan2(t - r.x, 14) - r.heading) * 3)) });
    }
    speeds[kind] = r.speed;
  }
  assert.ok(speeds.ice > speeds.packed + 0.4 && speeds.packed > speeds.powder + 1.5, JSON.stringify(speeds));
});

test("the autopilot on the safe way: 74-83 s, every gate, no fall, on every seed; the fast way gains 2.5-8 s", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds) {
      for (const name of ["safe", "no-brake", "fast"]) {
        const r = ride(c, seed, name, { assistance }), at = `${assistance} ${seed} ${name}`;
        assert.ok(r.finished, at);
        assert.deepEqual([r.falls, r.strikes, r.drops, r.missed], [0, 0, 0, 0], at);
        assert.ok(r.time > 74 && r.time < 83, `${at} ${r.time}`);
        assert.equal(medal(r.score, c.medals), name === "fast" ? "gold" : "silver", `${at} ${r.score}`);
      }
      const gain = ride(c, seed, "safe", { assistance }).time - ride(c, seed, "fast", { assistance }).time;
      assert.ok(gain > 2.5 && gain < 8, `${assistance} ${seed} ${gain}`);
      // Hands off, or into the crevasse without a jump: late, never lost.
      for (const name of ["straight", "tuck", "no-jump"]) {
        const r = ride(c, seed, name, { assistance });
        assert.ok(r.finished && r.drops > 0 && r.drops <= 3, `${assistance} ${seed} ${name}`);
      }
    }
});

test("over the edge: down, then back up the same lane, the third time on the way round", () => {
  const [path] = c.narrows;
  for (const seed of seeds)
    for (const [i, lane] of lanes.entries())
      for (const z of [185, 270, 400, 530, 600]) {
        const r = descent(seed), at = `${seed} ${lane} ${z}`;
        let from = z;
        put(r, valleyCentre(z) + lane + 8.5, z, 14);
        // Where a rung crosses, fall beside it.
        while (!r.overDrop(valleyCentre(from) + lane + 8.5, from)) from += 5;
        for (const time of [0, 1, 2]) {
          Object.assign(r, { x: valleyCentre(from) + lane + 6.4, z: from, speed: 14 });
          r.y = r.rim(r.x, r.z);
          const drops = r.drops;
          while (r.drops === drops) r.step({ ...none, steer: 1 });
          assert.ok(r.snapshot().valley.slipping);
          const { y } = r;
          while (!r.fallRemaining) {
            r.step({ ...none, jump: true });
            assert.ok(r.y <= y + 1e-9 || r.fallRemaining, "never up again");
          }
          assert.deepEqual([r.grounded, r.speed, r.overDrop(r.x, r.z)], [true, 0, null], at);
          assert.equal(r.y, r.ground(r.x, r.z));
          const u = r.x - valleyCentre(r.z);
          if (time === 2) assert.ok(u < wideEdge - 4, `${at} ${u}`);
          else {
            // On the lane it fell from, a little higher up.
            assert.ok(lanes.some((l, k) => Math.abs(u - l) < 1 && (k === i || k === i + 1)), `${at} ${u}`);
            assert.ok(from - r.z > 8 && from - r.z < 45, `${at} ${r.z}`);
          }
          while (r.fallRemaining) r.step(none);
        }
        assert.deepEqual([r.falls, r.drops], [3, 3]);
      }
  assert.ok(path.rescue);
});

test("near an edge simple steering points the tips back in, expert steering does not", () => {
  const drift = (assistance) => {
    const r = descent(147, { assistance });
    put(r, valleyCentre(180) + lanes[1] + 4.5, 180, 10);
    r.step(none);
    return r.heading;
  };
  assert.ok(drift("beginner") < -0.005);
  assert.equal(drift("expert"), 0);
});

test("the crevasse: a jump clears it, too early or none does not; snow bridges it on the left", () => {
  const over = (from, x = 0, speed = 14) => {
    const r = descent();
    put(r, x, 631, speed);
    while (r.phase === "skiing" && r.z < 666 && !r.drops)
      r.step({ ...none, jump: r.z >= from && r.z < from + 3 });
    return r;
  };
  for (const speed of [9, 14, 20]) for (const from of [649, 651]) assert.equal(over(from, 0, speed).drops, 0, `${speed} ${from}`);
  for (const from of [634, 999]) assert.equal(over(from).drops, 1, `${from}`);
  assert.equal(over(999, -20).drops, 0);
  const r = descent();
  assert.ok(r.rim(0, 655) - r.ground(0, 655) > 14);
  assert.ok(valleyCrevasse.end - valleyCrevasse.start === 6);
  // Set back, there is room to gain the speed for it.
  put(r, c.narrows[1].back[0].x, c.narrows[1].back[0].z, 0);
  while (r.z < 666 && !r.drops) r.step({ ...none, jump: r.z >= 649 });
  assert.equal(r.drops, 0);
});

test("on the course of old the hare keeps to the clock, whoever is on the run; a brush costs speed once", () => {
  const old = core.valley1300, of_old = (seed) => new Descent(seed, {}, undefined, old);
  const a = of_old(1), b = of_old(23);
  a.start();
  b.start();
  let shown = 0;
  while (a.time < 13) {
    a.step({ ...none, tuck: true });
    b.step({ ...none, brake: a.tick % 3 === 0, steer: 0.4 });
    assert.deepEqual(a.hare, b.hare);
    assert.deepEqual(a.hare, old.hare(a.time));
    if (!a.hare) continue;
    shown++;
    assert.ok(a.time >= 6.5 && a.time <= 12);
    assert.ok(a.hare.z > 130 && a.hare.z < 180);
  }
  assert.ok(shown * STEP > 3);
  // In sight for more than two seconds before it is in the way.
  let first = 0, middle = 0;
  for (let t = 0; t < 13 && !middle; t += STEP) {
    const h = old.hare(t);
    if (h && !first) first = t;
    if (h && h.x > -4) middle = t;
  }
  assert.ok(first && middle - first > 2, `${middle - first}`);
  assert.ok(!a.startled, "straight down in a tuck it passes ahead");
  const r = of_old(147);
  put(r, 0, 100, 15);
  r.time = 9;
  Object.assign(r, { ...old.hare(9 + STEP), speed: 15 });
  r.y = r.ground(r.x, r.z);
  r.step(none);
  assert.ok(r.startled && r.speed < 10 && !r.falls);
  const { speed } = r;
  r.step(none);
  assert.ok(r.speed > speed * 0.95);
});

test("the hares: on every lane, from side to side all the while; the middle is free as one gets there; a brush costs speed once", () => {
  const { hareAt } = core, hares = c.comers.filter((o) => o.kind === "hare");
  assert.ok(hares.length >= 8);
  const seen = new Set();
  for (const h of hares) {
    const at = `${h.meet.x},${h.meet.z}`, z = h.meet.z, u = (x) => x - valleyCentre(z);
    const lane = lanes.findIndex((l) => Math.abs(l - u(h.meet.x)) < valleyPath.half);
    seen.add(lane);
    // It is on its way before it is drawn (130 m), stays on its lane, and
    // never sits for long: some 8 m each time, at no more than 14 m/s.
    assert.ok(lane >= 0 && z - h.at > 130, at);
    let last = hareAt(h, h.at), still = 0, turns = 0;
    for (let p = h.at; p < z + 60; p += 0.2) {
      const here = hareAt(h, p), step = Math.hypot(here.x - last.x, here.z - last.z);
      assert.ok(Math.abs(u(here.x) - lanes[lane]) < valleyPath.half - 1 && Math.abs(here.z - z) < 1, at);
      assert.ok(step < 0.2 * (14 / 22), `${at} ${step}`);
      if (here.back !== last.back) turns++;
      still = step < 1e-9 ? still + 0.2 : 0;
      assert.ok(still < 8, `${at} sits`);
      last = here;
    }
    assert.ok(turns >= 5 && Math.abs(h.to.x - h.from.x) > 8, at);
    const met = hareAt(h, z);
    assert.ok(Math.hypot(met.x - h.meet.x, met.z - z) < 1, `${at} ${met.x}`);
    // Down the middle untouched; into it slower, but on one's feet.
    for (const [x, hit] of [[lanes[lane], false], [u(h.meet.x), true]]) {
      const r = descent();
      put(r, valleyCentre(z - 70) + x, z - 70, 20);
      while (r.z < z + 6) {
        r.step(none);
        Object.assign(r, { x: valleyCentre(r.z) + x, heading: 0 });
      }
      assert.deepEqual([r.touched.has(h), r.falls, r.drops], [hit, 0, 0], `${at} ${x}`);
    }
  }
  assert.equal(seen.size, 4);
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

const trees = c.obstacles().filter((o) => o.type === "tree");
test("the wood: ramps with logs behind them and a way round, two ways for the owls, one for the bells", () => {
  assert.equal(c.woods, "birch");
  const wooded = trees.filter((t) => t.z < birchWoods[2].end),
    logs = wooded.filter((t) => t.height < 1);
  assert.ok(wooded.length > 450);
  assert.ok(wooded.every((t) => birchWoods.some((w) => t.z > w.start && t.z < w.end)));
  // No tree on any way, no log on any but the one with the ramps.
  for (const t of wooded) {
    const own = birchBells.some((b) => b.trunk === t.x);
    if (t.height > 1) assert.ok(!onWay(t.x, t.z, own ? 0 : 0.4), `${t.x},${t.z}`);
    else assert.ok(Math.abs(t.x - birchWay("round", t.z)) > 6, `round ${t.x},${t.z}`);
    if (t.height > 1) for (const o of wooded) assert.ok(o === t || Math.hypot(o.x - t.x, o.z - t.z) > 2.4, `${t.id} ${o.id}`);
  }
  assert.equal(logs.length, logRows.length * 5);
  assert.deepEqual(logRows, ramps.map((r) => r.z + 9));
  // Off a ramp at speed over the logs behind it, slowly only with a jump.
  for (const ramp of ramps)
    for (const assistance of ["beginner", "expert"]) for (const [speed, jump, struck] of [[21, false, 0], [23, true, 0], [21, true, 0], [13, true, 0], [13, false, 1]]) {
      const r = descent();
      r.options.assistance = assistance;
      put(r, ramp.x, ramp.z - 12, speed);
      while (r.z < ramp.z + 45 && !r.strikes) {
        r.step({ ...none, brake: r.speed > speed, jump: jump && r.z > ramp.z - 2 && r.z < ramp.z });
        if (!r.strikes) Object.assign(r, { x: ramp.x, heading: 0 });
      }
      assert.deepEqual([r.strikes, r.falls], [struck, struck], `${assistance} ${ramp.z} ${speed} ${jump}`);
    }
  // The way round is slower: new snow all along it.
  for (let z = birchWoods[0].start + 30; z < birchWoods[0].end - 40; z += 5) assert.equal(c.snow(birchWay("round", z), z), "powder");
  // Straight into the trees, wherever: knocked down, never stuck.
  for (const x of [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50]) {
    const r = descent();
    put(r, x, 680, 15);
    while (r.phase === "skiing" && r.time < 140) r.step(none);
    assert.equal(r.phase, "finished", `${x} stuck at ${r.x},${r.z}`);
  }
});

test("the owls: from tree to tree across the ways, in sight for 2.5 s, room to pass each; a brush costs speed once", () => {
  const { owlAt } = core, r = descent(), [, w] = birchWoods;
  assert.ok(birchOwls.length >= 8 && birchOwls.every((o) => c.comers.includes(o)));
  for (const o of birchOwls) {
    const at = `${o.z}`;
    assert.ok(o.z > w.start + 20 && o.z < w.end, at);
    // On a tree at both ends, off the ways, on either side of where it meets one.
    for (const p of [o.from, o.to]) {
      assert.ok(trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 2.5), `${at} no tree`);
      assert.ok(!onWay(p.x, p.z, 1), at);
    }
    assert.ok((o.from.x - o.x) * (o.to.x - o.x) < 0, at);
    assert.ok((o.z - o.at) / c.cap.tuck > 2.5, at);
    // Smoothly, never into the snow.
    let last = owlAt(o, o.at - 5);
    for (let p = o.at - 5; p < o.z + 45; p += 0.2) {
      const here = owlAt(o, p);
      assert.ok(Math.hypot(here.x - last.x, here.z - last.z, here.up - last.up) < 0.5 && here.up > 0.5, `${at} ${p}`);
      last = here;
    }
    assert.ok(Math.hypot(last.x - o.to.x, last.z - o.to.z) < 0.01);
    // On its way, and on the free side of it.
    const way = ["left", "right"].find((n) => Math.abs(birchWay(n, o.z) - o.x) < 1.7);
    assert.ok(way, at);
    const free = Math.sign(birchWay(way, o.z) - o.x);
    for (const [x, hit] of [[o.x, true], [birchWay(way, o.z) + free * 2, false]]) {
      const q = descent();
      put(q, x, o.z - 66, 20);
      // (Only the bird: the skier is held at x past the trees.)
      while (q.z < o.z + 6) {
        q.step(none);
        Object.assign(q, { x, heading: 0 });
        if (q.strikes) break;
      }
      if (q.strikes) {
        const come = o.z;
        assert.equal(core.strikes(o, come, x, o.z, 0), hit, at);
        continue;
      }
      assert.deepEqual([q.touched.has(o), q.falls], [hit, 0], `${at} ${x}`);
    }
  }
  // None over the bells.
  assert.ok(birchOwls.every((o) => o.z < birchWoods[2].start - 10));
  const hit = birchOwls[0];
  put(r, hit.x, hit.z - 2, 20);
  r.approach(hit.z - 1, 0);
  while (!r.flaps && r.z < hit.z + 3) r.step(none);
  assert.equal(r.flaps, 1);
  assert.ok(r.speed > 12 && r.speed < 14 && !r.falls);
  assert.ok(r.snapshot().traps.owl);
});

test("the avenue: birch logs by turns on the right and left, to go round or to leap over", () => {
  const logs = trees.filter((t) => t.z > valleyKicker && t.height < 1);
  assert.ok(avenueLogs.length >= 3);
  assert.equal(logs.length, avenueLogs.length * 4);
  avenueLogs.forEach((a, i) => {
    if (i) assert.ok(Math.sign(a.x) === -Math.sign(avenueLogs[i - 1].x) && a.z - avenueLogs[i - 1].z > 40);
    for (const [x, jump, struck] of [[-Math.sign(a.x) * 2, false, 0], [a.x + 1.6, false, 1], [a.x + 1.6, true, 0]]) {
      const r = descent();
      put(r, x, a.z - 25, 20);
      while (r.z < a.z + 5 && !r.strikes) {
        r.step({ ...none, jump: jump && r.z > a.z - 12 && r.z < a.z - 5 });
        if (!r.strikes) Object.assign(r, { x, heading: 0 });
      }
      assert.equal(r.strikes, struck, `${a.z} ${x} ${jump}`);
    }
  });
});

test("1.65 km at about 21 degrees, and hardly a flat place; from a standstill the skier gets going", () => {
  const mean = (Math.atan(valleyDrop(c.length) / c.length) * 180) / Math.PI;
  assert.ok(Math.abs(mean - 20.9) < 1, `${mean}`);
  assert.ok(Math.abs(valleyDrop(c.length) - c.stats.drop) < 5);
  assert.ok(c.obstacles().every((o) => o.z < birchWoods.at(-1).end || (o.z > valleyKicker + 20 && (Math.abs(o.x) === 26 || o.height < 1))));
  // Nowhere less than 13 degrees over 20 m.
  for (let z = 0; z < c.length - 20; z += 5)
    assert.ok((Math.atan((valleyDrop(z + 20) - valleyDrop(z)) / 20) * 180) / Math.PI > 13, `${z}`);
  const r = descent();
  for (let z = 1380; z < c.length - 10; z += 5)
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
        assert.ok(r.falls <= 4 && r.missed.length <= 2 && r.time < 135, `${at} ${r.falls} ${r.missed} ${r.time}`);
      }
});

test("a run saved when the course was 450 m or 1.3 km long can still be watched, marked as of old", () => {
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

test("the bells: along the last way, left and right in turn; turns ring them all, at any speed", () => {
  const { tune, rungBetween } = core;
  assert.equal(c.bells, birchBells);
  assert.equal(c.bells.length, 9);
  assert.deepEqual(c.bells.map((b) => b.note), tune);
  for (const o of courses) if (o !== c) assert.equal("bells" in new Descent(147, {}, undefined, o).snapshot(), false);
  const sides = c.bells.map((b) => Math.sign(b.x - birchWay("bells", b.z)));
  c.bells.forEach((b, i) => {
    if (i) {
      assert.equal(sides[i], -sides[i - 1]);
      assert.equal(b.z - c.bells[i - 1].z, 24);
    }
    // On its trunk, which stands beside the way.
    assert.ok(c.obstacles().some((o) => o.x === b.trunk && o.z === b.z));
    // No monkey throws this far.
    assert.ok(c.monkeys.every((m) => core.aim(m, b.x).z - core.THROW > b.z));
  });
  const play = (wide, slow, assistance) => {
    const r = descent(147, { assistance }), safe = lines.safe(c, 147);
    const [, , wood] = birchWoods;
    const path = (z) => {
      const middle = birchWay("bells", z), t = (z - c.bells[0].z) / 24;
      return t < -0.7 || t > 8.7 ? middle : middle + sides[0] * wide * Math.cos(Math.PI * t);
    };
    r.start();
    while (r.phase === "skiing" && r.time < 240) {
      let input = safe(r);
      if (r.z > wood.start && r.z < wood.end) {
        const lean = (path(r.z + 6) - path(r.z + 4)) / 2;
        const want = Math.atan(lean + (path(r.z + 4) - r.x - 4 * Math.tan(r.heading)) * 0.07);
        input = { steer: Math.max(-1, Math.min(1, (want - r.heading) * 3)), tuck: false, brake: r.speed > slow };
      }
      r.step(input);
    }
    return r;
  };
  for (const assistance of ["beginner", "expert"])
    for (const slow of [11, 14]) {
      const r = play(2.5, slow, assistance);
      assert.deepEqual([r.snapshot().bells.rung, r.chain, r.falls], [9, 9, 0], `${assistance} ${slow}`);
    }
  // At full speed as well; without the turns some are missed.
  const swift = play(2.5, 99).snapshot().bells.rung, idle = play(0, 14).snapshot().bells.rung;
  assert.ok(swift === 9 && idle < 8, `${swift} ${idle}`);
  // Each once, whether the skier comes by again or not.
  const b = c.bells[3];
  assert.deepEqual(rungBetween(c.bells, { x: b.x, z: b.z - 1 }, { x: b.x, z: b.z }), [b]);
  assert.deepEqual(rungBetween(c.bells, { x: b.x, z: b.z }, { x: b.x, z: b.z + 1 }), []);
  assert.deepEqual(rungBetween(c.bells, { x: b.x - 14, z: b.z - 1 }, { x: b.x - 14, z: b.z }), []);
  // They cost nothing: the same run without them is the same to the tick.
  const with_ = ride(c, 147, "safe"), without = ride({ ...c, bells: undefined, signs: undefined }, 147, "safe");
  assert.deepEqual([with_.time, with_.falls], [without.time, without.falls]);
});

test("the replay rings the same bells at the same moments", () => {
  const { MoveRecorder, Replay, readSaved, emptyInput, ENGINE_VERSION } = core;
  const r = descent(), tape = new Recorder(), moves = new MoveRecorder(), policy = lines.safe(c, 147);
  r.onStep = (i) => {
    tape.sample(r, i);
    moves.sample(r, null);
  };
  r.start();
  while (r.phase === "skiing") r.step(policy(r));
  const heard = c.bells.map((b) => (r.sinceRung(b) === null ? null : r.time - r.sinceRung(b)));
  assert.ok(heard.filter((t) => t !== null).length > 4);
  const run = { score: r.time, time: r.time, missed: 0, topSpeed: 80, falls: 0, splits: [] };
  const saved = readSaved(structuredClone({
    v: 1, at: 1, engine: ENGINE_VERSION, course: c.id, weather: "clear", seed: 147, mode: "race", run, tricks: 0,
    tape: tape.tape(r.time, r.time), moves: moves.moves, monkeys: true,
  }));
  const race = descent(), replay = new Replay(saved, race, emptyInput());
  replay.seek(replay.end);
  c.bells.forEach((b, i) => {
    const since = race.sinceRung(b);
    assert.equal(since === null, heard[i] === null, `${i}`);
    if (since !== null) assert.ok(Math.abs(race.time - since - heard[i]) < 0.1, `${i}`);
  });
  replay.seek(heard.find((t) => t !== null) - 0.5);
  assert.ok(c.bells.every((b) => race.sinceRung(b) === null));
});

test("a run on the 1.3 km course is still watched on that course", () => {
  const { valley1300, skiedOn, readSaved, older, MoveRecorder, Replay, emptyInput, ENGINE_VERSION } = core;
  assert.deepEqual([valley1300.length, c.before, c.edition], [1300, valley1300, "1650"]);
  const r = new Descent(147, {}, undefined, valley1300), tape = new Recorder(), moves = new MoveRecorder();
  // Down the middle of its single path, over its crevasse.
  const points = [
    ...valley1300.gates,
    ...Array.from({ length: 20 }, (_, i) => ({ x: valley1300.centre(160 + i * 10), z: 160 + i * 10 })),
  ].sort((a, b) => a.z - b.z);
  r.onStep = (i) => {
    tape.sample(r, i);
    moves.sample(r, null);
  };
  r.start();
  while (r.phase === "skiing" && r.time < 400) {
    const t = points.find((p) => p.z > r.z) ?? { x: 0, z: 1320 };
    r.step({ ...none, jump: r.z > 383 && r.z < 386, steer: Math.max(-1, Math.min(1, (Math.atan2(t.x - r.x, Math.max(14, t.z - r.z)) - r.heading) * 3)) });
  }
  assert.equal(r.phase, "finished");
  const run = { score: r.time, time: r.time, missed: 0, topSpeed: 80, falls: r.falls, splits: [] };
  const saved = readSaved(structuredClone({
    v: 1, at: 1, engine: ENGINE_VERSION, course: c.id, weather: "clear", seed: 147, mode: "race", run, tricks: 0,
    tape: tape.tape(r.time, r.time), moves: moves.moves,
  }));
  assert.ok(saved && older(saved));
  assert.equal(skiedOn(saved), valley1300);
  const race = new Descent(147, {}, undefined, skiedOn(saved)), replay = new Replay(saved, race, emptyInput());
  replay.seek(replay.end);
  assert.ok(race.phase === "finished" && Math.abs(race.z - 1300) < 1);
  replay.seek(replay.end / 2);
  assert.ok(Math.abs(race.y - race.ground(race.x, race.z)) < 3);
});

test("the sound of the bells: in D major, soft to begin with, over within three seconds, in harmony along a row", () => {
  const { tone, under, chimeOf, tune } = core, scale = [2, 4, 6, 7, 9, 11, 1];
  for (const note of new Set(tune)) {
    assert.ok(scale.includes(note % 12), `${note}`);
    assert.ok(scale.includes(under(note) % 12) && note - under(note) >= 8 && note - under(note) <= 9, `${note}`);
    const pcm = tone(note);
    assert.ok(pcm.length <= 24000 * 3 && Math.abs(pcm[0]) < 1e-6 && Math.abs(pcm.at(-1)) < 0.01);
    assert.ok(pcm.every((v) => Number.isFinite(v) && Math.abs(v) < 2));
  }
  const [first, , third] = c.bells, last = c.bells[8];
  assert.deepEqual(chimeOf(c.bells, first, 1).map((n) => n.note), [first.note]);
  assert.equal(chimeOf(c.bells, third, 3).length, 2);
  assert.ok(chimeOf(c.bells, last, 9).length > 5 && chimeOf(c.bells, last, 2).length === 1);
});
