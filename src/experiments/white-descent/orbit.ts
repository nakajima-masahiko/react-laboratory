// Going round the skier in a replay (#154). Angles are the camera's place as
// seen from the skier: yaw 0 is down the hill in front, a quarter turn is the
// skier's right (+x), half a turn is behind.
export type Orbit = { yaw: number; pitch: number; away: number };

const TURN = 0.008; // rad a pixel: half way round on a phone held upright
const LOW = -0.5,
  HIGH = 1.45, // just short of straight down, where the view has no "up"
  NEAR = 3,
  FAR = 30;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export const behind = (): Orbit => ({ yaw: Math.PI, pitch: 0.35, away: 8.5 });

// The scene follows the finger: dragged to the right, the camera goes left;
// dragged down, it goes up.
export function turn(o: Orbit, dx: number, dy: number) {
  o.yaw = (((o.yaw + dx * TURN) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  o.pitch = clamp(o.pitch + dy * TURN, LOW, HIGH);
}
export function zoom(o: Orbit, by: number) {
  o.away = clamp(o.away * by, NEAR, FAR);
}
// Where the camera stands, measured from the skier.
export function offset(o: Orbit) {
  const flat = Math.cos(o.pitch) * o.away;
  return {
    x: Math.sin(o.yaw) * flat,
    y: Math.sin(o.pitch) * o.away,
    z: Math.cos(o.yaw) * flat,
  };
}
// Takes over from where another view stands, so the first drag does not jump
// to the far side.
export function takeOver(o: Orbit, x: number, y: number, z: number) {
  const away = Math.hypot(x, y, z);
  if (away < NEAR) return void Object.assign(o, behind());
  o.yaw = (Math.atan2(x, z) + 2 * Math.PI) % (2 * Math.PI);
  o.pitch = clamp(Math.asin(y / away), LOW, HIGH);
  o.away = clamp(away, NEAR, FAR);
}
