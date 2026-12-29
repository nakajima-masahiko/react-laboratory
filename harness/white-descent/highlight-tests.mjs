// The best moments of a run, the crystals on the way, the stamps and the run
// of the day: they watch, count and suggest, and never change a run.
import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.mjs";
const core = loadCore();
const { courses, Descent, RivalRun, Field, Highlights, crystalsOf, conditions, paced } = core;
const { earned, nextGoal, crystalGoal, stampOrder, wearOrder, wears, nextWear, shownStamps, GATE_PENALTY } = core;
const { dailyOf, dayBefore, dayOf, meets, isDaily, aimText, streak, medal, northRidge, KEEP } = core;

/** A run along the line of the AI skier Fox, watched. */
const watched = (c, each, gather = true) => {
  const run = new RivalRun("fox", c, 147), show = new Highlights(run.race);
  show.on = true;
  show.gather = gather;
  run.race.onStep = () => {
    show.follow();
    each?.(run.race, show);
  };
  run.start();
  // From the player's place on the start line.
  run.race.x = 0;
  run.race.y = run.race.ground(0, 0);
  while (run.race.phase === "skiing" && run.race.tick < 120 * 240) run.step();
  return { r: run.race, show };
};
const runs = new Map(courses.map((c) => [c.id, watched(c)]));

test("every crystal of every course can be picked up in one run, clear of what stands about", () => {
  for (const c of courses) {
    const { r, show } = runs.get(c.id), list = crystalsOf(c.id);
    assert.ok(list.length >= 55, `${c.id} ${list.length}`);
    assert.equal(show.taken.size, list.length, c.id);
    for (const p of list) {
      const where = `${c.id} at ${p.x}, ${p.z}`;
      assert.ok(p.z > 20 && p.z < c.length - 20 && Math.abs(p.x) < r.half, where);
      for (const o of r.obstacles)
        if (p.up < o.height) assert.ok(Math.hypot(o.x - p.x, o.z - p.z) > o.radius, `${where} in an obstacle`);
      // None that tempts a skier over an edge.
      if (p.up < 0.3) assert.equal(r.overDrop(p.x, p.z), null, `${where} over a drop`);
    }
  }
});

test("no stretch of a course is without a crystal for long", () => {
  for (const c of courses) {
    const zs = [0, ...crystalsOf(c.id).map((p) => p.z), c.length];
    for (let i = 1; i < zs.length; i++) assert.ok(zs[i] - zs[i - 1] < 190, `${c.id} from ${zs[i - 1]} to ${zs[i]}`);
  }
});

test("watching changes nothing: the same run, step for step", () => {
  for (const c of courses) {
    const plain = new RivalRun("fox", c, 147);
    plain.start();
    plain.race.x = 0;
    plain.race.y = plain.race.ground(0, 0);
    while (plain.race.phase === "skiing") plain.step();
    assert.deepEqual(runs.get(c.id).r.snapshot(), plain.race.snapshot(), c.id);
    assert.equal(runs.get(c.id).r.time, plain.race.time, c.id);
  }
});

test("every course has its moments on a clean line, in every weather and at every pace", () => {
  for (const base of courses)
    for (const c of [base, conditions(base, "snowfall"), paced(base, "extreme")]) {
      const { r, show } = c === base ? runs.get(base.id) : watched(c);
      assert.ok(show.score > 1500, `${c.id} ${show.score}`);
      assert.ok(show.best >= 3, `${c.id} ${show.best}`);
      assert.equal(r.missed.length, 0);
    }
});

const straight = (c, input, stop = 1e9, each) => {
  const r = new Descent(147, {}, undefined, c), show = new Highlights(r);
  show.on = true;
  r.onStep = () => show.follow();
  r.start();
  while (r.phase === "skiing" && r.tick < stop) {
    r.step(input(r));
    each?.(r, show);
  }
  return { r, show };
};
const idle = { steer: 0, tuck: true, brake: false };

