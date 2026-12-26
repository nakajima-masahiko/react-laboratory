// MIRROR LAKE: the lord of the lake and the skating foxes (lake-life.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { core, ride } from "./course-lines.mjs";

const { Descent, STEP, courses, mirrorLake: c, medal, pitAt, onLake, paced, paceOrder } = core;
const { LORD, PAIR, SIT, breachAt, breachTime, lordHoles, shadowAt, pairAt, lakeRound } = core;
const { ENGINE_VERSION, Recorder, MoveRecorder, Replay, readSaved } = core;
// The lake with one far hole and nobody else on it.
const bare = { ...c, pits: [c.pits[0]], fish: [], monkeys: [] };
const none = { steer: 0, tuck: false, brake: false };
const descent = (course = c) => new Descent(147, {}, undefined, course);
const put = (r, x, z, speed, time = 0) => {
  r.start();
  Object.assign(r, { x, z, speed, time, y: r.ground(x, z) });
  return r;
};
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test("only MIRROR LAKE has them; no other snapshot tells of one", () => {
  for (const o of courses.filter((o) => o !== c)) {
    assert.deepEqual([o.lords, o.pairs], [undefined, undefined]);
    const { traps } = new Descent(147, {}, undefined, o).snapshot();
    assert.ok(!traps || !("lord" in traps || "foxes" in traps));
  }
  assert.deepEqual([c.lords.length, c.pairs.length], [2, 2]);
});

test("the shadow swims ahead under the ice, without a jump, and turns to where the lord will leap", () => {
  for (const l of c.lords) {
    // Seconds at a brisk 25 m/s: long enough to be read.
    assert.ok((l.at - l.from) / 25 > 3);
    let last = null;
    for (let z = l.from; z <= l.at; z += 0.5) {
      const s = shadowAt(l, z);
      assert.ok(onLake(s.x, s.z) && c.snow(s.x, s.z) === "ice" && s.z > z + 10, `${z}`);
      if (last) assert.ok(far(s, last) < 1.6, `${z} ${far(s, last)}`);
      last = s;
    }
    assert.ok(far(last, l.out) < 0.5);
    assert.ok(Math.abs(last.heading - Math.atan2(l.in.x - l.out.x, l.in.z - l.out.z)) < 0.01);
    assert.equal(shadowAt(l, l.at + 1), null);
  }
});

test("the lord leaps once, in a true arc from hole to hole, and leaves both open", () => {
  for (const l of c.lords) {
    const r = put(descent(), lakeRound, l.at - 5, 10), long = breachTime(l);
    assert.equal(r.sinceLeap(l), null);
    while (r.sinceLeap(l) === null) r.step(none);
    assert.ok(r.z >= l.at && r.z < l.at + 0.3 && r.breaches === 1 + c.lords.indexOf(l));
    while (r.sinceLeap(l) < long + 1) r.step(none);
    assert.equal(r.breaches, 1 + c.lords.indexOf(l));
    assert.deepEqual([r.bumps, r.drops, r.falls], [0, 0, 0]);
    let top = 0;
    for (let t = 0; t <= long; t += STEP) top = Math.max(top, breachAt(l, t).up);
    assert.ok(Math.abs(top - l.high) < 0.01);
    assert.deepEqual([breachAt(l, -0.01), breachAt(l, long + 0.01), breachAt(l, null)], [null, null, null]);
    assert.deepEqual([null, 0, long].map((t) => lordHoles(l, t).length), [0, 1, 2]);
    for (const h of lordHoles(l, long)) {
      assert.ok(onLake(h.x, h.z));
      // Clear of the other holes and of the ridges.
      assert.ok(c.pits.every((p) => far(p, h) > p.r + h.r + 1), `${h.x} ${h.z}`);
      assert.ok(c.cracks.every((k) => h.z + h.r < k.start - 8 || h.z - h.r > k.end));
    }
    // Between them it is wide enough to pass, under the fish.
    assert.ok(Math.abs(l.out.x - l.in.x) - 2 * LORD.hole > 9);
  }
});

test("under the arc nobody is touched, at any speed; into a hole is into the water; out again beside it", () => {
  for (const l of c.lords) {
    const mid = (l.out.x + l.in.x) / 2;
    for (let speed = 12; speed <= 28; speed += 2)
      for (const off of [-1.5, 0, 1.5]) {
        const r = put(descent(bare), mid + off, l.at - 1, speed);
        while (r.z < l.out.z + 9) r.step(none);
        const at = `${speed} ${off}`;
        assert.deepEqual([r.drops, r.falls], [0, 0], at);
        // Only the slowest meet it, where it comes down.
        if (speed >= 18) assert.equal(r.bumps, 0, at);
      }
    const r = put(descent(), l.out.x, l.at - 1, 22);
    while (!r.drops && r.z < l.out.z + 9) r.step(none);
    assert.ok(r.drops === 1 && r.snapshot().traps.pit);
    while (!r.fallRemaining) r.step(none);
    assert.equal(pitAt([...c.pits, ...lordHoles(l, r.sinceLeap(l))], r.x, r.z), null);
  }
});

