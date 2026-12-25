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
  whiteForest,
  forestBands,
  snowGarden,
  gardenGroves,
  frozenCanyon,
  canyonBends,
  canyonCentre,
  heavensEdge,
  edgeSaddles,
  edgeCrests,
  edgeKickers,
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
    ["north-ridge", "alpine-express", "white-forest", "snow-garden", "frozen-canyon", "heavens-edge", "secret-valley", "bear-hollow", "mirror-lake", "reindeer-pass", "avalanche-run"],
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
        // Random input and steering into the trees may fall; they finish.
        if (name === "random" || name === "crash") continue;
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

// WHITE FOREST (#153 phase 2): bands of firs that close the fall line.
const bandRows = (z) =>
  whiteForest.obstacles(147).filter((o) => o.z >= z && o.z <= z + 5);
// Straight passages through a band: [from, to, kind] where kind says what
// stands in the way (open, low rocks only, or firs).
function passages(z) {
  const rows = bandRows(z),
    out = [];
  for (let x = -65; x <= 65.0001; x += 0.02) {
    const hit = rows.filter((o) => Math.abs(x - o.x) < o.radius + 0.42);
    const kind = !hit.length ? "open" : hit.every((o) => o.height < 1) ? "low" : "firs";
    const last = out.at(-1);
    if (last?.[2] === kind) last[1] = x;
    else out.push([x, x, kind]);
  }
  return out.map(([a, b, kind]) => ({ a: +a.toFixed(2), b: +b.toFixed(2), kind, width: b - a }));
}

test("WHITE FOREST bands close the fall line: one lane, one jump, slow edges, no slots (#153)", () => {
  assert.equal(whiteForest.length, 2000);
  for (const [k, z] of forestBands.entries()) {
    const s = k % 2 ? -1 : 1;
    const open = passages(z).filter((p) => p.kind !== "firs");
    const lanes = open.filter((p) => p.kind === "open" && Math.abs(p.a) < 50);
    const edges = open.filter((p) => p.kind === "open" && Math.abs(p.a) >= 50);
    const low = open.filter((p) => p.kind === "low");
    // The safe lane: one, at least 20 m wide, on side s, on packed snow.
    assert.equal(lanes.length, 1, `band ${z} lanes ${JSON.stringify(lanes)}`);
    assert.ok(lanes[0].width >= 20 && Math.sign(lanes[0].a + lanes[0].b) === s);
    assert.ok(Math.max(Math.abs(lanes[0].a), Math.abs(lanes[0].b)) < 37.5);
    // The jump: one run of low rocks only, on the other side of centre.
    assert.equal(low.length, 1, `band ${z} low`);
    assert.ok(low[0].width >= 8 && Math.sign(low[0].a + low[0].b) === -s);
    // The edges: open but deep powder, outside every fir.
    assert.equal(edges.length, 2);
    for (const e of edges) assert.ok(Math.min(Math.abs(e.a), Math.abs(e.b)) > 37);
    // Straight down the middle meets firs.
    assert.equal(passages(z).find((p) => p.a <= 0 && p.b >= 0).kind, "firs");
    // Every way through is wide: no needle-threading slot between firs.
    assert.ok(open.every((p) => p.width >= 8), `band ${z} slot`);
  }
});

test("WHITE FOREST: a strike sets the skier down clear of every other obstacle (#153)", () => {
  const all = whiteForest.obstacles(147);
  for (const o of all)
    for (const side of [-1, 1])
      // Recovery moves the skier to radius + 0.8 beside the obstacle, at
      // whatever depth of the contact circle the strike happened.
      for (const dz of [-1, -0.5, 0, 0.5, 1]) {
        const x = o.x + side * (o.radius + 0.8),
          z = o.z + dz * (o.radius + 0.42);
        const trap = all.find(
          (p) => p !== o && Math.hypot(x - p.x, z - p.z) < p.radius + 0.42 + 0.05,
        );
        assert.equal(trap, undefined, `${o.id} ${side} ${dz} -> ${trap?.id}`);
      }
});

