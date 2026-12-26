import { snowAt } from "./lake-life";
import type { Course } from "./courses";
import { EVERY, type Tape } from "./ghost";
import { rateOf } from "./pace";

// Reading a finished race back from its tape (#154): where time was lost or
// won against the best run before it, and how fast each part was skied.
// Everything is a function of the way down the course (z, metres).
export type Moment = { time: number; x: number; speed: number };
export type Trace = { at: (z: number) => Moment; time: number };

/** pace: how many of the tape's seconds pass in a real one (rateOf). */
export function traceOf(tape: Tape, pace = 1): Trace {
  const n = tape.data.length / 6;
  const points: { z: number; time: number; x: number; speed: number }[] = [];
  let furthest = -Infinity;
  for (let i = 0; i < n; i++) {
    const [x, , z] = tape.data.slice(i * 6, i * 6 + 3).map((v) => v / 100);
    // The first time each place was reached: a skier can slide back.
    if (z <= furthest) continue;
    furthest = z;
    const time = (i === n - 1 ? tape.time : (i * EVERY + 1) / 120) / pace;
    const a = Math.max(0, i - 2),
      b = Math.min(n - 1, i + 2);
    const when = (k: number) => (k === n - 1 ? tape.time : (k * EVERY + 1) / 120) / pace;
    const way = (k: number, f: number) => tape.data[k * 6 + f] / 100;
    points.push({
      z,
      x,
      time,
      speed:
        Math.hypot(way(b, 0) - way(a, 0), way(b, 2) - way(a, 2)) /
        Math.max(0.01, when(b) - when(a)),
    });
  }
  return {
    time: tape.time / pace,
    at(z) {
      let low = 0,
        high = points.length - 1;
      if (z <= points[0].z) return points[0];
      if (z >= points[high].z) return points[high];
      while (high - low > 1) {
        const mid = (low + high) >> 1;
        if (points[mid].z <= z) low = mid;
        else high = mid;
      }
      const a = points[low],
        b = points[high],
        f = (z - a.z) / (b.z - a.z);
      const mix = (k: "time" | "x" | "speed") => a[k] + (b[k] - a[k]) * f;
      return { time: mix("time"), x: mix("x"), speed: mix("speed") };
    },
  };
}

/** Behind (+) or ahead (−) of the other run at z, in seconds. */
export const gapAt = (run: Trace, best: Trace, z: number) =>
  z <= 0 ? 0 : run.at(z).time - best.at(z).time;

export type Section = {
  name: string;
  from: number;
  to: number;
  // Seconds lost (+) or won (−) in it, null without a run to compare with.
  lost: number | null;
  // Mean speeds, km/h.
  speed: number;
  best: number | null;
};
/** Start to the first gate, gate to gate, and the last gate to the finish. */
export function sections(course: Course, run: Trace, best: Trace | null): Section[] {
  const marks = [0, ...course.gates.map((g) => g.z), course.length];
  const spent = (t: Trace, a: number, b: number) =>
    (b >= course.length ? t.time : t.at(b).time) - (a <= 0 ? 0 : t.at(a).time);
  return marks.slice(1).map((to, i) => {
    const from = marks[i];
    const mean = (t: Trace) => ((to - from) / spent(t, from, to)) * 3.6;
    return {
      name:
        i === 0 ? "スタート→1" : i === marks.length - 2 ? `${i}→ゴール` : `${i}→${i + 1}`,
      from,
      to,
      lost: best && spent(run, from, to) - spent(best, from, to),
      speed: mean(run),
      best: best && mean(best),
    };
  });
}
/** A tenth of a second is no difference to the eye. */
export const EVEN = 0.1;
export const verdict = (lost: number | null) =>
  lost === null || Math.abs(lost) < EVEN ? "even" : lost > 0 ? "lost" : "won";
export const seconds = (v: number) => {
  const s = Math.abs(v).toFixed(1);
  return s === "0.0" ? "±0.0" : `${v > 0 ? "+" : "−"}${s}`;
};

/** What was under the skis: the snow of the course, or nothing in a jump. */
export type Under = ReturnType<Course["snow"]> | "air";
// The names shown while skiing (index.tsx).
export const underNames: Record<Under, string> = {
  packed: "圧雪",
  powder: "粉雪",
  ice: "氷雪",
  air: "空中",
};
export type Ridden = {
  // The way down in stretches of one kind, end to end from 0 to the finish.
  spans: { from: number; to: number; under: Under }[];
  // Every kind met, in the order of the names: metres, seconds, the share of
  // the metres (0..1) and the mean speed (km/h).
  totals: { under: Under; way: number; time: number; share: number; speed: number }[];
};
// Farther between two samples (m) is a skier put back after a fall, not skied.
const LEAP = 6;
/** The snow skied, from the path and the course's own snow in its weather:
 *  nothing more is recorded, so any tape can be read. */
export function ridden(course: Course, tape: Tape): Ridden {
  const n = tape.data.length / 6,
    pace = rateOf(course);
  const spans: Ridden["spans"] = [];
  const sums = new Map<Under, { way: number; time: number }>();
  let furthest = 0;
  for (let i = 0; i < n - 1; i++) {
    const [x, , z, , , flags] = tape.data.slice(i * 6, i * 6 + 6);
    const [toX, , toZ] = tape.data.slice(i * 6 + 6, i * 6 + 9);
    const way = Math.hypot(toX - x, toZ - z) / 100;
    if (way > LEAP) continue;
    const under: Under = flags & 1 ? snowAt(course, (x + toX) / 200, (z + toZ) / 200) : "air";
    const sum = sums.get(under) ?? { way: 0, time: 0 };
    sum.way += way;
    sum.time += (i === n - 2 ? tape.time - (i * EVERY + 1) / 120 : EVERY / 120) / pace;
    sums.set(under, sum);
    // As in the trace, the first time each place was reached.
    if (toZ / 100 <= furthest) continue;
    const last = spans.at(-1);
    if (last?.under === under) last.to = toZ / 100;
    else spans.push({ from: furthest, to: toZ / 100, under });
    furthest = toZ / 100;
  }
  const last = spans.at(-1);
  if (last) last.to = course.length;
  const all = [...sums.values()].reduce((t, s) => t + s.way, 0);
  return {
    spans,
    totals: (Object.keys(underNames) as Under[]).flatMap((under) => {
      const s = sums.get(under);
      return s
        ? [{ under, ...s, share: s.way / (all || 1), speed: (s.way / Math.max(0.01, s.time)) * 3.6 }]
        : [];
    }),
  };
}
export const underAt = ({ spans }: Ridden, z: number): Under =>
  (spans.find((s) => z < s.to) ?? spans.at(-1))?.under ?? "packed";
