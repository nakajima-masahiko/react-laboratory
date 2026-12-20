// #153: the course data model. NORTH RIDGE must stay the locked baseline;
// added courses are checked by seeded completion and line comparison on
// the shared engine (same physics, seed and tick budget for every line).
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride, BUDGET } from "./course-lines.mjs";

const {
  Descent,
  LENGTH,
  height,
  vertexHeight,
  courses,
  courseById,
  northRidge,
  alpineExpress,
  gates,
  cracks,
  medalLimits,
  medal,
  obstacles,
  controller,
} = core;
const seeds = [147, 1, 23, 100041, 339056];

test("NORTH RIDGE is the locked baseline: same constants, same objects (#153)", () => {
  assert.equal(courseById("north-ridge"), northRidge);
  assert.equal(courseById("unknown"), northRidge);
  assert.equal(northRidge.length, LENGTH);
  assert.equal(northRidge.length, 1800);
  assert.equal(northRidge.terrain, undefined);
  assert.equal(northRidge.gates, gates);
  assert.equal(northRidge.cracks, cracks);
  assert.equal(northRidge.medals, medalLimits);
  assert.deepEqual(northRidge.cap, { tuck: 28, glide: 23 });
  for (const seed of seeds)
    assert.deepEqual(northRidge.obstacles(seed), obstacles(seed));
  assert.deepEqual(
    courses.map((c) => c.id),
    ["north-ridge", "alpine-express"],
  );
});

test("a Descent given NORTH RIDGE runs bit-identical to the default one (#153)", () => {
  for (const seed of [147, 23])
    for (const name of ["straight", "alternating", "random", "autopilot", "brake"]) {
      const a = new Descent(seed),
        b = new Descent(seed, {}, undefined, northRidge);
      const ca = controller(name, seed),
        cb = controller(name, seed);
      a.start();
      b.start();
      for (let t = 0; t < 12000 && a.phase === "skiing"; t++) {
        a.step(ca(t, a));
        b.step(cb(t, b));
        if (t % 250 === 0)
          assert.equal(JSON.stringify(b.snapshot()), JSON.stringify(a.snapshot()));
      }
      assert.equal(JSON.stringify(b.snapshot()), JSON.stringify(a.snapshot()));
      assert.deepEqual(b.missed, a.missed);
    }
});

test("ALPINE EXPRESS terrain is steeper, continuous and free of seams (#153)", () => {
  const c = alpineExpress;
  for (const seed of seeds) {
    const drop = height(0, 0, seed, c.terrain) - height(0, c.length, seed, c.terrain);
    const ridge = height(0, 0, seed) - height(0, 1800, seed);
    // Average fall line: about 0.43 against NORTH RIDGE's 0.29.
    assert.ok(drop / c.length > 0.4 && drop / c.length < 0.46, `${seed} ${drop}`);
    assert.ok(drop / c.length > ridge / 1800 + 0.1);
    // Neighbouring vertices over the whole mesh: no cliff, no step.
    let steepest = 0,
      across = 0;
    for (let z = -100; z <= c.length + 300; z += 10)
      for (let x = -400; x < 400; x += 10) {
        const h = c.terrain(x, z, seed);
        steepest = Math.max(steepest, Math.abs(c.terrain(x, z + 10, seed) - h) / 10);
        if (Math.abs(x) <= 65)
          across = Math.max(across, Math.abs(c.terrain(x + 10, z, seed) - h) / 10);
      }
    assert.ok(steepest < 0.75, `${seed} steepest ${steepest}`);
    assert.ok(across < 0.25, `${seed} across ${across}`);
    // The sampled surface meets itself across cell edges (one mesh).
    for (let i = 0; i < 200; i++) {
      const x = -60 + ((i * 37) % 120),
        z = 10 * (3 + ((i * 53) % 210));
      const e = 1e-7;
      assert.ok(
        Math.abs(height(x, z - e, seed, c.terrain) - height(x, z + e, seed, c.terrain)) < 1e-4,
      );
      assert.ok(
        Math.abs(height(x - e, z, seed, c.terrain) - height(x + e, z, seed, c.terrain)) < 1e-4,
      );
    }
  }
  // The default terrain is NORTH RIDGE's, untouched.
  assert.equal(height(3, 77, 147), height(3, 77, 147, vertexHeight));
});

