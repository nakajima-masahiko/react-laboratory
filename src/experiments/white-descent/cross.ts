// Coordinates are in thumb travel units, positive y towards the skier's feet.
export type PadState = { steer: number; tuck: boolean; brake: boolean };
export const neutralPad = (): PadState => ({
  steer: 0,
  tuck: false,
  brake: false,
});
// zone scales the centre dead zone of the steering axis (#152); 1 is the
// tuning from #162. Tuck and brake keep their thresholds.
export function resolvePad(
  x: number,
  y: number,
  previous: PadState,
  zone = 1,
): PadState {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return neutralPad();
  // Higher threshold downhill so a lateral sweep does not catch the brake.
  const brake = y >= (previous.brake ? 0.4 : 0.62);
  const tuck = y <= -(previous.tuck ? 0.3 : 0.48);
  const axis = Math.abs(x);
  const dead = 0.1 * zone;
  const steer =
    axis < (previous.steer ? 0.11 : 0.17) * zone
      ? 0
      : Math.sign(x) * Math.min(1, (axis - dead) / (0.94 - dead));
  return { steer, tuck, brake };
}

// Touch layout options of the full course (#152).
export type PadSize = "small" | "standard" | "large";
export type PadSide = "left" | "right" | "one";
export type PadZone = "narrow" | "standard" | "wide";
export const padSizes: Record<PadSize, { label: string; scale: number }> = {
  small: { label: "小さめ", scale: 0.85 },
  standard: { label: "標準", scale: 1 },
  large: { label: "大きめ", scale: 1.18 },
};
export const padSides: Record<PadSide, string> = {
  left: "左手で操作",
  right: "右手で操作",
  one: "片手（右下にまとめる）",
};
export const padZones: Record<PadZone, { label: string; zone: number }> = {
  narrow: { label: "狭い", zone: 0.6 },
  standard: { label: "標準", zone: 1 },
  wide: { label: "広い", zone: 1.5 },
};
