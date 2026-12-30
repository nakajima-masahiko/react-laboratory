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
export function town(box: Box, x: number, z: number, detail: number, leaves: Box) {
  const rng = random(x * 763);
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
  const roof = [0x444d54, 0x614945, 0x425368, 0x58626a];
  for (let k = 0; k < 4; k++) {
    const a = x + ((k % 2) - 0.5) * 12.5 + rng(),
      b = z - 35 - Math.floor(k / 2) * 16 - rng() * 3;
    const stories = rng() < 0.16 ? 5 : 2;
    const h = stories * 3,
      facade = [0xe4d4bb, 0xeae4d7, 0xb2bcbd, 0xf6e8d0][Math.floor(rng() * 4)];
    box(a, h / 2 - 2, b, 9, h, 10, facade);
    const tile = roof[Math.floor(rng() * 4)];
    if (stories === 2) {
      for (const side of [-1, 1]) {
        box(a + side * 2.58, h - 1.29, b, 5.58, 0.24, 11, tile, 0, -side * 0.34);
        if (detail > 1)
          for (let j = 0; j < 6; j++)
            box(a + side * (j * 0.84 + 0.52), h - 0.4 - j * 0.295, b, 0.13, 0.13, 11.1, tile);
      }
      box(a, h - 0.16, b, 0.38, 0.26, 11.4, tile);
    } else box(a, h - 2, b, 9.6, 0.42, 10.6, tile);
    for (let floor = 0; floor < stories; floor++) {
      const y = floor * 3 - 0.46;
      for (const side of [-1, 1]) {
        box(a + side * 2.15, y, b + 5.02, 2.85, 1.67, 0.12, 0x374957);
        box(a + side * 2.15, y, b + 5.11, 0.09, 1.7, 0.09, 0xaaa49c);
        box(a + 4.53, y, b + side * 2, 0.1, 1.38, 2, 0x445669);
      }
      box(a, y - 0.98, b + 5.44, 8, 0.24, 0.95, 0xb4aca3);
      if (stories > 2) box(a, y - 0.5, b + 5.9, 8, 0.9, 0.12, 0x85979f);
    }
    if (k === 0 && rng() > 0.4) box(a, 0.68, b + 5.55, 8, 0.23, 1.64, 0x984332);
  }
  for (let n = 0; n < 4; n++) leaves(x + 7 * n - 10, -1.1, z - 16.5, 4, 1.45, 2.9, 0x475f37);
  for (let j = 0; j < 3; j++) {
    const a = x + 8 * j - 9,
      b = z - 17.2,
      h = 1.6 + rng() * 3;
    const pine = rng() < 0.37;
    const lean = rng() - 0.5;
    box(a, -0.28, b, 0.32, 3.5, 0.3, 0x524336, 0, lean * 0.14);
    box(a - lean * 0.28, h / 2 + 0.48, b, 0.18, h + 0.95, 0.18, 0x5b4737, 0, lean * 0.19);
    const count = detail ? 11 : 5;
    for (let k = 0; k < count; k++) {
      const angle = k * 2.4;
      const reach = (1 - k / count) * (pine ? 1.96 : 1.52);
      const top = h + (pine ? 2.45 : 2.95) * (k / count - 0.5);
      const u = Math.cos(angle) * reach - lean * 0.48,
        v = Math.sin(angle) * reach;
      if (k < 5)
        box(
          a + u * 0.5,
          top - 0.53,
          b + v * 0.5,
          Math.hypot(u, v, 1.18),
          0.105,
          0.11,
          0x594535,
          -Math.atan2(v, u),
          Math.atan2(1.18, Math.hypot(u, v)),
        );
      const shade = (
        pine ? [0x263f34, 0x385749, 0x486a50, 0x698355] : [0x394e2b, 0x506934, 0x70863c, 0x97a74e]
      )[Math.floor((k / count) * 4)];
      leaves(a + u, top, b + v, 1.83 + rng(), pine ? 0.92 : 1.75, 1.58 + rng(), shade, angle, lean * 0.47);
      if (detail)
        for (let j = 0; j < 3; j++)
          leaves(
            a + u + rng() * 2 - 1,
            top + rng() * 0.83,
            b + v + rng() * 1.7 - 0.85,
            0.94,
            pine ? 0.44 : 0.85,
            0.84,
            shade,
            angle + j,
            rng(),
          );
    }
  }
  if (rng() > 0.55) {
    box(x, -1.48, z - 22, 4.2, 0.83, 1.85, rng() > 0.5 ? 0xd5d9d4 : 0x335775);
    box(x, -0.85, z - 22, 2.4, 0.62, 1.7, 0x2e404c);
    for (const a of [-1.3, 1.3])
      for (const side of [-1, 1]) box(x + a, -1.72, z - 22 + side * 0.88, 0.6, 0.6, 0.25, 0x252a2c);
  }
  for (let j = 0; j < 14; j++)
    box(x + rng() * 24 - 12, -4.6, z + 19 + rng() * 4, 2 + rng() * 2, 2, 2.2, 0x66635f, rng() * 3, rng() * 3);
}