test("WHITE FOREST: every line finishes; no dead end, and the set lines never fall (#153)", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds)
      for (const name of Object.keys(lines)) {
        const r = ride(whiteForest, seed, name, { assistance });
        assert.ok(r.finished, `${assistance} ${seed} ${name} within ${BUDGET} ticks`);
        // Whatever hits the trees falls at most once a row (two rows a
        // band): no trap.
        assert.ok(r.falls <= 2 * forestBands.length, `${assistance} ${seed} ${name} ${r.falls}`);
        if (["safe", "no-brake", "fast", "over-cut", "boundary"].includes(name)) {
          assert.equal(r.falls, 0, `${assistance} ${seed} ${name} falls`);
          assert.equal(r.strikes, 0, `${assistance} ${seed} ${name} strikes`);
        }
      }
});

test("WHITE FOREST line comparison: turn or jump; straight, the edge and a skipped jump lose (#153)", () => {
  for (const seed of seeds) {
    const run = Object.fromEntries(
      Object.keys(lines).map((name) => [name, ride(whiteForest, seed, name)]),
    );
    const { straight, tuck, boundary, safe, fast } = run;
    for (const line of [safe, fast, run["no-brake"]]) assert.equal(line.missed, 0);
    // The fast line jumps every band; the safe line is clearly slower.
    assert.ok(fast.air > 0.9, `${seed} air`);
    assert.ok(safe.score - fast.score > 10, `${seed} spread`);
    assert.ok(fast.score < run["no-brake"].score);
    // Straight down, tucked or not, runs into the firs in every band.
    for (const line of [straight, tuck]) {
      assert.ok(line.falls >= forestBands.length, `${seed} ${line.line} falls`);
      assert.ok(line.score > safe.score + 30, `${seed} ${line.line}`);
    }
    // The powder edge goes round the bands but misses every gate and is
    // slower than the fast line even on the clock: not a shortcut.
    assert.equal(boundary.missed, whiteForest.gates.length);
    assert.ok(boundary.time > fast.time && boundary.score > safe.score);
    // The low line without its jumps strikes the rocks.
    assert.ok(run["no-jump"].falls >= forestBands.length);
    assert.ok(run["no-jump"].score > safe.score);
    const best = Object.values(run).sort((a, b) => a.score - b.score)[0];
    assert.ok(["fast", "over-cut"].includes(best.line), `${seed} best ${best.line}`);
    assert.equal(medal(fast.score, whiteForest.medals), "gold");
    assert.equal(medal(safe.score, whiteForest.medals), "silver");
    assert.equal(medal(boundary.score, whiteForest.medals), null);
  }
});

test("WHITE FOREST: the jump has a take-off window, too early or too late strikes (#153)", () => {
  const at = (offset) => ({
    ...whiteForest,
    routes: { ...whiteForest.routes, jumps: forestBands.map((z) => z - offset) },
  });
  for (const seed of seeds) {
    for (const offset of [9, 10, 11, 12])
      assert.equal(ride(at(offset), seed, "fast").falls, 0, `${seed} ${offset}`);
    for (const offset of [5, 19])
      assert.ok(ride(at(offset), seed, "fast").falls > 0, `${seed} ${offset}`);
  }
});

