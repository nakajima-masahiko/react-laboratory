// #153 (skeleton and IK): the full course's jointed skier, measured. The
// pose is drawing only, so these check that the joints never break: bones
// keep their length, knees bend forward and never lock straight, the boots
// stay on the skis, poles stay out of the snow, and each state sits in its
// set range. The angles are settings for this skier, not human norms.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, BUDGET } from "./course-lines.mjs";

const { solvePose, BONES, courses, Rhythm } = core;
const deg = (r) => (r * 180) / Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(...a);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const base = {
  lean: 0,
  flex: 0,
  tuck: 0,
  brake: 0,
  aloft: 0,
  camber: 0,
  plant: [0, 0],
  twist: 0,
};
const pose = (over) => solvePose({ ...base, ...over });

// Every joint check, for one pose.
function joints(p, label) {
  const close = (got, want, what) =>
    assert.ok(Math.abs(got - want) < 1e-6, `${label}: ${what} ${got} vs ${want}`);
  p.legs.forEach((l, i) => {
    close(len(sub(l.knee, l.hip)), BONES.thigh, `thigh ${i}`);
    close(len(sub(l.ankle, l.knee)), BONES.shin, `shin ${i}`);
    // Short of straight, with a margin, so the knee never snaps through.
    assert.ok(len(sub(l.ankle, l.hip)) <= (BONES.thigh + BONES.shin) * 0.971, `${label}: leg ${i} reach`);
    assert.ok(p.angles.knee[i] > 0.35, `${label}: knee ${i} ${deg(p.angles.knee[i])}`);
    // The knee is in front of the hip-ankle line, over its own ski.
    const mid = l.hip.map((h, k) => (h + l.ankle[k]) / 2);
    assert.ok(dot(sub(l.knee, mid), l.forward) > 0, `${label}: knee ${i} bends back`);
    // Shin tilted forward in the boot, never back, and no further forward
    // than a boot flexes (the deepest case is a tuck and snowplough at
    // once on a hard edge).
    assert.ok(p.angles.shin[i] > 0.1 && p.angles.shin[i] < 1, `${label}: shin ${i} ${deg(p.angles.shin[i])}`);
    // The hip is above the knee and the knee above the ankle.
    assert.ok(l.hip[1] > l.knee[1] && l.knee[1] > l.ankle[1], `${label}: leg ${i} order`);
  });
  p.arms.forEach((a, i) => {
    close(len(sub(a.elbow, a.shoulder)), BONES.upperArm, `upper arm ${i}`);
    close(len(sub(a.hand, a.elbow)), BONES.forearm, `forearm ${i}`);
    close(len(sub(a.tip, a.hand)), BONES.pole, `pole ${i}`);
    assert.ok(a.tip[1] >= 0.03 - 1e-6, `${label}: pole ${i} in the snow ${a.tip[1]}`);
  });
  for (const v of [p.pelvis.at, ...p.legs.flatMap((l) => [l.hip, l.knee]), ...p.arms.flatMap((a) => [a.elbow, a.hand, a.tip])])
    assert.ok(v.every(Number.isFinite), `${label}: finite`);
}

test("pose: bones keep their length and knees bend forward over a sweep of inputs", () => {
  let n = 0;
  // The engine edges at most about 1.05 rad (steer 1, full pressure).
  for (const lean of [-1.1, -0.9, -0.4, 0, 0.4, 0.9, 1.1])
    for (const flex of [-0.12, 0.2, 0.45, 0.65])
      for (const tuck of [0, 0.5, 1])
        for (const brake of [0, 1])
          for (const aloft of [0, 1])
            for (const camber of [-0.25, 0, 0.25])
              for (const [plant, twist] of [[[0, 0], 0], [[1, 0], 0.55], [[0, 1], -0.55]]) {
                joints(pose({ lean, flex, tuck, brake, aloft, camber, plant, twist }), JSON.stringify({ lean, flex, tuck, brake, aloft, camber, twist }));
                n++;
              }
  for (const cheer of [0, 0.5, 1]) joints(pose({ cheer }), `cheer ${cheer}`);
  assert.ok(n > 3000);
});

