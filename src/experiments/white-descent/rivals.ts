import type { Course } from "./courses";
import { Descent, type Input } from "./engine";
import { GATE_PENALTY } from "./trial";

// AI skiers (#153 phase 5). Each one is a Descent of its own: the player's
// engine, course, snow and seed, driven only through Input. A rival is
// stepped once per step of the player's run, so a pause, a retry or the
// manual clock needs no special case, and the same seed gives the same race.
// They touch nobody: no contact between skiers. Only in a half-pipe they run
// into the animals the player sees there, and lose speed as the player does
// (field.ts).
export type RivalId = "falcon" | "swan" | "fox";
export type Rival = {
  name: string;
  note: string;
  // Jacket.
  colour: string;
  // Where it stands on the start line (m from the centre).
  lane: number;
  // Top speed it allows itself, as a share of the course's tucked limit.
  pace: number;
  // The course's intended line it takes, over the low rocks or round them.
  line: "safe" | "fast";
  // Metres it cuts towards the next turn at a gate.
  lead: number;
  // How hard it steers, and how far off its line it still holds the tuck.
  steer: number;
  tuck: number;
  // Sideways acceleration (m/s²) it accepts in the turn ahead; it brakes
  // before a turn that asks for more.
  grip: number;
};
export const rivals: Record<RivalId, Rival> = {
  falcon: {
    name: "Falcon",
    note: "最速。クローチで攻め、岩は跳ぶ",
    colour: "#7a1fa2",
    lane: -5,
    pace: 0.97,
    line: "fast",
    lead: 2,
    steer: 4,
    tuck: 0.6,
    grip: 40,
  },
  fox: {
    name: "Fox",
    note: "近道とジャンプが得意。曲がる前に減速",
    colour: "#f2b01e",
    lane: 5,
    pace: 0.82,
    line: "fast",
    lead: 1.5,
    steer: 3.4,
    tuck: 0.3,
    grip: 12,
  },
  swan: {
    name: "Swan",
    note: "大きな弧でなめらかに。安全なライン",
    colour: "#12a5a0",
    lane: 10,
    pace: 0.67,
    line: "safe",
    lead: 0,
    steer: 2.3,
    tuck: 0.12,
    grip: 60,
  },
};
export const rivalOrder = Object.keys(rivals) as RivalId[];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The hands of one rival for one run: what it presses, from what it sees. */
export function rivalPolicy(course: Course, me: Rival, form: Shape = 1): (r: Descent) => Input {
  const route = course.routes?.[me.line] ?? [];
  const points = [
    ...course.gates.map((g) => ({ x: g.x, z: g.z, gate: true })),
    ...route.map((p) => ({ ...p, gate: false })),
  ].sort((a, b) => a.z - b.z);
  const [first, then] = typeof form === "number" ? [form, form] : form;
  let at = 0;
  // Obstacles from the top down; those already passed are never looked at
  // again, and the look ahead stops where the eye does.
  let hill: Descent["obstacles"] = [],
    passed = 0;
  return (r) => {
    while (at < points.length && r.z >= points[at].z) at++;
    const goal = points[at] ?? { x: 0, z: course.length, gate: false };
    const next = points[at + 1];
    let x = goal.x,
      z = goal.z;
    if (next && goal.gate) x += clamp(next.x - goal.x, -1, 1) * me.lead;
    // Something in the way of that: aim past the nearest one, on the side
    // the line already passes it. Those on the fast line jump low rocks, and
    // everyone jumps a crack, once it is within reach of the take-off.
    let near = Infinity,
      jump = false;
    const reach = r.speed * 0.2 + 1;
    for (const c of course.cracks) {
      const ahead = c.start - r.z,
        there = r.x + Math.tan(r.travelHeading) * ahead;
      if (ahead > 0 && ahead < reach && there > c.left - 1 && there < c.right + 1)
        jump = r.grounded;
    }
    // Off the lip of a kicker, where a gap lies behind it.
    for (const k of course.kickers)
      if (r.z > k - 7 && r.z < k && course.cracks.some((c) => c.start > k && c.start < k + 20 && Math.abs(r.x) < c.right))
        jump = r.grounded;
    // Those on the fast line leap where there is a lip to leap from.
    if (r.leaping === "near" && me.line === "fast") jump = r.grounded;
    if (!hill.length) hill = [...r.obstacles].sort((a, b) => a.z - b.z);
    while (passed < hill.length && hill[passed].z <= r.z + 1) passed++;
    const sight = Math.min(goal.z, r.z + r.speed * 2.2);
    for (let i = passed; i < hill.length && hill[i].z < sight; i++) {
      const o = hill[i];
      if (o.z >= near) continue;
      const line = r.x + ((goal.x - r.x) * (o.z - r.z)) / Math.max(1, goal.z - r.z);
      const clear = o.radius + 1.4;
      if (Math.abs(line - o.x) >= clear) continue;
      if (o.height < 1 && me.line === "fast") {
        if (o.z - o.radius - r.z < reach) jump ||= r.grounded;
        continue;
      }
      near = o.z;
      x = o.x + (Math.sign(line - o.x) || -Math.sign(o.x) || 1) * (clear + 0.4);
      z = o.z;
    }
    const error =
      Math.atan2(x - r.x, Math.max(14, z - r.z)) - r.heading;
    // Speed for the turn ahead: how much the way bends at the next point,
    // over the distance left to do it in.
    const now = first + (then - first) * clamp(r.z / course.length, 0, 1);
    let limit = Math.min(1, me.pace * now) * course.cap.tuck;
    if (next) {
      const bend = Math.abs(
        Math.atan2(next.x - goal.x, next.z - goal.z) -
          Math.atan2(goal.x - r.x, Math.max(14, goal.z - r.z)),
      );
      const room = Math.max(20, next.z - goal.z);
      limit = Math.min(limit, Math.sqrt((me.grip * room) / Math.max(0.05, bend) / 4));
    }
    return {
      steer: clamp(error * me.steer, -1, 1),
      tuck: Math.abs(error) < me.tuck && r.speed < limit,
      brake: r.speed > limit + 2,
      ...(jump ? { jump } : {}),
    };
  };
}

