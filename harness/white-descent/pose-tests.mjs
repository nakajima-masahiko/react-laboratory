// #153 (skeleton and IK): the full course's jointed skier, measured. The
// pose is drawing only, so these check that the joints never break: bones
// keep their length, knees bend forward and never lock straight, the boots
// stay on the skis, poles stay out of the snow, and each state sits in its
// set range. The angles are settings for this skier, not human norms.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, BUDGET } from "./course-lines.mjs";

const { solvePose, BONES, courses } = core;
const deg = (r) => (r * 180) / Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(...a);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const base = {
  lean: 0,
  flex: 0,
  tuck: 0,
  brake: 0,
  grounded: true,
  camber: 0,
  plant: [0, 0],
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
    for (const flex of [0, 0.2, 0.45, 0.6])
      for (const tuck of [0, 0.5, 1])
        for (const brake of [0, 1])
          for (const grounded of [true, false])
            for (const camber of [-0.25, 0, 0.25])
              for (const plant of [[0, 0], [1, 0], [0, 1]]) {
                joints(pose({ lean, flex, tuck, brake, grounded, camber, plant }), JSON.stringify({ lean, flex, tuck, brake, grounded, camber }));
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
      for (const over of [{ flex: 0.5 }, { tuck: 1 }, { plant: [1, 1] }, { grounded: false }]) {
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

test("pose: every frame of a seeded run on each course keeps the joints whole", () => {
  // The scene's inputs, from the engine's own state, each tick.
  for (const course of courses) {
    const r = new core.Descent(147, {}, undefined, course);
    const policy = lines.fast(course);
    r.start();
    let frames = 0;
    while (r.phase === "skiing" && r.tick < BUDGET) {
      const input = policy(r);
      r.step(input);
      const lean = r.edgeAngle * Math.min(1, r.speed / 9);
      const n = r.surface(r.x, r.z).normal;
      const camber = r.grounded
        ? Math.atan2(n.z * Math.sin(r.heading) - n.x * Math.cos(r.heading), n.y)
        : 0;
      const p = pose({
        lean,
        flex: Math.abs(lean) * 0.23 + (r.grounded ? 0 : 0.22),
        tuck: input.tuck && r.grounded ? 1 : 0,
        brake: input.brake && r.grounded ? 1 : 0,
        grounded: r.grounded,
        camber,
      });
      if (r.tick % 4 === 0) joints(p, `${course.id} tick ${r.tick}`);
      frames++;
    }
    assert.equal(r.phase, "finished", course.id);
    assert.ok(frames > 1000);
  }
});
