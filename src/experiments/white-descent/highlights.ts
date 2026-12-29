import type { Descent } from "./engine";
import { crystalsOf, PICK, type Crystal } from "./crystals";
import { rivals, type RivalId } from "./rivals";
import { deerAt } from "./traps";

// The best moments of a run: gates in a row, trees and rocks passed by a
// hand's breadth, leaps, snowballs dodged, rivals overtaken, and the crystals
// along the way. One after another they make a chain that is worth more and
// more, until a fall or a missed gate breaks it. Like the judge of tricks this
// watches the run step by step and never touches it: times, medals, saved
// runs and ghosts are what they always were.
export type Moment = {
  text: string;
  points: number;
  // How many in a row, this one included; 0 where it does not count.
  chain: number;
  // Seconds of the run (the engine's).
  at: number;
};
/** What to sound, in order: the kind and how far up its scale. */
export type Chime = { kind: "crystal" | "string" | "gate" | "miss" | "close" | "great" | "passed"; step: number };

export const POINTS = { gate: 100, crystal: 10, string: 100, speed: 100, close: 150, leap: 200, air: 150, dodge: 150, overtake: 200 };
/** Real seconds in which the next one has to follow. */
export const KEEP = 7;
/** A chain multiplies up to this. */
export const MOST = 5;
/** Metres between the skier and a trunk or a rock that count as close. */
export const CLOSE = 1.6;
/** Speeds worth a word, each once a run (km/h). */
export const MARKS = [100, 120, 140, 160];
/** Metres before the finish where a close race is called out. */
export const SPRINT = 200;
const BRAVE = 11;
const BIG = 1.35;

type Other = { id: RivalId; race: Descent };

export class Highlights {
  on = false;
  score = 0;
  chain = 0;
  best = 0;
  last: Moment | null = null;
  // Crystals picked up, by their place in the list.
  readonly taken = new Set<number>();
  // The string being collected: how many of its crystals, and since when.
  found: { string: number; got: number; at: number } | null = null;
  chimes: Chime[] = [];
  // How often each kind has happened, for the result card.
  counts = { close: 0, leap: 0, dodge: 0, overtake: 0 };
  // Whether there are crystals to pick up at all: a setting.
  gather = true;
  private readonly places: readonly Crystal[];
  private readonly race: Descent;
  private next = 0;
  private since = 0;
  private gates = 0;
  private missed = 0;
  private hurt = 0;
  private cheers = 0;
  private z = 0;
  private air = 0;
  private calm = 0;
  private readonly done = new Set<unknown>();
  private readonly strings = new Map<number, number>();
  // Whether each rival was ahead when it was last clearly so.
  private readonly front = new Map<RivalId, boolean>();