test("pose: the boots stay on the skis whatever the body does", () => {
  // Ankles depend on the skis only (edge, side slope, snowplough), not on
  // the knee bend, tuck or poles: no foot slides on the ski.
  for (const lean of [-0.8, 0, 0.8])
    for (const brake of [0, 1]) {
      const ref = pose({ lean, brake });
      for (const over of [{ flex: 0.5 }, { tuck: 1 }, { plant: [1, 1] }, { aloft: 1 }, { twist: 0.5 }]) {
        const p = pose({ lean, brake, ...over });
        p.legs.forEach((l, i) => assert.ok(len(sub(l.ankle, ref.legs[i].ankle)) < 1e-9));
      }
    }
});

test("pose: each state sits in its set range (degrees)", () => {
  const stand = pose({});
  const a = stand.angles;
  // Upright: a soft knee, the shin leaning into the boot.
  for (const i of [0, 1]) {
    assert.ok(deg(a.knee[i]) > 25 && deg(a.knee[i]) < 45, `stand knee ${deg(a.knee[i])}`);
    assert.ok(deg(a.shin[i]) > 10 && deg(a.shin[i]) < 25, `stand shin ${deg(a.shin[i])}`);
  }
  assert.ok(Math.abs(stand.pelvis.at[0]) < 1e-9 && Math.abs(stand.pelvis.roll) < 1e-9);
  // Tuck: knees near a right angle, trunk well forward, hips low and back,
  // hands in front of the knees, poles back under the arms.
  const tuck = pose({ flex: 0.25, tuck: 1 });
  for (const i of [0, 1]) assert.ok(deg(tuck.angles.knee[i]) > 85 && deg(tuck.angles.knee[i]) < 110);
  assert.ok(deg(tuck.angles.trunkPitch) > 55 && deg(tuck.angles.trunkPitch) < 80);
  assert.ok(tuck.pelvis.at[1] < stand.pelvis.at[1] - 0.2 && tuck.pelvis.at[2] < stand.pelvis.at[2]);
  for (const [i, arm] of tuck.arms.entries()) {
    assert.ok(arm.hand[2] > tuck.legs[i].knee[2] - 0.05, "hands in front of the knees");
    assert.ok(arm.tip[2] < arm.hand[2] - 1, "poles back under the arms");
  }
  // The head comes up: it bends forward far less than the trunk.
  for (const p of [stand, tuck]) assert.ok(p.angles.headPitch < p.angles.trunkPitch * 0.5);
  // Turn: the outside leg long, the inside leg bent; legs lean in more
  // than the trunk (angulation); the inside hip lower.
  const turn = pose({ lean: 0.9, flex: 0.21 });
  const [left, right] = turn.angles.knee; // +x is inside for a positive lean
  assert.ok(deg(right) > deg(left) + 15, `inside ${deg(right)} outside ${deg(left)}`);
  assert.ok(turn.angles.legIncline > turn.angles.trunkRoll + 0.05 && turn.angles.trunkRoll > 0.1);
  assert.ok(turn.legs[1].hip[1] < turn.legs[0].hip[1]);
  // Mirror image for the other turn.
  const other = pose({ lean: -0.9, flex: 0.21 });
  assert.ok(Math.abs(other.angles.knee[0] - right) < 1e-9 && Math.abs(other.angles.knee[1] - left) < 1e-9);
  assert.ok(Math.abs(other.angles.legIncline + turn.angles.legIncline) < 1e-9);
  // Snowplough: knees drawn in towards each other.
  const plough = pose({ brake: 1 });
  assert.ok(plough.legs[1].knee[0] - plough.legs[0].knee[0] < plough.legs[1].ankle[0] - plough.legs[0].ankle[0]);
  // The planted pole reaches forward, the other trails.
  const plant = pose({ lean: 0.9, plant: [0, 1] });
  assert.ok(plant.arms[1].tip[2] > plant.arms[1].hand[2] && plant.arms[0].tip[2] < plant.arms[0].hand[2]);
  // Finish: hands above the head.
  const cheer = pose({ cheer: 1 });
  for (const arm of cheer.arms) assert.ok(arm.hand[1] > cheer.arms[0].shoulder[1] + 0.3);
});

test("pose: small input steps move the joints a little, with no flips", () => {
  let previous;
  for (let lean = -1.1; lean <= 1.1; lean += 0.01)
    for (const tuck of [0, 1]) {
      const p = pose({ lean, flex: Math.abs(lean) * 0.23, tuck });
      if (previous?.[tuck]) {
        const q = previous[tuck];
        p.legs.forEach((l, i) => assert.ok(len(sub(l.knee, q.legs[i].knee)) < 0.02, `knee jump at ${lean}`));
        p.arms.forEach((a, i) => assert.ok(len(sub(a.elbow, q.arms[i].elbow)) < 0.02, `elbow jump at ${lean}`));
      }
      previous = { ...previous, [tuck]: p };
    }
});

