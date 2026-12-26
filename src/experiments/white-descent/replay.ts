import { PIT_IN, PIT_OUT } from "./traps";
import type { Best } from "./records";
import { courseById, courses, type Course, type CourseId } from "./courses";
import { ENGINE_VERSION, type Descent, type Input } from "./engine";
import { EVERY, playTape, readTape, type Figure, type Tape } from "./ghost";
import { paceOrder, paces, type Pace } from "./pace";
import type { Throw } from "./monkeys";
import type { TrickJudge } from "./tricks";
import { weatherOrder, type Weather } from "./weather";

// Saved runs and their playback (#154, first stage). A run is kept as the
// ghost's tape, the path and not the inputs, so it still shows what was
// skied after the physics change. Beside it go the few numbers the ghost
// has no use for: the pitch in the air and the pose of a trick.
const TAPE = 6;
const MOVES = 4;
// Farther than anyone skis between two samples (m): put back after a fall
// from a course, not skied, so nothing is drawn through it.
const LEAP = 6;
/** A longer run is not kept (s). */
export const LONGEST = 600;

export type SavedRun = {
  v: 1;
  // When it ended (ms since 1970).
  at: number;
  engine: string;
  course: CourseId;
  weather: Weather;
  // Absent for a run at the standard pace, as in every run from before.
  pace?: Pace;
  seed: number;
  mode: "race" | "free";
  run: Best;
  // Free Ride's trick score.
  tricks: number;
  tape: Tape;
  // Per sample of the tape, in 1/100: air pitch, spin, grab, spread.
  moves: number[];
  // Skied with the monkeys about: absent in runs from before they came.
  monkeys?: true;
  // The same for the mother bears with their cubs.
  families?: true;
  // With the bears asleep, and those that shake a tree.
  bearTricks?: true;
  // And for the lord of a lake and the foxes that skate on it.
  lake?: true;
};
export type Trick = Pick<TrickJudge, "spin" | "grab" | "spread">;

/** Takes the moves at the very steps the ghost's Recorder takes the path. */
export class MoveRecorder {
  private data: number[] = [];
  sample(r: Descent, trick: Trick | null) {
    if (r.tick === 1) this.data = [];
    if ((r.tick - 1) % EVERY && r.phase !== "finished") return;
    this.data.push(
      Math.round(r.airPitch * 100),
      Math.round((trick?.spin ?? 0) * 100),
      Math.round((trick?.grab ?? 0) * 100),
      Math.round((trick?.spread ?? 0) * 100),
    );
  }
  get moves() {
    return [...this.data];
  }
}

const finite = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

/** A stored result, or null when its numbers make no sense. */
export function readRun(value: unknown): Best | null {
  const v = value as Partial<Best> | null;
  return v &&
    finite(v.score, 1, 3600) &&
    finite(v.time, 1, 3600) &&
    finite(v.missed, 0, 99) &&
    finite(v.topSpeed, 0, 200) &&
    finite(v.falls, 0, 999) &&
    Array.isArray(v.splits) &&
    v.splits.length <= 99 &&
    v.splits.every((t) => finite(t, 0, 3600))
    ? {
        score: v.score!,
        time: v.time!,
        missed: v.missed!,
        topSpeed: v.topSpeed!,
        falls: v.falls!,
        splits: v.splits,
      }
    : null;
}

// The form of a course that ends where this tape does: as it is, or as it was.
function formOf(course: Course, tape: unknown): { course: Course; tape: Tape } | null {
  const now = readTape(tape, course.length) ?? (course.once ? readTape(tape, course.once) : null);
  if (now) return { course, tape: now };
  return course.before ? formOf(course.before, tape) : null;
}
/** The course a saved run was skied on, as it was then. */
export const skiedOn = (s: SavedRun): Course => {
  const course = courseById(s.course);
  return formOf(course, s.tape)?.course ?? course;
};