  constructor(race: Descent) {
    this.race = race;
    this.places = race.trial ? [] : crystalsOf(race.course.id);
  }
  get crystals(): readonly Crystal[] {
    return this.gather ? this.places : [];
  }
  reset() {
    this.score = this.chain = this.best = 0;
    this.last = this.found = null;
    this.taken.clear();
    this.chimes = [];
    this.counts = { close: 0, leap: 0, dodge: 0, overtake: 0 };
    this.next = this.since = this.gates = this.missed = this.hurt = this.cheers = this.z = this.air = this.calm = 0;
    this.done.clear();
    this.strings.clear();
    this.front.clear();
  }
  /** What to sound since the last call. */
  hear() {
    const list = this.chimes;
    this.chimes = [];
    return list;
  }
  /** The chain is still alive. */
  get alive() {
    return this.chain > 0 && this.race.time - this.since < KEEP * this.race.pace;
  }
  private get mishaps() {
    const r = this.race;
    return r.falls + r.strikes + r.drops + r.bumps + r.nudges + r.knocks + r.crashes + r.pelts;
  }
  /** One more in the chain; without a text it only counts. */
  private add(points: number, text?: string) {
    this.chain = this.alive ? this.chain + 1 : 1;
    this.since = this.race.time;
    this.best = Math.max(this.best, this.chain);
    const worth = points * Math.min(MOST, this.chain);
    this.score += worth;
    if (text) this.last = { text, points: worth, chain: this.chain, at: this.race.time };
  }
  private once(key: unknown) {
    if (this.done.has(key)) return false;
    this.done.add(key);
    return true;
  }
  /** After every step of the run. */
  follow(others: readonly Other[] = []) {
    const r = this.race;
    if (r.tick === 1) this.reset();
    if (!this.on) return;
    const from = this.z;
    this.z = r.z;
    const hurt = this.mishaps;
    if (hurt !== this.hurt) {
      this.hurt = hurt;
      this.chain = 0;
      this.air = 0;
    }
    this.pick();
    this.pass();
    this.sprint(others);
    this.overtake(others);
    const fast = r.speed * r.pace * 3.6,
      mark = MARKS.findLast((v) => fast >= v);
    if (mark && this.once(`speed ${mark}`)) {
      this.add(POINTS.speed, `時速 ${mark} km 突破`);
      this.chimes.push({ kind: "great", step: 0 });
    }
    if (!r.fallRemaining && r.z > from) {
      this.flight();
      this.brush(from);
      this.dodge(from);
    }
  }
  private pick() {
    const r = this.race,
      crystals = this.crystals;
    while (this.next < crystals.length && crystals[this.next].z < r.z - 2) this.next++;
    for (let i = this.next; i < crystals.length && crystals[i].z < r.z + 1.2; i++) {
      const c = crystals[i];
      if (this.taken.has(i) || Math.abs(c.x - r.x) > PICK.across) continue;
      if (Math.abs(r.y - r.rim(r.x, r.z) - c.up) > PICK.high) continue;
      this.taken.add(i);
      this.score += POINTS.crystal;
      const got = (this.strings.get(c.string) ?? 0) + 1;
      this.strings.set(c.string, got);
      this.found = { string: c.string, got, at: r.time };
      this.chimes.push({ kind: "crystal", step: got - 1 });
      if (!c.last || got <= c.step) continue;
      this.add(POINTS.string, "結晶をそろえた");
      this.chimes.push({ kind: "string", step: 0 });
    }
  }
  private pass() {
    const r = this.race;
    if (r.gate === this.gates) return;
    const missed = r.missed.length > this.missed;
    this.gates = r.gate;
    this.missed = r.missed.length;
    if (missed) {
      this.chain = 0;
      this.chimes.push({ kind: "miss", step: 0 });
      return;
    }
    // The gate has a note of its own on the screen.
    this.add(POINTS.gate);
    this.chimes.push({ kind: "gate", step: Math.min(this.chain, 8) - 1 });
  }
  private flight() {
    const r = this.race;
    if (!r.grounded) {
      this.air = r.airTime;
      for (const o of r.obstacles)
        if (o.height < 1 && Math.abs(o.z - r.z) < 0.4 && Math.abs(o.x - r.x) < o.radius + 0.6 && this.once(`rock ${Math.round(o.z / 20)}`))
          this.leap("岩を飛び越え");
      for (const c of r.course.cracks)
        if (r.z >= c.start && r.z < c.end && r.x >= c.left && r.x < c.right && this.once(c)) this.leap("割れ目を飛び越え");
      for (const o of r.course.pits ?? [])
        if (Math.hypot(o.x - r.x, o.z - r.z) < o.r && this.once(o)) this.leap("穴を飛び越え");
      return;
    }
    const seconds = this.air / r.pace;
    this.air = 0;
    if (seconds < BIG) return;
    this.add(POINTS.air, `ビッグエア ${seconds.toFixed(1)} 秒`);
    this.chimes.push({ kind: "great", step: 0 });
  }
  private leap(text: string) {
    this.counts.leap++;
    this.add(POINTS.leap, text);
    this.chimes.push({ kind: "great", step: 0 });
  }
  private brush(from: number) {
    const r = this.race;
    if (r.speed < BRAVE || r.time < this.calm) return;
    for (const o of r.obstacles) {
      if (o.height < 1 || o.z <= from || o.z > r.z) continue;
      const gap = Math.abs(o.x - r.x) - o.radius;
      if (gap > CLOSE || r.y - r.ground(r.x, r.z) > o.height || !this.once(o)) continue;
      // In a wood one trunk stands for its neighbours.
      this.calm = r.time + 1.2;
      this.counts.close++;
      this.add(POINTS.close, o.type === "tree" ? "木をすれすれ" : "岩をすれすれ");
      this.chimes.push({ kind: "close", step: 0 });
      return;
    }
  }
  // Told a little past the place, when nothing has happened there.
  private dodge(from: number) {
    const r = this.race,
      passed = (z: number) => z + 3 > from && z + 3 <= r.z;
    const tell = (key: unknown, text: string) => {
      if (!this.once(key)) return;
      this.counts.dodge++;
      this.add(POINTS.dodge, text);
      this.chimes.push({ kind: "close", step: 0 });
    };
    // An animal on its board that is pleased to be passed so closely.
    if (r.cheers > this.cheers) tell(`cheer ${r.cheers}`, "どうぶつとすれちがい");
    this.cheers = r.cheers;
    for (const o of r.course.comers ?? []) {
      if (o.kind !== "ball" && o.kind !== "eagle" && o.kind !== "owl" && o.kind !== "slide") continue;
      const z = o.kind === "ball" ? o.meet.z : o.kind === "slide" ? o.z + o.half : o.z;
      if (!passed(z) || r.touched.has(o)) continue;
      const x = o.kind === "ball" ? o.meet.x : o.x;
      if (Math.abs(x - r.x) > (o.kind === "slide" ? 12 : 7)) continue;
      tell(o, { ball: "雪玉をかわした", eagle: "イヌワシをかわした", owl: "フクロウとすれちがい", slide: "雪崩をかわした" }[o.kind]);
    }
    for (const d of r.course.reindeer ?? [])
      if (passed(d.z) && !r.touched.has(d) && Math.abs(deerAt(d, d.z).x - r.x) < 5) tell(d, "トナカイとすれちがい");
    for (const b of r.course.bears ?? [])
      if (passed(b.z) && r.sinceBear(b) === null && Math.abs(r.bearX(b) - r.x) < 5.5) tell(b, "クマをかわした");
  }
  // The last stretch, when someone is close enough to fight for it.
  private sprint(others: readonly Other[]) {
    const r = this.race;
    if (r.course.length - r.z > SPRINT || r.phase !== "skiing" || this.done.has("sprint")) return;
    this.done.add("sprint");
    const rival = others
      .map((o) => ({ id: o.id, gap: Math.abs(o.race.z - r.z), on: o.race.phase === "skiing" }))
      .filter((o) => o.on && o.gap < 25)
      .sort((a, b) => a.gap - b.gap)[0];
    if (!rival) return;
    this.last = { text: `ラスト ${SPRINT} m！ ${rivals[rival.id].name} と競り合い`, points: 0, chain: 0, at: r.time };
    this.chimes.push({ kind: "great", step: 0 });
  }
  private overtake(others: readonly Other[]) {
    const r = this.race;
    for (const { id, race } of others) {
      const gap = race.z - r.z;
      if (Math.abs(gap) < 2.5 || r.z < 40 || r.phase !== "skiing") continue;
      const was = this.front.get(id),
        now = gap > 0;
      this.front.set(id, now);
      if (was === undefined || was === now) continue;
      const { name } = rivals[id];
      if (now) {
        this.last = { text: `${name} に抜かれた`, points: 0, chain: 0, at: r.time };
        this.chimes.push({ kind: "passed", step: 0 });
      } else {
        this.counts.overtake++;
        const lead = others.every((o) => o.race.z < r.z);
        this.add(POINTS.overtake, lead && others.length > 1 ? `${name} を抜いて首位！` : `${name} を抜いた！`);
        this.chimes.push({ kind: "great", step: 0 });
      }
    }
  }
}