test("the lord in the face costs half the speed, once, and nobody falls", () => {
  for (const l of c.lords) {
    let met = 0;
    for (let x = Math.min(l.out.x, l.in.x) - 3; x <= Math.max(l.out.x, l.in.x) + 3; x += 0.5) {
      const r = put(descent(), x, l.at, 0), t = 0.93 * breachTime(l);
      while (r.sinceLeap(l) === null || r.sinceLeap(l) < t) r.step(none);
      Object.assign(r, { x, z: l.out.z - 1, speed: 14 });
      r.y = r.ground(r.x, r.z);
      let before = r.speed, lost = 0;
      for (let i = 0; i < 40 && !r.drops; i++) {
        r.step(none);
        if (r.speed < before * 0.6 && !r.drops) lost++;
        before = r.speed;
      }
      assert.equal(r.falls, 0);
      if (!r.bumps) continue;
      met++;
      assert.deepEqual([r.bumps, lost], [1, 1], `${x}`);
      assert.ok(r.snapshot().traps.lord);
    }
    assert.ok(met > 0);
  }
});

test("the foxes hold paws, circle on whole ice, by the time of the run alone", () => {
  for (const p of c.pairs)
    for (let t = 0; t < p.every * 3; t += 0.05) {
      const at = pairAt(p, t);
      assert.deepEqual(at, pairAt(p, t));
      const [a, b] = at.foxes;
      assert.ok(Math.abs(far(a, b) - 2 * PAIR.arm) < 1e-9);
      assert.ok(Math.abs(far(at, p) - p.round) < 1e-9);
      for (const f of at.foxes) assert.ok(onLake(f.x, f.z) && !pitAt(c.pits, f.x, f.z));
      const next = pairAt(p, t + 0.05).foxes;
      assert.ok(far(next[0], a) < 0.6);
    }
});

test("into the foxes: slower, once, no fall; they sit a while and dance on; over them nothing; nobody is stuck", () => {
  for (const p of c.pairs)
    for (let time = 5; time < 5 + p.every; time += 0.5)
      for (const speed of [0, 6, 20]) {
        const { foxes: [a] } = pairAt(p, time), at = `${time} ${speed}`;
        const r = put(descent(bare), a.x, a.z - 0.4, speed, time);
        r.step(none);
        assert.deepEqual([r.nudges, r.falls], [1, 0], at);
        assert.ok(r.snapshot().traps.foxes && r.speed <= Math.max(speed * 0.6, 1), at);
        const still = pairAt(p, r.dance(p)), hit = r.time;
        while (r.time < hit + SIT - 0.05) {
          r.step(none);
          assert.ok(far(pairAt(p, r.dance(p)), still) < 1e-6, at);
        }
        r.time = hit + SIT + 1;
        assert.ok(far(pairAt(p, r.dance(p)), still) > 2, at);
        r.time = hit + SIT;
        while (r.z < p.z + p.round + 4) {
          r.step(none);
          assert.ok(r.time < hit + 25, `stuck ${at}`);
        }
        assert.deepEqual([r.nudges, r.falls], [1, 0], at);
      }
  const p = c.pairs[0], { foxes: [a] } = pairAt(p, 7), r = put(descent(), a.x, a.z, 0, 7);
  assert.equal(r.part(a.x, a.z, PAIR.tall), null);
  r.calm = true;
  assert.equal(r.part(a.x, a.z, 0), null);
});

test("the autopilot meets none of them, round for silver and between for gold", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of [147, 1, 23, 100041, 339056])
      for (const [line, prize] of [["safe", "silver"], ["fast", "gold"]]) {
        const r = ride(c, seed, line, { assistance }), at = `${assistance} ${seed} ${line}`;
        const free = ride({ ...c, lords: undefined, pairs: undefined }, seed, line, { assistance });
        assert.deepEqual([r.falls, r.drops, r.time], [0, 0, free.time], at);
        assert.equal(medal(r.score, c.medals), prize, at);
      }
});

