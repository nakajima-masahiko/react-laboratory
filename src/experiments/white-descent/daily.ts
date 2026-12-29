import { crystalsOf } from "./crystals";
import type { Course, CourseId } from "./courses";
import type { Weather } from "./weather";
import type { Pace } from "./pace";
import type { Done } from "./goals";
import { medal } from "./trial";

// The run of the day: a course, a condition and something to do on it, the
// same for everyone on the same date and worked out on the device.
export type Aim = "gates" | "clean" | "bronze" | "crystals";
export type Daily = { date: string; course: CourseId; weather: Weather; pace: Pace; aim: Aim };
/** The share of the crystals a day asks for. */
export const HALF = 0.5;

const two = (n: number) => String(n).padStart(2, "0");
/** A day as the player's own calendar has it. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
/** The day before. Counted at noon in UTC, so a clock change cannot skip one. */
export const dayBefore = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);

const weathers: Weather[] = ["clear", "snowfall", "dusk", "clear", "night"];
const aims: Aim[] = ["gates", "clean", "crystals", "bronze"];
// In the place of the crystals while they are off.
const instead: Aim[] = ["clean", "bronze", "gates"];
/** What a date brings. All courses come round before one returns. */
export function dailyOf(date: string, ids: readonly CourseId[], crystals = true): Daily {
  const day = Math.floor(Date.parse(`${date}T12:00:00Z`) / 86400000),
    aim = aims[(day + Math.floor(day / ids.length)) % aims.length],
    // A step that shares no factor with the number of courses visits them all.
    step = [7, 5, 3, 11, 13, 1].find((s) => ids.length % s !== 0) ?? 1;
  return {
    date,
    course: ids[(((day * step) % ids.length) + ids.length) % ids.length],
    weather: weathers[day % weathers.length],
    pace: day % 7 === 6 ? "fast" : "standard",
    aim: aim === "crystals" && !crystals ? instead[Math.floor(day / 4) % instead.length] : aim,
  };
}
export function aimText(d: Daily): string {
  if (d.aim === "crystals") return `結晶を${Math.ceil(crystalsOf(d.course).length * HALF)}個集めて完走`;
  return { gates: "全ゲートを通って完走", clean: "転ばずに完走", bronze: "銅メダル以上で完走" }[d.aim];
}
/** Whether a race on this course, in this condition, was the one asked for. */
export const isDaily = (d: Daily, c: Pick<Course, "id" | "weather" | "pace">) =>
  c.id === d.course && (c.weather ?? "clear") === d.weather && (c.pace ?? "standard") === d.pace;
export function meets(d: Daily, c: Pick<Course, "id" | "weather" | "pace" | "medals">, run: Done, crystals: number) {
  if (!isDaily(d, c)) return false;
  if (d.aim === "gates") return run.missed === 0;
  if (d.aim === "clean") return run.falls === 0;
  if (d.aim === "crystals") return crystals >= Math.ceil(crystalsOf(c.id).length * HALF);
  return medal(run.score, c.medals) !== null;
}
/** How many days in a row, up to today or, before today's run, to yesterday. */
export function streak(days: readonly string[], today: string) {
  let at = days.includes(today) ? today : dayBefore(today),
    n = 0;
  while (days.includes(at)) {
    n++;
    at = dayBefore(at);
  }
  return n;
}