// SNOW GARDEN (#153 phase 3): the wide, gentle beginner course.
test("SNOW GARDEN is wide and gentle, its terrain continuous; NORTH RIDGE keeps 65 m (#153)", () => {
  const c = snowGarden;
  assert.equal(c.length, 1500);
  assert.equal(c.half, 90);
  assert.equal(northRidge.half, undefined);
  assert.equal(new Descent(147).half, 65);
  assert.equal(new Descent(147, {}, undefined, c).half, 90);
  for (const seed of seeds) {
    const drop = height(0, 0, seed, c.terrain) - height(0, c.length, seed, c.terrain);
    const ridge = height(0, 0, seed) - height(0, 1800, seed);
    // About 0.2 down the fall line, gentler than every other course.
    assert.ok(drop / c.length > 0.17 && drop / c.length < 0.23, `${seed} ${drop}`);
    assert.ok(drop / c.length < ridge / 1800 - 0.05);
    let steepest = 0,
      across = 0;
    for (let z = -100; z <= c.length + 300; z += 10)
      for (let x = -400; x < 400; x += 10) {
        const h = c.terrain(x, z, seed);
        steepest = Math.max(steepest, Math.abs(c.terrain(x, z + 10, seed) - h) / 10);
        if (Math.abs(x) <= 90)
          across = Math.max(across, Math.abs(c.terrain(x + 10, z, seed) - h) / 10);
      }
    assert.ok(steepest < 0.4, `${seed} steepest ${steepest}`);
    assert.ok(across < 0.2, `${seed} across ${across}`);
  }
});

test("SNOW GARDEN groves block the fall line with one clear alley and a way round (#153)", () => {
  const all = snowGarden.obstacles(147);
  for (const [k, z] of gardenGroves.entries()) {
    const rows = all.filter((o) => o.z >= z && o.z <= z + 5);
    const blocked = (x) => rows.some((o) => Math.abs(x - o.x) < o.radius + 0.42);
    // Straight down the middle meets a fir; the alley is clear for 4.5 m
    // around its centre, off the fall line on alternating sides.
    assert.ok(blocked(0), `grove ${z} centre`);
    const c = k % 2 ? -5 : 5;
    for (let x = c - 2.25; x <= c + 2.25; x += 0.05) assert.ok(!blocked(x), `grove ${z} alley ${x}`);
    // The safe line goes round at 26 m on the other side, far from the firs.
    const safe = snowGarden.routes.safe[2 * k].x;
    assert.ok(Math.sign(safe) === -Math.sign(c));
    assert.ok(rows.every((o) => Math.abs(o.x - safe) > 6), `grove ${z} way round`);
  }
  // Lone firs stand out on the wide snow, off every line and gate.
  for (const o of all.filter((o) => !gardenGroves.some((z) => o.z >= z && o.z <= z + 5)))
    assert.ok(Math.abs(o.x) >= 55 && Math.abs(o.x) + o.radius + 0.42 < 90, `${o.id}`);
});

test("every course: a strike sets the skier down clear of every other obstacle (#153)", () => {
  for (const course of [alpineExpress, whiteForest, snowGarden, frozenCanyon, heavensEdge])
    for (const seed of [147, 23]) {
      const all = course.obstacles(seed);
      for (const o of all)
        for (const side of [-1, 1])
          for (const dz of [-1, -0.5, 0, 0.5, 1]) {
            const x = o.x + side * (o.radius + 0.8),
              z = o.z + dz * (o.radius + 0.42);
            const trap = all.find(
              (p) => p !== o && Math.hypot(x - p.x, z - p.z) < p.radius + 0.42 + 0.05,
            );
            assert.equal(trap, undefined, `${course.id} ${o.id} ${side} ${dz} -> ${trap?.id}`);
          }
    }
});

test("a strike dead centre on the fall line still leads past the obstacle (#153)", () => {
  const rock = { id: 0, type: "rock", x: 0, z: 60, radius: 1.6, height: 3 };
  const flat = {
    ...northRidge,
    terrain: (_x, z) => 1000 - z * 0.3,
    obstacles: () => [rock],
    cracks: [],
    gates: [],
    length: 200,
  };
  const r = new Descent(147, {}, undefined, flat);
  r.start();
  while (r.phase === "skiing" && r.tick < 120 * 60) r.step({ steer: 0, tuck: true, brake: false });
  assert.equal(r.strikes, 1);
  assert.equal(r.phase, "finished");
});

