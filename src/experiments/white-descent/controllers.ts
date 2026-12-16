import type { Input } from "./engine";
export const CONTROLLERS = [
  "none",
  "straight",
  "turn",
  "alternating",
  "brake",
  "random",
  "autopilot",
] as const;
export type ControllerName = (typeof CONTROLLERS)[number];
export function randomSequence(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function controller(name: ControllerName, inputSeed: number) {
  const random = randomSequence(inputSeed);
  let held: Input = { steer: 0, tuck: false, brake: false };
  return (tick: number, state: { x: number }): Input => {
    switch (name) {
      case "none":
        return { steer: 0, tuck: false, brake: false };
      case "straight":
        return { steer: 0, tuck: true, brake: false };
      case "turn":
        return { steer: 1, tuck: false, brake: false };
      case "alternating":
        return {
          steer: Math.floor(tick / 480) % 2 ? 1 : -1,
          tuck: true,
          brake: false,
        };
      case "brake":
        return { steer: 0, tuck: false, brake: true };
      case "autopilot":
        return {
          steer: Math.max(-1, Math.min(1, -state.x * 0.02)),
          tuck: true,
          brake: false,
        };
      case "random":
        if (tick % 120 === 0)
          held = {
            steer: random() * 2 - 1,
            tuck: random() < 0.6,
            brake: random() < 0.015,
          };
        return { ...held };
    }
  };
}