// The scene's reading of the run, frame by frame.
const read = (r, input) => {
  const n = r.surface(r.x, r.z).normal;
  return {
    lean: r.edgeAngle * Math.min(1, r.speed / 9),
    heading: r.heading,
    speed: r.speed,
    grounded: r.grounded,
    height: r.y - r.ground(r.x, r.z),
    airTime: r.airTime,
    fallen: r.fallRemaining > 0,
    tuck: input.tuck,
    brake: input.brake,
    camber: r.grounded
      ? Math.atan2(n.z * Math.sin(r.heading) - n.x * Math.cos(r.heading), n.y)
      : 0,
    lowMotion: r.options.lowMotion,
  };
};

for (const course of courses)
  for (const name of ["safe", "fast"])
    test(`rhythm: every frame of the ${name} line on ${course.id} keeps the joints whole and smooth`, () => {
      const r = new core.Descent(147, {}, undefined, course);
      const policy = lines[name](course);
      const rhythm = new Rhythm();
      r.start();
      let q,
        frames = 0,
        time = 0;
      while (r.phase === "skiing" && r.tick < BUDGET) {
        const input = policy(r);
        r.step(input);
        if (r.tick % 2) continue; // 60 frames a second
        const p = solvePose(rhythm.update(read(r, input), r.time - time));
        time = r.time;
        joints(p, `${course.id} tick ${r.tick}`);
        // No joint moves faster than 6 m/s against the skis: no snapping,
        // through take-offs, landings, tucks and pole plants alike.
        if (q) {
          const jump = Math.max(
            ...p.legs.flatMap((l, i) => [len(sub(l.knee, q.legs[i].knee)), len(sub(l.hip, q.legs[i].hip))]),
            ...p.arms.flatMap((a, i) => [len(sub(a.elbow, q.arms[i].elbow)), len(sub(a.hand, q.arms[i].hand))]),
          );
          assert.ok(jump < 0.1, `${course.id} tick ${r.tick}: ${jump}`);
        }
        q = p;
        frames++;
      }
      assert.equal(r.phase, "finished", course.id);
      assert.ok(frames > 1000);
    });

// A scripted skier: lean and heading as given functions of time.
const FRAME = 1 / 60;
const still = {
  lean: 0, heading: 0, speed: 14, grounded: true, height: 0, airTime: 0,
  fallen: false, tuck: false, brake: false, camber: 0, lowMotion: false,
};
const play = (seconds, at) => {
  const rhythm = new Rhythm(), out = [];
  for (let i = 0; i <= seconds * 60; i++) {
    const t = i * FRAME, state = { ...still, ...at(t) };
    const input = rhythm.update(state, i ? FRAME : 0);
    out.push({ t, state, input, pose: solvePose(input), plants: rhythm.plants });
  }
  return { out, rhythm };
};
// Linked turns, 3 s each way: the lean leads the heading by a quarter.
const W = Math.PI / 3;
const linked = (t) => ({ lean: 0.8 * Math.sin(W * t), heading: -0.6 * Math.cos(W * t) });
const height = (f) => f.pose.pelvis.at[1];
const most = (list, by) => list.reduce((a, b) => (by(b) > by(a) ? b : a));

test("rhythm: up and light at the edge change, down through the turn, height after lean", () => {
  const { out } = play(12, linked);
  // One turn, from the change at 6 s to the next at 9 s.
  const turn = out.filter((f) => f.t >= 5.7 && f.t < 8.7);
  const top = most(turn, height), low = most(turn, (f) => -height(f)), edge = most(turn, (f) => f.state.lean);
  assert.ok(Math.abs(top.t - 6) < 0.3, `highest at ${top.t}`);
  assert.ok(height(top) - height(low) > 0.08, `travel ${height(top) - height(low)}`);
  assert.ok(low.t - edge.t > 0.05 && low.t - edge.t < 0.6, `lowest ${low.t}, lean peak ${edge.t}`);
});