test("SNOW GARDEN: every line finishes; the set lines never fall or strike (#153)", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds)
      for (const name of Object.keys(lines)) {
        const r = ride(snowGarden, seed, name, { assistance });
        assert.ok(r.finished, `${assistance} ${seed} ${name} within ${BUDGET} ticks`);
        assert.ok(r.falls <= 2 * gardenGroves.length + 2, `${assistance} ${seed} ${name} ${r.falls}`);
        if (["safe", "no-brake", "fast", "boundary"].includes(name)) {
          assert.equal(r.falls, 0, `${assistance} ${seed} ${name} falls`);
          assert.equal(r.strikes, 0, `${assistance} ${seed} ${name} strikes`);
        }
      }
});

test("SNOW GARDEN line comparison: the alley beats the way round; straight and the edge lose (#153)", () => {
  for (const seed of seeds) {
    const run = Object.fromEntries(
      Object.keys(lines).map((name) => [name, ride(snowGarden, seed, name)]),
    );
    const { straight, tuck, boundary, safe, fast } = run;
    for (const line of [safe, fast, run["no-brake"]]) assert.equal(line.missed, 0);
    assert.ok(fast.score < run["no-brake"].score && run["no-brake"].score < safe.score, `${seed}`);
    assert.ok(safe.score - fast.score > 3, `${seed} spread`);
    // Straight down hits a fir in every grove and loses to the way round.
    for (const line of [straight, tuck]) {
      assert.ok(line.strikes >= gardenGroves.length, `${seed} ${line.line} strikes`);
      assert.ok(line.score > safe.score + 20, `${seed} ${line.line}`);
    }
    // The wide edge misses every gate and is slower on the clock alone.
    assert.equal(boundary.missed, snowGarden.gates.length);
    assert.ok(boundary.time > fast.time && boundary.score > safe.score);
    const best = Object.values(run).sort((a, b) => a.score - b.score)[0];
    assert.ok(["fast", "over-cut"].includes(best.line), `${seed} best ${best.line}`);
    assert.equal(medal(fast.score, snowGarden.medals), "gold");
    assert.equal(medal(safe.score, snowGarden.medals), "silver");
    assert.equal(medal(boundary.score, snowGarden.medals), null);
    assert.equal(medal(straight.score, snowGarden.medals), null);
  }
});

test("SNOW GARDEN: the alley must be aimed at, 2.5 m off strikes (#153)", () => {
  const off = (d) => ({
    ...snowGarden,
    routes: {
      ...snowGarden.routes,
      fast: snowGarden.routes.fast.map((p) => ({ ...p, x: p.x + Math.sign(p.x) * d })),
    },
  });
  for (const seed of seeds) {
    assert.equal(ride(off(1.5), seed, "fast").strikes, 0, `${seed} 1.5`);
    assert.ok(ride(off(2.5), seed, "fast").strikes > 0, `${seed} 2.5`);
  }
});

test("SNOW GARDEN: the piste reaches 90 m; animals stay off the lines (#153)", () => {
  // Holding a hard turn carries the skier as far out as on NORTH RIDGE,
  // shifted by the 25 m of extra width: the guard and the edge move with
  // the half-width and nothing else changes.
  const reach = (course) => {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    let widest = 0;
    for (let t = 0; t < 3000 && r.phase === "skiing"; t++) {
      r.step({ steer: 1, tuck: true, brake: false });
      widest = Math.max(widest, Math.abs(r.x));
    }
    return widest;
  };
  const wide = reach(snowGarden),
    narrow = reach(northRidge);
  assert.ok(Math.abs(wide - narrow - 25) < 1, `${wide} ${narrow}`);
  assert.ok(wide < 90 && narrow < 65);
  const edge = new Descent(147, {}, undefined, snowGarden);
  const policy = lines.boundary(snowGarden, 147);
  edge.start();
  let widest = 0;
  while (edge.phase === "skiing" && edge.tick < BUDGET) {
    edge.step(policy(edge));
    widest = Math.max(widest, Math.abs(edge.x));
  }
  assert.equal(edge.phase, "finished");
  assert.ok(widest > 80, `${widest}`);
  for (const a of snowGarden.animals) {
    // Near enough to be seen from the lines, with room to run off outward.
    assert.ok(Math.abs(a.x) >= 18 && Math.abs(a.x) < 60, `${a.kind} ${a.x}`);
    for (const o of snowGarden.obstacles())
      assert.ok(Math.hypot(a.x - o.x, a.z - o.z) > 6, `${a.kind} tree ${o.x},${o.z}`);
    if (a.kind === "deer")
      assert.ok(
        snowGarden.animals.some(
          (b) => b !== a && b.kind === "deer" && Math.hypot(a.x - b.x, a.z - b.z) < 12,
        ),
        `deer ${a.z} alone`,
      );
    for (const g of snowGarden.gates)
      assert.ok(Math.hypot(a.x - g.x, a.z - g.z) > 25, `${a.kind} gate ${g.z}`);
    for (const p of [...snowGarden.routes.safe, ...snowGarden.routes.fast])
      assert.ok(Math.hypot(a.x - p.x, a.z - p.z) > 8, `${a.kind} route ${p.z}`);
  }
});

