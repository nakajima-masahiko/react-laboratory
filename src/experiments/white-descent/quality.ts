// Full-course graphics quality (#150, four levels and auto since #152).
// Trial pages keep their fixed rendering. "balanced" is exactly the
// rendering of the former "standard".
export type Level = "ultra" | "high" | "balanced" | "lite";
export type Quality = "auto" | Level;
export const qualityModes: Record<Quality, string> = {
  auto: "自動",
  ultra: "Ultra",
  high: "High",
  balanced: "Balanced",
  lite: "Lite",
};
export const qualityOrder = Object.keys(qualityModes) as Quality[];
// From the richest to the lightest: the ladder auto quality moves along.
export const levels: Level[] = ["ultra", "high", "balanced", "lite"];
export const levelSettings: Record<
  Level,
  // dpr: pixel-ratio cap; fog: fog end (m); spray: share of the snow spray
  // particles; lite: the light scenery (single-tier firs, none far from
  // the run). The snow-surface textures stay at every level: they are how
  // the line is read.
  { dpr: number; fog: number; spray: number; lite: boolean }
> = {
  ultra: { dpr: 3, fog: 820, spray: 1, lite: false },
  high: { dpr: 2, fog: 760, spray: 1, lite: false },
  balanced: { dpr: 1.5, fog: 680, spray: 1, lite: false },
  lite: { dpr: 1, fog: 460, spray: 0.5, lite: true },
};
// Settings saved before #152 used high / standard / light.
export function migrateQuality(value: unknown): Quality | undefined {
  if (value === "standard") return "auto";
  if (value === "light") return "lite";
  return qualityOrder.includes(value as Quality) ? (value as Quality) : undefined;
}

// Auto quality (#152): moves one level at a time on the frame times of the
// last window, with hysteresis so it never flips back and forth.
// - Down when the 90th percentile frame is over DOWN_MS (below ~25 fps)
//   over a short window; below "lite", the resolution steps down instead.
// - Up only after a long window with the 90th percentile under UP_MS
//   (holding ~55 fps or better), and never sooner than the back-off after
//   the last change. A step up that is undone at once doubles the back-off.
export const AUTO = {
  DOWN_MS: 40,
  UP_MS: 19,
  DOWN_WINDOW: 90,
  UP_WINDOW: 300,
  SETTLE_MS: 2000,
  BACKOFF_MS: 6000,
  MAX_BACKOFF_MS: 60000,
  // A step down this soon after a step up undoes it: flapping.
  FLAP_MS: 15000,
  MIN_SCALE: 0.6,
};
export class AutoQuality {
  level: Level;
  // Extra resolution scale below the lite level's cap (1 = none).
  scale = 1;
  private times: number[] = [];
  private changed = -Infinity;
  private backoff = AUTO.BACKOFF_MS;
  private lastUp = -Infinity;
  constructor(start: Level = "balanced") {
    this.level = start;
  }
  private p90() {
    const s = [...this.times].sort((a, b) => a - b);
    return s[Math.floor(s.length * 0.9)];
  }
  // One frame (ms) at time `now` (ms). Returns true when the level or
  // scale changed.
  frame(ms: number, now: number): boolean {
    if (!(ms > 0) || ms > 1000) return false;
    if (now - this.changed < AUTO.SETTLE_MS) return false;
    this.times.push(ms);
    if (this.times.length > AUTO.UP_WINDOW) this.times.shift();
    const i = levels.indexOf(this.level);
    if (this.times.length >= AUTO.DOWN_WINDOW) {
      const recent = this.times.slice(-AUTO.DOWN_WINDOW).sort((a, b) => a - b);
      if (recent[Math.floor(recent.length * 0.9)] > AUTO.DOWN_MS) {
        if (i < levels.length - 1) this.level = levels[i + 1];
        else if (this.scale > AUTO.MIN_SCALE)
          this.scale = Math.max(AUTO.MIN_SCALE, this.scale * 0.8);
        else return false;
        // Coming straight back down after a step up: wait longer next time.
        if (now - this.lastUp < AUTO.FLAP_MS)
          this.backoff = Math.min(AUTO.MAX_BACKOFF_MS, this.backoff * 2);
        return this.mark(now);
      }
    }
    if (
      this.times.length >= AUTO.UP_WINDOW &&
      now - this.changed >= this.backoff &&
      this.p90() < AUTO.UP_MS
    ) {
      if (this.scale < 1) this.scale = Math.min(1, this.scale / 0.8);
      else if (i > 0) this.level = levels[i - 1];
      else return false;
      this.lastUp = now;
      return this.mark(now);
    }
    return false;
  }
  private mark(now: number) {
    this.changed = now;
    this.times = [];
    return true;
  }
}
