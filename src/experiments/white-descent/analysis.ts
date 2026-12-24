import type { Course } from "./courses";
import { EVERY, type Tape } from "./ghost";

// Reading a finished race back from its tape (#154): where time was lost or
// won against the best run before it, and how fast each part was skied.
// Everything is a function of the way down the course (z, metres).
export type Moment = { time: number; x: number; speed: number };
export type Trace = { at: (z: number) => Moment; time: number };

export function traceOf(tape: Tape): Trace {
  const n = tape.data.length / 6;
  const points: { z: number; time: number; x: number; speed: number }[] = [];
  let furthest = -Infinity;
  for (let i = 0; i < n; i++) {
    const [x, , z] = tape.data.slice(i * 6, i * 6 + 3).map((v) => v / 100);
    // The first time each place was reached: a skier can slide back.
    if (z <= furthest) continue;
    furthest = z;
    const time = i === n - 1 ? tape.time : (i * EVERY + 1) / 120;
    const a = Math.max(0, i - 2),
      b = Math.min(n - 1, i + 2);
    const when = (k: number) => (k === n - 1 ? tape.time : (k * EVERY + 1) / 120);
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
    time: tape.time,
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