// FROZEN CANYON (#153 phase 6): the ground winds; nothing on it may trap.
test("FROZEN CANYON winds between walls that bank up on both sides, without a seam (#153)", () => {
  const c = frozenCanyon;
  assert.equal(c.length, 1950);
  assert.equal(canyonBends.length, 7);
  for (const seed of seeds) {
    const drop = height(0, 0, seed, c.terrain) - height(0, c.length, seed, c.terrain);
    assert.ok(drop / c.length > 0.36 && drop / c.length < 0.4, `${seed} ${drop}`);
    let steepest = 0;
    for (let z = -100; z <= c.length + 300; z += 10)
      for (let x = -400; x < 400; x += 10) {
        const h = c.terrain(x, z, seed);
        // The way down is never uphill, on the floor or on a wall.
        if (Math.abs(x) <= 70) assert.ok(c.terrain(x, z + 10, seed) < h - 0.7, `${seed} ${x},${z}`);
        steepest = Math.max(steepest, Math.abs(c.terrain(x + 10, z, seed) - h) / 10);
      }
    assert.ok(steepest > 0.7 && steepest < 1.1, `${seed} ${steepest}`);
    // At each bend the floor lies to its side and the walls stand over it.
    for (const [k, z] of canyonBends.entries()) {
      const mid = canyonCentre(z);
      assert.equal(Math.sign(mid), k % 2 ? -1 : 1);
      assert.ok(Math.abs(mid) >= 20);
      const at = (x) => height(x, z, seed, c.terrain);
      assert.ok(Math.abs(at(mid + 10) - at(mid - 10)) < 1);
      for (const side of [-1, 1]) assert.ok(at(mid + side * 52) - at(mid) > 15, `${z} ${side}`);
    }
  }
});

test("FROZEN CANYON: stopped anywhere, a skier gets going again hands off (#153)", () => {
  const open = { ...frozenCanyon, obstacles: () => [], cracks: [] };
  const r = new Descent(147, {}, undefined, open);
  for (let z = 100; z < 1900; z += 15)
    for (let x = -64; x <= 64; x += 4) {
      r.start();
      r.x = x;
      r.z = z;
      r.y = r.ground(x, z);
      while (r.z < z + 15 && r.tick < 120 * 10) r.step({ steer: 0, tuck: false, brake: false });
      assert.ok(r.z >= z + 15, `stuck at ${x},${z}`);
    }
});

test("FROZEN CANYON bends: pillars close the straight line, a crevasse the inside, the outside is open (#153)", () => {
  const all = frozenCanyon.obstacles(147);
  for (const [k, z] of canyonBends.entries()) {
    const s = k % 2 ? -1 : 1,
      rows = all.filter((o) => o.z >= z && o.z <= z + 8),
      crack = frozenCanyon.cracks[k];
    const blocked = (x) => rows.some((o) => Math.abs(x - o.x) < o.radius + 0.42);
    // u runs outward from the middle of the mountain, over the bend.
    const inner = s > 0 ? crack.left : -crack.right,
      outer = s > 0 ? crack.right : -crack.left;
    for (let u = -10; u <= inner - 1.5; u += 0.05) assert.ok(blocked(s * u), `bend ${z} gap at ${u}`);
    assert.ok(outer - inner >= 12, `bend ${z} crevasse`);
    // The way round: at least 15 m of floor beside the crevasse.
    const wide = Math.abs(canyonCentre(z)) + 17 - outer;
    assert.ok(wide >= 15, `bend ${z} ${wide}`);
    for (let u = inner; u < 60; u += 0.5) assert.ok(!blocked(s * u), `bend ${z} ${u}`);
  }
});

