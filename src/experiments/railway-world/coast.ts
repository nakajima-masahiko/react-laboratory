import { random } from './morning';
export type Box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
  yaw?: number,
  tilt?: number,
) => void;
export function town(box: Box, x: number, z: number) {
  const rng = random(x * 763);
  box(x, 0.93, z - 20.4, 0.11, 5.95, 0.11, 0x505966);
  box(x, 3.9, z - 21.2, 0.12, 0.1, 1.73, 0x505966);
  box(x, 3.78, z - 22, 1.16, 0.16, 0.43, 0xffedc7);
  const iron = 0x575f68;
  box(x, -2.15, z - 24, 25, 0.22, 9, 0x595967);
  box(x, -1.99, z - 18, 25, 0.16, 3, 0xb4b0a8);
  for (let k = -10; k <= 10; k += 5) {
    box(x + k, -1.99, z - 24, 2, 0.03, 0.14, 0xf7eada);
    box(x + k, -1.46, z - 20, 0.098, 1.2, 0.098, iron);
  }
  box(x, -1.12, z - 20, 25, 0.22, 0.075, 0xc3cbd4);
  box(x, 3, z - 19, 0.21, 11, 0.21, iron);
  for (let n = 0; n < 3; n++) box(x, 8 - n * 0.47, z - 19, 25, 0.048, 0.048, iron);
  for (let j = 0; j < 14; j++)
    box(x + rng() * 24 - 12, -4.6, z + 19 + rng() * 4, 2 + rng() * 2, 2, 2.2, 0x66635f, rng() * 3, rng() * 3);
}
