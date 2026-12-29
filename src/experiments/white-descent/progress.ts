import { cups, type CupId } from "./cups";
import { courses, type Course, type CourseId } from "./courses";
import { earned, shownStamps, stampOrder, wearOrder, wears, type StampId, type WearId } from "./goals";
import { loadBest, loadSights } from "./records";
import { conditions, weatherOrder } from "./weather";
import { paced, paceOrder } from "./pace";

// What the goals leave on the device, beside the records and never in them.
// Every read is checked, like those of records.ts.
const STAMPS = "white-descent.stamps.v1";
const DAYS = "white-descent.daily.v1";
const SHOW = "white-descent.highlights.v1";
const CUPS = "white-descent.cups.v1";
const WEAR = "white-descent.wear.v1";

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
    // Full or blocked: play goes on unsaved.
  }
}
const table = (key: string) => {
  const v = read(key);
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
};

export type StampBook = Record<CourseId, StampId[]>;
/** All stamps: those kept, and those that older bests and finds already show. */
export function loadStamps(): StampBook {
  const kept = table(STAMPS),
    found = loadSights();
  return Object.fromEntries(
    courses.map((base) => {
      const own = new Set<StampId>();
      const list = kept[base.id];
      if (Array.isArray(list)) for (const s of stampOrder) if (list.includes(s)) own.add(s);
      for (const w of weatherOrder)
        for (const p of paceOrder) {
          const c = paced(conditions(base, w), p),
            best = loadBest(c);
          if (best) for (const s of earned(best, c, 0)) own.add(s);
        }
      if (base.sights.length && base.sights.every((s) => found.includes(s.id))) own.add("sights");
      return [base.id, stampOrder.filter((s) => own.has(s))];
    }),
  ) as StampBook;
}
export const countStamps = (book: StampBook) => Object.values(book).reduce((n, list) => n + list.length, 0);
export const allStamps = (book: StampBook, crystals: boolean) => Object.values(book).reduce((n, have) => n + shownStamps(crystals, have).length, 0);
/** Keeps the stamps of a course and tells which of them are new. */
export function addStamps(before: StampBook, id: CourseId, more: readonly StampId[]): StampId[] {
  const fresh = more.filter((s) => !before[id].includes(s));
  if (fresh.length) write(STAMPS, { ...table(STAMPS), [id]: stampOrder.filter((s) => before[id].includes(s) || more.includes(s)) });
  return fresh;
}

/** The days on which the run of the day was done. */
export function loadDays(): string[] {
  const v = read(DAYS);
  return Array.isArray(v) ? v.filter((d): d is string => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d)) : [];
}
/** Notes a day; false when it was noted already. */
export function addDay(day: string): boolean {
  const days = loadDays();
  if (days.includes(day)) return false;
  write(DAYS, [...days, day].slice(-400));
  return true;
}

// The best score for highlights, apart for each condition and pace, and for
// runs without crystals, which have less to score with.
const showKey = (c: Course, crystals: boolean) => `${crystals ? "" : "plain."}${c.id}${c.edition ? `.${c.edition}` : ""}.${c.weather ?? "clear"}.${c.pace ?? "standard"}`;
export function loadShow(c: Course, crystals: boolean): number {
  const v = table(SHOW)[showKey(c, crystals)];
  return typeof v === "number" && v >= 0 && v < 1e7 ? v : 0;
}
export function recordShow(score: number, c: Course, crystals: boolean): boolean {
  if (score <= loadShow(c, crystals)) return false;
  write(SHOW, { ...table(SHOW), [showKey(c, crystals)]: score });
  return true;
}

/** The best place in each cup. */
export type CupBook = Partial<Record<CupId, number>>;
export function loadCups(): CupBook {
  const v = table(CUPS);
  return Object.fromEntries(cups.map((c) => [c.id, v[c.id]]).filter(([, p]) => p === 1 || p === 2 || p === 3 || p === 4));
}
export function recordCup(id: CupId, place: number) {
  const before = loadCups()[id];
  if (!before || place < before) write(CUPS, { ...table(CUPS), [id]: place });
}

/** The colour worn: the one chosen, as long as the stamps for it are there. */
export function loadWear(count: number): WearId {
  const v = read(WEAR);
  return wearOrder.find((id) => id === v && wears[id].needs <= count) ?? "coral";
}
export const saveWear = (id: WearId) => write(WEAR, id);
/** Its colour, for a replay. */
export const currentWear = () => wears[loadWear(countStamps(loadStamps()))].colour;