/** A share of the usual pace: all the way, or from the start to the finish. */
export type Shape = number | readonly [number, number];
export type Form = Partial<Record<RivalId, Shape>>;
export type Finish = { time: number; missed: number; score: number };
/** One rival on the course, from the start line to the finish. */
export class RivalRun {
  readonly race: Descent;
  readonly id: RivalId;
  input: Input = { steer: 0, tuck: false, brake: false };
  private policy: (r: Descent) => Input;
  private course: Course;
  // How good a day it has: a share of its usual pace (cups.ts).
  private form: Shape;
  constructor(id: RivalId, course: Course, seed: number, form: Shape = 1) {
    this.id = id;
    this.form = form;
    this.course = course;
    this.race = new Descent(seed, {}, undefined, course);
    this.policy = rivalPolicy(course, rivals[id], form);
    this.line();
  }
  // On the start line, beside the player.
  private line() {
    this.race.x = rivals[this.id].lane;
    this.race.y = this.race.ground(this.race.x, 0);
  }
  reset() {
    this.race.reset();
    this.input = { steer: 0, tuck: false, brake: false };
    this.line();
  }
  start() {
    this.race.start();
    this.policy = rivalPolicy(this.course, rivals[this.id], this.form);
    this.line();
  }
  step() {
    if (this.race.phase !== "skiing") return;
    this.input = this.policy(this.race);
    this.race.step(this.input);
  }
  get result(): Finish | null {
    const r = this.race;
    if (r.phase !== "finished") return null;
    const time = r.time / r.pace;
    return {
      time,
      missed: r.missed.length,
      score: time + r.missed.length * GATE_PENALTY,
    };
  }
}

const known = new Map<string, Finish | null>();
/** How a rival's run ends on this course: the very run it will ski. */
export function forecast(id: RivalId, course: Course, seed: number, form: Shape = 1) {
  const key = [id, course.id, course.weather, course.pace, seed, form].join();
  if (!known.has(key)) {
    const run = new RivalRun(id, course, seed, form);
    run.start();
    while (run.race.phase === "skiing" && run.race.tick < 120 * 240) run.step();
    known.set(key, run.result);
  }
  return known.get(key)!;
}
