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
  if (!course) return [...courseObstacles(seed), ...boulders];
  if (course.layout !== "grove") return courseObstacles(seed);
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
// Full-course features (#150 phase 4a, from the #163 adventure): cracks to
// jump or ski around, and low rocks to jump between tall ones. Trial pages
// never use these.
export type Crack = { start: number; end: number; left: number; right: number };
// Each sits just past a crest (z 480, 980): a tucked skier at full speed
// flies over it, a slower one has to jump or go around. The straight line
// down the middle stays clear of falls, which the verification fixtures pin.
export const cracks: Crack[] = [
  // Across the centre: fly it at speed, or go around either side.
  { start: 488, end: 492.5, left: -11, right: 11 },
  // Left of centre: the right side is the safe way round.
  { start: 988, end: 992.5, left: -26, right: 3 },
];
export function crackAt(x: number, z: number, list = cracks) {
  return (
    list.find(
      (c) => z >= c.start && z < c.end && x >= c.left && x < c.right,
    ) ?? null
  );
}
// Low rocks clear with a jump (top 0.6 m; a jump peaks near 1.25 m). The
// tall rocks beside them do not. Both stay off the straight centre line.
export const boulders = [
  [-7, 760, 0.6, 0.9],
  [-17, 768, 3.2, 2.2],
  [8, 1240, 0.6, 0.9],
  [18, 1250, 3.2, 2.2],
].map(([x, z, height, radius], i) => ({
  id: 100 + i,
  x,
  z,
  height,
  radius,
  type: "rock" as const,
}));

// Full course gates (#151). Pass each one in order between its poles; a
// missed gate adds GATE_PENALTY seconds to the score. Scoring only: the
// gates never touch the physics. They alternate across the fall line and
// sit clear of the cracks, boulders and the seeded outcrops; a route
// around the first crack reads faster than the drop through it.
export type Gate = { x: number; z: number; half: number };
export const gates: Gate[] = [
  [-14, 188],
  [14, 320],
  [-14, 452],
  [14, 584],
  [-12, 716],
  [14, 848],
  [10, 940],
  [-14, 1060],
  [12, 1192],
  [-14, 1324],
  [14, 1456],
  [-14, 1588],
  [8, 1720],
].map(([x, z]) => ({ x, z, half: 5 }));
export const GATE_PENALTY = 3;
export type Medal = "gold" | "silver" | "bronze";
// Score limits (s) per medal, set from the clean gate lines in
// artifacts/white-descent-gates (about 81 s fast, 92 s careful).
export const medalLimits: [Medal, number][] = [
  ["gold", 84],
  ["silver", 92],
  ["bronze", 105],
];
export function medal(score: number, limits = medalLimits): Medal | null {
  return limits.find(([, limit]) => score <= limit)?.[0] ?? null;
}
// Which gate a straight move from (x0, z0) to (x1, z1) crosses, and whether
// it went between the poles.
export function crossGate(g: Gate, x0: number, z0: number, x1: number, z1: number) {
  const f = z1 > z0 ? (g.z - z0) / (z1 - z0) : 1;
  return Math.abs(x0 + (x1 - x0) * f - g.x) <= g.half;
}

// Run modes of the full course (#151): a scored race through the gates,
// a Free Ride with no gates to the bottom, and the lesson, a Free Ride that
// walks through the controls first.
export type RunMode = "race" | "free" | "lesson";
// The lesson's steps, in order. Each finishes when the player has done it:
// turned both ways, held a tuck, held the brake, then jumped.
export const lessonSteps = ["steer", "tuck", "brake", "jump"] as const;
export type LessonStep = (typeof lessonSteps)[number];
export type Lesson = {
  // Index into lessonSteps; lessonSteps.length when done.
  step: number;
  left: boolean;
  right: boolean;
  // Seconds the current step's input has been held.
  held: number;
};
export const startLesson = (): Lesson => ({
  step: 0,
  left: false,
  right: false,
  held: 0,
});
export const LESSON_HOLD = { tuck: 1.2, brake: 0.8 };
// One update from the input seen over dt seconds of run time. jumped says a
// jump took off since the last update, so a tap shorter than a frame counts.
export function advanceLesson(
  l: Lesson,
  input: { steer: number; tuck: boolean; brake: boolean },
  dt: number,
  jumped: boolean,
): Lesson {
  const step = lessonSteps[l.step];
  const next = (): Lesson => ({ ...startLesson(), step: l.step + 1 });
  if (step === "steer") {
    const left = l.left || input.steer <= -0.5,
      right = l.right || input.steer >= 0.5;
    return left && right ? next() : left === l.left && right === l.right ? l : { ...l, left, right };
  }
  if (step === "tuck" || step === "brake") {
    const on = step === "tuck" ? input.tuck && !input.brake : input.brake;
    if (!on) return l.held ? { ...l, held: 0 } : l;
    const held = l.held + dt;
    return held >= LESSON_HOLD[step] ? next() : { ...l, held };
  }
  if (step === "jump") return jumped ? next() : l;
  return l;
}
