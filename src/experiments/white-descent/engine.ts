import { boarderAt, pipeHold } from "./festival";
import {
  type Trial,
  trialLength,
  overGap,
  trialSnow,
  obstacles,
  carveEfficiency,
  crackAt,
  type Crack,
  crossGate,
} from "./trial";
import { northRidge, type Course, type Narrows, type Terrain } from "./courses";
import { gridSurface, type Grid } from "./grid";
import { rateOf } from "./pace";
import { lordHits, lordHoles, pairHit, SIT, snowAt, type Lord, type Pair } from "./lake-life";
import {
  BEAR,
  BEAR_TALL,
  bearAt,
  beside,
  DEER,
  DEER_TALL,
  deerAt,
  FISH,
  fishAt,
  PIT_DEEP,
  PIT_IN,
  PIT_OUT,
  pitAt,
  snowmanSize,
  type Bear,
  type Fish,
  type Pit,
  type Reindeer,
  type Snowman,
} from "./traps";
import { CREEP, strikes, type Comer } from "./comers";
import { aboutBrood, broodAt, type Brood } from "./brood";
import { about, HALT, kinAt, nearest, bodyOf, touchedKin, type Family } from "./cubs";
import { dashAt, runInto, rush, type Dasher } from "./dash";
import { BOUNCE, buried, HUG, onBack, shake, shakerBear, SOFT, STARTLE, startler, type Fork, type Shaker, type Sleeper } from "./bear-tricks";
import { rungBetween, type Bell } from "./bells";
import { fly, hits, THROW, throwAt, Way, type Monkey, type Throw } from "./monkeys";
import {
  defaults,
  type Settings,
  type Obstacle,
  clamp,
  turnRate,
  impact,
  snowpack,
} from "./carving";
/** DOM-free, metre/second simulation. Terrain uses the same triangular surface as the GPU. */
export const ENGINE_VERSION = "white-descent-2.0";
export const STEP = 1 / 120;
// How fast the wall of a half-pipe turns a skier back (rad/s).
const HOLD = 3.2;
export const LENGTH = 1800;
export const CELL = 10;
export type Input = {
  steer: number;
  tuck: boolean;
  brake: boolean;
  jump?: boolean;
  edge?: number;
};
export const emptyInput = (): Input => ({
  steer: 0,
  tuck: false,
  brake: false,
});
export type Phase = "ready" | "skiing" | "paused" | "finished";
export function vertexHeight(x: number, z: number, seed = 147) {
  const p = (seed % 1000) * 0.013;
  return (
    2400 +
    (z > 0 && z < 1700 && z % 500 === 480 ? 1.15 : 0) -
    z * 0.29 +
    Math.sin(z * 0.009 + p) * 5 +
    Math.cos(x * 0.018 + z * 0.004 + p) * 3 +
    Math.pow(Math.abs(x) / 80, 2) * 9
  );
}
export function height(
  x: number,
  z: number,
  seed = 147,
  terrain: Terrain = vertexHeight,
) {
  const ix = Math.floor(x / CELL) * CELL,
    iz = Math.floor(z / CELL) * CELL;
  const u = (x - ix) / CELL,
    v = (z - iz) / CELL;
  const a = terrain(ix, iz, seed),
    b = terrain(ix + CELL, iz, seed);
  const c = terrain(ix, iz + CELL, seed),
    d = terrain(ix + CELL, iz + CELL, seed);
  return u + v <= 1
    ? a + (b - a) * u + (c - a) * v
    : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
/** Exact normal of the same grid triangle used by height() and the mesh. */
export function surfaceAt(
  x: number,
  z: number,
  seed = 147,
  terrain: Terrain = vertexHeight,
) {
  const ix = Math.floor(x / CELL) * CELL,
    iz = Math.floor(z / CELL) * CELL;
  const a = terrain(ix, iz, seed),
    b = terrain(ix + CELL, iz, seed);
  const c = terrain(ix, iz + CELL, seed),
    d = terrain(ix + CELL, iz + CELL, seed);
  const lower = (x - ix + z - iz) / CELL <= 1;
  const dx = (lower ? b - a : d - c) / CELL;
  const dz = (lower ? c - a : d - b) / CELL;
  const length = Math.hypot(dx, 1, dz);
  return {
    height: height(x, z, seed, terrain),
    normal: { x: -dx / length, y: 1 / length, z: -dz / length },
  };
}
export type CoreEvent = {
  serial: number;
  type:
    | "start"
    | "pause"
    | "resume"
    | "finish"
    | "boundary"
    | "jump"
    | "crest"
    | "land"
    | "fall"
    | "recover"
    | "plunge"
    | "fox"
    | "hare"
    | "bear"
    | "fish"
    | "reindeer"
    | "snowman"
    | "ball"
    | "slide"
    | "eagle"
    | "owl"
    | "boarder"
    | "monkey"
    | "bounce"
    | "shake"
    | "lord"
    | "foxes"
    | "impact";
  tick: number;
  time: number;
};
export class Descent {
  phase: Phase = "ready";
  x = 0;
  z = 0;
  y: number;
  speed = 0;
  heading = 0;
  time = 0;
  accumulator = 0;
  tick = 0;
  finishCount = 0;
  boundaryContacts = 0;
  private atBoundary = false;
  private velocity = { x: 0, y: 0, z: 0 };
  private serial = 0;
  private events: CoreEvent[] = [];
  private emit(type: CoreEvent["type"]) {
    this.events = [
      ...this.events.filter((e) => e.tick === this.tick).slice(-3),
      { serial: ++this.serial, type, tick: this.tick, time: this.time },
    ];
  }
  readonly seed: number;
  readonly trial?: Trial;
  readonly length: number;
  // The full course's layout (#153). Trial pages keep NORTH RIDGE's
  // terrain and speed limits, and their own obstacles.
  readonly course: Course;
  readonly terrain: Terrain;
  // Seconds of this clock per real second (pace.ts); 1 on trial pages.
  readonly pace: number;
  // Half the piste's width (m): the boundary the skier cannot pass.
  readonly half: number;
  // A course's own mesh and its stretches beside a drop. Trial pages and
  // the ordinary courses have neither.
  readonly grid?: Grid;
  private narrows: Narrows[];
  // Over the edge: where, for how many more ticks, and how often so far.
  private lost: { at: Narrows; ticks: number; from: { x: number; z: number } } | null = null;
  private slips = new Map<Narrows, number>();
  // Bears and pits (traps.ts). Trial pages and most courses have neither.
  private readonly bears: Bear[];
  private readonly pits: Pit[];
  // In a pit: where the skier fell in, where it gets out, and for how long.
  private pit: { x: number; z: number; to: { x: number; z: number }; ticks: number } | null = null;
  // The bear run into last, where it stood then, and when (s).
  private met: { bear: Bear; x: number; time: number } | null = null;
  // How often a bear was run into, for the sound.
  bumps = 0;
  private readonly fish: Fish[];
  // The fish touched last and when (s), and how often one was.
  private slap: { fish: Fish; time: number } | null = null;
  slaps = 0;
  // Reindeer and snowmen run into, and when (s): each only once a run.
  private readonly reindeer: Reindeer[];
  private readonly snowmen: Snowman[];
  readonly touched = new Map<Reindeer | Snowman | Comer, number>();
  // Whom another skier ran into on this hill, and when (field.ts). Only for
  // the drawing: the run itself does not know of it.
  readonly jostled = new Map<Comer, number>();
  // Another run on whose hill this one meets the animals on boards: they are
  // where that run has them, not where they would be for this skier alone.
  host: Descent | null = null;
  // How often either was, for the sound.
  nudges = 0;
  knocks = 0;
  // What comes from ahead (comers.ts), and how far each one that is under way
  // has come. Then how often one struck, and how many eagles have cried.
  private readonly comers: Comer[];
  private readonly coming = new Map<Comer, number>();
  crashes = 0;
  pecks = 0;
  cries = 0;
  // Owls that have set off, and that brushed the skier.
  hoots = 0;
  flaps = 0;
  // Animals on boards run into, and passed so closely that they wave.
  tumbles = 0;
  cheers = 0;
  private readonly greeted = new Set<Comer>();
  // Macaques (monkeys.ts): the ball of each that has thrown, how many have,
  // and how often one hit. Friendly ones only watch: in a replay of a run
  // from before they were there.
  private readonly monkeys: Monkey[];
  private readonly balls = new Map<Monkey, Throw>();
  private readonly pelting = new Map<Monkey, number>();
  private readonly way = new Way();
  friendly = false;
  // Bells (bells.ts): when each rang (s), and how many in a row the last one
  // ended.
  private readonly bells: Bell[];
  private readonly rung = new Map<Bell, number>();
  chain = 0;
  // Mother bears with cubs (cubs.ts), and which of a family was run into (0:
  // the mother) and when (s), once a run. Absent: a replay from before them.
  private readonly families: Family[];
  private readonly broods: Brood[];
  private readonly hugged = new Map<Family | Brood, { who: number; time: number }>();
  absent = false;
  // The lords of a lake and when each leapt (s), and the pairs of foxes with
  // when each was run into (lake-life.ts). Calm: a replay from before them.
  private readonly lords: Lord[];
  private readonly leapt = new Map<Lord, number>();
  private readonly pairs: Pair[];
  private readonly parted = new Map<Pair, number>();
  // The lord that brushed the skier last, and when (s).
  private brushed: { lord: Lord; time: number } | null = null;
  calm = false;
  // How often one broke out of the ice, for the sound.
  breaches = 0;
  throws = 0;
  pelts = 0;
  // Bears asleep, and when each last threw the skier up (s); bears that shake
  // a tree, how far each has come, and when its snow hit (bear-tricks.ts).
  // Alone: a replay from before them.
  private readonly sleepers: Sleeper[];
  private readonly bounced = new Map<Sleeper, number>();
  private readonly shakers: Shaker[];
  // Bears that run across: how far each has come, and when one was run into.
  private readonly dashers: Dasher[];
  private readonly dashing = new Map<Dasher, number>();
  private readonly rammed = new Map<Dasher, number>();
  dashes = 0;
  private readonly shaking = new Map<Shaker, number>();
  private readonly snowed = new Map<Shaker, number>();
  // Whose partner the skier has run into.
  private readonly scared = new Set<Shaker>();
  private sprung = false;
  alone = false;
  bounces = 0;
  // Where the course divides: when the skier came to the signs, which way it
  // took, and when both ways were one again (s).
  private readonly forked: { from: number | null; road: boolean; by: number | null } = { from: null, road: false, by: null };
  shakes = 0;
  dumps = 0;
  // A jump pressed on the way to the lip of a leap, kept for it.
  private poised = false;
  exitSpeed = 0;
  // Called after every step of a run (#153 phase 5): the other skiers and
  // the ghost recorder follow the run from here. Never read by the physics.
  onStep: ((input: Input) => void) | null = null;
  options: Settings;
  readonly obstacles: Obstacle[];
  grounded = true;
  edgeAngle = 0;
  travelHeading = 0;
  slipAngle = 0;
  airPitch = 0;
  verticalSpeed = 0;
  airTime = 0;
  lastLandingAngle = 0;
  lastImpactSpeed = 0;
  jumps = 0;
  crests = 0;
  landings = 0;
  falls = 0;
  // Highest speed reached this run (m/s), for the result card (#151).
  // Read-only bookkeeping: it never feeds back into the physics.
  topSpeed = 0;
  // Full-course gate scoring (#151), bookkeeping only. The snapshot keeps
  // gates/score null (contract v1); the UI reads these fields directly.
  gate = 0;
  missed: number[] = [];
  // Free Ride and the lesson run the same course with no gates scored.
  scoring = true;
  splits: number[] = [];
  strikes = 0;
  fallRemaining = 0;
  get playful() {
    return this.trial?.layout === "play";
  }
  drops = 0;
  plungeTicks = 0;
  foxStart = -1;
  private escape?: { tick: number; x: number; sign: number };
  startled = false;
  // When the hare was brushed (s), for the note on screen.
  private startledAt = 0;
  get fox() {
    const elapsed = this.foxStart < 0 ? 0 : (this.tick - this.foxStart) * STEP;
    const stride = 8.3 + (Math.abs(this.seed) % 5) * 0.12;
    const sign = this.escape?.sign ?? (this.seed % 2 ? 1 : -1);
    // Dash away from the skier, even if that reverses the original crossing.
    const x = this.escape
      ? this.escape.x + sign * (this.tick - this.escape.tick) * STEP * 23
      : sign * (-31 + elapsed * stride);
    return { x: clamp(x, -78, 78), z: 270, sign, elapsed };
  }
  private obstacle: Obstacle | null = null;
  private crack: Crack | null = null;
  private heldJump = false;
  private jumpQueued = false;
  // Keyboard and pointer taps can begin and end between two rendered frames.
  queueJump() {
    if (this.phase === "skiing" && this.grounded && !this.fallRemaining)
      this.jumpQueued = true;
  }
  clearJump() {
    this.jumpQueued = this.heldJump = false;
  }
  private steering = 0;
  get snow() {
    if (this.options.snow !== "auto") return this.options.snow;
    return this.trial
      ? trialSnow(this.x, this.z, this.trial)
      : snowAt(this.course, this.x, this.z);
  }
  configure(options: Partial<Settings>) {
    if (this.phase === "skiing") return;
    const next = { ...this.options, ...options };
    next.sensitivity = Number.isFinite(next.sensitivity)
      ? clamp(next.sensitivity, 0.65, 1.25)
      : 1;
    this.options = next;
  }
  constructor(
    seed = 147,
    options: Partial<Settings> = {},
    trial?: Trial,
    course: Course = northRidge,
  ) {
    this.trial = trial;
    this.course = course;
    this.pace = trial ? 1 : rateOf(course);
    this.terrain = course.terrain ?? vertexHeight;
    this.half = trial ? 65 : (course.half ?? 65);
    this.length = trial ? trialLength : course.length;
    this.grid = trial ? undefined : course.grid;
    this.narrows = (!trial && course.narrows) || [];
    this.bears = (!trial && course.bears) || [];
    this.pits = (!trial && course.pits) || [];
    this.fish = (!trial && course.fish) || [];
    this.reindeer = (!trial && course.reindeer) || [];
    this.snowmen = (!trial && course.snowmen) || [];
    this.comers = (!trial && course.comers) || [];
    this.monkeys = (!trial && course.monkeys) || [];
    this.bells = (!trial && course.bells) || [];
    this.families = (!trial && course.families) || [];
    this.broods = (!trial && course.broods) || [];
    this.sleepers = (!trial && course.sleepers) || [];
    this.shakers = (!trial && course.shakers) || [];
    this.dashers = (!trial && course.dashers) || [];
    this.lords = (!trial && course.lords) || [];
    this.pairs = (!trial && course.pairs) || [];
    this.options = { ...defaults };
    this.configure(options);
    this.seed = seed;
    this.obstacles = (trial ? obstacles(seed, trial) : course.obstacles(seed)).map(
      (o) => ({ ...o, base: this.ground(o.x, o.z) }),
    );
    this.y = this.ground(0, 0);
  }
  /** Terrain height and surface of this course, every pit covered. */
  ground(x: number, z: number) {
    if (this.grid) return gridSurface(this.grid, this.terrain, x, z, this.seed).height;
    return height(x, z, this.seed, this.terrain);
  }
  /** The stretch whose drop lies under (x, z), if one does. */
  overDrop(x: number, z: number) {
    const n = this.narrows.find((n) => z >= n.start && z < n.end);
    return n && !n.ledges.some((l) => x >= l.left(z) && x <= l.right(z)) ? n : null;
  }
  /** The snow at (x, z); over a drop, that of the nearest edge. */
  rim(x: number, z: number) {
    const n = this.overDrop(x, z);
    if (!n) return this.ground(x, z);
    const edges = n.ledges.flatMap((l) => [l.left(z), l.right(z)]);
    return this.ground(
      edges.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)),
      z,
    );
  }
  /** Where the hare is now, while it is on the run. */
  get hare() {
    return this.trial ? null : (this.course.hare?.(this.time) ?? null);
  }
  /** Where a bear of the course stands across the run (x) now. */
  bearX(b: Bear) {
    return this.met?.bear === b ? this.met.x : bearAt(b, this.x, this.z);
  }
  /** Seconds since this bear was run into, or none. */
  sinceBear(b: Bear) {
    return this.met?.bear === b ? this.time - this.met.time : null;
  }
  /** The mother (0) and the cubs of a family now; they stand still for a
   *  while once one of them was run into. */
  kin(f: Family) {
    const met = this.hug(f)?.time;
    return kinAt(f, met === undefined ? this.time : Math.max(met, this.time - HALT));
  }
  /** The same of cubs that romp, and what each is up to. */
  brood(b: Brood) {
    return broodAt(b, this.time, this.hug(b));
  }
  /** Who of a family was run into, and when, as far as it has happened. */
  hug(f: Family | Brood) {
    const met = this.hugged.get(f);
    return met && met.time <= this.time ? met : null;
  }
  /** Notes at a time of the run (s) whom a skier at (x, z) runs into. */
  embrace(x: number, z: number, feet: number, slack = 0) {
    const packs: (Family | Brood)[] = [
      ...(this.absent ? [] : this.families.filter((f) => about(f, z))),
      ...(this.alone ? [] : this.broods.filter((b) => aboutBrood(b, z))),
    ];
    for (const f of packs) {
      const kin = "seat" in f ? this.brood(f).kin : this.kin(f),
        who = touchedKin(kin, x, z, feet, slack);
      if (who < 0) continue;
      const first = !this.hug(f);
      if (first) this.hugged.set(f, { who, time: this.time });
      return { who, at: kin[who], first };
    }
    return null;
  }
  /** Seconds since this lord broke out of the ice, or none. */
  sinceLeap(l: Lord) {
    const at = this.leapt.get(l);
    return at === undefined || at > this.time ? null : this.time - at;
  }
  /** Lets the lords leap for a skier at z, at a time of the run (s). */
  stir(z: number, time: number) {
    if (this.calm) return;
    for (const l of this.lords) {
      if (z < l.at || this.leapt.has(l)) continue;
      this.leapt.set(l, time);
      this.breaches++;
    }
  }
  /** Seconds since this pair of foxes was run into, or none. */
  sinceParted(p: Pair) {
    const at = this.parted.get(p);
    return at === undefined || at > this.time ? null : this.time - at;
  }
  /** The time a pair skates by (s): it stands still while they sit. */
  dance(p: Pair) {
    const since = this.sinceParted(p);
    return since === null ? this.time : this.time - Math.min(since, SIT);
  }
  /** Notes now which pair a skier at (x, z) runs into. */
  part(x: number, z: number, feet: number, slack = 0) {
    if (this.calm) return null;
    const pair = this.pairs.find((p) => pairHit(p, this.dance(p), x, z, feet, slack));
    if (!pair) return null;
    const first = this.sinceParted(pair) === null;
    if (first) this.parted.set(pair, this.time);
    return { pair, first };
  }
  surface(x: number, z: number) {
    if (this.grid) return gridSurface(this.grid, this.terrain, x, z, this.seed);
    return surfaceAt(x, z, this.seed, this.terrain);
  }
  start() {
    this.reset();
    if (this.trial) this.speed = 18;
    this.phase = "skiing";
    this.emit("start");
  }
  reset() {
    this.drops = this.plungeTicks = 0;
    this.foxStart = -1;
    this.escape = undefined;
    this.startled = false;
    this.exitSpeed = 0;
    this.tick = this.finishCount = this.boundaryContacts = this.serial = 0;
    this.atBoundary = false;
    this.events = [];
    this.grounded = true;
    this.clearJump();
    this.obstacle = null;
    this.crack = null;
    this.lost = null;
    this.slips.clear();
    this.pit = this.met = this.slap = null;
    this.bumps = this.slaps = this.nudges = this.knocks = 0;
    this.crashes = this.pecks = this.cries = this.hoots = this.flaps = this.throws = this.pelts = 0;
    this.tumbles = this.cheers = 0;
    this.greeted.clear();
    this.poised = false;
    this.touched.clear();
    this.jostled.clear();
    this.coming.clear();
    this.balls.clear();
    this.pelting.clear();
    this.rung.clear();
    this.chain = 0;
    this.hugged.clear();
    this.bounced.clear();
    this.shaking.clear();
    this.snowed.clear();
    this.scared.clear();
    this.dashing.clear();
    this.rammed.clear();
    this.dashes = 0;
    this.bounces = this.shakes = this.dumps = 0;
    Object.assign(this.forked, { from: null, road: false, by: null });
    this.sprung = false;
    this.leapt.clear();
    this.parted.clear();
    this.brushed = null;
    this.breaches = 0;
    this.way.clear();
    this.edgeAngle =
      this.travelHeading =
      this.slipAngle =
      this.airPitch =
      this.verticalSpeed =
      this.airTime =
      this.steering =
        0;
    this.lastLandingAngle =
      this.lastImpactSpeed =
      this.jumps =
      this.crests =
      this.landings =
      this.falls =
      this.topSpeed =
      this.gate =
      this.strikes =
      this.fallRemaining =
        0;
    this.velocity = { x: 0, y: 0, z: 0 };
    this.missed = [];
    this.splits = [];
    this.phase = "ready";
    this.x =
      this.z =
      this.speed =
      this.heading =
      this.time =
      this.accumulator =
        0;
    this.y = this.ground(0, 0);
  }
  pause() {
    if (this.phase === "skiing") {
      this.phase = "paused";
      this.emit("pause");
    }
    this.accumulator = 0;
  }
  resume() {
    if (this.phase === "paused") {
      this.phase = "skiing";
      this.emit("resume");
    }
    this.accumulator = 0;
  }
  advance(delta: number, input: Input) {
    if (this.phase !== "skiing" || !Number.isFinite(delta) || delta <= 0)
      return;
    this.accumulator += Math.min(delta, 0.1) * this.pace;
    const most = 12 * this.pace;
    let count = 0;
    while (this.accumulator + 1e-10 >= STEP && count < most) {
      this.step(input);
      this.accumulator = Math.max(0, this.accumulator - STEP);
      count++;
    }
    if (count === most) this.accumulator = 0;
  }
  private fall() {
    this.falls++;
    this.fallRemaining = 1.4;
    this.speed = 0;
    this.emit("fall");
  }
  private slip(at: Narrows) {
    this.grounded = false;
    this.verticalSpeed = Math.min(0, this.verticalSpeed);
    this.lost = { at, ticks: 130, from: { x: this.x, z: this.z } };
    this.drops++;
    this.emit("plunge");
  }
  // Down beside the edge, then back up before the hard part.
  private tumble(lost: NonNullable<Descent["lost"]>) {
    this.airTime += STEP;
    this.verticalSpeed -= 9.81 * STEP;
    this.speed *= 0.97;
    this.x += Math.sin(this.travelHeading) * this.speed * STEP;
    this.z += Math.cos(this.travelHeading) * this.speed * STEP;
    this.y = Math.max(this.ground(this.x, this.z), this.y + this.verticalSpeed * STEP);
    if (--lost.ticks) return;
    const { at } = lost,
      times = this.slips.get(at) ?? 0,
      back = at.rescue?.(lost.from.x, lost.from.z, times) ?? at.back[Math.min(times, at.back.length - 1)];
    this.slips.set(at, times + 1);
    this.lost = null;
    this.x = back.x;
    this.z = back.z;
    this.y = this.ground(back.x, back.z);
    this.grounded = true;
    this.verticalSpeed = this.airTime = this.airPitch = 0;
    if (this.jumps + this.crests > this.landings) this.landings++;
    this.clearJump();
    this.fall();
  }
  // Into a pit: down, then a hop out beside it. The way down the hill is
  // never lost, only the time.
  private plunge(at: Pit) {
    this.pit = { x: this.x, z: this.z, to: beside(this.pits, at, this.x), ticks: 0 };
    this.grounded = false;
    this.verticalSpeed = this.speed = 0;
    this.drops++;
    this.emit("plunge");
  }
  private climb(pit: NonNullable<Descent["pit"]>) {
    const { to } = pit,
      n = ++pit.ticks,
      top = this.ground(this.x, this.z);
    this.airTime += STEP;
    const ease = (v: number) => v * v * (3 - 2 * v);
    if (n <= PIT_IN) {
      this.y = top - PIT_DEEP * ease(n / PIT_IN);
      return;
    }
    const u = (n - PIT_IN) / PIT_OUT,
      { x, z } = this;
    this.x = pit.x + (to.x - pit.x) * ease(u);
    this.z = pit.z + (to.z - pit.z) * ease(u);
    this.speed = Math.hypot(this.x - x, this.z - z) / STEP;
    this.y = this.ground(this.x, this.z) - PIT_DEEP * (1 - ease(u)) + 6 * u * u * (1 - u);
    if (u < 1) return;
    this.pit = null;
    this.y = this.ground(this.x, this.z);
    this.grounded = true;
    this.verticalSpeed = this.airTime = this.airPitch = 0;
    if (this.jumps + this.crests > this.landings) this.landings++;
    this.clearJump();
    this.fall();
  }
  // A bear is as good as a wall, but a soft one: the skier loses the rhythm
  // and slides round it, on the side already taken.
  private meet() {
    for (const b of this.bears) {
      if (Math.abs(b.z - this.z) >= BEAR) continue;
      const x = this.bearX(b),
        off = this.x - x;
      if (Math.hypot(off, b.z - this.z) >= BEAR) continue;
      if (this.y - this.ground(this.x, this.z) > BEAR_TALL) continue;
      if (this.met?.bear !== b) {
        this.met = { bear: b, x, time: this.time };
        this.bumps++;
        this.speed *= 0.3;
        this.emit("bear");
      }
      const side = Math.sign(off) || 1;
      this.x += side * 5 * STEP;
      const deep = Math.sqrt(Math.max(0, BEAR ** 2 - (this.x - x) ** 2));
      // Held in front of it; whoever is past its middle goes on.
      if (this.z < b.z) this.z = Math.min(this.z, b.z - deep);
      this.y = Math.max(this.y, this.ground(this.x, this.z));
      if (this.grounded) this.y = this.ground(this.x, this.z);
    }
  }
  // The same with a mother bear or a cub, whose body is longer than wide.
  private cuddle() {
    const met = this.embrace(this.x, this.z, this.y - this.ground(this.x, this.z));
    if (!met) return;
    if (met.first) {
      this.bumps++;
      this.speed *= met.who ? 0.5 : 0.3;
      this.emit("bear");
    }
    this.x += (Math.sign(this.x - met.at.x) || 1) * 5 * STEP;
    this.halt(nearest(met.at, met.who, this.x, this.z), bodyOf(met.who).near);
  }
  // Held in front of something soft; whoever is past its middle goes on.
  private halt(body: { x: number; z: number }, near: number) {
    const deep = Math.sqrt(Math.max(0, near ** 2 - (this.x - body.x) ** 2));
    if (this.z < body.z) this.z = Math.min(this.z, body.z - deep);
    this.y = Math.max(this.y, this.ground(this.x, this.z));
    if (this.grounded) this.y = this.ground(this.x, this.z);
  }
  // Which way at a fork, and how long it takes. The physics never reads it.
  private choose({ signs, join, to, between }: Fork) {
    const way = this.forked;
    if (way.from === null && this.z >= signs) way.from = this.time;
    if (this.z < join) way.road = this.x < between;
    if (way.by === null && this.z >= to) way.by = this.time;
  }
  /** What to tell at the fork: ahead of it, or the way taken and its real seconds. */
  private get choice() {
    const { fork } = this.course,
      { from, road, by } = this.forked;
    if (!fork) return null;
    if (this.z > fork.signs - 95 && this.z < fork.split) return "ahead" as const;
    if (from === null || by === null || this.time - by > 2.6 * this.pace) return null;
    return { road, seconds: (by - from) / this.pace };
  }
  /** Seconds since this bear threw the skier up, or none. */
  sinceBounce(s: Sleeper) {
    const at = this.bounced.get(s);
    return at === undefined || at > this.time ? null : this.time - at;
  }
  /** Notes it at a time of the run (s). */
  spring(s: Sleeper, time: number) {
    this.bounced.set(s, time);
  }
  /** The bear asleep that a skier here, y over sea level, is on, if any. */
  napping(x: number, y: number, z: number) {
    if (this.alone) return null;
    const feet = y - this.ground(x, z);
    return this.sleepers.find((s) => onBack(s, x, z, feet) && (this.sinceBounce(s) ?? 9) > 1) ?? null;
  }
  // Up from its back, as fast as before and higher than any jump.
  private bound() {
    const s = this.napping(this.x, this.y, this.z);
    if (!s) return;
    this.spring(s, this.time);
    this.bounces++;
    if (!this.grounded) this.landings++;
    this.crests++;
    const n = this.surface(this.x, this.z).normal,
      vx = Math.sin(this.travelHeading) * this.speed,
      vz = Math.cos(this.travelHeading) * this.speed;
    this.grounded = false;
    this.airTime = 0;
    this.verticalSpeed = BOUNCE - (vx * n.x + vz * n.z) / n.y;
    this.sprung = true;
    this.clearJump();
    this.emit("bounce");
  }
  /** How far the shaking of a tree has come, or null before it begins. */
  shook(s: Shaker) {
    return this.shaking.get(s) ?? null;
  }
  /** Puts them where they were in a saved run. */
  reshake(list: readonly (number | null)[]) {
    this.shakers.forEach((s, i) => {
      const p = list[i];
      if (p === null || p === undefined) this.shaking.delete(s);
      else this.shaking.set(s, p);
    });
  }
  /** Lets the bears shake their trees with a skier at z. */
  rustle(z: number, dt: number) {
    if (this.alone) return;
    for (const s of this.shakers) {
      const was = this.shook(s),
        now = shake(s, was, z, dt);
      if (now === null) continue;
      if (was === null) this.shakes++;
      this.shaking.set(s, now);
    }
  }
  /** Seconds since the snow of this tree hit, or none. */
  sinceDump(s: Shaker) {
    const at = this.snowed.get(s);
    return at === undefined || at > this.time ? null : this.time - at;
  }
  /** Notes at a time of the run (s) whose snow comes down on a skier at (x, z). */
  dump(x: number, z: number, time: number) {
    const s = this.shakers.find((s) => !this.snowed.has(s) && buried(s, this.shook(s), x, z));
    if (s) this.snowed.set(s, time);
    return s ?? null;
  }
  // Under the snow of a tree: slowed, never down. The bear is as soft as any.
  private snowUnder() {
    if (this.dump(this.x, this.z, this.time)) {
      this.dumps++;
      this.speed *= 0.6;
      this.emit("shake");
    }
    if (this.alone) return;
    for (const s of this.shakers) {
      if (Math.abs(s.z - this.z) > 3) continue;
      const bear = shakerBear(s);
      if (Math.hypot(this.x - bear.x, this.z - bear.z) >= HUG) continue;
      this.x += (Math.sign(this.x - bear.x) || 1) * 5 * STEP;
      this.halt(bear, HUG);
    }
    // Into the one that sprang up: slowed like by any bear, and only once.
    for (const s of this.shakers) {
      const at = startler(s, this.shook(s));
      if (!at || at.up < 0.5 || Math.hypot(this.x - at.x, this.z - at.z) >= STARTLE) continue;
      if (this.y - this.ground(this.x, this.z) > BEAR_TALL) continue;
      if (!this.scared.has(s)) {
        this.scared.add(s);
        this.bumps++;
        this.speed *= 0.5;
        this.emit("bear");
      }
      this.x += (Math.sign(this.x - at.x) || 1) * 5 * STEP;
      this.halt(at, STARTLE);
    }
  }
  /** How far a bear that runs across has come, or null before it sets off. */
  dashed(d: Dasher) {
    return this.dashing.get(d) ?? null;
  }
  /** Puts them where they were in a saved run. */
  redash(list: readonly (number | null)[]) {
    this.dashers.forEach((d, i) => {
      const p = list[i];
      if (p === null || p === undefined) this.dashing.delete(d);
      else this.dashing.set(d, p);
    });
  }
  /** Lets them run with a skier at z. */
  gallop(z: number, dt: number) {
    if (this.alone) return;
    for (const d of this.dashers) {
      const was = this.dashed(d),
        now = rush(d, was, z, dt);
      if (now === null) continue;
      if (was === null) this.dashes++;
      this.dashing.set(d, now);
    }
  }
  // Into one of them: it runs on, the skier is slowed, once, and never down.
  private ram() {
    if (this.alone) return;
    for (const d of this.dashers) {
      if (this.rammed.has(d) || Math.abs(d.way.z - this.z) > 6) continue;
      if (!runInto(dashAt(d, this.dashed(d)), this.x, this.z, this.y - this.ground(this.x, this.z))) continue;
      this.rammed.set(d, this.time);
      this.bumps++;
      this.speed *= 0.4;
      this.emit("bear");
    }
  }
  // A fish in the face: it flies on, the skier loses a little speed.
  private splash() {
    for (const f of this.fish) {
      if (Math.min(f.from.z, f.to.z) > this.z + FISH || Math.max(f.from.z, f.to.z) < this.z - FISH)
        continue;
      if (this.slap?.fish === f && this.time - this.slap.time < f.every / 2) continue;
      const at = fishAt(f, this.time);
      if (!at || Math.hypot(at.x - this.x, at.z - this.z) >= FISH) continue;
      // From the skis to the top of the head.
      const feet = this.y - this.ground(this.x, this.z);
      if (at.up < feet - 0.3 || at.up > feet + 2.1) continue;
      this.slap = { fish: f, time: this.time };
      this.slaps++;
      this.speed *= 0.8;
      this.emit("fish");
    }
  }
  // Foxes in the way: they let go and sit down, the skier loses the rhythm and
  // slides past. The lord in its leap costs more, but nobody falls.
  private frolic() {
    const feet = this.y - this.ground(this.x, this.z),
      met = this.part(this.x, this.z, feet);
    if (met) {
      if (met.first) {
        this.nudges++;
        this.speed *= 0.55;
        this.emit("foxes");
      }
      this.x += (Math.sign(this.x - met.pair.x) || 1) * 3 * STEP;
      if (this.grounded) this.y = this.ground(this.x, this.z);
    }
    const lord = this.lords.find(
      (l) => this.brushed?.lord !== l && lordHits(l, this.sinceLeap(l), this.x, this.z, feet),
    );
    if (!lord) return;
    this.brushed = { lord, time: this.time };
    this.bumps++;
    this.speed *= 0.5;
    this.emit("lord");
  }
  /** The reindeer or snowman a skier at this place now runs into, if any. */
  touch(x: number, z: number, feet: number) {
    const deer = this.reindeer.find((d) => {
      if (feet > DEER_TALL || Math.abs(d.z - z) > 2 * DEER.along || this.touched.has(d)) return false;
      const at = deerAt(d, z);
      return Math.abs(at.x - x) < DEER.across && Math.abs(at.z - z) < DEER.along;
    });
    if (deer) return { deer };
    const snowman = this.snowmen.find((s) => {
      if (Math.abs(s.z - z) > 2 || this.touched.has(s)) return false;
      const { radius, height } = snowmanSize(s);
      return feet < height && Math.hypot(s.x - x, s.z - z) < radius + 0.42;
    });
    return snowman ? { snowman } : null;
  }
  // A reindeer leaps over the skier, who loses the rhythm. A snowman falls
  // to pieces, and its snow takes more of the speed.
  private run() {
    const met = this.touch(this.x, this.z, this.y - this.ground(this.x, this.z));
    if (!met) return;
    this.touched.set(met.deer ?? met.snowman, this.time);
    if (met.deer) this.nudges++;
    else this.knocks++;
    this.speed *= met.deer ? 0.55 : 0.4;
    this.emit(met.deer ? "reindeer" : "snowman");
  }
  /** How far one from ahead has come (comers.ts), or null: not under way. */
  come(o: Comer): number | null {
    if (this.host && o.kind === "boarder") return this.host.come(o);
    return this.coming.get(o) ?? null;
  }
  /** Puts them where they were in a saved run; restart: all of them waiting. */
  rewind(fronts: readonly (number | null)[]) {
    this.restart();
    this.comers.forEach((o, i) => {
      const at = fronts[i];
      if (at !== null) this.coming.set(o, at);
    });
  }
  restart() {
    this.coming.clear();
  }
  /** How loud the snow that is under way rumbles for the skier, 0..1. */
  get rumble() {
    return this.comers.reduce((most, o) => {
      const p = this.come(o);
      if (p === null || p <= o.at || !(o.kind === "ball" || o.kind === "slide") || p >= o.by) return most;
      const z = o.kind === "ball" ? o.meet.z : o.z,
        size = o.kind === "ball" ? 0.25 + o.r / 8 : 1;
      return Math.max(most, size * clamp(1 - Math.abs(z - this.z) / 130, 0, 1));
    }, 0);
  }
  /** Lets them come on, for a skier at z and dt seconds more. */
  approach(z: number, dt: number) {
    for (const o of this.comers) {
      const p = this.coming.get(o);
      if (p === undefined) {
        if (z < o.at) continue;
        if (o.kind === "eagle") this.cries++;
        if (o.kind === "owl") this.hoots++;
      }
      this.coming.set(o, p === undefined ? z : Math.max(z, p + CREEP * dt));
    }
  }
  /** The one that strikes a skier here, y over sea level, if any does. */
  struck(x: number, y: number, z: number, slack = 0) {
    const feet = y - this.rim(x, z);
    return this.comers.find((o) => !this.touched.has(o) && strikes(o, this.come(o), x, z, feet, slack)) ?? null;
  }
  // Close by an animal on its board, or under one in the air: it is pleased.
  private greet() {
    for (const o of this.comers) {
      if (o.kind !== "boarder" || this.greeted.has(o) || this.touched.has(o)) continue;
      const at = boarderAt(o, this.come(o));
      if (this.z < at.z || this.z > at.z + 4) continue;
      this.greeted.add(o);
      if (at.over || Math.abs(at.x - this.x) < 4.5) this.cheers++;
    }
  }
  // A snowball bowls the skier over, an avalanche takes most of the speed,
  // and an eagle, an owl or a hare only brushes past.
  private brave() {
    this.greet();
    const o = this.struck(this.x, this.y, this.z);
    if (!o || o.kind === "serow") return;
    this.touched.set(o, this.time);
    this.emit(o.kind);
    if (o.kind === "boarder") {
      this.tumbles++;
      this.speed *= 0.68;
      return;
    }
    if (o.kind === "eagle" || o.kind === "owl" || o.kind === "hare") {
      if (o.kind === "owl") this.flaps++;
      if (o.kind === "eagle") this.pecks++;
      this.speed *= 0.65;
      return;
    }
    this.crashes++;
    if (o.kind === "slide") {
      this.speed *= 0.3;
      return;
    }
    this.y = this.ground(this.x, this.z);
    this.grounded = true;
    this.verticalSpeed = this.airTime = this.airPitch = 0;
    if (this.jumps + this.crests > this.landings) this.landings++;
    this.clearJump();
    this.fall();
  }
  /** The ball this monkey has thrown, or null. */
  thrown(m: Monkey) {
    return this.balls.get(m) ?? null;
  }
  /** Seconds since this monkey's ball hit, or none. */
  sincePelt(m: Monkey) {
    const at = this.pelting.get(m);
    return at === undefined || at > this.time ? null : this.time - at;
  }
  /** Rings the bells between two places, passed at this time of the run (s). */
  chime(from: { x: number; z: number }, to: { x: number; z: number }, time: number) {
    for (const b of rungBetween(this.bells, from, to)) {
      if (this.rung.has(b)) continue;
      const before = this.bells[this.bells.indexOf(b) - 1];
      this.chain = before && this.rung.has(before) ? this.chain + 1 : 1;
      this.rung.set(b, time);
    }
  }
  /** What the next sign says, on the way to it, or null. */
  get hint() {
    return this.course.signs?.find((s) => s.z > this.z - 8 && s.z < this.z + 60)?.hint ?? null;
  }
  /** Seconds since this bell rang, or none. */
  sinceRung(b: Bell) {
    const at = this.rung.get(b);
    return at === undefined || at > this.time ? null : this.time - at;
  }
  /** Notes a hit at a time of the run (s). */
  pelt(m: Monkey, time: number) {
    this.pelting.set(m, time);
  }
  /** Puts the balls where they were in a saved run. */
  rethrow(list: readonly (Throw | null)[]) {
    this.monkeys.forEach((m, i) => {
      const t = list[i];
      if (t) this.balls.set(m, t);
      else this.balls.delete(m);
    });
  }
  /** Lets the monkeys throw at a skier at (x, z), and their balls fly on. */
  tease(x: number, z: number, dt: number) {
    if (this.friendly) return;
    this.way.add(x, z);
    const lane = this.way.ahead(THROW);
    for (const m of this.monkeys) {
      const t = this.balls.get(m),
        next = t ? fly(t, z, dt) : throwAt(m, lane, z);
      if (!next) continue;
      if (!t) this.throws++;
      this.balls.set(m, next);
    }
  }
  /** The monkey whose ball hits a skier here, y over sea level, if any does. */
  pelted(x: number, y: number, z: number) {
    const feet = y - this.rim(x, z);
    return this.monkeys.find((m) => {
      const t = this.balls.get(m);
      return t && !this.pelting.has(m) && hits(t, x, z, feet);
    }) ?? null;
  }
  // A snowball breaks the rhythm and costs some speed, never a fall.
  private stagger() {
    const m = this.pelted(this.x, this.y, this.z);
    if (!m) return;
    this.pelt(m, this.time);
    this.pelts++;
    this.speed *= 0.65;
    this.emit("monkey");
  }
  /** Before the lip of a leap: near it, or poised to jump from it. */
  get leaping() {
    const l = this.trial ? undefined : this.course.leap;
    if (!l || this.z < l.from || this.z >= l.z || this.x <= l.left) return null;
    return this.poised ? "poised" : "near";
  }
  /** Seconds since this one was run into, or none. */
  since(o: Reindeer | Snowman | Comer) {
    const at = this.touched.get(o);
    return at === undefined || at > this.time ? null : this.time - at;
  }
  /** Seconds since another skier ran into this one, or none. */
  sinceJostled(o: Comer) {
    const at = this.jostled.get(o);
    return at === undefined || at > this.time ? null : this.time - at;
  }
  private lately(list: readonly (Reindeer | Snowman | Comer)[]) {
    return list.some((o) => (this.since(o) ?? 9) < 1.6 * this.pace);
  }
  /** Down in a pit: where the skier fell in and how long ago (s), or none. */
  get sunk() {
    return this.pit && { x: this.pit.x, z: this.pit.z, time: this.pit.ticks * STEP };
  }
  private recover() {
    // Slide around the outside of the contact circle before standing up.
    const o = this.obstacle;
    if (o) {
      // Dead centre on an obstacle on the fall line there is no nearer side:
      // take one, or the skier would never get past it.
      const side =
        Math.sign(this.x - o.x) || -Math.sign(o.x) || (this.trial && !this.playful ? 0 : 1);
      const target = o.x + side * (o.radius + 0.8);
      this.x += clamp(target - this.x, -3 * STEP, 3 * STEP);
      this.y = this.ground(this.x, this.z);
    }
    this.fallRemaining = Math.max(0, this.fallRemaining - STEP);
    this.heading =
      this.travelHeading =
      this.edgeAngle =
      this.steering =
      this.slipAngle =
        0;
    if (!this.fallRemaining) {
      this.obstacle = null;
      this.emit("recover");
    }
  }
  step(input: Input) {
    if (this.phase !== "skiing") return;
    const previous = { x: this.x, y: this.y, z: this.z };
    const steer = Number.isFinite(input.steer) ? clamp(input.steer, -1, 1) : 0;
    const jump = this.jumpQueued || (Boolean(input.jump) && !this.heldJump);
    this.jumpQueued = false;
    this.heldJump = Boolean(input.jump);
    this.time += STEP;
    this.tick++;
    if (this.plungeTicks) {
      this.plungeTicks--;
      this.y -= STEP * 3;
      if (!this.plungeTicks) {
        this.z = 66;
        this.x = this.x < 0 ? -15 : 15;
        this.y = this.ground(this.x, this.z);
        this.grounded = true;
        this.verticalSpeed = this.airTime = this.airPitch = 0;
        if (this.jumps + this.crests > this.landings) this.landings++;
        this.fall();
      }
    } else if (this.lost) this.tumble(this.lost);
    else if (this.pit) this.climb(this.pit);
    else if (this.fallRemaining > 0) this.recover();
    else this.move(input, steer, jump, previous);
    if (this.playful) {
      if (this.foxStart < 0 && this.z >= 180) this.foxStart = this.tick;
      const f = this.fox;
      if (!this.escape && Math.hypot(this.x - f.x, this.z - f.z) < 3.65) {
        this.escape = {
          x: f.x,
          tick: this.tick,
          sign: Math.sign(f.x - this.x) || f.sign,
        };
        if (this.y - this.ground(this.x, this.z) < 0.85) {
          this.startled = true;
          this.speed *= 0.65;
          this.emit("fox");
        }
      }
    }
    if (this.bears.length && !this.pit) this.meet();
    if ((this.families.length || this.broods.length) && !this.lost && !this.fallRemaining) this.cuddle();
    if (this.fish.length && !this.pit && !this.fallRemaining) this.splash();
    if (this.lords.length || this.pairs.length) {
      this.stir(this.z, this.time);
      if (!this.pit && !this.fallRemaining) this.frolic();
    }
    if ((this.reindeer.length || this.snowmen.length) && !this.lost && !this.fallRemaining) this.run();
    if (this.comers.length) {
      this.approach(this.z, STEP);
      if (!this.lost && !this.fallRemaining) this.brave();
    }
    if (this.monkeys.length) {
      this.tease(this.x, this.z, STEP);
      if (!this.lost && !this.pit && !this.fallRemaining) this.stagger();
    }
    if (this.bells.length && !this.lost && !this.fallRemaining) this.chime(previous, this, this.time);
    if (!this.trial && this.course.fork) this.choose(this.course.fork);
    if (this.sleepers.length && !this.pit && !this.fallRemaining) this.bound();
    if (this.shakers.length) {
      this.rustle(this.z, STEP);
      if (!this.pit && !this.fallRemaining) this.snowUnder();
    }
    if (this.dashers.length) {
      this.gallop(this.z, STEP);
      if (!this.pit && !this.fallRemaining) this.ram();
    }
    const hare = this.startled ? null : this.hare;
    if (
      hare &&
      Math.hypot(this.x - hare.x, this.z - hare.z) < 1.4 &&
      this.y - this.ground(this.x, this.z) < 0.85
    ) {
      // A brush with the hare: it runs on, the skier loses the rhythm.
      this.startled = true;
      this.startledAt = this.time;
      this.speed *= 0.6;
      this.emit("hare");
    }
    this.velocity = {
      x: (this.x - previous.x) / STEP,
      y: (this.y - previous.y) / STEP,
      z: (this.z - previous.z) / STEP,
    };
    const boundary = Math.abs(this.x) === this.half;
    if (boundary && !this.atBoundary) {
      this.boundaryContacts++;
      this.emit("boundary");
    }
    this.atBoundary = boundary;
    if (this.speed > this.topSpeed) this.topSpeed = this.speed;
    if (!this.trial && this.scoring)
      while (
        this.gate < this.course.gates.length &&
        this.z >= this.course.gates[this.gate].z
      ) {
        const g = this.course.gates[this.gate];
        if (!crossGate(g, previous.x, previous.z, this.x, this.z))
          this.missed.push(this.gate);
        this.splits.push(this.time);
        this.gate++;
      }
    if (this.z >= this.length) {
      this.exitSpeed = this.speed;
      this.finishCount += 1;
      this.emit("finish");
      this.phase = "finished";
      this.speed = 0;
      this.accumulator = 0;
    }
    this.onStep?.(input);
  }
  private avoid(vz: number) {
    // Predict closest approach from current momentum. Pressure builds and
    // releases continuously, and never overrides a deliberate full turn.
    for (const o of this.obstacles) {
      const ahead = o.z - this.z;
      if (ahead < 0 || ahead > vz * 1.45) continue;
      const offset = this.x + Math.tan(this.travelHeading) * ahead - o.x;
      // While crossing the obstacle line, nudging toward the predicted
      // exit side would first steer the skier *into* the obstacle.
      if ((this.x - o.x) * offset < 0) return 0;
      const margin = clamp(1 - Math.abs(offset) / (o.radius + 5), 0, 1);
      const side =
        Math.sign(offset) || Math.sign(this.x - o.x) || -Math.sign(o.x);
      return side * margin * 0.7;
    }
    return 0;
  }
  // Near an edge with a drop, simple steering points the tips back in.
  private balance(target: number) {
    const n = this.narrows.find((n) => this.z >= n.start && this.z < n.end);
    const ledge = n?.ledges.find((l) => this.x >= l.left(this.z) && this.x <= l.right(this.z));
    if (!ledge) return target;
    const room = 2.4,
      left = clamp(1 - (this.x - ledge.left(this.z)) / room, 0, 1),
      right = clamp(1 - (ledge.right(this.z) - this.x) / room, 0, 1);
    return target + (left - right) * 0.35;
  }
  private move(
    input: Input,
    steer: number,
    jump: boolean,
    previous: { x: number; y: number; z: number },
  ) {
    const expert = this.options.assistance === "expert";
    const pressure = Number.isFinite(input.edge)
      ? clamp(input.edge!, 0, 1)
      : expert
        ? 0.15
        : 0.88;
    const assist =
      !this.playful && !expert && this.grounded && this.speed > 4
        ? this.avoid(this.speed * Math.cos(this.travelHeading))
        : 0;
    const desired = clamp(
      steer * this.options.sensitivity + assist * (1 - Math.abs(steer)),
      -1,
      1,
    );
    // A deliberate reversal takes up slack faster. No automatic recovery.
    const correcting =
      this.trial?.variant === "B" &&
      this.grounded &&
      this.travelHeading * steer < -0.018;
    this.steering +=
      (desired - this.steering) *
      (1 - Math.exp(-STEP * (correcting ? 20 : expert ? 11 : 7)));
    const tilt = this.steering * (0.27 + pressure * 0.78);
    this.edgeAngle += (tilt - this.edgeAngle) * (1 - Math.exp(-STEP * 9));
    // Progressively feather outward input in the last 17 m. At the berm
    // point the tips back downhill, without moving the skier or adding energy.
    const guard = clamp((Math.abs(this.x) - (this.half - 17)) / 17, 0, 1);
    const outward = this.x * this.steering > 0;
    let target =
      this.steering * (0.66 + pressure * 0.17) * (outward ? 1 - guard : 1) -
      Math.sign(this.x) * guard * 0.14;
    if (this.narrows.length && !expert && this.grounded) target = this.balance(target);
    // The same beside a fence, over its last 6 m.
    const lane = this.trial ? undefined : this.course.lane?.(this.z);
    if (lane) {
      const near = clamp((this.x - lane[1]) / 6 + 1, 0, 1) - clamp((lane[0] - this.x) / 6 + 1, 0, 1);
      target = target * (near * this.steering > 0 ? 1 - Math.abs(near) : 1) - near * 0.14;
      if (near) {
        // A fence that comes in turns the tips along it, rather than push.
        const side = near > 0 ? 1 : 0;
        target -= near * Math.max(0, (lane[side] - this.course.lane!(this.z + 1)[side]) * Math.sign(near));
      }
    }
    const hold = !this.trial && this.course.pipe && this.grounded ? pipeHold(this.course.pipe, this.x, this.z) : null;
    if (hold) target += hold.side * hold.push * 0.7;
    this.heading +=
      (target - this.heading) * (1 - Math.exp(-STEP * (this.grounded ? 7 : 2)));
    const n = this.surface(this.x, this.z).normal;
    const pack = snowpack[this.snow];
    const going = this.course.going?.(this.x, this.z, this.snow);
    const entry = this.speed;
    if (this.grounded) {
      const slip = this.heading - this.travelHeading;
      const yaw = turnRate(
        this.options.model,
        this.speed,
        this.edgeAngle,
        slip,
        pack.grip,
      );
      // Horizontal components of g - (g·n)n resolved along/across motion.
      const gravity = projectGravity(n, this.travelHeading);
      const drift =
        (gravity.across * (expert ? 0.75 : 0.32)) / Math.max(4, this.speed);
      this.travelHeading = clamp(
        this.travelHeading + (yaw + drift + (hold ? hold.side * hold.push ** 2 * HOLD : 0)) * STEP,
        -1.12,
        1.12,
      );
      const skid = Math.abs(Math.sin(slip)) * this.speed;
      const efficiency =
        this.trial?.variant === "A" && !input.brake
          ? carveEfficiency(this.speed, this.edgeAngle, slip)
          : 0;
      const drag =
        pack.resistance * (1 - 0.65 * efficiency) +
        (this.playful && this.snow === "powder"
          ? Math.min(1.5, this.speed * 0.1)
          : 0) +
        this.speed ** 2 * (input.tuck ? 0.00285 : 0.00435) +
        skid * (0.14 - 0.08 * pressure) * (1 - 0.75 * efficiency) +
        this.speed * (going?.hold ?? 0);
      this.speed = Math.max(
        0,
        this.speed +
          (gravity.along - drag - (input.brake ? pack.brake : 0)) * STEP,
      );
    } else {
      // Pitch forward with tuck, open the skis with brake. Air input never steers momentum.
      const pitch = input.brake ? -0.72 : input.tuck ? 0.48 : 0;
      this.airPitch += (pitch - this.airPitch) * (1 - Math.exp(-STEP * 4));
    }
    // Past fast snow the extra speed runs out little by little.
    const cap = (input.tuck ? this.course.cap.tuck : this.course.cap.glide) + (going?.over ?? 0);
    this.speed = Math.min(this.speed, this.course.going ? Math.max(cap, entry - 4 * STEP) : cap);
    this.slipAngle = this.heading - this.travelHeading;
    const vx = Math.sin(this.travelHeading) * this.speed,
      vz = Math.cos(this.travelHeading) * this.speed;
    this.x = clamp(this.x + vx * STEP, -this.half, this.half);
    this.z = Math.min(this.length, this.z + vz * STEP);
    if (lane) {
      const inside = clamp(this.x, ...this.course.lane!(this.z));
      // Against the fence one slides on along it, in the air as well.
      if (inside !== this.x) {
        this.x = inside;
        this.travelHeading = clamp(Math.atan2(inside - previous.x, this.z - previous.z), -1.12, 1.12);
      }
    }
    if (!this.trial && this.course.pipe) {
      // Never put there at once, only led: the walls rise under the skis.
      const to = pipeHold(this.course.pipe, this.x, this.z)?.x ?? this.x,
        spare = Math.sqrt(Math.max(0, this.course.cap.tuck ** 2 - vz ** 2)),
        most = Math.max(Math.abs(vx), Math.min(this.speed * 0.2, spare)) * STEP;
      this.x = previous.x + clamp(to - previous.x, -most, most);
    }
    let floor = this.surface(this.x, this.z);
    if (this.grounded) {
      const leap = this.leaping;
      if (leap) {
        this.poised ||= jump;
        jump = this.poised && this.z + vz * STEP >= this.course.leap!.z;
      }
      if (jump || !leap) this.poised = false;
      const tangentY = -(vx * n.x + vz * n.z) / n.y;
      const after = floor.normal;
      const separation = vx * after.x + tangentY * after.y + vz * after.z;
      const crest = separation > 5.6;
      if (jump || crest) {
        this.grounded = false;
        this.verticalSpeed = tangentY + (jump ? 4.95 : 0);
        if (jump) this.jumps++;
        else this.crests++;
        // Off a ramp, with a jump or without, deep snow lies where it lands.
        if (this.course.ramps?.some((o) => Math.abs(o.z - this.z) < 3 && Math.abs(o.x - this.x) < o.half + 3)) this.sprung = true;
        this.emit(jump ? "jump" : "crest");
      }
    }
    // Resolve horizontal contact before testing the landing surface. A
    // strike arrests forward motion, but cannot instantly consume altitude.
    if (!this.grounded) {
      this.airTime += STEP;
      this.y += this.verticalSpeed * STEP - 4.905 * STEP * STEP;
      this.verticalSpeed -= 9.81 * STEP;
    } else this.y = floor.height;
    // Over the edge of a ledge: skis on the snow slip off at once, a jump
    // only once it is lower than the edge.
    const drop = this.narrows.length ? this.overDrop(this.x, this.z) : null;
    if (drop && (this.grounded || this.y < this.rim(this.x, this.z))) {
      if (this.grounded) this.y = previous.y;
      this.slip(drop);
      return;
    }
    // Skis on the snow, or landing, where a pit lies under it.
    if ((this.pits.length || this.lords.length) && (this.grounded || this.y <= floor.height)) {
      const pit =
        pitAt(this.pits, this.x, this.z) ??
        pitAt(this.lords.flatMap((l) => lordHoles(l, this.sinceLeap(l))), this.x, this.z);
      if (pit) {
        this.y = floor.height;
        this.plunge(pit);
        return;
      }
    }
    if (this.playful && overGap(this.x, this.z)) {
      if (this.grounded || this.y <= floor.height) {
        this.grounded = false;
        this.speed = 0;
        this.plungeTicks = 54;
        this.drops++;
        this.emit("plunge");
      }
      return;
    }
    if (!this.obstacle)
      for (const o of this.obstacles) {
        if (o.z < this.z - 3 || o.z > this.z + 3) continue;
        const fraction = impact(previous, this, o);
        if (fraction === null) continue;
        this.x = previous.x + (this.x - previous.x) * fraction;
        this.z = previous.z + (this.z - previous.z) * fraction;
        this.speed = 0;
        floor = this.surface(this.x, this.z);
        this.strikes++;
        this.obstacle = o;
        this.emit("impact");
        if (this.grounded) this.fall();
        break;
      }
    if (this.grounded) this.y = floor.height;
    else {
      if (this.y <= floor.height) {
        const normal = floor.normal;
        this.lastImpactSpeed = Math.max(
          0,
          -(normal.x * vx + normal.z * vz + normal.y * this.verticalSpeed),
        );
        const slope = Math.atan2(
          normal.x * Math.sin(this.heading) + normal.z * Math.cos(this.heading),
          normal.y,
        );
        this.lastLandingAngle = Math.hypot(
          this.slipAngle,
          this.airPitch + 0.28 - slope,
        );
        this.y = floor.height;
        this.grounded = true;
        this.airTime = this.verticalSpeed = this.airPitch = 0;
        this.landings++;
        this.emit("land");
        if (
          this.obstacle ||
          this.lastImpactSpeed > (this.sprung ? SOFT : 9) ||
          this.lastLandingAngle > (expert && !(this.sprung && this.course.ramps) ? 0.64 : 1.05)
        )
          this.fall();
        else this.speed *= 1 - 0.08 * this.lastLandingAngle;
        this.sprung = false;
      }
    }
    // Full course: skis that run over a crack on the snow catch its lips and
    // lose most of their speed (a stumble, not a fall). A jump clears it.
    if (!this.trial && this.grounded && !this.fallRemaining) {
      const c = crackAt(this.x, this.z, this.course.cracks);
      if (c !== this.crack) {
        if (c) {
          this.speed *= 0.3;
          this.drops++;
          this.emit("plunge");
        }
        this.crack = c;
      }
    } else if (!this.grounded) this.crack = null;
  }
  snapshot() {
    return {
      ...(this.playful
        ? {
            adventure: {
              supported: !overGap(this.x, this.z),
              fox: this.fox,
              startled: this.startled,
              drops: this.drops,
              plungeTicks: this.plungeTicks,
            },
          }
        : {}),
      ...(this.narrows.length
        ? {
            valley: {
              slipping: this.lost !== null,
              // Height over the way itself, not over the bottom of a drop.
              air: this.y - this.rim(this.x, this.z),
              hare: this.startled && this.time - this.startledAt < 1.6 * this.pace,
            },
          }
        : {}),
      ...(this.bears.length || this.pits.length || this.reindeer.length || this.snowmen.length || this.comers.length
        ? {
            traps: {
              pit: this.pit !== null,
              air: this.y - this.ground(this.x, this.z),
              bear:
                (this.met !== null && this.time - this.met.time < 1.6 * this.pace) ||
                [...this.families, ...this.broods].some((f) => this.time - (this.hug(f)?.time ?? -9) < 1.6 * this.pace),
              ...(this.fish.length
                ? { fish: this.slap !== null && this.time - this.slap.time < 1.6 * this.pace }
                : {}),
              ...(this.lords.length
                ? { lord: this.brushed !== null && this.time - this.brushed.time < 1.6 * this.pace }
                : {}),
              ...(this.pairs.length
                ? { foxes: this.pairs.some((p) => (this.sinceParted(p) ?? 9) < 1.6 * this.pace) }
                : {}),
              ...(this.reindeer.length ? { reindeer: this.lately(this.reindeer) } : {}),
              ...(this.snowmen.length ? { snowman: this.lately(this.snowmen) } : {}),
              ...(this.comers.length
                ? {
                    ball: this.lately(this.comers.filter((o) => o.kind === "ball")),
                    slide: this.lately(this.comers.filter((o) => o.kind === "slide")),
                    eagle: this.lately(this.comers.filter((o) => o.kind === "eagle")),
                    ...(this.comers.some((o) => o.kind === "owl") ? { owl: this.lately(this.comers.filter((o) => o.kind === "owl")) } : {}),
                    ...(this.course.pipe ? { boarder: this.lately(this.comers.filter((o) => o.kind === "boarder")) } : {}),
                    hare: this.lately(this.comers.filter((o) => o.kind === "hare")),
                    leap: this.leaping,
                  }
                : {}),
            },
          }
        : {}),
      ...(this.monkeys.length ? { monkey: this.monkeys.some((m) => (this.sincePelt(m) ?? 9) < 1.6 * this.pace) } : {}),
      ...(this.bells.length
        ? {
            bells: {
              rung: this.bells.filter((b) => this.sinceRung(b) !== null).length,
              all: this.bells.length,
              ringing: this.bells.some((b) => (this.sinceRung(b) ?? 9) < 1.4 * this.pace),
            },
          }
        : {}),
      ...(!this.trial && this.course.signs ? { hint: this.hint } : {}),
      ...(!this.trial && this.course.fork ? { fork: this.choice } : {}),
      ...(this.sleepers.length || this.shakers.length
        ? {
            bearTricks: {
              bounce: this.sleepers.some((s) => (this.sinceBounce(s) ?? 9) < 0.9 * this.pace),
              // A cub at its play was run into, and here comes its mother.
              mother: this.broods.some((b) => {
                const met = this.hug(b);
                return met !== null && met.who > 0 && this.time - met.time < 2.4 * this.pace;
              }),
              // Bears run across ahead, or one was run into just now.
              dash: this.dashers.some((d) => this.dashed(d) !== null && this.z < d.way.z && this.z > d.way.z - 75),
              ram: this.dashers.some((d) => this.time - (this.rammed.get(d) ?? -9) < 1.6 * this.pace),
              // One has just sprung up ahead of the skier.
              roar: this.shakers.some((s) => {
                const at = startler(s, this.shook(s));
                return at !== null && at.up > 0.2 && this.z < at.z && this.z > at.z - 80 && Math.abs(this.x - at.x) < 26;
              }),
              snow: this.shakers.some((s) => (this.sinceDump(s) ?? 9) < 1.6 * this.pace),
            },
          }
        : {}),
      schemaVersion: 2,
      engineVersion: ENGINE_VERSION,
      tick: this.tick,
      finishCount: this.finishCount,
      position: { x: this.x, y: this.y, z: this.z },
      velocity:
        this.phase === "skiing" ? { ...this.velocity } : { x: 0, y: 0, z: 0 },
      boardHeading: this.heading,
      grounded: this.grounded,
      jumpQueued: this.jumpQueued,
      options: { ...this.options },
      snow: this.snow,
      edgeAngle: this.edgeAngle,
      travelHeading: this.travelHeading,
      slipAngle: this.slipAngle,
      airPitch: this.airPitch,
      verticalSpeed: this.verticalSpeed,
      airTime: this.airTime,
      lastLandingAngle: this.lastLandingAngle,
      lastImpactSpeed: this.lastImpactSpeed,
      jumps: this.jumps,
      crests: this.crests,
      landings: this.landings,
      fallRemaining: this.fallRemaining,
      ground: this.surface(this.x, this.z),
      collisions: {
        boundary: this.atBoundary,
        strikes: this.strikes,
        obstacle: this.obstacle?.id ?? null,
        boundaryContacts: this.boundaryContacts,
      },
      gates: null,
      score: null,
      falls: this.falls,
      events: this.events.map((event) => ({ ...event })),
      terminationReason: this.phase === "finished" ? "finished" : null,
      phase: this.phase,
      seed: this.seed,
      x: this.x,
      y: this.y,
      z: this.z,
      speed: this.speed,
      heading: this.heading,
      time: this.time,
      remaining: this.length - this.z,
    };
  }
}

export function projectGravity(
  n: { x: number; y: number; z: number },
  yaw: number,
) {
  const gx = 9.81 * n.y * n.x,
    gz = 9.81 * n.y * n.z;
  return {
    along: gx * Math.sin(yaw) + gz * Math.cos(yaw),
    across: gx * Math.cos(yaw) - gz * Math.sin(yaw),
  };
}