test("rhythm: one touch of the inside pole per turn, at the edge change", () => {
  const { out, rhythm } = play(12.5, linked);
  assert.equal(rhythm.plants, 5);
  for (let i = 1; i < out.length; i++)
    if (out[i].plants > out[i - 1].plants) {
      const start = out[i];
      const off = Math.abs(start.t / 3 - Math.round(start.t / 3)) * 3;
      assert.ok(off < 0.25, `plant at ${start.t}`);
      const touch = most(out.slice(i, i + 40), (f) => Math.max(...f.input.plant));
      const side = touch.input.plant[1] > touch.input.plant[0] ? 1 : 0;
      assert.equal(side, touch.state.lean > 0 ? 1 : 0, "inside pole");
      const arm = touch.pose.arms[side];
      assert.ok(arm.tip[1] < 0.12, `tip ${arm.tip[1]} off the snow`);
      assert.ok(arm.tip[2] > arm.hand[2], "ahead of the hand");
    }
  // Running straight, tucked or braking, the poles stay put; and a turn let
  // run out to straight does not plant for a turn that never comes.
  for (const over of [{ lean: 0 }, { tuck: true }, { brake: true }, { grounded: false }, { speed: 2 }, { lowMotion: true }])
    assert.equal(play(6, (t) => ({ ...linked(t), ...over })).rhythm.plants, 0, JSON.stringify(over));
  const once = play(5, (t) => ({ lean: t < 1.5 ? 0.8 * (1 - Math.exp(-t * 6)) : 0.8 * Math.exp(-(t - 1.5) * 6) }));
  assert.equal(once.rhythm.plants, 1);
});

test("rhythm: the chest stays nearer the fall line than the skis, and the head leads", () => {
  for (const heading of [-0.6, 0.6]) {
    const { chestYaw, headYaw } = play(2, () => ({ heading })).out.at(-1).pose.angles;
    // Against the skis the chest turns back towards the fall line.
    assert.ok(chestYaw * heading < 0 && Math.abs(chestYaw) > 0.2, `chest ${chestYaw}`);
    assert.ok(Math.abs(heading + chestYaw) < Math.abs(heading) * 0.6);
    assert.ok(Math.abs(headYaw) < Math.abs(chestYaw), `head ${headYaw}`);
  }
});

test("rhythm: legs fold in the air, reach for the snow, then give on landing", () => {
  // A 0.9 s flight from 1 s, 1 m high at its peak.
  const flight = (len) => (t) => {
    const u = (t - 1) / len;
    return u > 0 && u < 1 ? { grounded: false, height: 4 * u * (1 - u) * Math.min(1, len), airTime: t - 1 } : {};
  };
  const { out } = play(4, flight(0.9));
  const knee = (t) => out[Math.round(t * 60)].pose.angles.knee[0];
  assert.ok(knee(1.45) > knee(0.9) + 0.3, "folds");
  assert.ok(knee(1.88) < knee(1.45) - 0.1, "reaches");
  const deep = most(out.filter((f) => f.t > 1.9), (f) => f.pose.angles.knee[0]);
  assert.ok(deep.t > 1.95 && deep.t < 2.15, `deepest at ${deep.t}`);
  assert.ok(deep.pose.angles.knee[0] > knee(0.9) + 0.5, "gives");
  assert.ok(Math.abs(knee(3) - knee(0.9)) < 0.05, "stands back up");
  // A longer flight lands deeper; low motion lands without the dip.
  const sink = (len, over) => most(play(4, (t) => ({ ...flight(len)(t), ...over })).out.filter((f) => f.t > 1.1 + len), (f) => f.input.flex).input.flex;
  assert.ok(sink(0.9) > sink(0.4) + 0.1);
  assert.ok(sink(0.9, { lowMotion: true }) < 0.1);
});

test("rhythm: a pause freezes the pose, and the frame rate hardly matters", () => {
  const rhythm = new Rhythm();
  let last;
  for (let i = 0; i < 200; i++) last = rhythm.update({ ...still, ...linked(i * FRAME) }, FRAME);
  assert.deepEqual(rhythm.update({ ...still, ...linked(199 * FRAME) }, 0), last);
  const at = (fps) => {
    const r = new Rhythm(), heights = [];
    for (let i = 0; i <= 6 * fps; i++) {
      const p = solvePose(r.update({ ...still, ...linked(i / fps) }, i ? 1 / fps : 0));
      if (i % (fps / 10) === 0) heights.push(p.pelvis.at[1]);
    }
    return heights;
  };
  const a = at(120), b = at(30);
  a.forEach((h, i) => assert.ok(Math.abs(h - b[i]) < 0.03, `${i / 10} s: ${h} vs ${b[i]}`));
});
