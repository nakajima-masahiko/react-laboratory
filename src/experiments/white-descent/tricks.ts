import type { Descent, Input } from "./engine";
import { STEP } from "./engine";

// Jumps and tricks (#153 phase 6), scored in Free Ride. The judge watches a
// run step by step and never touches it: a trick changes how the skier is
// drawn, not how it flies. Everything counts from a press made in the air,
// so holding a turn or the tuck into a jump is not a trick by accident.
//   left / right  a full turn, 360; pressed again, 720
//   tuck          grab,   held for HOLD seconds
//   brake         spread, held for HOLD seconds
export const TURN = 0.5;
export const HOLD = 0.35;
const FLIGHT = 0.5;
// Points. A second kind of trick in one flight lifts the whole of it.
const points = { air: 50, spin: [0, 200, 500, 900], hold: 100, clear: 150, kicker: 150 };

export type Landing = {
  name: string;
  points: number;
  // How often this very combination had been landed before in this run.
  repeat: number;
  // Seconds of the run when it landed.
  at: number;
  bonus: string;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class TrickJudge {
  score = 0;
  best: Landing | null = null;
  last: Landing | null = null;
  landed = 0;
  // For the drawing: radians turned, and how far into each pose (0..1).
  spin = 0;
  grab = 0;
  spread = 0;
  private flying = false;
  private air = 0;
  private fresh = { steer: false, tuck: false, brake: false };
  private turns = 0;
  private side = 0;
  private turned = 0;
  private held = { tuck: 0, brake: 0 };
  private cleared: string[] = [];
  private counts = new Map<string, number>();
  private taken = new Set<string>();
  private takeOff = 0;

  reset() {
    this.score = this.landed = 0;
    this.best = this.last = null;
    this.spin = this.grab = this.spread = 0;
    this.flying = false;
    this.counts.clear();
    this.taken.clear();
    this.leave(0);
    this.flying = false;
  }
  private leave(z: number) {
    this.flying = true;
    this.air = this.turns = this.turned = this.side = 0;
    this.fresh = { steer: false, tuck: false, brake: false };
    this.held = { tuck: 0, brake: 0 };
    this.cleared = [];
    this.takeOff = z;
  }
  /** After every step of the run. */
  step(r: Descent, input: Input) {
    if (r.tick === 1) this.reset();
    const up = !r.grounded && !r.fallRemaining && r.phase === "skiing";
    if (up && !this.flying) this.leave(r.z);
    if (this.flying && up) this.fly(r, input);
    else if (this.flying) this.land(r);
    this.ease(up, input);
  }
  private fly(r: Descent, input: Input) {
    this.air += STEP;
    const steer = Math.abs(input.steer) > 0.5 ? Math.sign(input.steer) : 0;
    if (!steer) this.fresh.steer = true;
    if (!input.tuck) this.fresh.tuck = true;
    if (!input.brake) this.fresh.brake = true;
    // One press, one full turn, all the same way; the next press adds one.
    if (steer && this.fresh.steer && this.turns < 3 && (!this.side || steer === this.side)) {
      this.side = steer;
      this.turns++;
      this.fresh.steer = false;
    }
    if (this.turned < this.turns)
      this.turned = Math.min(this.turns, this.turned + STEP / TURN);
    if (input.tuck && this.fresh.tuck) this.held.tuck += STEP;
    if (input.brake && this.fresh.brake) this.held.brake += STEP;
    this.over(r);
  }
  // Low rocks and cracks passed over, each worth something once a run.
  private over(r: Descent) {
    for (const o of r.obstacles)
      if (o.height < 1 && Math.abs(o.z - r.z) < 0.4 && Math.abs(o.x - r.x) < o.radius + 0.6)
        this.clear(`rock ${Math.round(o.z / 20)}`);
    for (const c of r.course.cracks)
      if (r.z >= c.start && r.z < c.end && r.x >= c.left && r.x < c.right)
        this.clear(`crack ${c.start}`);
  }
  private clear(key: string) {
    if (!this.taken.has(key) && !this.cleared.includes(key)) this.cleared.push(key);
  }
  private land(r: Descent) {
    this.flying = false;
    if (r.fallRemaining || this.air < FLIGHT) return;
    // A turn that did not come round counts for nothing, but nor does it
    // cost the rest of the flight.
    const spins = Math.floor(this.turned + 1e-6);
    const kinds: string[] = [];
    let value = 0;
    if (spins) {
      kinds.push(String(spins * 360));
      value += points.spin[spins];
    }
    if (this.held.tuck >= HOLD) {
      kinds.push("グラブ");
      value += points.hold;
    }
    if (this.held.brake >= HOLD) {
      kinds.push("スプレッド");
      value += points.hold;
    }
    value *= 1 + 0.25 * Math.max(0, kinds.length - 1);
    value += Math.min(2, this.air) * points.air;
    const name = kinds.join(" ") || "ジャンプ";
    // The same again is worth half as much each time: ten of one trick
    // are worth no more than two.
    const repeat = this.counts.get(name) ?? 0;
    this.counts.set(name, repeat + 1);
    value *= 0.5 ** repeat;
    const bonus: string[] = [];
    if (this.cleared.length) {
      bonus.push("飛び越え");
      value += points.clear * this.cleared.length;
      for (const k of this.cleared) this.taken.add(k);
    }
    const kicker = r.course.kickers.find((z) => Math.abs(z - this.takeOff) < 8);
    if (kicker !== undefined && Math.abs(r.x) < (r.course.kickerHalf ?? 30) && !this.taken.has(`kicker ${kicker}`)) {
      bonus.push("ジャンプ台");
      value += points.kicker;
      this.taken.add(`kicker ${kicker}`);
    }
    const landing = {
      name,
      points: Math.round(value / 10) * 10,
      repeat,
      at: r.time,
      bonus: bonus.join("・"),
    };
    this.last = landing;
    this.landed++;
    this.score += landing.points;
    if (!this.best || landing.points > this.best.points) this.best = landing;
  }
  // The drawing follows softly. A turn cut short by the snow comes round to
  // the front the short way.
  private ease(up: boolean, input: Input) {
    const k = 1 - Math.exp(-STEP / 0.07);
    const on = (v: boolean) => (v ? 1 : 0);
    this.grab += (on(up && input.tuck && this.fresh.tuck) - this.grab) * k;
    this.spread += (on(up && input.brake && this.fresh.brake) - this.spread) * k;
    if (up) {
      const t = clamp(this.turned, 0, 3);
      const whole = Math.floor(t),
        f = t - whole;
      this.spin = this.side * 2 * Math.PI * (whole + f * f * (3 - 2 * f));
    } else {
      this.spin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin));
      this.spin *= 1 - k;
    }
  }
}
