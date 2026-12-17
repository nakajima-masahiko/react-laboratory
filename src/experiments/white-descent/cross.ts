// Coordinates are in thumb travel units, positive y towards the skier's feet.
export type PadState = { steer: number; tuck: boolean; brake: boolean };
export const neutralPad = (): PadState => ({
  steer: 0,
  tuck: false,
  brake: false,
});
export function resolvePad(x: number, y: number, previous: PadState): PadState {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return neutralPad();
  // Higher threshold downhill so a lateral sweep does not catch the brake.
  const brake = y >= (previous.brake ? 0.4 : 0.62);
  const tuck = y <= -(previous.tuck ? 0.3 : 0.48);
  const axis = Math.abs(x);
  const steer =
    axis < (previous.steer ? 0.11 : 0.17)
      ? 0
      : Math.sign(x) * Math.min(1, (axis - 0.1) / 0.84);
  return { steer, tuck, brake };
}