test("a missed gate and a fall end the chain, and so does a long wait", () => {
  let before = 0, broke = 0;
  const { r } = straight(northRidge, () => idle, 1e9, (r, show) => {
    if (r.missed.length > before) {
      before = r.missed.length;
      assert.equal(show.chain, 0);
      broke++;
    }
  });
  assert.equal(broke, r.missed.length);
  assert.ok(broke > 5);
  const show = new Highlights(new Descent());
  show.on = true;
  show.race.time = 10;
  show.add(100, "a");
  show.race.time = 10 + KEEP - 0.1;
  show.add(100, "b");
  assert.deepEqual([show.chain, show.score], [2, 300]);
  show.race.time += KEEP + 0.1;
  assert.equal(show.alive, false);
  show.add(100, "c");
  assert.deepEqual([show.chain, show.score, show.best], [1, 400, 2]);
});

test("a tree is close only when passed at speed without a touch, and only once", () => {
  const c = { ...northRidge, cracks: [], gates: [] };
  const expert = (x) => {
    const r = new Descent(147, { assistance: "expert" }, undefined, { ...c, obstacles: () => [{ id: 0, type: "tree", x, z: 300, radius: 0.48, height: 7 }] });
    const show = new Highlights(r);
    show.on = true;
    r.onStep = () => show.follow();
    r.start();
    while (r.phase === "skiing" && r.z < 420) r.step(idle);
    return { r, show };
  };
  // The straight way down passes there at x 0.7.
  let near = 0;
  for (const x of [-0.6, 2]) near += expert(x).show.counts.close;
  assert.equal(near, 2);
  assert.equal(expert(0.7).show.counts.close, 0, "a strike is not a close call");
  assert.equal(expert(9).show.counts.close, 0, "nor is a tree far off");
});

test("rivals overtaken and overtaking are told once each time", () => {
  const r = new Descent(147, {}, undefined, northRidge), field = new Field(r), show = new Highlights(r);
  show.on = true;
  const told = [];
  let last = null;
  r.onStep = (i) => {
    field.follow(i);
    show.follow(field.runs);
    if (show.last !== last && /抜/.test(show.last.text)) told.push(show.last.text);
    last = show.last;
  };
  field.select(["swan"], null);
  r.start();
  // Dawdle, then chase.
  while (r.phase === "skiing") r.step({ ...idle, tuck: r.time > 12, brake: r.time > 3 && r.time < 9 });
  assert.ok(told.length >= 1, told.join());
  for (let i = 1; i < told.length; i++) assert.notEqual(told[i], told[i - 1]);
});

test("a retry starts from nothing, and off it counts nothing", () => {
  const { r, show } = straight(northRidge, () => idle, 1500);
  assert.ok(show.taken.size > 0);
  r.start();
  r.step(idle);
  assert.deepEqual([show.score, show.taken.size, show.chain, show.best], [0, 0, 0, 0]);
  const off = new Highlights(new Descent());
  off.race.onStep = () => off.follow();
  off.race.start();
  for (let i = 0; i < 3000; i++) off.race.step(idle);
  assert.equal(off.score, 0);
});

test("stamps come from what a run did", () => {
  const c = northRidge, gold = c.medals[0][1];
  assert.deepEqual(earned({ score: gold, missed: 0, falls: 0 }, c, crystalGoal(c.id)), stampOrder.filter((s) => s !== "sights"));
  assert.deepEqual(earned({ score: 300, missed: 2, falls: 1 }, c, 0), ["finish"]);
  assert.ok(crystalGoal(c.id) < crystalsOf(c.id).length);
});