test("FROZEN CANYON: every line finishes; the set lines never fall, strike or drop (#153)", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds)
      for (const name of Object.keys(lines)) {
        const r = ride(frozenCanyon, seed, name, { assistance }),
          at = `${assistance} ${seed} ${name}`;
        assert.ok(r.finished, `${at} within ${BUDGET} ticks`);
        // Two rows of pillars a bend, one strike each, and a little more
        // for the line that aims at them.
        assert.ok(r.falls <= (name === "crash" ? 3 : 2) * canyonBends.length, `${at} ${r.falls}`);
        if (["safe", "no-brake", "fast", "over-cut"].includes(name))
          assert.equal(r.falls + r.strikes + r.drops, 0, at);
      }
});

test("FROZEN CANYON line comparison: over the crevasse or round it; straight and the walls lose (#153)", () => {
  for (const seed of seeds) {
    const run = Object.fromEntries(
      Object.keys(lines).map((name) => [name, ride(frozenCanyon, seed, name)]),
    );
    const { straight, tuck, boundary, safe, fast } = run;
    for (const line of [safe, fast, run["no-brake"]]) assert.equal(line.missed, 0);
    assert.ok(fast.score < run["no-brake"].score - 5, `${seed} jump`);
    assert.ok(safe.score - fast.score > 10, `${seed} spread`);
    for (const line of [straight, tuck]) {
      assert.ok(line.strikes >= canyonBends.length, `${seed} ${line.line}`);
      assert.ok(line.score > safe.score + 30, `${seed} ${line.line}`);
    }
    // Along the rim: past every gate, and slower than the fast line anyway.
    assert.equal(boundary.missed, frozenCanyon.gates.length);
    assert.ok(boundary.time > fast.time + 5 && boundary.score > safe.score);
    // The inside without the jump falls into every crevasse.
    assert.equal(run["no-jump"].drops, canyonBends.length);
    assert.ok(run["no-jump"].score > safe.score);
    const best = Object.values(run).sort((a, b) => a.score - b.score)[0];
    assert.ok(["fast", "over-cut"].includes(best.line), `${seed} best ${best.line}`);
    assert.equal(medal(fast.score, frozenCanyon.medals), "gold");
    assert.equal(medal(safe.score, frozenCanyon.medals), "silver");
    for (const line of [boundary, straight]) assert.equal(medal(line.score, frozenCanyon.medals), null);
  }
});

test("FROZEN CANYON: the jump has a take-off window, too early or too late drops (#153)", () => {
  const at = (offset) => ({
    ...frozenCanyon,
    routes: { ...frozenCanyon.routes, jumps: canyonBends.map((z) => z - offset) },
  });
  for (const seed of seeds) {
    for (const offset of [2, 5, 9, 14])
      assert.equal(ride(at(offset), seed, "fast").drops, 0, `${seed} ${offset}`);
    for (const offset of [-1, 27])
      assert.ok(ride(at(offset), seed, "fast").drops > 0, `${seed} ${offset}`);
  }
});

