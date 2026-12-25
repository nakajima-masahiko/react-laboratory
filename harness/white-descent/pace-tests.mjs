// The pace a run is skied at (pace.ts): the same steps in less time. The
// standard pace is the game as it was; a faster one only leaves less time.
import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.mjs";
const core = loadCore();
const { courses, conditions, weatherOrder, paced, paceOrder, paces, rateOf, STEP } = core;
const { Descent, SkiSession, Field, MoveRecorder, Replay, readSaved, RivalRun, forecast } = core;
const { rivalPolicy, rivals, rivalOrder, traceOf, sections, ridden, medal, emptyInput } = core;
const faster = paceOrder.slice(1);

test("the standard pace is the very same course; a faster one changes only its times", () => {
  assert.deepEqual(paceOrder.map((p) => paces[p].rate), [1, 1.25, 1.5]);
  for (const base of courses)
    for (const w of weatherOrder) {
      const c = conditions(base, w);
      assert.equal(paced(c, "standard"), c);
      assert.equal(rateOf(c), 1);
      for (const p of faster) {
        const k = paced(c, p);
        assert.equal(paced(c, p), k);
        const { pace, medals, stats, ...rest } = k;
        const { medals: limits, stats: was, ...same } = c;
        assert.equal(pace, p);
        assert.deepEqual(rest, same);
        assert.deepEqual({ ...stats, seconds: 0 }, { ...was, seconds: 0 });
        medals.forEach(([m, t], i) => {
          assert.equal(m, limits[i][0]);
          assert.ok(Math.abs(t * rateOf(k) - limits[i][1]) < 0.1);
        });
      }
    }
});

// One run by a rival's hands, drawn at 60 frames a second.
const ride = (course, id = "falcon") => {
  const s = new SkiSession(147, undefined, course), r = s.race, field = new Field(r), moves = new MoveRecorder();
  r.onStep = (input) => {
    field.follow(input);
    moves.sample(r, null);
  };
  const policy = rivalPolicy(course, rivals[id]);
  s.dispatch("start");
  let frames = 0;
  const steps = r.step.bind(r);
  r.step = (input) => {
    s.setInput(policy(r));
    steps(input);
  };
  while (r.phase === "skiing" && frames < 60 * 240) {
    r.advance(1 / 60, s.input);
    frames++;
  }
  assert.equal(r.phase, "finished", `${course.id} ${course.pace}`);
  return { r, field, moves, real: frames / 60 };
};
test("every course is skied step for step the same, in 1/1.25 and 1/1.5 of the time", () => {
  for (const base of courses) {
    const slow = ride(base);
    for (const p of faster) {
      const quick = ride(paced(base, p)), rate = paces[p].rate;
      assert.deepEqual(quick.r.snapshot(), slow.r.snapshot(), `${base.id} ${p}`);
      assert.ok(Math.abs(quick.real - slow.real / rate) < 0.05, `${base.id} ${p}: ${quick.real} s`);
      // What the clock on the wall says is what the run is given.
      assert.ok(Math.abs(quick.r.time / quick.r.pace - quick.real) < 0.05);
    }
  }
});
test("slow frames keep real time down to ten a second, and a long stop is dropped", () => {
  for (const p of paceOrder) {
    const r = new Descent(147, {}, undefined, paced(courses[0], p));
    r.start();
    for (let i = 0; i < 100; i++) r.advance(0.1, emptyInput());
    assert.ok(Math.abs(r.time / r.pace - 10) < 2 * STEP, `${p} ${r.time / r.pace}`);
    const tick = r.tick;
    r.advance(5, emptyInput());
    assert.ok(r.tick - tick <= 12 * r.pace);
  }
  // The trial pages have no pace.
  const trial = new Descent(147, {}, { variant: "A", layout: "grove" }, paced(courses[0], "extreme"));
  assert.equal(trial.pace, 1);
});
test("rivals keep up: their times are real ones and win the same medals", () => {
  for (const base of courses)
    for (const id of rivalOrder) {
      const was = forecast(id, base, 147);
      for (const p of faster) {
        const c = paced(base, p), now = forecast(id, c, 147);
        assert.ok(Math.abs(now.time - was.time / rateOf(c)) < 1e-9);
        assert.equal(medal(now.score, c.medals), medal(was.score, base.medals), `${c.id} ${p} ${id}`);
        const run = new RivalRun(id, c, 147);
        run.start();
        while (run.race.phase === "skiing") run.step();
        assert.deepEqual(run.result, now);
      }
    }
});
test("the skiers still coming down after the finish do so at the pace", () => {
  const far = (p) => {
    const s = new SkiSession(147, undefined, paced(courses[0], p)), field = new Field(s.race);
    s.race.phase = "finished";
    for (let i = 0; i < 60; i++) field.frame(1 / 60);
    return field.clock;
  };
  assert.ok(Math.abs(far("standard") - 120) < 1e-6);
  assert.ok(Math.abs(far("extreme") - 180) < 1e-6);
});
const saved = (course, { r, field, moves }) => {
  const time = r.time / r.pace;
  return {
    v: 1, at: 1, engine: core.ENGINE_VERSION, course: course.id, weather: "clear",
    ...(course.pace ? { pace: course.pace } : {}),
    seed: 147, mode: "race",
    run: { score: time, time, missed: 0, topSpeed: r.topSpeed * r.pace * 3.6, falls: 0, splits: r.splits.map((t) => t / r.pace) },
    tricks: 0, tape: field.recorder.tape(time, r.time), moves: moves.moves,
  };
};
test("a saved run keeps its pace and plays in the time it took; one from before is standard", () => {
  for (const base of courses)
    for (const p of paceOrder) {
      const c = paced(base, p), run = ride(c), kept = readSaved(JSON.parse(JSON.stringify(saved(c, run))));
      assert.ok(kept, `${c.id} ${p}`);
      assert.equal(kept.pace, p === "standard" ? undefined : p);
      assert.equal("pace" in kept, p !== "standard");
      const replay = new Replay(kept, new Descent(147, {}, undefined, c), emptyInput());
      assert.ok(Math.abs(replay.end - run.real) < 0.05);
      let frames = 0;
      while (!replay.ended && frames < 60 * 240) {
        replay.advance(1 / 60);
        frames++;
      }
      assert.ok(Math.abs(frames / 60 - run.real) < 0.1, `${c.id} ${p}: ${frames / 60} ${run.real}`);
    }
  const one = saved(courses[0], ride(courses[0]));
  assert.equal(readSaved({ ...one, pace: "warp" }), null);
});
test("the analysis reads real seconds and speeds", () => {
  const base = courses[0], slow = ride(base);
  const tape = slow.field.recorder.tape(1, slow.r.time);
  for (const p of faster) {
    const c = paced(base, p), k = rateOf(c);
    const a = traceOf(tape), b = traceOf(tape, k);
    const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6 * Math.max(1, Math.abs(y)), `${x} ${y}`);
    near(b.time, a.time / k);
    for (let z = 50; z < c.length; z += 90) {
      near(b.at(z).speed, a.at(z).speed * k);
      near(b.at(z).time, a.at(z).time / k);
    }
    const parts = sections(c, b, null), was = sections(base, a, null);
    parts.forEach((s, i) => near(s.speed, was[i].speed * k));
    const snow = ridden(c, tape), before = ridden(base, tape);
    snow.totals.forEach((t, i) => {
      near(t.time, before.totals[i].time / k);
      near(t.way, before.totals[i].way);
    });
  }
});