test("the next goal is one that can be true, the nearest first", () => {
  const c = northRidge, [g, s, b] = c.medals.map(([, t]) => t);
  const goal = (score, missed, falls, have = [], n = 0) => nextGoal({ score, missed, falls }, c, have, n);
  assert.equal(goal(g + 1.234, 0, 0), "金メダルまで あと 1.24 秒");
  assert.equal(goal(b + 2, 0, 0), "銅メダルまで あと 2.00 秒");
  assert.equal(goal(s + 0.5, 0, 0), "銀メダルまで あと 0.50 秒");
  assert.equal(goal(s + 4, 3, 0), "あとゲート2本で銀メダル");
  assert.equal(goal(s + 5, 2, 0), "ゲートを全部通れば銀メダル");
  assert.match(goal(b + 80, 1, 0), /ゲートを全部/);
  assert.match(goal(b + 80, 0, 4), /転ばず/);
  assert.match(goal(g - 1, 0, 0), /結晶/);
  assert.match(goal(g - 1, 0, 0, ["crystals"]), /フリーライド/);
  assert.match(goal(g - 1, 0, 0, stampOrder), /自己ベスト/);
  // What it promises about gates holds.
  for (let score = g; score < b + 40; score += 0.7)
    for (let missed = 1; missed < 13; missed++) {
      const m = /あとゲート(\d+)本で(.)メダル/.exec(goal(score, missed, 0));
      if (m) assert.equal({ gold: "金", silver: "銀", bronze: "銅" }[medal(score - m[1] * GATE_PENALTY, c.medals)], m[2]);
    }
});

test("every colour of ski wear can be earned", () => {
  const all = courses.length * stampOrder.length;
  assert.equal(wears[wearOrder[0]].needs, 0);
  for (let i = 1; i < wearOrder.length; i++) assert.ok(wears[wearOrder[i]].needs > wears[wearOrder[i - 1]].needs);
  assert.ok(wears[wearOrder.at(-1)].needs <= all);
  assert.equal(nextWear(all), null);
  assert.equal(nextWear(0).needs, wears[wearOrder[1]].needs);
});

test("without crystals: none to see, hear or score, the run the same, and everything else can be won", () => {
  const c = northRidge, rings = [];
  const on = watched(c), off = watched(c, (_, show) => rings.push(...show.chimes.splice(0)), false);
  assert.equal(off.show.crystals.length, 0);
  assert.equal(off.show.taken.size, 0);
  assert.ok(on.show.taken.size > 0);
  assert.ok(off.show.score > 0 && off.show.score < on.show.score);
  assert.ok(!rings.some((r) => /crystal|string/.test(typeof r === "string" ? r : r.kind ?? "")), JSON.stringify(rings.slice(0, 5)));
  for (const k of ["time", "x", "z", "speed"]) assert.equal(off.r[k], on.r[k]);
  // The stamp shows only once earned, and no colour of wear needs it.
  assert.ok(!shownStamps(false).includes("crystals"));
  assert.deepEqual(shownStamps(false, ["crystals"]), stampOrder);
  assert.deepEqual(shownStamps(true), stampOrder);
  assert.ok(wears[wearOrder.at(-1)].needs <= courses.length * shownStamps(false).length);
  // The run of the day never asks for them, and is otherwise the same.
  const ids = courses.map((c) => c.id), aims = new Set();
  for (let i = 0, date = "2026-12-29"; i < 120; i++, date = dayBefore(date)) {
    const a = dailyOf(date, ids), b = dailyOf(date, ids, false);
    assert.deepEqual({ ...a, aim: 0 }, { ...b, aim: 0 });
    if (a.aim !== "crystals") assert.equal(a.aim, b.aim);
    aims.add(b.aim);
  }
  assert.deepEqual([...aims].sort(), ["bronze", "clean", "gates"]);
});

test("the run of the day: the same all day, every course in turn, always possible", () => {
  const ids = courses.map((c) => c.id);
  let date = "2026-12-29";
  const seen = new Set(), aims = new Set(), weather = new Set();
  for (let i = 0; i < 60; i++) {
    const d = dailyOf(date, ids);
    assert.deepEqual(d, dailyOf(date, ids));
    if (i < ids.length) seen.add(d.course);
    aims.add(d.aim);
    weather.add(d.weather);
    assert.ok(aimText(d).length > 4);
    // The AI skier Fox does what it asks for.
    const c = paced(conditions(courses.find((c) => c.id === d.course), d.weather), d.pace);
    assert.ok(isDaily(d, c));
    if (i < 20) {
      const { r, show } = watched(c), time = r.time / r.pace;
      assert.ok(meets(d, c, { score: time + r.missed.length * GATE_PENALTY, missed: r.missed.length, falls: r.falls }, show.taken.size), JSON.stringify(d));
      assert.equal(meets(d, { ...c, id: "elsewhere" }, { score: 1, missed: 0, falls: 0 }, 999), false);
    }
    date = dayBefore(date);
  }
  assert.equal(seen.size, ids.length);
  assert.equal(aims.size, 4);
  assert.equal(weather.size, 4);
});