// HEAVEN'S EDGE (#153 phase 6): crests above the clouds.
test("HEAVEN'S EDGE: two crests between level saddles, hollows that rise to the next one (#153)", () => {
  const c = heavensEdge;
  assert.equal(c.length, 2150);
  for (const seed of seeds) {
    const at = (x, z) => height(x, z, seed, c.terrain);
    for (let z = -100; z <= c.length + 200; z += 10)
      for (let x = -80; x <= 80; x += 10)
        assert.ok(c.terrain(x, z + 10, seed) < c.terrain(x, z, seed), `${seed} uphill at ${x},${z}`);
    // At a saddle the snow is level from side to side: the way back on.
    for (const z of edgeSaddles)
      for (let x = -80; x <= 80; x += 10) assert.ok(Math.abs(at(x, z) - at(0, z)) < 1.2, `${z} ${x}`);
    // Half way between, both crests stand well over what lies outside them.
    for (const z of edgeKickers.map((k) => k + 20)) {
      const { narrow, broad } = edgeCrests(z),
        side = Math.sign(broad);
      assert.ok(Math.abs(broad - narrow) > 30);
      assert.ok(at(narrow, z) - at(-side * 50, z) > 9, `${seed} ${z} narrow`);
      assert.ok(at(broad, z) - at(side * 76, z) > 9, `${seed} ${z} broad`);
    }
    // The clouds begin past the boundary.
    assert.ok(at(0, 460) - at(180, 460) > 15);
  }
});

test("HEAVEN'S EDGE: stopped anywhere, a skier gets going again hands off (#153)", () => {
  const open = { ...heavensEdge, obstacles: () => [], cracks: [] };
  const r = new Descent(147, {}, undefined, open);
  for (let z = 100; z < 2100; z += 15)
    for (let x = -79; x <= 79; x += 5) {
      r.start();
      r.x = x;
      r.z = z;
      r.y = r.ground(x, z);
      while (r.z < z + 15 && r.tick < 120 * 10) r.step({ steer: 0, tuck: false, brake: false });
      assert.ok(r.z >= z + 15, `stuck at ${x},${z}`);
    }
});

test("HEAVEN'S EDGE: every line finishes; the set lines never fall, strike or drop (#153)", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds)
      for (const name of Object.keys(lines)) {
        const r = ride(heavensEdge, seed, name, { assistance }),
          at = `${assistance} ${seed} ${name}`;
        assert.ok(r.finished, `${at} within ${BUDGET} ticks`);
        assert.ok(r.falls + r.drops <= 2 * edgeSaddles.length, `${at} ${r.falls}`);
        if (["safe", "no-brake", "fast", "over-cut"].includes(name)) {
          assert.equal(r.falls + r.strikes + r.drops, 0, at);
          if (name !== "over-cut") assert.equal(r.missed, 0, at);
        }
      }
});

test("HEAVEN'S EDGE line comparison: the narrow crest beats the broad one; straight and the edge lose (#153)", () => {
  for (const seed of seeds) {
    const run = Object.fromEntries(
      Object.keys(lines).map((name) => [name, ride(heavensEdge, seed, name)]),
    );
    const { straight, tuck, boundary, safe, fast } = run;
    assert.ok(fast.score < run["no-brake"].score - 8, `${seed} jump`);
    assert.ok(run["no-brake"].score < safe.score, `${seed}`);
    // The kickers throw higher than anything on the other courses, and the
    // landing stays under what a skier can take.
    assert.ok(fast.air > 3.5 && fast.impact < 9, `${seed} ${fast.air} ${fast.impact}`);
    for (const line of [straight, tuck, boundary]) {
      assert.ok(line.missed >= 5 && line.score > safe.score, `${seed} ${line.line} ${line.score}`);
      assert.equal(medal(line.score, heavensEdge.medals), null, `${seed} ${line.line}`);
    }
    assert.equal(medal(fast.score, heavensEdge.medals), "gold");
    assert.equal(medal(safe.score, heavensEdge.medals), "silver");
  }
});

