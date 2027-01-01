import type { Box } from './coast';
import { ground, type District } from './world/grade';
import { specimen, type grove } from './vegetation';

type Sign = (x: number, y: number, z: number, w: number, h: number, text: string) => void;
const stone = 0xb9b4a9,
  ivory = 0xf2ecdc,
  iron = 0x394758,
  blue = 0x37687d,
  vermilion = 0xb03620;
// Local metres from the parcel centre. +Z faces the entrance.
export function landmarks(data: District, box: Box, plant: ReturnType<typeof grove>['plant'], sign: Sign) {
  for (const { id, x, z, w, h, name } of data.plots) {
    const y = ground(x, z) + 0.13;
    function part(
      u: number,
      v: number,
      d: number,
      a: number,
      b: number,
      c: number,
      tint: number,
      yaw = 0,
      tilt = 0,
    ) {
      box(x + u, y + v, z + d, a, b, c, tint, yaw, tilt);
    }
    function tree(u: number, d: number, height: number, pine = false) {
      plant(specimen(x + u, y, d + z, pine ? 'pine' : data.id === 1 ? 'cherry' : 'zelkova', height));
    }
    function bench(u: number, d: number) {
      part(u, 0.54, d, 3, 0.16, 1, 0x975c3c);
      part(u, 1, d - 0.4, 3, 0.82, 0.12, 0x975c3c);
      for (const k of [-1, 1]) part(u + k, 0.28, d, 0.15, 0.56, 0.76, iron);
    }
    if (['school', 'college', 'primary', 'middle', 'shops', 'port', 'market'].includes(id)) continue;
    const green = ['park', 'beach', 'estate', 'home', 'suburb', 'shrine'].includes(id);
    part(0, -0.25, 0, w, 0.54, h, green ? 0x829856 : id === 'bus' ? 0x626770 : stone);
    if (id === 'arcade') {
      const names = [
        '青果 丸井',
        '桜もち',
        '小麦堂',
        '喫茶 凪',
        '桜町文庫',
        '花よし',
        '手打そば',
        '理髪 松田',
        '金物 中谷',
      ];
      for (let i = 0; i < 9; i++) {
        const u = ((i - 4) * w) / 10,
          d = h * 0.275 - 3;
        const tint = [0x32635c, 0x743e38, 0xbd7345, 0x314b66][i % 4];
        part(u, 2, d + 0.2, 13, 4, 0.36, 0x624639);
        for (let j = -3; j <= 3; j++) {
          part(u + j * 1.69, 1.6, d + 0.42, 1.52, 2.85, 0.15, j === -2 ? 0x363331 : 0x4a5d5a);
          part(u + j * 1.69, 2.86, d + 2, 1.68, 0.51, 0.1, i % 2 || j % 2 ? tint : ivory);
        }
        part(u, 3.31, d + 1.1, 13.8, 0.42, 2, tint);
        sign(x + u, y + 4.25, z + d + 0.26, 6.4, 1.43, names[i]);
        for (let k = 0; k < 3; k++)
          part(u + 2 + k * 1.21, 0.55, d + 1.4, 1.15, 1, 0.91, k === 0 ? tint : 0xba9460);
        if (i % 2) {
          tree(u + 6, 18, 6);
          bench(u + 3, 18);
        }
      }
      part(0, 0.065, 15, w, 0.08, 9, 0xcbad87);
      continue;
    }
    if (id === 'shrine') {
      part(0, 0.09, 28, 7, 0.16, 65, stone);
      for (const k of [-1, 1]) {
        part(4 * k, 4, 33, 0.82, 8, 0.82, vermilion, 0, 0.044 * k);
        for (let j = 0; j < 6; j++) {
          const d = 5 + j * 10;
          part(k * 5, 1, d, 0.44, 2, 0.44, 0x726f64);
          part(k * 5, 2, d, 0.86, 0.8, 0.86, ivory);
          part(k * 5, 2.48, d, 1.4, 0.21, 1.4, iron);
          tree(k * (13 + (j % 2) * 6), d, 15 + j);
        }
        for (let j = 0; j < 5; j++) tree(k * (33 + j * 6), -26, 19 + j);
      }
      part(0, 6, 33, 12, 0.58, 0.65, vermilion);
      part(0, 8, 33, 15, 0.63, 1, vermilion);
      part(0, 8.53, 33, 16, 0.48, 1.6, iron);
      sign(x, y + 7, z + 33.55, 2, 0.78, '桜の杜');
      continue;
    }
    if (id === 'bus') {
      for (let i = -2; i <= 2; i++) {
        const u = i * 30;
        part(u, 0.13, 0, 6, 0.25, 87, stone);
        part(u, 4.7, 0, 7, 0.38, 73, 0x43778b);
        for (let j = -3; j <= 3; j++) part(u, 2.4, j * 11, 0.32, 4.8, 0.41, iron);
        sign(x + u, y + 4, z + 35, 4, 1.25, i + 3 + ' 番のりば');
        if (i !== 1)
          for (let j = 0; j < 2; j++) {
            const d = j * 31 - i * 5;
            part(u + 6, 1.7, d, 3.6, 3.3, 14, ivory);
            part(u + 6, 2.2, d, 3.64, 1.34, 14.05, iron);
            part(u + 6, 1.24, d, 3.69, 0.44, 14.08, i % 2 ? blue : vermilion);
            for (const k of [-1, 1])
              for (const l of [-1, 1]) part(u + 6 + k * 1.6, 0.44, d + l * 4, 0.55, 1.18, 1.35, iron);
          }
      }
      continue;
    }
    if (green) {
      part(0, 0.05, 0, 6, 0.11, h, 0xc1ae91);
      for (let j = -5; j <= 5; j++) {
        const d = (j * h) / 12;
        for (const k of [-1, 1]) {
          if (id === 'park' || id === 'beach') {
            tree(k * (9 + 2 * Math.sin(j)), d, 9 + 2 * Math.cos(j + k), j % 3 !== 0);
            tree(k * w * 0.36, d, 14 + 3 * Math.sin(j * 7));
            if (j % 2) bench(k * 6, d);
          }
          if (j % 3 === 0) tree(k * w * 0.43, d, 9);
        }
      }
      if (id === 'beach' || id === 'park') {
        for (let j = -4; j <= 4; j++) {
          const v = (j * h) / 10;
          part(0, 0.118, v, 6, 0.06, 0.15, ivory);
          part(-4, 2.7, v, 0.18, 5.4, 0.18, iron);
          part(-4, 5.4, v, 1.16, 0.16, 1.16, ivory);
          for (const k of [-1, 1])
            for (let i = 0; i < 7; i++) plant(specimen(x + k * 14, y, z + v + i, 'hedge', 1.35));
        }
      }
      if (id === 'estate') {
        for (let j = 0; j < 6; j++) {
          const b = data.houses.filter((b) => b.owner === id)[j];
          sign(b.x + w * 0.13, y + 14, b.z + b.h / 2 + 0.35, 5, 2.9, j + 1 + '号棟');
        }
        for (let i = -2; i <= 2; i++) bench(8, i * 12);
        part(-10, 1.6, 30, 7, 0.25, 1.6, vermilion, 0, 0.43);
        part(-13, 1.5, 30, 1, 3, 1, blue);
      }
      continue;
    }
    const face = h * 0.08;
    if (id === 'aqua') {
      // A glazed crescent with an overhanging wave canopy.
      for (let i = -20; i <= 20; i++) {
        const t = i * 0.052,
          u = 68 * Math.sin(t),
          d = face + 68 * (Math.cos(t) - 0.5);
        part(u, 8, d, 3.63, 16, 0.6, i % 3 ? 0x276383 : 0x387d8b, t);
        part(u, 8, d + 0.55, 0.22, 16, 0.45, ivory, t);
        part(u, 16 + 2 * Math.cos(t * 4), d, 3.9, 4.5, 12, 0x276782, t);
        part(u, 18.4 + 2 * Math.cos(t * 4), d, 3.9, 0.45, 13, ivory, t);
        for (const v of [4, 9, 13]) part(u, v, d + 0.4, 3.63, 0.14, 0.4, iron, t);
      }
      for (let j = -4; j <= 4; j++) {
        part(j * 4, 2.5, face + 36, 0.4, 5, 0.4, ivory);
        part(j * 7, 0.3, face + 54, 5, 0.6, 3, 0x78944f);
      }
      part(0, 5, face + 37, 38, 0.64, 10, ivory);
      sign(x, y + 10, z + face + 35, 26, 5, '海浜水族館');
    } else {
      const civic = id === 'hall',
        medical = id === 'hospital';
      for (let j = -4; j <= 4; j++) {
        part(j * w * 0.08, 2.13, face + 0.61, 1, 4.4, 1.1, ivory);
        if (j !== 0) part(j * w * 0.096, 0.16, h * 0.42, 6, 0.28, 6, 0x727e46);
      }
      for (let j = -4; j <= 4; j++)
        part(j * w * 0.025, 2.6, face + 2.61, w * 0.023, 4.4, 0.17, j === 0 ? 0x272e34 : blue);
      part(0, 2.5, face + 1, w * 0.25, 5, 3, iron);
      part(0, 5, face + 4, w * 0.29, 0.61, 10, civic ? stone : medical ? vermilion : blue);
      if (civic) for (let j = -6; j <= 6; j++) part(j * 9, 8, face + 1, 1.6, 16, 2.8, ivory);
      if (medical) {
        for (const k of [-1, 1]) part(49, 13, face + 0.3, k === 1 ? 6 : 2, k === 1 ? 2 : 6, 0.44, vermilion);
        sign(x - 32, y + 6, z + h * 0.32 + 0.4, 12, 2.3, '救急入口');
      }
      sign(x, y + 8, z + face + 2.9, Math.min(26, w * 0.18), 3.8, name);
      if (id === 'mall' || id === 'dept') {
        part(0, 13, face + 0.35, w * 0.734, 8, 0.55, id === 'mall' ? 0x48778b : 0x9a6950);
        for (let i = -15; i <= 15; i++)
          for (const k of [1, 2]) {
            part(i * 5, 0.11, face + 10 + k * 14, 0.15, 0.06, 10, ivory);
            if ((i + k) % 3) {
              const d = face + 10 + k * 14,
                u = i * 5 + 2,
                color = [iron, ivory, blue][Math.abs(i) % 3];
              part(u, 0.68, d, 2.7, 1.03, 5.6, color);
              part(u, 1.46, d, 2.5, 0.67, 3.69, 0x334454);
              part(u, 1.82, d, 2.58, 0.15, 3.4, color);
              for (const l of [-1, 1])
                for (const r of [-1, 1]) part(u + l * 1.27, 0.42, d + r * 1.66, 0.32, 0.76, 0.87, 0x292828);
            }
          }
      }
    }
    for (let j = -5; j <= 5; j++) if (j) tree((j * w) / 12, h * 0.42, 8 + Math.sin(j), data.id === 5);
  }
}
