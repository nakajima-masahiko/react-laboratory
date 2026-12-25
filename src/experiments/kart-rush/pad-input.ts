export type PadVector = { x: number; y: number; drift: boolean };
// Radial dead zone preserves the angle; magnitudes vary continuously, not in eight steps.
export function padInput({ x, y, drift }: PadVector) {
  const radius = Math.hypot(x, y);
  const strength = Math.min(1, Math.max(0, (radius - 0.08) / 0.92));
  const scale = radius > 0 ? strength / radius : 0;
  const horizontal = x * scale, vertical = y * scale;
  return { steer: -horizontal, throttle: Math.max(0, -vertical), brake: Math.max(0, vertical),
    drift: drift && Math.abs(horizontal) > 0.13 };
}
