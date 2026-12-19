// Full-course graphics quality (#150). Trial pages keep their fixed
// rendering. "standard" is exactly the rendering before this setting.
export type Quality = "high" | "standard" | "light";
export const qualityModes: Record<Quality, string> = {
  high: "高",
  standard: "標準",
  light: "軽量",
};
export const qualityOrder = Object.keys(qualityModes) as Quality[];
export const qualitySettings: Record<
  Quality,
  // dpr: pixel-ratio cap; fog: fog end (m); spray: share of the snow
  // spray particles. The snow-surface textures stay at every level: they
  // are how the line is read.
  { dpr: number; fog: number; spray: number }
> = {
  high: { dpr: 2, fog: 760, spray: 1 },
  standard: { dpr: 1.5, fog: 680, spray: 1 },
  light: { dpr: 1, fog: 460, spray: 0.5 },
};