test("days in a row, over the end of a month and of a year", () => {
  assert.equal(dayBefore("2027-01-01"), "2026-12-31");
  assert.equal(dayBefore("2028-03-01"), "2028-02-29");
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.equal(streak(["2026-12-31", "2027-01-01", "2026-12-28"], "2027-01-01"), 2);
  assert.equal(streak(["2026-12-31"], "2027-01-01"), 1);
  assert.equal(streak(["2026-12-30"], "2027-01-01"), 0);
});

test("the layer that joins the music fits it: as long, in time, never too loud", () => {
  const { drive, driveAt, sunward } = core;
  const a = sunward(), b = drive();
  assert.equal(b.length, a.length);
  let most = 0, power = 0, seam = 0;
  for (let i = 0; i < b.length; i++) {
    assert.ok(Number.isFinite(b[i]));
    most = Math.max(most, Math.abs(a[i] + b[i]));
    power += b[i] ** 2;
    seam = Math.max(seam, Math.abs(b[i] - b[(i + b.length - 1) % b.length]));
  }
  // Played at no more than 0.18 of this.
  assert.ok(most < 2.2, `${most}`);
  assert.ok(Math.sqrt(power / b.length) > 0.01);
  assert.ok(seam < 0.4, `${seam}`);
  assert.deepEqual([driveAt(0), driveAt(1), driveAt(6), driveAt(40)], [0, 0, 1, 1]);
});

test("a rival is named as the goal once nothing else is left", () => {
  const c = northRidge, run = { score: c.medals[0][1] - 1, missed: 0, falls: 0 };
  assert.equal(nextGoal(run, c, stampOrder, 0, "Falcon"), "Falcon と競走して勝とう");
  assert.match(nextGoal(run, c, [], 0, "Falcon"), /結晶/);
});

test("a grand prix: real courses, points by place, and the last race settles a tie", () => {
  const { cups, cupById, startCup, standings, totalsOf, placeOf, lastRace, trophy, cupPoints } = core;
  const known = courses.map((c) => c.id);
  for (const c of cups) {
    assert.ok(c.courses.length >= 3);
    assert.equal(new Set(c.courses).size, c.courses.length);
    for (const id of c.courses) assert.ok(known.includes(id), id);
  }
  const order = (...ids) => ids.map((id, i) => ({ id, name: id, score: 60 + i }));
  let run = startCup("open");
  const first = standings(run.totals, order("falcon", "you", "fox", "swan"));
  assert.deepEqual(first.map((s) => [s.id, s.points, s.won]), [["falcon", 10, 10], ["you", 7, 7], ["fox", 5, 5], ["swan", 3, 3]]);
  // The cup itself is left as it was, so a race can be tried again.
  assert.equal(run.totals.you, 0);
  run = { ...run, at: 1, totals: totalsOf(first) };
  assert.equal(lastRace(run), false);
  const second = standings(run.totals, order("you", "falcon", "fox", "swan"));
  assert.equal(second[0].points, second[1].points);
  assert.equal(second[0].id, "you");
  assert.equal(placeOf(second), 1);
  assert.equal(lastRace({ ...run, at: cupById("open").courses.length - 1 }), true);
  assert.deepEqual([1, 2, 3, 4].map(trophy), ["金", "銀", "銅", null]);
  assert.equal(cupPoints.length, 4);
});

