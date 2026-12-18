import { clamp, courseObstacles, snowAt } from "./carving";
export const ravine = { start: 100, end: 110, half: 10 };
export function overGap(x: number, z: number) {
  return z >= ravine.start && z < ravine.end && Math.abs(x) < ravine.half;
}
export const trialLength = 360;
export type Variant = "B0" | "A" | "B" | "spray" | "sound" | "camera" | "C";
export type Trial = { variant: Variant; layout: "open" | "grove" | "play" };
export function trialSnow(x: number, z: number, course?: Trial) {
  if (course?.layout === "play" && Math.abs(x) >= 10 && z >= 60 && z < 160)
    return "powder";
  if (course?.layout === "grove" && Math.abs(x) > 19) return "powder";
  return snowAt(x, z);
}
export function obstacles(seed: number, course?: Trial) {
  if (course?.layout === "play")
    return [
      [0, 195, 0.65, 0.85],
      [-25, 155, 3.2, 2],
      [26, 228, 3.2, 2],
    ].map(([x, z, height, radius], id) => ({
      x,
      z,
      height,
      radius,
      id,
      type: "rock" as const,
    }));
  if (course?.layout !== "grove") return courseObstacles(seed);
  // Three staggered outcrops. Leave both flanks open.
  return [94, 192, 290].flatMap((z, i) => {
    const side = i === 1 ? 1 : -1;
    return [0, 4, 8, 12, 16, 21].map((u, j) => {
      const rock = j !== 5;
      return {
        id: i * 6 + j,
        x: side * u,
        z: z + [0, 11, -9, 5, 18, -4][j],
        type: rock ? ("rock" as const) : ("tree" as const),
        radius: rock ? 2.4 : 0.62,
        height: rock ? 3.2 : 7,
      };
    });
  });
}
export function carveEfficiency(speed: number, edge: number, slip: number) {
  // Scale dissipative losses only during a loaded, aligned turn.
  return (
    clamp((speed - 6) / 9, 0, 1) *
    clamp((Math.abs(edge) - 0.055) / 0.22, 0, 1) *
    clamp(1 - Math.abs(slip) / 0.25, 0, 1)
  );
}
export function effects(variant?: Variant) {
  return {
    powder: variant === "C" || variant === "spray",
    sound: variant === "C" || variant === "sound",
    camera: variant === "C" || variant === "camera",
  };
}