/** A stored run, or null when it is not one that can be played. */
export function readSaved(value: unknown): SavedRun | null {
  const s = value as Partial<SavedRun> | null;
  if (!s || typeof s !== "object" || s.v !== 1) return null;
  const course = courses.find((c) => c.id === s.course);
  if (
    !course ||
    !weatherOrder.includes(s.weather!) ||
    (s.pace !== undefined && !paceOrder.includes(s.pace)) ||
    (s.mode !== "race" && s.mode !== "free") ||
    !Number.isSafeInteger(s.seed) ||
    !finite(s.at, 0, 8.64e15) ||
    !finite(s.tricks, 0, 1e6) ||
    typeof s.engine !== "string"
  )
    return null;
  const run = readRun(s.run),
    // Or a run from when the course was another.
    tape = formOf(course, s.tape)?.tape;
  if (
    !run ||
    !tape ||
    tape.time > LONGEST ||
    !Array.isArray(s.moves) ||
    s.moves.length / MOVES !== tape.data.length / TAPE ||
    !s.moves.every((n) => Number.isSafeInteger(n) && Math.abs(n) < 1e5)
  )
    return null;
  return {
    v: 1,
    at: s.at!,
    engine: s.engine,
    course: course.id,
    weather: s.weather!,
    ...(s.pace ? { pace: s.pace } : {}),
    seed: s.seed!,
    mode: s.mode,
    run,
    tricks: s.tricks!,
    tape,
    moves: s.moves,
    ...(s.monkeys ? { monkeys: true as const } : {}),
    ...(s.families ? { families: true as const } : {}),
    ...(s.bearTricks ? { bearTricks: true as const } : {}),
    ...(s.lake ? { lake: true as const } : {}),
  };
}

/** Skied under other physics, or on the course as it once was: the path
 *  stands, today's times may differ. */
export const older = (s: SavedRun) =>
  s.engine !== ENGINE_VERSION || !readTape(s.tape, courseById(s.course).length);

export const rates = [0.25, 0.5, 1, 2];

