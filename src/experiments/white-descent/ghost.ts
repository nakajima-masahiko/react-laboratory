import type { Descent, Input } from "./engine";

// The ghost (#153 phase 5): the best run, drawn from its recorded path. A
// tape holds ten samples a second as small integers: x, height over the
// snow and z in cm, heading and lean in 1/100 rad, and flags. The path is
// kept rather than the inputs, so an old tape still shows the run that was
// skied after the physics or the settings change.
export const EVERY = 12;
const FIELDS = 6;
export type Tape = {
  v: 1;
  // The score of the run it belongs to: a tape without its best is stale.
  score: number;
  // On the engine's clock, like the samples (pace.ts); the score is real.
  time: number;
  data: number[];
};
// What a skier looks like at one moment, for the drawing.
export type Figure = {
  x: number;
  y: number;
  z: number;
  heading: number;
  lean: number;
  speed: number;
  grounded: boolean;
  airTime: number;
  airPitch: number;
  fallen: boolean;
  tuck: boolean;
  brake: boolean;
};

export class Recorder {
  private data: number[] = [];
  /** Called after every step of the run. */
  sample(r: Descent, input: Input) {
    if (r.tick === 1) this.data = [];
    if ((r.tick - 1) % EVERY && r.phase !== "finished") return;
    this.data.push(
      Math.round(r.x * 100),
      Math.round((r.y - r.ground(r.x, r.z)) * 100),
      Math.round(r.z * 100),
      Math.round(r.heading * 100),
      Math.round(r.edgeAngle * Math.min(1, r.speed / 9) * 100),
      Number(r.grounded) +
        2 * Number(r.fallRemaining > 0) +
        4 * Number(input.tuck) +
        8 * Number(input.brake),
    );
  }
  /** The way skied so far. */
  path(): { x: number; z: number }[] {
    const out = [];
    for (let i = 0; i < this.data.length; i += FIELDS)
      out.push({ x: this.data[i] / 100, z: this.data[i + 2] / 100 });
    return out;
  }
  tape(score: number, time: number): Tape {
    return { v: 1, score, time, data: [...this.data] };
  }
}

/** A stored tape, or null when it is not one that can be played. */
export function readTape(value: unknown, length: number): Tape | null {
  const t = value as Partial<Tape> | null;
  if (
    !t ||
    t.v !== 1 ||
    typeof t.score !== "number" ||
    typeof t.time !== "number" ||
    !(t.time > 1 && t.time < 3600) ||
    !Array.isArray(t.data) ||
    t.data.length % FIELDS ||
    t.data.length < FIELDS * 2 ||
    // One sample every tenth of a second, and the finish.
    Math.abs(t.data.length / FIELDS - t.time * 10) > 3 ||
    !t.data.every((n) => Number.isSafeInteger(n) && Math.abs(n) < 1e6) ||
    Math.abs(t.data[t.data.length - FIELDS + 2] / 100 - length) > 1
  )
    return null;
  return { v: 1, score: t.score, time: t.time, data: t.data };
}

/** The ghost at a tick of the run; it stays on its last sample. */
export function playTape(
  tape: Tape,
  tick: number,
  ground: (x: number, z: number) => number,
): Figure {
  const count = tape.data.length / FIELDS;
  const end = Math.round(tape.time * 120);
  const when = (i: number) => (i === count - 1 ? end : i * EVERY + 1);
  const i = Math.max(
    0,
    Math.min(count - 2, Math.floor((Math.min(tick, end) - 1) / EVERY)),
  );
  const from = when(i),
    span = Math.max(1, when(i + 1) - from);
  const a = i * FIELDS,
    b = a + FIELDS;
  // Nobody skis 6 m in a tenth of a second: that was a skier set back after
  // a fall over an edge. The ghost waits, then stands there too.
  const leap =
    Math.hypot(tape.data[b] - tape.data[a], tape.data[b + 2] - tape.data[a + 2]) > 600;
  const f = leap ? 0 : Math.max(0, Math.min(1, (tick - from) / span));
  const at = (k: number) =>
    (tape.data[a + k] + (tape.data[b + k] - tape.data[a + k]) * f) / 100;
  const flags = tape.data[a + 5];
  let air = 0;
  for (let k = i; k >= 0 && !(tape.data[k * FIELDS + 5] & 1); k--) air++;
  const x = at(0),
    z = at(2);
  // Over the edge of a drop the height over the snow changes at a stroke:
  // there the flight itself is followed.
  const over = (k: number) =>
    ground(tape.data[k] / 100, tape.data[k + 2] / 100) + tape.data[k + 1] / 100;
  const step =
    Math.abs(tape.data[b + 1] - tape.data[a + 1]) > 300 ||
    // Both samples over the depth, which is not level either.
    Math.min(tape.data[a + 1], tape.data[b + 1]) > 500;
  return {
    x,
    y: step
      ? Math.max(ground(x, z), over(a) + (over(b) - over(a)) * f)
      : // Under the snow only down in a pit.
        ground(x, z) + (at(1) < -0.3 ? at(1) : Math.max(0, at(1))),
    z,
    heading: at(3),
    lean: at(4),
    speed: leap ? 0 :
      (Math.hypot(tape.data[b] - tape.data[a], tape.data[b + 2] - tape.data[a + 2]) /
        100) *
      (120 / span),
    grounded: Boolean(flags & 1),
    airTime: air / 10,
    airPitch: 0,
    fallen: Boolean(flags & 2),
    tuck: Boolean(flags & 4),
    brake: Boolean(flags & 8),
  };
}
