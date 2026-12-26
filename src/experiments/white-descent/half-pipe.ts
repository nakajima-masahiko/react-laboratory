/** The half-pipe of AURORA PIPE: DOM-free, metres and seconds, fixed steps.
 *
 *  A pipe is a curve carried down the hill, so its snow unrolls into a flat
 *  sheet without stretching: s metres across it from the middle (right
 *  positive), d metres down it. A rider moves on that sheet, pulled down the
 *  pipe by the hill and back to the middle by the walls. Everything is told in
 *  the pipe's own frame, tilted with the hill: x across, n off the floor, d. */
export const PIPE_STEP = 1 / 120;
export const TILT = (17.5 * Math.PI) / 180;
/** Half the flat floor, the radius of the walls, and how far they bend up. */
export const FLOOR = 4;
export const RADIUS = 6.2;
export const LIP_ANGLE = (82 * Math.PI) / 180;
/** From the middle to the lip: along the snow, across, and up. */
export const LIP = FLOOR + RADIUS * LIP_ANGLE;
export const LIP_X = FLOOR + RADIUS * Math.sin(LIP_ANGLE);
export const LIP_N = RADIUS * (1 - Math.cos(LIP_ANGLE));
export const PIPE_LENGTH = 340;
const G = 9.81;
const DOWN = G * Math.sin(TILT);
const PULL = G * Math.cos(TILT);
// Off the lip a rider comes down this far inside it, on the wall again.
const INSET = 0.2;
const deg = Math.PI / 180;

export type PipeInput = { steer: number; tuck: boolean; brake: boolean };
export type Timing = "perfect" | "good" | "early" | "none";
export type Flight = {
  // Over the lip at the top (m); how far in seconds.
  height: number;
  time: number;
  timing: Timing;
  // Whole turns landed, and which way the flips went.
  spins: number;
  flips: number;
  name: string;
  landing: "clean" | "rough" | "fall";
};
export type PipePhase = "ready" | "riding" | "paused" | "finished";
type Moving = "snow" | "air" | "down";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
/** How steep the snow stands s metres from the middle (rad, right positive). */
export const bend = (s: number) =>
  Math.sign(s) * clamp((Math.abs(s) - FLOOR) / RADIUS, 0, LIP_ANGLE);
/** Where that is in the pipe's frame. */
export function section(s: number) {
  const a = Math.abs(bend(s));
  return {
    x: Math.sign(s) * (Math.min(Math.abs(s), FLOOR) + RADIUS * Math.sin(a)),
    n: RADIUS * (1 - Math.cos(a)),
  };
}
/** The snow under a place across the pipe; past the lips, the lip. */
export const sheet = (x: number) =>
  Math.sign(x) * (Math.min(Math.abs(x), FLOOR) +
    RADIUS * Math.asin(clamp((Math.abs(x) - FLOOR) / RADIUS, 0, Math.sin(LIP_ANGLE))));

// A press this long before the lip (s), or shorter, and what it adds (m/s).
export const PERFECT = 0.15;
const GOOD = 0.38;
const LATE = 0.12;
const pops: Record<Timing, number> = { perfect: 2.5, good: 1.6, early: 0.7, none: 0 };
const timingOf = (ago: number): Timing =>
  ago <= PERFECT ? "perfect" : ago <= GOOD ? "good" : ago < 1.2 ? "early" : "none";

