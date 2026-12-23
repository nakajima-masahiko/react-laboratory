import type { PadState } from "./cross";
import type { Trial } from "./trial";
import type { Course } from "./courses";
import { Descent, emptyInput, type Input } from "./engine";
export type Interruption = "blur" | "resize" | "hidden" | "pointercancel";
export type SessionAction =
  "start" | "retry" | "reset" | "pause" | "resume" | Interruption;
export type TouchAction = "steer" | "tuck" | "brake" | "edge" | "jump";
// The address bar coming or going, not a rotation or a split screen: the
// width stays and little of the height is lost or gained.
export const smallResize = (from: [number, number], to: [number, number]) =>
  Math.abs(to[0] - from[0]) <= from[0] * 0.03 &&
  Math.abs(to[1] - from[1]) <= from[1] * 0.2;
/** The actual UI and model tests use this same input ownership/state boundary. */
export class SkiSession {
  readonly race: Descent;
  readonly input = emptyInput();
  private keys = new Set<string>();
  private pad: { id: number; value: PadState } | null = null;
  private touches = new Map<number, { action: TouchAction; value: number }>();
  auto = false;
  manualClock = false;
  constructor(seed = 147, trial?: Trial, course?: Course) {
    this.race = new Descent(seed, {}, trial, course);
  }
  release() {
    this.pad = null;
    this.keys.clear();
    this.touches.clear();
    this.race.clearJump();
    this.auto = false;
    delete this.input.edge;
    delete this.input.jump;
    Object.assign(this.input, emptyInput());
  }
  dispatch(action: SessionAction) {
    this.release();
    if (action === "start" || action === "retry") this.race.start();
    else if (action === "reset") this.race.reset();
    else if (action === "resume") this.race.resume();
    else this.race.pause();
  }
  private refresh() {
    const has = (a: string, b: string) => this.keys.has(a) || this.keys.has(b);
    let steer =
      Number(has("ArrowRight", "KeyD")) - Number(has("ArrowLeft", "KeyA"));
    let tuck = has("ArrowUp", "KeyW"),
      brake = has("ArrowDown", "KeyS");
    delete this.input.edge;
    delete this.input.jump;
    if (has("ShiftLeft", "ShiftRight")) this.input.edge = 1;
    if (this.keys.has("Space")) this.input.jump = true;
    for (const t of this.touches.values()) {
      if (t.action === "steer") steer = t.value;
      if (t.action === "tuck") tuck = true;
      if (t.action === "brake") brake = true;
      if (t.action === "edge") this.input.edge = 1;
      if (t.action === "jump") this.input.jump = true;
    }
    if (this.pad) {
      const value = this.pad.value;
      steer = value.steer;
      if (value.tuck || value.brake) {
        tuck = value.tuck;
        brake = value.brake;
      }
    }
    Object.assign(this.input, { steer, tuck, brake });
  }
  key(code: string, down: boolean) {
    if (down && code === "Space" && !this.input.jump) this.race.queueJump();
    if (!down) this.keys.delete(code);
    else if (this.race.phase === "skiing") this.keys.add(code);
    this.refresh();
  }
  touch(id: number, action: TouchAction, value: number | null) {
    if (value === null) this.touches.delete(id);
    else if (this.race.phase === "skiing") {
      if (
        action === "steer" &&
        [...this.touches.entries()].some(
          ([owner, t]) => owner !== id && t.action === "steer",
        )
      )
        return;
      if (action === "jump" && !this.input.jump) this.race.queueJump();
      this.touches.set(id, { action, value });
    }
    this.refresh();
  }
  cross(id: number, value: PadState | null) {
    if (this.pad && this.pad.id !== id) return;
    if (value && this.race.phase !== "skiing") return;
    this.pad = value ? { id, value } : null;
    this.refresh();
  }
  setInput(input: Input) {
    delete this.input.jump;
    delete this.input.edge;
    Object.assign(this.input, input);
  }
  updateAuto() {
    if (this.auto && this.race.phase === "skiing")
      this.setInput({
        steer: Math.max(-1, Math.min(1, -this.race.x * 0.02)),
        tuck: true,
        brake: false,
      });
  }
  stepTicks(count: number) {
    if (!Number.isSafeInteger(count) || count < 0 || count > 21600)
      throw new RangeError("stepTicks must be an integer in [0,21600]");
    for (let i = 0; i < count; i++) {
      this.updateAuto();
      this.race.step(this.input);
    }
  }
  snapshot() {
    return {
      ...this.race.snapshot(),
      automation: { enabled: this.auto },
      input: { ...this.input },
    };
  }
}
