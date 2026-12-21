import type { PoseInput } from "./skier-pose";

// Turn rhythm for the full course's skier (#153): what the body does over
// time, from what the engine reports each frame. Drawing only; it reads the
// run and never writes to it. It keeps the run's clock, so a pause freezes
// the pose and the same frames always give the same motion.
//
// A turn has three parts. At the edge change the skier stands up and goes
// light, and the new inside pole touches the snow. Through the fall line
// the edges load. Towards the end the body sinks, a little after the lean,
// so the height and the lean never peak together.

export type RunState = {
  lean: number;
  heading: number;
  speed: number;
  grounded: boolean;
  // Height over the snow and time in the air so far.
  height: number;
  airTime: number;
  fallen: boolean;
  tuck: boolean;
  brake: boolean;
  camber: number;
  lowMotion: boolean;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
// Share of the way to a goal in dt, for a time constant in seconds.
const share = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

// One pole plant: out in front, a touch, then back as the skier goes by.
const PLANT = 0.6;
const REACH = 0.18;
// The landing starts softly and is deepest after this long.
const SINK = 0.16;

export class Rhythm {
  private lean = 0;
  private rate = 0;
  private rise = 0;
  private load = 0;
  private air = 0;
  private aloft = 0;
  private aloftGoal = 0;
  private tuckGoal = 0;
  private brakeGoal = 0;
  private tuck = 0;
  private brake = 0;
  private camber = 0;
  private twist = 0;
  private side = 0;
  private straight = 0;
  private plantAge = PLANT;
  private airTime = 0;
  private landAge = 9;
  private impact = 0;
  // Pole plants so far, for the harness.
  plants = 0;

  update(s: RunState, dt: number): PoseInput {
    const steady = !s.fallen && !s.lowMotion;
    if (dt > 0) {
      const raw = (s.lean - this.lean) / dt;
      this.rate += (raw - this.rate) * share(dt, 0.05);
      this.lean = s.lean;
      // Up at the edge change: the lean is moving and near upright.
      const change =
        steady && s.grounded
          ? clamp((Math.abs(this.rate) - 0.3) / 1.2, 0, 1) *
            (1 - clamp(Math.abs(s.lean) / 0.45, 0, 1))
          : 0;
      this.rise += (change - this.rise) * share(dt, change > this.rise ? 0.07 : 0.18);
      // Down through the turn, behind the lean.
      const load = s.grounded && steady ? clamp(Math.abs(s.lean) / 0.9, 0, 1) : 0;
      this.load += (load - this.load) * share(dt, 0.3);
      // Legs fold as the snow drops away and reach for it on the way down.
      const air = s.grounded ? 0 : 0.34 * smooth(clamp(s.height / 0.7, 0, 1));
      this.air += (air - this.air) * share(dt, 0.07);
      // On and off states ease in and out in two steps, so the hands start
      // and stop softly.
      const k = share(dt, 0.095);
      this.aloftGoal += ((s.grounded ? 0 : 1) - this.aloftGoal) * k;
      this.tuckGoal += ((s.tuck && s.grounded ? 1 : 0) - this.tuckGoal) * k;
      this.brakeGoal += ((s.brake && s.grounded ? 1 : 0) - this.brakeGoal) * k;
      this.aloft += (this.aloftGoal - this.aloft) * k;
      this.tuck += (this.tuckGoal - this.tuck) * k;
      this.brake += (this.brakeGoal - this.brake) * k;
      this.camber += (s.camber - this.camber) * share(dt, 0.03);
      // The chest keeps facing down the hill while the skis turn under it.
      const twist = s.fallen ? 0 : clamp(-s.heading * 0.75, -0.55, 0.55);
      this.twist += (twist - this.twist) * share(dt, 0.12);
      this.land(s, dt);
      this.plant(s, dt, steady);
    }
    const fade = this.landAge / SINK;
    const landing = this.impact * fade * fade * Math.exp(2 - 2 * fade);
    const plant: [number, number] = [0, 0];
    if (this.side) {
      const t = this.plantAge;
      plant[this.side < 0 ? 0 : 1] =
        t < REACH ? smooth(t / REACH) : 1 - smooth(clamp((t - REACH) / (PLANT - REACH), 0, 1));
    }
    return {
      lean: s.lean,
      flex: clamp(
        0.04 +
          Math.abs(s.lean) * 0.23 +
          this.load * 0.22 -
          this.rise * 0.2 +
          this.air +
          this.tuck * 0.25 +
          landing,
        -0.12,
        0.65,
      ),
      tuck: this.tuck,
      brake: this.brake,
      aloft: this.aloft,
      camber: this.camber,
      plant,
      twist: this.twist * (1 - this.tuck * 0.7),
    };
  }

  // Touchdown: knees and hips give, more after a longer flight, then the
  // skier stands back up.
  private land(s: RunState, dt: number) {
    this.landAge += dt;
    if (!s.grounded) {
      this.airTime = s.airTime;
      return;
    }
    if (this.airTime > 0.1 && !s.fallen && !s.lowMotion) {
      this.impact = 0.45 * clamp(this.airTime / 0.9, 0.2, 1);
      this.landAge = 0;
    }
    this.airTime = 0;
  }

  // One touch of the new inside pole per turn, as the lean crosses over.
  // Letting a turn run out to straight plants nothing.
  private plant(s: RunState, dt: number, steady: boolean) {
    this.plantAge = Math.min(PLANT, this.plantAge + dt);
    this.straight = Math.abs(s.lean) < 0.05 ? this.straight + dt : 0;
    if (this.straight > 0.5 && this.plantAge >= PLANT) this.side = 0;
    if (!steady || !s.grounded || s.tuck || s.brake) {
      // Whatever is under way finishes at once: the pole is needed elsewhere.
      this.plantAge = Math.min(PLANT, this.plantAge + dt * 2);
      return;
    }
    const side = Math.sign(s.lean);
    if (
      side !== this.side &&
      this.plantAge >= PLANT &&
      s.speed > 4 &&
      s.lean * side > 0.04 &&
      this.rate * side > 0.5
    ) {
      this.side = side;
      this.plantAge = 0;
      this.plants++;
    }
  }
}