// A rotation in the air, in turns. Held, it goes on; let go, it runs on or
// back to the nearest whole turn there is still time for.
const RATE = { spin: 1.6, flip: 1.3 };
class Turning {
  at = 0;
  speed = 0;
  private readonly most: number;
  constructor(most: number) {
    this.most = most;
  }
  step(hold: number, left: number) {
    let want = hold * this.most;
    if (!hold) {
      const near = (n: number) => Math.abs(n - this.at) / this.most < Math.max(0, left - 0.12);
      const on = this.speed >= 0 ? Math.ceil(this.at - 0.2) : Math.floor(this.at + 0.2);
      const goal = near(on) ? on : Math.round(this.at);
      want = clamp((goal - this.at) * 11, -this.most, this.most);
    }
    this.speed += (want - this.speed) * (1 - Math.exp(-PIPE_STEP / 0.05));
    this.at += this.speed * PIPE_STEP;
  }
  /** Turns short of, or past, a whole one. */
  get off() {
    return Math.abs(this.at - Math.round(this.at));
  }
  reset() {
    this.at = this.speed = 0;
  }
}
const flipName = (n: number) =>
  (Math.abs(n) > 1 ? ["", "", "ダブル", "トリプル"][Math.min(3, Math.abs(n))] : "") +
  (n > 0 ? "フロントフリップ" : "バックフリップ");
export function trickName(spins: number, flips: number, grabbed: boolean) {
  const parts = [];
  if (flips) parts.push(flipName(flips));
  if (spins) parts.push(String(Math.abs(spins) * 360));
  return parts.join(" ") || (grabbed ? "グラブ" : "エア");
}

export class HalfPipe {
  phase: PipePhase = "ready";
  mode: Moving = "snow";
  tick = 0;
  time = 0;
  // On the snow: the place on the sheet and the speed along it.
  s = 0;
  d = 0;
  vs = 0;
  vd = 0;
  // In the pipe's frame, wherever the rider is.
  x = 0;
  n = 0;
  vx = 0;
  vn = 0;
  // In the air: since when, for how long, and from which wall (0: a hop).
  aloft = 0;
  flight = 0;
  wall = 0;
  peak = 0;
  timing: Timing = "none";
  readonly spin = new Turning(RATE.spin);
  readonly flip = new Turning(RATE.flip);
  // Direction of travel at take-off, for the drawing.
  leaving = 0;
  // How hard the board is turned, -1..1, and the legs squashed by a landing.
  carve = 0;
  squash = 0;
  downFor = 0;
  best = 0;
  falls = 0;
  flights: Flight[] = [];
  private pressed = Infinity;
  private fresh = { steer: false, pitch: false };
  private accumulator = 0;

