// Full course (#151): the personal best and the chosen settings, kept in
// localStorage. Every read is validated, so a stale or edited entry falls
// back to the defaults instead of breaking the page.
import { cameraOrder, type CameraMode } from "./camera";
import {
  padSides,
  padSizes,
  padZones,
  type PadSide,
  type PadSize,
  type PadZone,
} from "./cross";
import { migrateQuality, type Quality } from "./quality";
import { skyChoices, type Sky } from "./sky";
import { readTape, type Tape } from "./ghost";
import { readRun } from "./replay";
import { rivalOrder, type RivalId } from "./rivals";
import { weatherOrder, type Weather } from "./weather";
import { paceOrder, type Pace } from "./pace";
import { courses, northRidge, type Course, type CourseId } from "./courses";

// v2 scores gates (#151 phase 2); a v1 time-only best is not comparable.
const BEST = "white-descent.best.v2";
// One best per course (#153). NORTH RIDGE keeps the key it always had.
// Each condition other than clear weather keeps its own (#153 phase 4), and
// so does each pace above the standard one.
const bestKey = (course: Course = northRidge) =>
  (course.id === northRidge.id ? BEST : `${BEST}.${course.id}`) +
  (course.edition ? `.${course.edition}` : "") +
  (course.weather ? `.${course.weather}` : "") +
  (course.pace ? `.${course.pace}` : "");
const SETTINGS = "white-descent.settings.v1";
const LESSON = "white-descent.lesson.v1";

export type Best = {
  // Score = time + missed gates x GATE_PENALTY, the ranking value.
  score: number;
  time: number;
  missed: number;
  topSpeed: number;
  falls: number;
  // Run time at each gate, for split comparison.
  splits: number[];
};
export type Saved = {
  cross: boolean;
  sky: Sky | "auto";
  music: number;
  sfx: number;
  camera: CameraMode;
  quality: Quality;
  assistance: "beginner" | "expert";
  sensitivity: number;
  lowMotion: boolean;
  // The mode the title starts with; the lesson is always picked explicitly.
  mode: "race" | "free";
  // Touch layout (#152): pad size, which hand steers, centre dead zone.
  padSize: PadSize;
  padSide: PadSide;
  padZone: PadZone;
  // The course picked on the title (#153).
  course: CourseId;
  // The condition picked with it (#153 phase 4).
  weather: Weather;
  // How fast it is skied.
  pace: Pace;
  // Who skis along (#153 phase 5).
  rivals: RivalId[];
  ghost: boolean;
  // The small map while riding.
  map: boolean;
  // The pause card's map in 3D.
  solidMap: boolean;
  // The snow crystals to pick up on the way: a game of its own beside the race.
  crystals: boolean;
};
export const defaults: Saved = {
  cross: true,
  sky: "sunrise",
  music: 0.1,
  sfx: 0.6,
  camera: "chase",
  quality: "auto",
  assistance: "beginner",
  sensitivity: 1,
  lowMotion: false,
  mode: "race",
  padSize: "standard",
  padSide: "left",
  padZone: "standard",
  course: "north-ridge",
  weather: "clear",
  pace: "standard",
  rivals: [],
  ghost: false,
  map: true,
  solidMap: true,
  crystals: false,
};

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked (private mode): play goes on unsaved.
  }
}
const finite = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

export const loadBest = (course?: Course): Best | null =>
  readRun(read(bestKey(course)));
// Saves and returns true when the run beats the stored best score.
export function recordRun(run: Best, course?: Course, tape?: Tape): boolean {
  const best = loadBest(course);
  if (best && best.score <= run.score) return false;
  write(bestKey(course), run);
  if (tape) write(ghostKey(course), tape);
  return true;
}
// The path of the best run (#153 phase 5). It must belong to that best: a
// best from before, or a tape that did not fit in storage, has no ghost.
const ghostKey = (course?: Course) => `${bestKey(course)}.ghost`;
export function loadGhost(course: Course): Tape | null {
  const tape = readTape(read(ghostKey(course)), course.length);
  return tape && tape.score === loadBest(course)?.score ? tape : null;
}

const keys = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[];
export function loadSettings(): Saved {
  const v = (read(SETTINGS) ?? {}) as Partial<Record<keyof Saved, unknown>>;
  const pick = <T>(value: unknown, allowed: readonly T[], fallback: T) =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    cross: pick(v.cross, [true, false], defaults.cross),
    sky: pick(v.sky, [...skyChoices, "auto" as const], defaults.sky),
    music: pick(v.music, [0, 0.1, 0.18], defaults.music),
    sfx: pick(v.sfx, [0, 0.6, 1], defaults.sfx),
    camera: pick(v.camera, cameraOrder, defaults.camera),
    // high / standard / light from before #152 map onto the new levels.
    quality: migrateQuality(v.quality) ?? defaults.quality,
    assistance: pick(
      v.assistance,
      ["beginner", "expert"] as const,
      defaults.assistance,
    ),
    sensitivity: pick(v.sensitivity, [0.75, 1, 1.2], defaults.sensitivity),
    lowMotion: pick(v.lowMotion, [true, false], defaults.lowMotion),
    mode: pick(v.mode, ["race", "free"] as const, defaults.mode),
    padSize: pick(v.padSize, keys(padSizes), defaults.padSize),
    padSide: pick(v.padSide, keys(padSides), defaults.padSide),
    padZone: pick(v.padZone, keys(padZones), defaults.padZone),
    course: pick(
      v.course,
      courses.map((c) => c.id),
      defaults.course,
    ),
    weather: pick(v.weather, weatherOrder, defaults.weather),
    pace: pick(v.pace, paceOrder, defaults.pace),
    rivals: Array.isArray(v.rivals)
      ? rivalOrder.filter((id) => (v.rivals as unknown[]).includes(id))
      : defaults.rivals,
    ghost: pick(v.ghost, [true, false], defaults.ghost),
    map: pick(v.map, [true, false], defaults.map),
    solidMap: pick(v.solidMap, [true, false], defaults.solidMap),
    crystals: pick(v.crystals, [true, false], defaults.crystals),
  };
}
export function saveSettings(s: Saved) {
  write(SETTINGS, s);
}

// Free Ride (#153 phase 6): the best trick score per course, condition and pace,
// and the places found so far, by id.
const TRICKS = "white-descent.tricks.v1";
const SIGHTS = "white-descent.sights.v1";
const trickKey = (course: Course) => 
  `${course.id}.${course.weather ?? "clear"}` + (course.pace ? `.${course.pace}` : "");
const tricks = () => {
  const v = read(TRICKS);
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
};
export function loadTricks(course: Course): number {
  const v = tricks()[trickKey(course)];
  return finite(v, 0, 1e6) ? (v as number) : 0;
}
export function recordTricks(score: number, course: Course): boolean {
  if (score <= loadTricks(course)) return false;
  write(TRICKS, { ...tricks(), [trickKey(course)]: score });
  return true;
}
const sightIds = courses.flatMap((c) => c.sights.map((s) => s.id));
export function loadSights(): string[] {
  const v = read(SIGHTS);
  return Array.isArray(v) ? sightIds.filter((id) => v.includes(id)) : [];
}
export const saveSights = (found: Iterable<string>) => write(SIGHTS, [...found]);

// Whether the lesson has been completed once, to stop suggesting it.
export const lessonDone = () => read(LESSON) === true;
export const markLessonDone = () => write(LESSON, true);