test("each race of a cup has a star that leads the other two, and all come down", () => {
  const { cups, formOf, forecast, rivalOrder } = core;
  for (const cup of cups) {
    assert.equal(cup.stars.length, cup.courses.length);
    assert.ok(new Set(cup.stars).size > 1);
    cup.courses.forEach((id, at) => {
      const form = formOf({ id: cup.id, at }), course = courses.find((c) => c.id === id);
      const list = rivalOrder.map((r) => [r, forecast(r, course, 147, form[r])?.score ?? Infinity]).sort((a, b) => a[1] - b[1]);
      assert.ok(list.every((r) => r[1] < 240), `${id} ${list}`);
      assert.equal(list[0][0], cup.stars[at], `${id} ${list}`);
    });
  }
  // Without a form a rival skis as it always has.
  assert.equal(forecast("fox", northRidge, 147).score, forecast("fox", northRidge, 147, 1).score);
});

test("a cup race changes hands: a middling skier meets the others again and again, and an easy cup forgives", () => {
  const { cups, formOf, forecast, rivalOrder, margin } = core;
  for (const cup of cups) {
    let changes = 0;
    cup.courses.forEach((id, at) => {
      const course = courses.find((c) => c.id === id), form = formOf({ id: cup.id, at });
      // Whoever the cup is for: slower in the easy ones.
      const me = new RivalRun("fox", course, 147, cup.field === "gentle" ? 0.85 : 1), others = rivalOrder.map((r) => new RivalRun(r, course, 147, form[r]));
      const all = [me, ...others], front = new Map();
      let close = 0;
      for (const r of all) r.start();
      while (me.race.phase === "skiing") {
        for (const r of all) r.step();
        close += others.some((o) => Math.abs(o.race.z - me.race.z) < 25) ? 1 : 0;
        if (me.race.z > 60)
          for (const o of others) {
            const gap = o.race.z - me.race.z;
            if (Math.abs(gap) < 2.5) continue;
            if (front.has(o.id) && front.get(o.id) !== gap > 0) changes++;
            front.set(o.id, gap > 0);
          }
      }
      assert.ok(close > me.race.tick * 0.45, `${id} near for ${close} of ${me.race.tick}`);
      // A run for bronze still beats somebody in the easier cups.
      const worst = Math.max(...rivalOrder.map((r) => forecast(r, course, 147, form[r]).score));
      if (cup.field === "gentle") assert.ok(worst > course.medals[1][1], `${id} ${worst}`);
    });
    assert.ok(changes >= cup.courses.length - 1, `${cup.id} ${changes}`);
  }
  const at = (id, score) => ({ id, name: id, score });
  assert.deepEqual(margin([at("you", 60), at("fox", 60.25)]), { place: 1, name: "fox", gap: 0.25 });
  assert.deepEqual(margin([at("swan", 58), at("fox", 59), at("you", 60)]), { place: 3, name: "fox", gap: 1 });
  assert.equal(margin([at("you", 60)]), null);
});

test("the last stretch is called out once, and only with someone near", () => {
  const { SPRINT } = core;
  for (const [form, calls] of [[1, 1], [0.6, 0]]) {
    const me = new RivalRun("fox", northRidge, 147, 1), other = new RivalRun("fox", northRidge, 147, form);
    const show = new Highlights(me.race), told = [];
    show.on = true;
    me.race.onStep = () => {
      other.step();
      show.follow([other]);
      if (show.last && /ラスト/.test(show.last.text) && told.at(-1) !== show.last) told.push(show.last);
    };
    other.start();
    me.start();
    while (me.race.phase === "skiing") me.step();
    assert.equal(told.length, calls);
    if (calls) assert.ok(me.race.course.length - SPRINT > 0);
  }
});

test("a string fills arm by arm, and the next one starts afresh", () => {
  const seen = new Map();
  const { show } = watched(northRidge, (r, h) => {
    if (!h.found) return;
    const list = seen.get(h.found.string) ?? seen.set(h.found.string, []).get(h.found.string);
    if (list.at(-1) !== h.found.got) list.push(h.found.got);
  });
  assert.ok(seen.size > 8);
  for (const list of seen.values()) assert.deepEqual(list, [1, 2, 3, 4, 5, 6]);
  show.reset();
  assert.equal(show.found, null);
});