  constructor() {
    this.reset();
  }
  reset() {
    this.phase = "ready";
    this.mode = "snow";
    this.tick = this.time = this.accumulator = 0;
    // Dropping in from the left lip.
    this.s = -LIP + 0.15;
    this.d = 0;
    this.vs = 4;
    this.vd = 5;
    this.vx = this.vn = this.aloft = this.flight = this.wall = this.peak = 0;
    this.carve = this.squash = this.downFor = this.best = this.falls = 0;
    this.timing = "none";
    this.spin.reset();
    this.flip.reset();
    this.flights = [];
    this.pressed = Infinity;
    this.settle();
  }
  start() {
    this.reset();
    this.phase = "riding";
  }
  pause() {
    if (this.phase === "riding") this.phase = "paused";
  }
  resume() {
    if (this.phase === "paused") this.phase = "riding";
  }
  /** A tap of the jump button. */
  jump() {
    if (this.phase === "riding") this.pressed = 0;
  }
  get speed() {
    return this.mode === "air" ? Math.hypot(this.vx, this.vn, this.vd) : Math.hypot(this.vs, this.vd);
  }
  /** Metres over the lip now. */
  get height() {
    return this.mode === "air" ? Math.max(0, this.n - LIP_N) : 0;
  }
  /** Seconds until the lip at this speed, or none if it will not get there. */
  get toLip() {
    if (this.mode !== "snow" || Math.abs(this.vs) < 1 || this.s * this.vs < 0) return null;
    const up = LIP_N - section(this.s).n,
      left = this.vs ** 2 - 2 * PULL * up;
    if (left < 1) return null;
    return ((LIP - Math.abs(this.s)) * 2) / (Math.abs(this.vs) + Math.sqrt(left));
  }
  advance(delta: number, input: PipeInput) {
    if (this.phase !== "riding" && this.phase !== "finished") return;
    this.accumulator += Math.min(Math.max(0, delta), 0.1);
    while (this.accumulator + 1e-10 >= PIPE_STEP) {
      this.step(input);
      this.accumulator -= PIPE_STEP;
    }
  }
  step(input: PipeInput) {
    if (this.phase !== "riding" && this.phase !== "finished") return;
    this.tick++;
    if (this.phase === "riding") this.time += PIPE_STEP;
    this.pressed += PIPE_STEP;
    this.squash *= Math.exp(-PIPE_STEP / 0.16);
    if (this.mode === "air") this.fly(input);
    else this.ride(input);
    if (this.phase === "riding" && this.d >= PIPE_LENGTH && this.mode === "snow") this.phase = "finished";
  }
  private settle() {
    const at = section(this.s);
    this.x = at.x;
    this.n = at.n;
  }
  private ride(input: PipeInput) {
    const over = this.phase === "finished",
      lying = this.mode === "down";
    const a = bend(this.s),
      steep = Math.abs(a),
      dir = Math.sign(this.vs) || -Math.sign(this.s) || 1;
    this.vs -= PULL * Math.sin(a) * PIPE_STEP;
    this.vd += DOWN * PIPE_STEP;
    let speed = Math.hypot(this.vs, this.vd),
      way = Math.atan2(this.vs, this.vd);
    const steer = over || lying ? 0 : clamp(input.steer, -1, 1),
      // Leaning the way one goes: more across, and higher. Against it: down
      // the pipe, and on round to the other wall.
      along = steer * dir,
      goal = over || lying ? 0 : dir * (54 + along * (along > 0 ? 22 : 78)) * deg,
      // The walls carry the board round by themselves; the turn is made low.
      hold = 1 - 0.8 * smooth(steep / (60 * deg));
    const wide = Math.max(-2.2, Math.min(2.2, (goal - way) * (steer ? 3.4 : 1.9))) * hold;
    way += wide * PIPE_STEP;
    this.carve += (clamp(wide / 1.6, -1, 1) - this.carve) * (1 - Math.exp(-PIPE_STEP * 9));
    const drag = lying
      ? 5.5
      : 0.35 + speed ** 2 * (input.tuck && !over ? 0.0098 : 0.0112) + Math.abs(wide) * speed * 0.022 +
        (over ? 7 : input.brake ? 6 : 0);
    speed = Math.max(over ? 0 : 0.6, speed - drag * PIPE_STEP);
    this.vs = speed * Math.sin(way);
    this.vd = speed * Math.cos(way);
    this.s += this.vs * PIPE_STEP;
    this.d += this.vd * PIPE_STEP;
    if (lying) {
      this.s = clamp(this.s, -LIP, LIP);
      this.downFor -= PIPE_STEP;
      if (this.downFor <= 0) {
        // Up again, and off towards the nearer way on.
        this.mode = "snow";
        const go = Math.max(7.5, speed),
          side = -Math.sign(this.s) || 1;
        this.vs = side * go * Math.sin(48 * deg);
        this.vd = go * Math.cos(48 * deg);
        this.pressed = Infinity;
      }
    } else if (Math.abs(this.s) >= LIP) {
      this.s = Math.sign(this.s) * LIP;
      if (over) this.vs = -Math.sign(this.s) * 0.5;
      else this.leave(Math.sign(this.s));
    } else if (this.pressed === PIPE_STEP && steep < 16 * deg && !over && (this.toLip ?? 9) > 1) this.hop();
    this.settle();
  }
  // Off the lip.
  private leave(wall: number) {
    this.timing = timingOf(this.pressed);
    this.wall = wall;
    this.takeOff(Math.max(2.4, Math.abs(this.vs)) + pops[this.timing]);
    this.span();
  }
  private takeOff(up: number) {
    this.settle();
    this.mode = "air";
    this.leaving = Math.atan2(this.vs, this.vd);
    this.vn = up;
    this.aloft = this.peak = 0;
    this.spin.reset();
    this.flip.reset();
    this.fresh = { steer: false, pitch: false };
    this.pressed = Infinity;
  }
  // How long this flight lasts from now, to the place on the wall it ends at.
  private span() {
    const x = LIP_X - INSET,
      down = RADIUS * (1 - Math.cos(Math.asin((x - FLOOR) / RADIUS)));
    this.flight = this.aloft + (this.vn + Math.sqrt(this.vn ** 2 + 2 * PULL * (this.n - down))) / PULL;
  }
  // A little jump off the floor.
  private hop() {
    this.wall = 0;
    this.timing = "good";
    this.vx = this.vs;
    this.takeOff(3.9);
    this.flight = (2 * this.vn) / PULL;
  }
  private fly(input: PipeInput) {
    if (this.wall && this.timing === "none" && this.aloft < LATE && this.pressed < 0.02) {
      this.timing = "perfect";
      this.vn += pops.perfect;
      this.span();
    }
    this.aloft += PIPE_STEP;
    this.vn -= PULL * PIPE_STEP;
    this.vd += DOWN * PIPE_STEP;
    this.n += this.vn * PIPE_STEP;
    this.d += this.vd * PIPE_STEP;
    this.peak = Math.max(this.peak, this.n - (this.wall ? LIP_N : 0));
    const share = clamp(this.aloft / this.flight, 0, 1);
    if (this.wall) {
      const was = this.x;
      this.x = this.wall * (LIP_X - INSET * share - 0.55 * Math.sin(Math.PI * share));
      this.vx = (this.x - was) / PIPE_STEP;
    } else this.x += this.vx * PIPE_STEP;
    // Only what is pressed afresh in the air is a trick: a turn held up the
    // wall is not.
    const steer = Math.abs(input.steer) > 0.35 ? Math.sign(input.steer) : 0,
      pitch = Number(input.tuck) - Number(input.brake);
    this.fresh.steer ||= !steer;
    this.fresh.pitch ||= !pitch;
    const left = this.flight - this.aloft;
    this.spin.step(this.fresh.steer ? steer : 0, left);
    this.flip.step(this.fresh.pitch ? pitch : 0, left);
    const s = sheet(this.x);
    if (this.aloft > 0.05 && (this.wall ? this.aloft >= this.flight : this.n <= section(s).n)) this.land(s);
  }
  private land(s: number) {
    const off = Math.max(this.spin.off, this.flip.off),
      landing = off < 0.1 ? "clean" : off < 0.22 ? "rough" : "fall";
    const spins = Math.round(this.spin.at),
      flips = Math.round(this.flip.at);
    const a = bend(s);
    this.s = s;
    this.settle();
    this.mode = "snow";
    // What runs along the snow is kept; the legs take the rest.
    this.vs = this.vx * Math.cos(a) + this.vn * Math.sin(a);
    // The higher the fall, the more of it: height finds its own limit.
    if (this.wall) this.vs *= 1 - clamp((Math.abs(this.vn) - 7.5) * 0.04, 0, 0.4);
    this.squash = clamp(Math.abs(this.vn) / 9, 0.3, 1);
    if (landing !== "clean") {
      const keep = landing === "rough" ? 0.72 : 0.35;
      this.vs *= keep;
      this.vd *= keep;
    }
    if (landing === "fall") {
      this.mode = "down";
      this.downFor = 1.3;
      this.falls++;
    } else if (this.wall) this.best = Math.max(this.best, this.peak);
    this.flights.push({
      height: this.wall ? this.peak : 0,
      time: this.aloft,
      timing: this.timing,
      spins,
      flips,
      name: landing === "fall" ? "転倒" : trickName(spins, flips, this.timing !== "none"),
      landing,
    });
    this.spin.reset();
    this.flip.reset();
    this.pressed = Infinity;
  }
}