test("at every pace a retry is the same run; its replay shows them as they were; one from before has none", () => {
  for (const pace of paceOrder)
    for (const line of ["foxes", "under"]) {
      const home = paced(c, pace), r = descent(home), tape = new Recorder(), moves = new MoveRecorder(), live = [];
      const seen = (d) => [
        c.lords.map((l) => d.sinceLeap(l)),
        c.pairs.map((p) => pairAt(p, d.dance(p))),
      ];
      const run = (record) => {
        r.start();
        while (r.phase === "skiing") {
          // Down the snow, and from there into one of the first pair.
          const p = c.pairs[0], near = line === "foxes" && r.z > 100 && !r.nudges && r.z < p.z + p.round;
          const ahead = pairAt(p, r.dance(p) + Math.max(0, (p.z - r.z) / 25));
          const x = near ? ahead.x : r.z > 100 ? lakeRound : 0, z = near ? Math.max(r.z + 3, ahead.z) : r.z + 14;
          const input = { ...none, tuck: r.z < 120, steer: Math.max(-1, Math.min(1, (Math.atan2(x - r.x, Math.max(6, z - r.z)) - r.heading) * 4)), brake: near && r.z > 140 && r.speed > 12 };
          r.step(input);
          if (record) (tape.sample(r, input), moves.sample(r, null), r.tick % 60 || live.push([r.time, seen(r)]));
        }
        return [r.time, r.nudges, r.breaches];
      };
      const first = run(false), at = `${pace} ${line}`;
      assert.deepEqual(first.slice(1), [line === "foxes" ? 1 : 0, 2], at);
      assert.deepEqual(run(true), first);
      const saved = {
        v: 1, at: 1, engine: ENGINE_VERSION, course: c.id, weather: "clear", ...(home.pace ? { pace } : {}), seed: 147, mode: "race", tricks: 0,
        run: { score: r.time / r.pace, time: r.time / r.pace, missed: 0, topSpeed: 90, falls: r.falls, splits: [] },
        tape: tape.tape(r.time / r.pace, r.time), moves: moves.moves, monkeys: true, families: true, lake: true,
      };
      const race = descent(home), replay = new Replay(readSaved(JSON.parse(JSON.stringify(saved))), race, { ...none });
      for (const [time, [leaps, pairs]] of [...live, ...[...live].reverse()]) {
        replay.seek(time / r.pace);
        const [l, p] = seen(race);
        l.forEach((t, i) => assert.ok(leaps[i] === null || t === null ? (t ?? leaps[i] ?? 0) < 0.1 : Math.abs(t - leaps[i]) < 0.1, `${at} ${time}`));
        p.forEach((q, i) => assert.ok(far(q, pairs[i]) < 0.8, `${at} ${time} ${far(q, pairs[i])}`));
      }
      const old = descent(home);
      new Replay(readSaved({ ...saved, lake: undefined }), old, { ...none }).seek(r.time / r.pace);
      assert.ok(old.calm && c.lords.every((l) => old.sinceLeap(l) === null) && c.pairs.every((p) => old.sinceParted(p) === null));
    }
});

test("the foxes on the stream: ahead of the skier all the way, first over the line unless the skier is fast", () => {
  const { racerAt, onSkateway, snowAt, FOXES } = core, s = c.skateway;
  for (const speed of [8, 16, 22, 28]) {
    let last = -Infinity;
    for (let z = s.wait - 100; z <= s.goal; z += 0.25) {
      const at = racerAt(s, z, speed);
      assert.ok(last === -Infinity || (at >= s.wait && at >= last - 1e-9 && at - last < 1.2), `${speed} ${z} ${at - last}`);
      // Beside or before the skier, near enough to be seen.
      if (z > s.wait) assert.ok(at - z > -6 && at - z < 22, `${speed} ${z} ${at - z}`);
      last = at;
    }
    assert.equal(last < s.goal, speed > FOXES, `${speed}`);
  }
  // Its ice begins on the lake, runs through the last gate and over the finish.
  const gate = c.gates.at(-1);
  assert.ok(onLake(s.way(s.from), s.from) && Math.abs(s.way(gate.z) - gate.x) < gate.half - s.half);
  assert.ok(s.to > c.length);
  for (let z = s.from; z <= c.length; z += 5) {
    const x = s.way(z);
    assert.ok(onSkateway(s, x, z) && !onSkateway(s, x + s.half + 0.1, z));
    assert.equal(snowAt(c, x, z), "ice");
    const r = put(descent(), x, z, 0);
    assert.equal(r.snow, "ice");
    assert.ok(r.obstacles.every((o) => far(o, { x, z }) > s.half + 3));
  }
  for (const o of courses) if (o !== c) assert.equal(o.skateway, undefined);
});
