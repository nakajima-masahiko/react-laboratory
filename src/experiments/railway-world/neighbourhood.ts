import { landmarks } from './landmarks';
import * as T from 'three';
import { type District, ground, foundation, clearance } from './world/grade.ts';
import { ports, harbour } from './world/harbour.ts';
import { coast } from './routeGeometry.ts';
import { paint, random } from './morning';
import { specimen, type grove } from './vegetation';
import type { Box } from './coast';
import type { Kit } from './detail';

const stone = 0x958f84,
  white = 0xf2eada,
  iron = 0x485762,
  glass = 0x425767;
type Plant = ReturnType<typeof grove>['plant'];
const depth = 1200,
  spacing = 10;
const north = -depth - 30;

export function hillside(district: District) {
  const extra = district.id === 0 || district.id === 5 ? 240 : 0;
  const width = 2000 + extra,
    columns = width / spacing;
  const center = district.station[0] + (district.id === 0 ? -extra : extra) / 2;
  const geometry = new T.PlaneGeometry(width, depth, columns, depth / spacing)
    .rotateX(-Math.PI / 2)
    .translate(center, 0, north + depth / 2);
  const pos = geometry.attributes.position,
    colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    pos.setY(i, ground(x, z) + 0.025);
    const tint = new T.Color(0xb0ad84).lerp(
      new T.Color(0x627e44),
      Math.min(1, -z / 960 + 0.1 * Math.sin(x / 35) * Math.sin(z / 29)),
    );
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  // Contact shade and small gardens are baked into one regional ground texture.
  const map = paint(1280, 880, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 1280, 880);
    ctx.scale(1280 / width, 880 / depth);
    ctx.translate(width / 2 - center, -north);
    const r = random(191);
    for (let j = 0; j < 21000; j++) {
      ctx.fillStyle = j % 2 ? '#34471813' : '#5538110a';
      ctx.fillRect(center - width / 2 + width * r(), north + r() * depth, 2 + r() * 9, 2 + r() * 12);
    }
    for (const { x, z, w, h, angle } of district.houses) {
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(angle);
      ctx.fillStyle = r() < 0.4 ? '#9dae78' : '#ded3bd';
      ctx.fillRect(-w / 2 - 2, -h / 2 - 3, w + 4, h + 6);
      ctx.shadowColor = '#35291d';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#615849';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
  });
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, map }));
  mesh.userData.slopeStart = 70 * columns * 6;
  mesh.receiveShadow = true;
  return mesh;
}
export function neighbourhood(district: District, box: Box, plant: Plant, kit: Kit, group: T.Group) {
  const rand = random(230 + district.id),
    openGround = clearance(district);
  const panels = new T.Group();
  group.add(panels);
  function sign(x: number, y: number, z: number, w: number, h: number, name: string) {
    const panel = kit.sign(w, h, (c) => {
      c.fillStyle = '#254458';
      c.fillRect(0, 0, 768, 192);
      c.fillStyle = '#fff5d7';
      c.font = 'bold 112px sans-serif';
      c.textAlign = 'center';
      c.fillText(name, 384, 137, 722);
    });
    panel.position.set(x, y, z);
    panels.add(panel);
  }
  for (const b of district.houses) {
    const { x, z, w, h, height, angle, owner } = b;
    const { bottom, top } = foundation(b);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    function part(
      u: number,
      y: number,
      v: number,
      width: number,
      height: number,
      depth: number,
      color: number,
      tilt = 0,
    ) {
      box(x + u * c - v * s, top + y, z + u * s + v * c, width, height, depth, color, -angle, tilt);
    }
    const schoolhouse = b.role === '校舎',
      market = owner === 'market' || owner === 'port',
      shop = owner === 'shops';
    const variant = b.id % 7;
    const H = !owner && b.role === '住宅' && variant === 0 ? height * 0.57 : height;

    const facade = [0xe2d5bf, 0xbfc7c7, 0xece7d6, 0xc9b7a7, 0xf1dfcb][Math.floor(b.id / 7) % 5];
    const roof = [0x505660, 0x7f594d, 0x486273, 0x71706a, 0x475259][b.id % 5];
    part(0, (bottom - top) / 2, 0, w + 0.6, top - bottom, h + 0.6, stone);
    part(
      0,
      H / 2,
      0,
      w,
      H,
      h,
      owner === 'shrine' ? 0x653e30 : owner === 'arcade' ? facade : owner ? 0xe0dbc9 : facade,
    );
    const office = b.role === '業務',
      apartment = b.role === '住棟';
    if (!owner && b.role === '住宅' && variant === 3) {
      part(0, H + 0.81, 0, w + 0.5, 0.34, h + 0.55, roof, Math.atan2(1.6, w));
      for (let k = 0; k < 6; k++)
        part((w * (k - 2.5)) / 6, 0.14 * k + H, 0, w / 6, 0.29 * k + 0.12, h, facade);
    } else if (!owner && b.role === '住宅' && variant === 4) {
      for (let k = 0; k < 5; k++)
        part(0, H + 0.32 * k, 0, w * (1.05 - 0.18 * k), 0.36, h * (1.05 - 0.13 * k), roof);
    } else if (owner === 'shrine' || (!owner && (b.role === '瓦' || (b.role === '住宅' && variant < 3)))) {
      for (const side of [-1, 1]) {
        part(side * w * 0.25, H + 0.64, 0, w * 0.52 + 0.52, 0.37, h + 1, roof, -side * Math.atan(2.85 / w));
      }
      part(0, H + 1.42, 0, 0.5, 0.39, h + 1, roof);
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++)
          part(0, H + i * 0.32, side * h * 0.5, w * (1 - i * 0.25), 0.39, 0.25, facade);
    } else part(0, H, 0, w + 1, 0.48, h + 1, owner ? 0x70808a : roof);
    const floors = schoolhouse ? 4 : market || b.role === '倉庫' ? 1 : Math.max(1, Math.round(H / 3.6));
    if (apartment) {
      for (let i = 1; i < floors; i++)
        for (const k of [-1, 1]) {
          part(0, (H * i) / floors + 0.43, k * (h / 2 + 0.62), w, 1.09, 0.32, i % 2 ? 0xc3baa7 : 0x9ea9a9);
          for (let u = -2; u <= 2; u++)
            part(w * 0.19 * u, (H * i) / floors + 1.1, k * (h / 2 + 0.37), 0.15, 2.2, 0.89, white);
        }
    }
    if (office) {
      for (let j = 0; j < floors; j++)
        for (const k of [-1, 1])
          part(
            0,
            (H * (j + 0.56)) / floors,
            k * (h * 0.5 + 0.01),
            w + 0.2,
            (H * 0.78) / floors,
            0.13,
            [0x3f6579, 0x59808e, 0x537089][variant % 3],
          );
      for (let i = -4; i <= 4; i++) part(i * w * 0.115, H * 0.5, h * 0.5 + 0.3, 0.43, H, 0.48, white);
      if (variant % 2) part(0.31 * w, H * 0.54, -0.12 * h, w * 0.28, H * 1.08, h * 0.62, 0x5b7380);
    }
    if (office || apartment || H >= 16) {
      part(-w * 0.23, H + 1.5, 0, w * 0.23, 3, h * 0.36, stone);
      for (let k = 0; k < 4; k++) part(w * 0.19 + k * 2, H + 0.7, 0, 1.7, 1.4, 2.8, white);
      for (const side of [-1, 1])
        for (let j = 0; j < floors; j++)
          part(side * (w / 2 + 0.03), ((j + 0.55) * H) / floors, 0, 0.18, 1.67, h * 0.85, glass);
    }
    if (!owner && b.role === '店')
      part(0, 3, h / 2 + 0.4, w, 0.25, 1.1, [0x923731, 0x416659, 0xb47946][variant % 3]);

    const count = owner ? Math.floor(w / 4.6) : Math.max(2, Math.floor(w / 5));
    for (let floor = 0; floor < floors; floor++) {
      const y = (H * (floor + 0.55)) / floors;
      for (let i = 0; i < count; i++) {
        const u = w * ((i + 0.5) / count - 0.5);
        for (const side of [-1, 1])
          part(u, y, side * (h / 2 + 0.05), schoolhouse ? 3.75 : 2.85, 1.67, 0.15, glass);
        if (schoolhouse) part(u, y, h / 2 + 0.15, 0.1, 1.78, 0.12, white);
      }
      for (const side of [-1, 1]) part(0, y - 1.05, side * (h / 2 + 0.38), w * 0.94, 0.2, 0.94, stone);
      if (!owner && !office) {
        for (const side of [-1, 1])
          for (const v of [-0.26, 0, 0.26]) part(side * (w / 2 + 0.05), y, h * v, 0.13, 1.38, 2, glass);
        if (floor === 1 && variant % 2) part(0, y - 0.66, h / 2 + 0.85, w * 0.94, 0.8, 0.12, iron);
      }
    }
    if (!owner && !office) {
      part(w * 0.22, 1.2, h / 2 + 0.1, 1.4, 2.4, 0.22, iron);
      if (variant > 3) part(-w * 0.18, 2.8, -h / 2 - 0.3, w * 0.46, 0.16, 0.92, roof);
      if (Math.round(x) % 4 === 0) {
        part(w * 0.34, H + 2, 0, 0.09, 4, 0.09, iron);
        part(w * 0.34, H + 3.7, 0, 2, 0.08, 0.08, iron);
      }
      if (variant === 6) part(0, H + 0.44, 0, w * 0.61, 0.44, h * 0.52, 0x355175);
      if (variant > 4) part(-w * 0.21, H + 1.13, 1, 1.9, 1.9, 2.38, stone);
      part(w * 0.47, H / 2, h / 2 + 0.1, 0.13, H, 0.14, iron);
      part(-w * 0.34, 0.56, h / 2 + 0.48, 1.3, 1, 0.7, white);
      part(0, 1.15, h / 2 + 0.1, 1.4, 2.3, 0.24, iron);
      if (variant % 2)
        for (let j = 0; j < 4; j++) {
          const u = j * 1.5 - 3,
            v = -h / 2 - 1.7,
            a = x + u * c - v * s,
            d = z + u * s + v * c;
          if (openGround(a, d, 1)) plant(specimen(a, ground(a, d), d, 'hedge', 1.42));
        }
    }
    if (market || shop) {
      const lot = district.plots.find((p) => p.id === owner)!;
      const front = lot.entry[1] - z;
      const pavementDepth = front - h / 2;
      const fall = ground(x, lot.entry[1]) - top + 0.15;
      part(0, -1, h / 2 + pavementDepth * 0.25, w + 0.4, 1.99, pavementDepth * 0.52, 0xaaa597);
      const steps = 8;
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps;
        part(
          0,
          fall * t - 1,
          h / 2 + pavementDepth * (0.5 + 0.5 * t),
          w + 0.4,
          2,
          pavementDepth / (2 * steps) + 0.03,
          0xaaa597,
        );
      }
    }
    if (b.role === '体育館') {
      for (let i = -4; i <= 4; i++) {
        part(w / 2 + 0.1, 6, i * 6, 0.25, 4, 4.6, glass);
        part(w / 2 + 0.23, 6, i * 6, 0.12, 0.18, 4.6, white);
      }
    }
    if (schoolhouse) {
      part(0, 2, h / 2 + 2, 24, 4, 5, iron);
      part(0, 4.1, h / 2 + 3, 27, 0.28, 7, white);
      for (let i = -8; i <= 8; i++)
        part(i * Math.min(w / 17, 10), H * 0.5, h / 2 + 0.44, 0.36, H, 0.5, white);
      sign(x, top + H + 1.7, z + h / 2 + 0.3, 15, 3.6, district.plots.find((p) => p.id === owner)!.name);
      for (const side of [-1, 1]) {
        part(side * w * 0.4, H + 1.6, 0, 11, 3.2, 8, white);
        part(side * w * 0.4, H + 3.2, 0, 12, 0.24, 9, iron);
      }
    }
    if (market) {
      sign(x, top + 11, z + h / 2 + 0.2, 23, 5, owner === 'market' ? '汐見魚市場' : '汐見漁協');
      part(0, 5, h / 2 + 3, w, 0.55, 7, 0x45757a);
      for (let i = -3; i <= 3; i++) {
        part((i * w) / 8, 2.18, h / 2 + 0.1, w / 10, 4.36, 0.2, iron);
        for (let j = 0; j < 5; j++)
          part((i * w) / 8 + j, 0.66, h / 2 + 4, 0.96, 1.3, 1.4, j % 2 ? 0xf0c053 : white);
      }
      part(-15, 1.8, h / 2 + 11, 3, 3.6, 7, white);
      part(-15, 1.35, h / 2 + 15.6, 2.9, 2.7, 2.6, white);
      part(-15, 2, h / 2 + 17, 2.7, 0.92, 0.12, glass);
      for (const side of [-1, 1])
        for (const v of [9, 15]) part(-15 + side * 1.4, 0.51, h / 2 + v, 0.42, 1, 1, iron);
    }
    if (shop) {
      const color = [0x89382c, 0x2b525a, 0xb07535][Math.floor(rand() * 3)];
      part(0, 3.2, h / 2 + 1, w, 0.3, 2, color);
      for (const side of [-1, 1]) {
        part(side * 4, 1.85, h / 2 + 1.2, 0.44, 0.82, 0.44, 0xdd6343);
        part(side * 4, 1, h / 2 + 1.2, 0.12, 2, 0.12, iron);
      }
      for (let j = 0; j < 6; j++) part((j - 2.5) * 1.7, 2.59, h / 2 + 1.9, 1.62, 1, 0.1, color);
      sign(x, top + 4, z + h / 2 + 0.2, 4, 1.2, ['浜食堂', '寿し', '干物'][Math.round(x) % 3]);
    }
  }
  landmarks(district, box, plant, sign);
  for (const plot of district.plots) {
    if (district.id !== 2 || plot.id === 'school') continue;
    const [x, z] = plot.entry;
    const height = ground(x, z);
    const width = plot.w * 0.76;
    box(x, height - 0.09, z + 1, width, 0.38, 3, stone);
    for (let j = -4; j <= 4; j++) {
      const u = x + (j * width) / 10;
      if (j === 0) continue;
      box(u, height + 1, z + 0.2, 0.19, 2, 0.19, iron);
      box(u, height + 2.1, z + 0.2, 1.16, 0.16, 0.46, white);
    }
  }
  if (district.campus) {
    const school = district.plots.find((p) => p.id === district.campus!.owner)!;
    const [gx, gz] = school.entry;
    const terrace = ground(gx, gz);
    const { field, courts } = district.campus;
    const y = terrace + 0.21;
    const fence = (school.w / 2 - 7) / 121;
    const onCampus = (u: number, v: number, r: number) =>
      district.houses.some(
        (b) => b.owner === school.id && Math.abs(u - b.x) < b.w / 2 + r && Math.abs(v - b.z) < b.h / 2 + r,
      );

    for (let i = -10; i <= 10; i++) {
      const x = gx + i * 10;
      if (Math.abs(i) > 1 && !onCampus(x, gz - 111, 4))
        plant(specimen(x, y, gz - 111, 'zelkova', 5 + 0.9 * Math.sin(i)));
    }
    for (const court of courts) box(court.x, y + 0.6, court.z, court.w, 1.1, 0.08, iron);
    for (let i = -3; i <= 3; i++) {
      box(gx + i * 3, y + 0.01, gz - 10, 2.97, 0.1, 20, 0xb5b2a7);
    }
    for (const side of [-1, 1]) {
      box(field.x + side * (field.w / 2 - 4), y + 2, field.z, 0.16, 0.16, 8, white);
      for (const v of [-4, 4])
        box(field.x + side * (field.w / 2 - 4), y + 1, field.z + v, 0.16, 2, 0.16, white);
    }
    for (let i = 0; i < 50; i++) {
      const a = (i * Math.PI) / 25;
      box(field.x + 9 * Math.cos(a), y + 0.08, field.z + 9 * Math.sin(a), 0.23, 0.06, 1.22, white, -a);
    }
    box(school.x, y - 0.26, school.z, school.w, 0.5, school.h, 0xb7b497);
    for (const p of [field, ...courts]) {
      box(p.x, y, p.z, p.w, 0.1, p.h, p === field ? 0xd1aa75 : 0x638f84);
      for (const side of [-1, 1]) {
        box(p.x + side * (p.w / 2 - 2), y + 0.07, p.z, 0.26, 0.05, p.h - 4, white);
        box(p.x, y + 0.07, p.z + side * (p.h / 2 - 2), p.w - 4, 0.05, 0.26, white);
      }
      box(p.x, y + 0.07, p.z, p === field ? 0.28 : p.w - 4, 0.06, p === field ? p.h - 4 : 0.2, white);
    }
    for (const side of [-1, 1]) {
      box(gx + side * 5, y + 1.45, gz, 1.2, 3, 1.2, iron);
      box(gx + side * (5.5 + 60.5 * fence), y - 1, gz, 121 * fence, 3, 1, stone);
      for (let i = 0; i < 30; i++) box(gx + side * (6 + 4 * i * fence), y + 1.4, gz, 0.12, 2.5, 0.12, iron);
      for (let i = 0; i < 4; i++)
        box(gx + side * (5.5 + 60.5 * fence), y + 0.8 + i * 0.5, gz, 121 * fence, 0.07, 0.07, iron);
      for (let i = 0; i < 13; i++)
        plant(specimen(gx + side * (11 + i * 9 * fence), y, gz - 7, 'zelkova', 6 + rand() * 5));
    }
    sign(gx + 9, y + 1.54, gz + 0.7, 6, 1.5, school.name);
  }
  if (district.id === 2) {
    // Wayfinding at the last turn on the actual walk from the station.
    const [sx, sz] = district.path.at(-3)!;
    const sy = ground(sx - 2.88, sz);
    box(sx - 2.88, sy + 1.6, sz, 0.11, 3.4, 0.11, iron);
    sign(sx - 2.88, sy + 2.7, sz + 0.1, 1.88, 0.54, '潮見坂　汐見高校 ↑');
  }
  if (district.id === 3) {
    for (let x = 5656; x < 5686; x += 2) {
      box(x, -4.9 + (x - 5656) * 0.084, -33, 2.1, 1.25, 8, stone);
    }
  }
  if (district.id === 5)
    for (let x = 10005; x <= 10380; x += 5) box(x, -3.65, coast(x) + 21, 5.2, 1.21, 16, 0xe0c588);
  if (district.id === 2 || district.id === 5) docks(box, district.id === 5);
  streets(box, plant, district, openGround);
  if (district.id === 3) box(5657, -2.32, -49, 6, 0.38, 37, 0xb3a488);
  for (
    let x = district.station[0] - district.radius + 20;
    x < district.station[0] + district.radius - 10;
    x += 9
  ) {
    const z = coast(x) - 41 - rand() * 22;
    if (openGround(x, z, 4))
      plant(specimen(x, ground(x, z), z, rand() < 0.42 ? 'pine' : 'zelkova', 6 + rand() * 5));
  }
  for (let i = 0; i < (district.id === 2 ? 8500 : 4400); i++) {
    const x = district.station[0] + (rand() - 0.5) * 1990,
      z = -41 - rand() * 1070;
    const h = (4 + rand() * 9) * (z < -800 ? 1.6 : 1);
    if (!openGround(x, z, h * 0.46)) continue;
    plant(
      specimen(
        x,
        ground(x, z) - 0.14,
        z,
        district.id === 5 && z > -300 ? 'pine' : rand() < 0.57 ? 'evergreen' : 'zelkova',
        h,
      ),
    );
  }
  return panels;
}
function streets(box: Box, plant: Plant, district: District, openGround: ReturnType<typeof clearance>) {
  for (const { a, b, width, kind } of district.streets) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz),
      yaw = -Math.atan2(dz, dx);
    const stairs = kind === '階段',
      n = Math.ceil(len / (stairs ? 1.7 : 9)),
      span = len / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        x = a[0] + dx * t,
        z = a[1] + dz * t;
      if (
        (district.id !== 0 && x < district.station[0] - 1000) ||
        (district.id !== 5 && x >= district.station[0] + 1000) ||
        z > coast(x) - 27
      )
        continue;
      const start = kind === '橋' ? -2.3 : ground(x - dx / (2 * n), z - dz / (2 * n)),
        end = kind === '橋' ? -2.3 : ground(x + dx / (2 * n), z + dz / (2 * n));
      const y = (start + end) / 2 + (stairs ? 0.27 : 0.11),
        tilt = Math.atan2(end - start, span);
      box(
        x,
        y - 0.18,
        z,
        span + 0.14,
        0.36,
        width,
        stairs ? stone : kind === '遊歩道' ? 0xbab09b : 0x777778,
        yaw,
        stairs ? 0 : tilt,
      );
      for (const side of [-1, 1]) {
        const u = x + ((side * dz) / len) * (width * 0.5 - 0.18),
          v = z - ((side * dx) / len) * (width * 0.5 - 0.18);
        box(
          u,
          y + (stairs ? 1 : 0.03),
          v,
          span + 0.13,
          0.095,
          stairs ? 0.09 : 0.31,
          stairs ? iron : 0xbcb7ae,
          yaw,
          tilt,
        );
        if (stairs) {
          box(u, y + 0.5, v, 0.09, 1, 0.09, iron);
          const px = u + ((side * dz) / len) * 1.4,
            pz = v - ((side * dx) / len) * 1.4;
          for (let j = 0; j < 6; j++) {
            const ax = px + Math.sin(i * 20 + j) * 0.74,
              az = pz + Math.cos(j * 3) * 0.84;
            plant(specimen(ax, ground(ax, az), az, 'grass', 0.25 + 0.2 * Math.sin(i * 5 + j)));
          }
          if (i % 6 === 1) {
            const a = px + ((side * dz) / len) * 3,
              b = pz - ((side * dx) / len) * 3;
            if (openGround(a, b, 2.3))
              plant(specimen(a, ground(a, b), b, i % 4 === 1 ? 'zelkova' : 'evergreen', 7 + (i % 5)));
          }
        }
      }
      if (kind === '橋') {
        if (i % 5 === 0) box(x, -4, z, 2, 3.6, width - 2, stone);
        for (const k of [-1, 1]) box(x, y + 0.45, z + k * (width / 2 - 0.25), span, 0.86, 0.21, iron);
      }
      if (width >= 12 && kind !== '遊歩道') {
        box(x, y + 0.04, z, 4, 0.06, 0.21, white, yaw, tilt);
      }
      if (i % 4 === 1 && !stairs && kind !== '遊歩道') {
        const u = x + (dz / len) * (width / 2 - 0.55),
          v = z - (dx / len) * (width / 2 - 0.55);
        box(u, y + 3, v, 0.21, 6, 0.21, iron);
        box(u, y + 6, v, 1.16, 0.16, 0.48, white);
        if (i + 4 < n)
          box(
            u + (2 * dx) / n,
            (y + ground(u + (4 * dx) / n, v + (4 * dz) / n)) / 2 + 5.6,
            v + (2 * dz) / n,
            span * 4.04,
            0.07,
            0.07,
            iron,
            yaw,
            Math.atan2(ground(u + (4 * dx) / n, v + (4 * dz) / n) - y, span * 4),
          );
      }
    }
  }
}
function docks(box: Box, marina: boolean) {
  const { walls, piers } = harbour(ports[marina ? 1 : 0].x, (x) => coast(x) + 17);
  for (const wall of walls)
    for (let i = 1; i < wall.length; i++) {
      const [a, b] = wall[i - 1],
        [x, z] = wall[i];
      box((a + x) / 2, -5, (b + z) / 2, Math.abs(x - a) + 10, 5, Math.abs(z - b) + 10, stone);
      if (i === 2) {
        box(x, -0.4, z, 2, 6, 2, 0xbd5140);
        box(x, 2.7, z, 1.16, 0.16, 1.16, white);
      }
    }
  for (const { x, start, end, boats } of piers) {
    box(x, -5, (start + end) / 2, 11, 4, end - start, stone);

    for (let j = 0; j < 4; j++) {
      box(x, 2, start + 14 + j * 24, 1.16, 0.16, 1.16, white);
      box(x, -0.5, start + 14 + j * 24, 0.18, 5, 0.18, iron);
    }
    for (const p of boats) {
      box(x + 5, -2.8, p.z, 0.45, 0.6, 0.45, iron);
      const seed = Math.floor(p.z + p.x) % 3;
      box(p.x, -4.65, p.z, 19, 1.85, 6, [0x214961, 0x823e32, 0x38665e][seed]);
      if (marina) {
        box(p.x, -3.6, p.z, 20, 0.8, 6.5, white);
        box(p.x, -2.5, p.z, 9, 2, 4, glass);
        box(p.x, 9, p.z, 0.24, 26, 0.24, white);
        for (let i = 0; i < 19; i++)
          box(p.x + 5 - i * 0.25, i + 1, p.z, 9.6 - i * 0.5, 1.05, 0.12, i === 3 ? 0x397894 : white);
        continue;
      }
      if (seed) box(p.x + 4, -1, p.z, 5, 0.19, 5, seed === 1 ? 0x296488 : 0x994733);
      box(p.x, -3.5, p.z, 19, 0.54, 6.3, white);
      box(p.x - 3, -2, p.z, 6, 3, 5, white);
      box(p.x - 3, -1.5, p.z, 6.12, 0.96, 5.1, glass);
      box(p.x - 3, -0.53, p.z, 7, 0.24, 5.8, iron);
      box(p.x, -0.5, p.z, 0.2, 8, 0.2, iron);
      box(p.x, 3.5, p.z, 0.44, 0.82, 0.44, white);
      box(p.x, -0.14, p.z, 5, 0.16, 0.16, iron);
      for (let i = 0; i < 5; i++) box(p.x + 4, -2.8, p.z + i - 2, 3, 0.97, 0.85, i % 2 ? 0x568586 : 0xd69f56);
    }
  }
}
