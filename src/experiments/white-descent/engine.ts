/** DOM-free, metre/second simulation. Terrain uses the same triangular surface as the GPU. */
export const ENGINE_VERSION = "white-descent-1.5";
export const STEP = 1 / 120;
export const LENGTH = 1800;
export const CELL = 10;
export type Input = { steer: number; tuck: boolean; brake: boolean };
export const emptyInput = (): Input => ({
  steer: 0,
  tuck: false,
  brake: false,
});
export type Phase = "ready" | "skiing" | "paused" | "finished";
export function vertexHeight(x: number, z: number, seed = 147) {
  const p = (seed % 1000) * 0.013;
  return (
    2400 -
    z * 0.29 +
    Math.sin(z * 0.009 + p) * 5 +
    Math.cos(x * 0.018 + z * 0.004 + p) * 3 +
    Math.pow(Math.abs(x) / 80, 2) * 9
  );
}
export function height(x: number, z: number, seed = 147) {
  const ix = Math.floor(x / CELL) * CELL,
    iz = Math.floor(z / CELL) * CELL;
  const u = (x - ix) / CELL,
    v = (z - iz) / CELL;
  const a = vertexHeight(ix, iz, seed),
    b = vertexHeight(ix + CELL, iz, seed);
  const c = vertexHeight(ix, iz + CELL, seed),
    d = vertexHeight(ix + CELL, iz + CELL, seed);
  return u + v <= 1
    ? a + (b - a) * u + (c - a) * v
    : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
/** Exact normal of the same grid triangle used by height() and the mesh. */
export function surfaceAt(x: number, z: number, seed = 147) {
  const ix = Math.floor(x / CELL) * CELL,
    iz = Math.floor(z / CELL) * CELL;
  const a = vertexHeight(ix, iz, seed),
    b = vertexHeight(ix + CELL, iz, seed);
  const c = vertexHeight(ix, iz + CELL, seed),
    d = vertexHeight(ix + CELL, iz + CELL, seed);
  const lower = (x - ix + z - iz) / CELL <= 1;
  const dx = (lower ? b - a : d - c) / CELL;
  const dz = (lower ? c - a : d - b) / CELL;
  const length = Math.hypot(dx, 1, dz);
  return {
    height: height(x, z, seed),
    normal: { x: -dx / length, y: 1 / length, z: -dz / length },
  };
}
export type CoreEvent = {
  serial: number;
  type: "start" | "pause" | "resume" | "finish" | "boundary";
  tick: number;
  time: number;
};
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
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
      { serial: ++this.serial, type, tick: this.tick, time: this.time },
    ];
  }
  readonly seed: number;
  constructor(seed = 147) {
    this.seed = seed;
    this.y = height(0, 0, seed);
  }
  start() {
    this.reset();
    this.phase = "skiing";
    this.emit("start");
  }
  reset() {
    this.tick = this.finishCount = this.boundaryContacts = this.serial = 0;
    this.atBoundary = false;
    this.events = [];
    this.velocity = { x: 0, y: 0, z: 0 };
    this.phase = "ready";
    this.x =
      this.z =
      this.speed =
      this.heading =
      this.time =
      this.accumulator =
        0;
    this.y = height(0, 0, this.seed);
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
    this.accumulator += Math.min(delta, 0.1);
    let count = 0;
    while (this.accumulator + 1e-10 >= STEP && count < 12) {
      this.step(input);
      this.accumulator = Math.max(0, this.accumulator - STEP);
      count++;
    }
    if (count === 12) this.accumulator = 0;
  }
  step(input: Input) {
    if (this.phase !== "skiing") return;
    const previous = { x: this.x, y: this.y, z: this.z };
    const steer = Number.isFinite(input.steer) ? clamp(input.steer, -1, 1) : 0;
    this.heading += (steer * 0.85 - this.heading) * Math.min(1, STEP * 3.4);
    const slope =
      height(this.x, this.z - 0.5, this.seed) -
      height(this.x, this.z + 0.5, this.seed);
    const gravity =
      ((9.81 * slope) / Math.sqrt(1 + slope * slope)) * Math.cos(this.heading);
    const friction =
      0.22 + this.speed * this.speed * (input.tuck ? 0.0035 : 0.005);
    this.speed = clamp(
      this.speed + (gravity - friction - (input.brake ? 9 : 0)) * STEP,
      0,
      input.tuck ? 28 : 23,
    );
    this.x = clamp(
      this.x + Math.sin(this.heading) * this.speed * STEP,
      -65,
      65,
    );
    this.z = Math.min(
      LENGTH,
      this.z + Math.cos(this.heading) * this.speed * STEP,
    );
    this.y = height(this.x, this.z, this.seed);
    this.time += STEP;
    this.tick++;
    this.velocity = {
      x: (this.x - previous.x) / STEP,
      y: (this.y - previous.y) / STEP,
      z: (this.z - previous.z) / STEP,
    };
    const boundary = Math.abs(this.x) === 65;
    if (boundary && !this.atBoundary) {
      this.boundaryContacts++;
      this.emit("boundary");
    }
    this.atBoundary = boundary;
    if (this.z >= LENGTH) {
      this.finishCount += 1;
      this.emit("finish");
      this.phase = "finished";
      this.speed = 0;
      this.accumulator = 0;
    }
  }
  snapshot() {
    return {
      schemaVersion: 1,
      engineVersion: ENGINE_VERSION,
      tick: this.tick,
      finishCount: this.finishCount,
      position: { x: this.x, y: this.y, z: this.z },
      velocity:
        this.phase === "skiing" ? { ...this.velocity } : { x: 0, y: 0, z: 0 },
      boardHeading: this.heading,
      grounded: Number.isFinite(this.y),
      ground: surfaceAt(this.x, this.z, this.seed),
      collisions: {
        boundary: this.atBoundary,
        boundaryContacts: this.boundaryContacts,
      },
      gates: null,
      score: null,
      falls: null,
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
      remaining: LENGTH - this.z,
    };
  }
}
