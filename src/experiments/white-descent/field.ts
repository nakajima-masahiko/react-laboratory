import type { Descent, Input } from "./engine";
import { playTape, Recorder, type Figure, type Tape } from "./ghost";
import { forecast, RivalRun, rivals, rivalOrder, type Form, type RivalId } from "./rivals";

export type Placing = { place: number; total: number; other: string; gap: number };
export type Ranked = { id: RivalId | "you"; name: string; score: number };

// Everyone else on the course (#153 phase 5): the AI skiers and the ghost,
// kept in step with the player's run by its own ticks.
export class Field {
  runs: RivalRun[] = [];
  ghost: Tape | null = null;
  readonly recorder = new Recorder();
  // Ticks since the start. Past the player's finish it runs on, so the
  // others still come down.
  clock = 0;
  private race: Descent;
  private form: Form = {};
  // Where animals ride in the pipe everyone meets the same ones, so the
  // others run into them too. How they get down then hangs on the player's
  // run. Once that is over the animals stay where they are, so the rest of
  // the others' runs can be skied at once: what is seen of it, by tick.
  private films = new Map<RivalRun, Figure[]>();
  constructor(race: Descent) {
    this.race = race;
    race.onStep = (input) => this.follow(input);
  }
  /** After every step of the player's run. */
  follow(input: Input) {
    if (this.race.tick === 1) {
      this.films.clear();
      for (const r of this.runs) r.start();
    }
    this.recorder.sample(this.race, input);
    this.run(this.race.tick);
  }
  /** Who is out for the next run. Not while one is on. */
  select(ids: readonly RivalId[], ghost: Tape | null, form: Form = {}) {
    if (this.race.phase === "skiing" || this.race.phase === "paused") return;
    this.clock = 0;
    this.films.clear();
    this.ghost = ghost;
    this.form = form;
    this.runs = rivalOrder
      .filter((id) => ids.includes(id))
      .map((id) => new RivalRun(id, this.race.course, this.race.seed, form[id]));
    if (this.shared) for (const r of this.runs) r.race.host = this.race;
  }
  private get shared() {
    return !!this.race.course.pipe;
  }
  private step(r: RivalRun) {
    const before = r.race.touched.size;
    r.step();
    if (!this.shared || r.race.touched.size === before) return;
    for (const o of r.race.touched.keys())
      if ("kind" in o && o.kind === "boarder" && !this.race.jostled.has(o)) this.race.jostled.set(o, this.race.time);
  }
  private run(tick: number) {
    this.clock = tick;
    for (const r of this.runs)
      while (r.race.phase === "skiing" && r.race.tick < tick) this.step(r);
  }
  /** Once per drawn frame: the run-out after the finish, the line-up before. */
  frame(dt: number) {
    if (this.race.phase === "finished")
      this.run(this.clock + Math.min(dt, 0.1) * 120 * this.race.pace);
    else if (this.race.tick === 0 && this.clock) {
      this.clock = 0;
      this.films.clear();
      for (const r of this.runs) r.reset();
    }
  }
  /** What to draw: each rival, then the ghost. */
  figures(): { id: RivalId | "ghost"; figure: Figure }[] {
    const list: { id: RivalId | "ghost"; figure: Figure }[] = this.runs.map(
      (run) => ({
        id: run.id,
        figure: this.past(
          this.seen(run),
          run.race.phase === "finished" ? run.race.time : Infinity,
          run.race.exitSpeed,
          rivals[run.id].lane,
        ),
      }),
    );
    if (this.ghost) {
      const figure = playTape(this.ghost, Math.max(1, this.clock), (x, z) =>
        this.race.ground(x, z),
      );
      list.push({
        id: "ghost",
        figure: this.past(figure, this.ghost.time, figure.speed, -9),
      });
    }
    return list;
  }
  private seen(run: RivalRun): Figure {
    const film = this.films.get(run);
    if (film?.length)
      return film[Math.max(0, Math.min(film.length - 1, Math.round(this.clock) - run.race.tick + film.length - 1))];
    const { race, input } = run;
    return {
      x: race.x,
      y: race.y,
      z: race.z,
      heading: race.heading,
      lean: race.edgeAngle * Math.min(1, race.speed / 9),
      speed: race.speed,
      grounded: race.grounded,
      airTime: race.airTime,
      airPitch: race.airPitch,
      fallen: race.fallRemaining > 0,
      tuck: input.tuck,
      brake: input.brake,
    };
  }
  // Skis the rest of a run at once, to be shown as time goes on.
  private hurry(run: RivalRun) {
    if (run.race.phase !== "skiing") return;
    const film = [this.seen(run)];
    while (run.race.phase === "skiing" && run.race.tick < 120 * 240) {
      run.step();
      film.push(this.seen(run));
    }
    this.films.set(run, film);
  }
  // Over the line the run is over and its time stands; the skier only
  // coasts to a stop behind it, clear of the player's celebration.
  private past(f: Figure, finished: number, speed: number, lane: number): Figure {
    const t = this.clock / 120 - finished;
    if (!(t > 0)) return f;
    const stop = 16 + Math.abs(lane) * 0.8;
    const share = 1 - Math.exp((-Math.max(8, speed) * t) / stop);
    const x = f.x + (lane * 1.1 - f.x) * share,
      z = f.z + stop * share;
    return {
      ...f,
      x,
      z,
      y: this.race.ground(x, z),
      heading: f.heading * (1 - share),
      lean: 0,
      speed: Math.max(8, speed) * (1 - share),
      grounded: true,
      airTime: 0,
      airPitch: 0,
      fallen: false,
      tuck: false,
      brake: share < 0.95,
    };
  }
  /** The player's place now, and the gap to the next one (m). */
  placing(): Placing | null {
    if (!this.runs.length) return null;
    const me = this.race;
    // Over the line first is ahead; on the hill, the lower one is.
    const behind = this.runs.filter((r) => !this.ahead(r));
    const front = this.runs.filter((r) => this.ahead(r));
    const next = (front.length ? front : behind).reduce((a, b) =>
      Math.abs(b.race.z - me.z) < Math.abs(a.race.z - me.z) ? b : a,
    );
    return {
      place: front.length + 1,
      total: this.runs.length + 1,
      other: rivals[next.id].name,
      gap: Math.round(next.race.z - me.z),
    };
  }
  private ahead({ race }: RivalRun) {
    const me = this.race;
    if (race.phase === "finished" && me.phase === "finished")
      return race.time < me.time;
    return race.z > me.z;
  }
  /** The final order by score. Rivals still coming down are certain too:
   *  their runs are deterministic. */
  ranking(score: number): Ranked[] {
    if (this.shared) for (const r of this.runs) this.hurry(r);
    const list: Ranked[] = this.runs.map(({ id, result }) => ({
      id,
      name: rivals[id].name,
      score: (this.shared ? result : forecast(id, this.race.course, this.race.seed, this.form[id]))?.score ?? Infinity,
    }));
    return [...list, { id: "you" as const, name: "あなた", score }].sort(
      (a, b) => a.score - b.score,
    );
  }
}