test("HEAVEN'S EDGE gap: over it with a jump at the lip, tucked or not; rolling in drops (#153)", () => {
  const z0 = edgeKickers[1];
  const over = (tuck, offset, seed) => {
    const r = new Descent(seed, {}, undefined, heavensEdge);
    r.start();
    r.z = z0 - 75;
    r.x = edgeCrests(r.z).narrow;
    r.y = r.ground(r.x, r.z);
    r.speed = tuck ? 33 : 26;
    let jumped = false;
    while (r.z < z0 + 70 && r.tick < 1200) {
      const x = edgeCrests(r.z + 25).narrow,
        jump = !jumped && r.z >= z0 + offset;
      jumped ||= jump;
      r.step({ steer: Math.max(-1, Math.min(1, (Math.atan2(x - r.x, 25) - r.heading) * 3)), tuck, brake: false, jump });
    }
    return r;
  };
  for (const seed of seeds) {
    for (const tuck of [true, false])
      for (const offset of [-9, -7, -5, -3, -1]) {
        const r = over(tuck, offset, seed);
        assert.equal(r.falls + r.drops, 0, `${seed} ${tuck} ${offset}`);
      }
    assert.ok(over(false, 999, seed).drops > 0, `${seed} rolled in`);
  }
});

// #153 phase 4: weather and time of day.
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

test("ride map: every course's marks lie where the run meets them; gates read passed, missed, next, later", () => {
  const { courseMarks, gateState, MARGIN } = core;
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => gateState(i, 2, [1])),
    ["passed", "missed", "next", "later"],
  );
  for (const course of core.courses) {
    const r = new Descent(147, {}, undefined, course),
      m = courseMarks(r, course);
    assert.equal(m.length, course.length);
    assert.equal(m.half, r.half);
    assert.equal(m.gates.length, course.gates.length);
    assert.equal(m.sights.length, course.sights.length);
    // Nothing within the boundary is left off.
    const inside = r.obstacles.filter((o) => Math.abs(o.x) <= r.half);
    const at = new Set([...m.rocks, ...m.trees].map((p) => `${p.x},${p.z}`));
    for (const o of inside) assert.ok(at.has(`${o.x},${o.z}`), `${course.id} ${o.id}`);
    for (const p of [...m.gates, ...m.sights, ...m.rocks, ...m.trees])
      assert.ok(Math.abs(p.x) <= m.half + MARGIN && p.z <= course.length, `${course.id} off the map`);
    for (const c of m.cracks) assert.ok(c.left < c.right && c.right <= m.half);
  }
});

test("3D map: the name pins stay on the map, apart from each other and off the switch", () => {
  const { placePins } = core;
  const [width, height] = [285, 150];
  const corner = { left: 197, top: 0, w: 88, h: 44 };
  const over = (a, b) =>
    Math.min(a.left + a.w, b.left + b.w) > Math.max(a.left, b.left) &&
    Math.min(a.top + a.h, b.top + b.h) > Math.max(a.top, b.top);
  // Four skiers a few pixels apart, anywhere on the map: also in its corners.
  for (let x = 5; x < width; x += 20)
    for (let y = 5; y < height; y += 15) {
      const spots = ["you", "falcon", "fox", "swan"].map((id, i) => ({
        id,
        x: x + i * 3,
        y: y - i,
        w: 62,
        h: 22,
      }));
      const pins = placePins(spots, width, height, [corner]);
      assert.equal(pins.length, spots.length);
      pins.forEach((p, i) => {
        assert.ok(p.left >= 0 && p.top >= 0 && p.left + p.w <= width && p.top + p.h <= height);
        for (const q of [corner, ...pins.slice(0, i)]) assert.ok(!over(p, q), `${x},${y} pin ${i}`);
      });
    }
});

test("the way skied so far is the recorded one, from the start to the skier", () => {
  const r = new Descent(147),
    tape = new core.Recorder();
  const input = { steer: 0.2, tuck: false, brake: false };
  r.start();
  for (let i = 0; i < 1201; i++) {
    r.step(input);
    tape.sample(r, input);
  }
  const way = tape.path();
  assert.equal(way.length, 101);
  assert.ok(way[0].z < 1);
  assert.ok(Math.abs(way.at(-1).z - r.z) < 0.01 && Math.abs(way.at(-1).x - r.x) < 0.01);
});