test("ALPINE EXPRESS obstacles stay clear of the gates and the boundary line (#153)", () => {
  const c = alpineExpress;
  for (const seed of seeds)
    for (const o of c.obstacles(seed)) {
      assert.ok(Math.abs(o.x) >= 36, `${o.id} ${o.x}`);
      assert.ok(Math.abs(o.x) + o.radius + 0.42 < 64, `${o.id} boundary`);
      for (const g of c.gates)
        if (Math.abs(g.z - o.z) < 25)
          assert.ok(Math.abs(o.x - g.x) > g.half + o.radius + 8, `${o.id} gate ${g.z}`);
    }
  assert.equal(c.cracks.length, 0);
  assert.ok(c.gates.every((g, i) => i === 0 || g.z > c.gates[i - 1].z));
  assert.ok(c.gates.at(-1).z < c.length);
});

test("ALPINE EXPRESS: every line finishes on every seed; set lines never fall or strike (#153)", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds)
      for (const name of Object.keys(lines)) {
        const r = ride(alpineExpress, seed, name, { assistance });
        assert.ok(r.finished, `${assistance} ${seed} ${name} within ${BUDGET} ticks`);
        if (name === "random") continue;
        assert.equal(r.falls, 0, `${assistance} ${seed} ${name} falls`);
        assert.equal(r.strikes, 0, `${assistance} ${seed} ${name} strikes`);
        // Kicker landings stay well under the fall threshold (9 m/s).
        assert.ok(r.impact < 8.5, `${assistance} ${seed} ${name} impact ${r.impact}`);
      }
});

test("ALPINE EXPRESS line comparison: no straight shortcut, the fast line beats the safe one (#153)", () => {
  for (const seed of seeds) {
    const run = Object.fromEntries(
      Object.keys(lines).map((name) => [name, ride(alpineExpress, seed, name)]),
    );
    const { straight, tuck, boundary, safe, fast } = run;
    // Both intended lines pass every gate.
    assert.equal(fast.missed, 0, `${seed} fast`);
    assert.equal(safe.missed, 0, `${seed} safe`);
    assert.equal(run["no-brake"].missed, 0, `${seed} no-brake`);
    // The fast line takes the kickers at speed and gains time on the safe one.
    assert.ok(fast.crests >= 3 && fast.air > 1.5, `${seed} air`);
    assert.ok(fast.top > safe.top + 20, `${seed} top speed`);
    assert.ok(fast.score < run["no-brake"].score && run["no-brake"].score < safe.score);
    assert.ok(safe.score - fast.score > 10, `${seed} spread`);
    // Straight down, tucked or not, and the edge of the piste skip the gates
    // and lose; the edge's powder is also slower on the clock alone.
    for (const line of [straight, tuck, boundary]) {
      assert.ok(line.missed >= 12, `${seed} ${line.line} missed`);
      assert.ok(line.score > safe.score, `${seed} ${line.line} score`);
    }
    assert.ok(boundary.time > fast.time, `${seed} boundary time`);
    // Cutting inside the gate saves a fraction of a second and costs
    // missed gates: the time it saves is not a shortcut.
    assert.ok(run["over-cut"].missed >= 1);
    assert.ok(run["over-cut"].score > fast.score);
    // The best score of all lines is an intended gate line.
    const best = Object.values(run).sort((a, b) => a.score - b.score)[0];
    assert.equal(best.line, "fast", `${seed} best ${best.line}`);
    // Medals: gold for the fast line, a medal for the careful one, none
    // for skipping the gates.
    assert.equal(medal(fast.score, alpineExpress.medals), "gold");
    assert.ok(medal(safe.score, alpineExpress.medals));
    assert.equal(medal(tuck.score, alpineExpress.medals), null);
  }
});

test("ALPINE EXPRESS is the faster course: higher speed limit and top speed (#153)", () => {
  const ridge = ride(northRidge, 147, "tuck"),
    express = ride(alpineExpress, 147, "tuck");
  assert.ok(alpineExpress.cap.tuck > northRidge.cap.tuck);
  assert.ok(express.top > ridge.top + 15, `${express.top} vs ${ridge.top}`);
  // 400 m longer, about as long on the clock: 30 m/s on average against 25.
  assert.ok(
    alpineExpress.length / express.time > northRidge.length / ridge.time + 4,
  );
});