// Plays a saved run by placing a Descent along it. The scene draws that
// Descent as it draws a live one; its physics never runs.
export class Replay {
  time = 0;
  playing = true;
  rate = 1;
  readonly trick: Trick = { spin: 0, grab: 0, spread: 0 };
  readonly saved: SavedRun;
  // time and end are real seconds; the tape and the Descent keep the
  // engine's own, this many to a real one (pace.ts).
  readonly pace: number;
  private race: Descent;
  private input: Input;
  constructor(saved: SavedRun, race: Descent, input: Input) {
    this.saved = saved;
    this.pace = paces[saved.pace ?? "standard"].rate;
    this.race = race;
    this.race.friendly = !saved.monkeys;
    this.race.absent = !saved.families;
    this.race.alone = !saved.bearTricks;
    this.race.calm = !saved.lake;
    this.input = input;
    this.retouch();
    this.place();
  }
  // How far each comer had come, every other tick.
  private readonly fronts: (number | null)[][] = [];
  // And the ball of each monkey.
  private readonly balls: (Throw | null)[][] = [];
  // And how far the shaking of each tree.
  private readonly shaken: (number | null)[][] = [];
  // And each bear that runs across.
  private readonly dashed: (number | null)[][] = [];
  // Whom this run ran into, from its path alone: a snowman stays whole until
  // the skier gets there.
  private retouch() {
    const { race, saved } = this;
    const { comers, monkeys, families, broods, sleepers, shakers, dashers, lords, pairs, bells } = race.course;
    if (!race.course.reindeer && !race.course.snowmen && !comers && !monkeys && !families && !broods && !sleepers && !shakers && !dashers && !lords && !pairs && !bells) return;
    race.touched.clear();
    race.restart();
    if (monkeys) race.rethrow([]);
    if (shakers) race.reshake([]);
    if (dashers) race.redash([]);
    let down = false,
      out = 0;
    // Under the snow: a little after the fall into a pit began.
    const under = (f: { x: number; y: number; z: number }) => f.y < race.ground(f.x, f.z) - 0.5;
    let from = { x: 0, z: 0 };
    for (let tick = 1; tick <= saved.tape.time * 120; tick += 2) {
      const f = playTape(saved.tape, tick, (x, z) => race.ground(x, z));
      if (bells) {
        if (!f.fallen && Math.abs(f.z - from.z) < LEAP) race.chime(from, f, tick / 120);
        from = f;
      }
      if (comers) {
        race.approach(f.z, 2 / 120);
        this.fronts.push(comers.map((o) => race.come(o)));
      }
      if (monkeys) {
        race.tease(f.x, f.z, 2 / 120);
        this.balls.push(monkeys.map((m) => race.thrown(m)));
      }
      if (shakers) {
        race.rustle(f.z, 2 / 120);
        this.shaken.push(shakers.map((s) => race.shook(s)));
      }
      if (dashers) {
        race.gallop(f.z, 2 / 120);
        this.dashed.push(dashers.map((d) => race.dashed(d)));
      }
      if (lords) race.stir(f.z, tick / 120);
      // A ball that knocks the skier over does so just as the fall begins; the
      // tape tells when only to a few hundredths of a second.
      const begun = f.fallen && !down;
      down = f.fallen;
      const one = down && !begun ? null : race.struck(f.x, f.y, f.z, begun ? 0.6 : 0);
      if (one) race.touched.set(one, tick / 120);
      // Two of a ring of animals can be run into within these two ticks.
      const more = one?.kind === "boarder" ? race.struck(f.x, f.y, f.z) : null;
      if (more) race.touched.set(more, tick / 120);
      if (down) continue;
      if (race.course.pipe && !one) {
        // An animal only grazed: the tape is a few centimetres out, but it
        // shows that the speed is gone.
        const soon = playTape(saved.tape, tick + 12, (x, z) => race.ground(x, z)),
          last = Math.max(-9, ...race.touched.values()),
          grazed = soon.speed < f.speed * 0.85 && tick / 120 > last + 0.2 ? race.struck(f.x, f.y, f.z, 0.1) : null;
        if (grazed) race.touched.set(grazed, tick / 120);
      }
      if (families || broods) {
        race.time = tick / 120;
        // The tape shows the skier only once held in front of a bear, but
        // also that the speed is gone: whoever just brushed past keeps it.
        const soon = playTape(saved.tape, tick + 12, (x, z) => race.ground(x, z));
        // By then the skier is right at it; a little before, only if it touches.
        const late = playTape(saved.tape, Math.max(1, tick - 12), (x, z) => race.ground(x, z)),
          slow = f.speed < late.speed * 0.75;
        if (slow || soon.speed < f.speed * 0.75) race.embrace(f.x, f.z, f.y - race.ground(f.x, f.z), slow ? 0.3 : 0);
      }
      if (shakers) race.dump(f.x, f.z, tick / 120);
      if (sleepers) {
        race.time = tick / 120;
        const under = race.napping(f.x, f.y, f.z);
        if (under) race.spring(under, race.time);
      }
      if (pairs) {
        race.time = tick / 120;
        const soon = playTape(saved.tape, tick + 12, (x, z) => race.ground(x, z));
        if (soon.speed < f.speed * 0.8) race.part(f.x, f.z, f.y - race.ground(f.x, f.z), 0.3);
      }
      // Nobody is hit in a pit, nor on the hop out of it.
      if (tick >= out && under(f)) out = tick + PIT_IN + PIT_OUT - 11;
      const by = monkeys && tick >= out && race.pelted(f.x, f.y, f.z);
      if (by && !under(playTape(saved.tape, tick + 12, (x, z) => race.ground(x, z)))) race.pelt(by, tick / 120);
      const met = race.touch(f.x, f.z, f.y - race.ground(f.x, f.z));
      if (met) race.touched.set(met.deer ?? met.snowman, tick / 120);
    }
  }
  get end() {
    return this.saved.tape.time / this.pace;
  }
  get ended() {
    return this.time >= this.end;
  }
  toggle() {
    if (!this.playing && this.ended) this.time = 0;
    this.playing = !this.playing;
    this.place();
  }
  seek(time: number) {
    this.time = Math.max(0, Math.min(this.end, time));
    if (this.ended) this.playing = false;
    this.place();
  }
  /** Once per drawn frame. */
  advance(dt: number) {
    if (this.playing) this.seek(this.time + dt * this.rate);
  }
  private place() {
    const { race, input } = this;
    const f = this.figure();
    race.phase = this.ended ? "finished" : "skiing";
    race.time = this.time * this.pace;
    race.tick = Math.round(race.time * 120);
    if (this.fronts.length) race.rewind(this.fronts[Math.min(this.fronts.length - 1, race.tick >> 1)]);
    if (this.balls.length) race.rethrow(this.balls[Math.min(this.balls.length - 1, race.tick >> 1)]);
    if (this.dashed.length) race.redash(this.dashed[Math.min(this.dashed.length - 1, race.tick >> 1)]);
    if (this.shaken.length) race.reshake(this.shaken[Math.min(this.shaken.length - 1, race.tick >> 1)]);
    race.x = f.x;
    race.y = f.y;
    race.z = f.z;
    race.heading = f.heading;
    race.travelHeading = f.travel;
    race.slipAngle = f.grounded ? f.heading - f.travel : 0;
    race.speed = f.speed;
    // The tape holds the lean as drawn, already softened at low speed.
    race.edgeAngle = f.lean / Math.max(0.05, Math.min(1, f.speed / 9));
    race.grounded = f.grounded;
    race.airTime = f.airTime;
    race.airPitch = f.airPitch;
    race.fallRemaining = f.fallen ? 1 : 0;
    input.tuck = f.tuck;
    input.brake = f.brake;
  }
  /** The skier now. The ghost's path has a corner at every sample, which a
   *  camera behind it would show, so here a smooth curve joins them. */
  private figure(): Figure & { travel: number } {
    const { tape, moves } = this.saved;
    const { data } = tape;
    const tick = Math.max(1, this.time * this.pace * 120);
    const f = playTape(tape, tick, (x, z) => this.race.ground(x, z));
    const count = data.length / TAPE,
      last = Math.round(tape.time * 120);
    const when = (i: number) => (i === count - 1 ? last : i * EVERY + 1);
    const i = Math.max(0, Math.min(count - 2, Math.floor((Math.min(tick, last) - 1) / EVERY)));
    const span = Math.max(1, when(i + 1) - when(i));
    const u = Math.max(0, Math.min(1, (tick - when(i)) / span));
    const at = (k: number, field: number) => data[k * TAPE + field] / 100;
    const mix = (field: number) => {
      const a = moves[i * MOVES + field],
        b = moves[(i + 1) * MOVES + field];
      return (a + (b - a) * u) / 100;
    };
    // A finished turn ends at 0 again: go on round, not all the way back.
    const spin = moves[i * MOVES + 1] / 100;
    const on = moves[(i + 1) * MOVES + 1] / 100 - spin;
    const turn = 2 * Math.PI;
    this.trick.spin = spin + (on - turn * Math.round(on / turn)) * u;
    this.trick.grab = mix(2);
    this.trick.spread = mix(3);
    const leap = (k: number) =>
      Math.hypot(at(k + 1, 0) - at(k, 0), at(k + 1, 2) - at(k, 2)) > LEAP;
    // m/s along x or z at a sample, from its neighbours on this side of a leap.
    const rate = (k: number, field: number) => {
      const a = k > 0 && !leap(k - 1) ? k - 1 : k,
        b = k < count - 1 && !leap(k) ? k + 1 : k;
      return ((at(b, field) - at(a, field)) / Math.max(1, when(b) - when(a))) * 120;
    };
    const [ax, bx, az, bz] = [rate(i, 0), rate(i + 1, 0), rate(i, 2), rate(i + 1, 2)];
    const vx = ax + (bx - ax) * u,
      vz = az + (bz - az) * u;
    const speed = Math.hypot(vx, vz);
    const down = (k: number) => Boolean(data[k * TAPE + 5] & 2);
    let { x, z } = f;
    // A fall stops dead: no curve through it.
    if (!down(i) && !down(i + 1) && !leap(i)) {
      const h = span / 120;
      const curve = (p: number, q: number, a: number, b: number) =>
        p * (1 + 2 * u) * (1 - u) ** 2 +
        a * h * u * (1 - u) ** 2 +
        q * u * u * (3 - 2 * u) -
        b * h * u * u * (1 - u);
      x = curve(at(i, 0), at(i + 1, 0), ax, bx);
      z = curve(at(i, 2), at(i + 1, 2), az, bz);
    }
    const { race } = this;
    // On the snow at the curve's own spot; in the air at the height flown.
    const y = f.grounded
      ? race.ground(x, z) + f.y - race.ground(f.x, f.z)
      : // Never under the snow, unless down in a pit.
        f.y < race.ground(f.x, f.z) - 0.3
        ? f.y
        : Math.max(race.ground(x, z), f.y);
    return {
      ...f,
      x,
      z,
      y,
      speed,
      airPitch: mix(0),
      travel: speed > 1 ? Math.atan2(vx, vz) : f.heading,
    };
  }
}
