import { buildings, parcels, edges } from './buildings.ts';
import { coast, track } from '../routeGeometry.ts';
import {
  roads,
  districts,
  elevation,
  geography,
  river,
  samples,
  shore,
  type Point,
  type Facility,
} from './city.ts';
import { projection, type View, type Size } from './coordinates.ts';
import type { Journey } from './journeys.ts';

// Printed map inks stay constant in both application themes.
const ink = {
  sea: '#88c7cf',
  deep: '#62a6bd',
  shoal: '#b8e3da',
  sand: '#f8e9c5',
  land: '#ece4cd',
  white: '#fffdf4',
  rail: '#075563',
  red: '#d94a30',
  road: '#fffaf0',
  river: '#87c9df',
  park: '#b1d194',
  tree: '#6da888',
  roof: '#b69c83',
  wall: '#e1c49d',
  school: '#dab269',
  shop: '#e7ae83',
  office: '#97b3bd',
  print: '#295261',
};
const blocks = ['#c3cfd0', '#ead2b6', '#dfcbb0', '#efd1a8', '#e7d8bc', '#c5d9a1'];
export function paint(
  c: CanvasRenderingContext2D,
  size: Size,
  v: View,
  journey?: Journey,
  selected?: Facility,
) {
  const { w, h } = size,
    { scale: k, project, tall, invert } = projection(v, size);
  const [a, b] = invert([0, 0]),
    [d, e] = invert([w, h]);
  const left = Math.min(a, d) - 300,
    right = Math.max(a, d) + 300,
    top = Math.min(-3000, b, e) - 200,
    bottom = Math.max(2500, b, e) + 200;
  const visible = (x: number, z: number, r = 300) =>
    x > left - r && x < right + r && z >= Math.min(b, e) - r && z <= Math.max(b, e) + r;
  const width = (m: number, min: number) => Math.max(m, min / k);
  function line(points: Point[], color: string, l: number, fill = false) {
    c.beginPath();
    for (const [x, z] of points) c.lineTo(x, z);
    if (fill) {
      c.fillStyle = color;
      c.fill();
    } else {
      c.lineWidth = l;
      c.strokeStyle = color;
      c.stroke();
    }
  }
  function box(x: number, z: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x - w / 2, z - h / 2, w, h);
  }
  function dot(x: number, z: number, r: number, color: string) {
    c.beginPath();
    c.arc(x, z, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  function label(text: string, x: number, z: number, color: string, px = 13) {
    const [u, y] = project([x, z]);
    c.save();
    c.setTransform(c.canvas.width / w, 0, 0, c.canvas.height / h, 0, 0);
    c.textAlign = 'center';
    c.font = 'bold ' + px + 'px sans-serif';
    c.lineWidth = 3;
    c.strokeStyle = ink.white;
    c.strokeText(text, u, y);
    c.fillStyle = color;
    c.fillText(text, u, y);
    c.restore();
  }
  c.save();
  c.translate(w / 2, h / 2);
  if (tall) c.rotate(Math.PI / 2);
  c.scale(k, k);
  c.translate(-v.x, -v.z);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const sea = c.createLinearGradient(0, 0, 0, Math.max(2000, bottom));
  sea.addColorStop(0, ink.shoal);
  sea.addColorStop(0.32, ink.sea);
  sea.addColorStop(1, ink.deep);
  c.fillStyle = sea;
  c.fillRect(left, top, right - left, bottom - top);
  const xs = (fn: (x: number) => number) => samples(left, right, fn, k > 0.45 ? 8 : 32);
  for (const offset of [125, 275, 490, 800, 1270, 1970, 3000]) {
    c.globalAlpha = 0.29;
    line(
      xs((x) => shore(x) + offset + Math.sin(x / 260 + offset) * offset * 0.07),
      ink.white,
      width(1, 0.9),
    );
  }
  let seed = 67;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < 1100; i++) {
    const x = rand() * 14000 - 2000,
      z = 180 + rand() * 3500;
    const length = 15 + rand() * 78;
    if (visible(x, z)) box(x, z, length, width(2, 1), ink.white);
  }
  c.globalAlpha = 1;
  const edge = xs(shore);
  line(edge, ink.shoal, width(65, 6));
  line([...edge, [right, top], [left, top]], ink.land, 0, true);
  line(edge, ink.sand, width(21, 2));
  // Wooded foothills, ridge contours and groves.
  for (let i = 0; i < 15; i++) {
    const rim = xs(
      (x) =>
        -1480 -
        i * 166 +
        142 * Math.sin(x / 440 + i * 0.41) +
        96 * Math.sin(x / 176 - i * 0.3) +
        62 * Math.cos(x / 63) +
        250 * Math.cos((x - 4000) / 970),
    );
    line(
      [...rim, [right, top], [left, top]],
      ['#d3deb3', '#bfd8a6', '#a8c99a', '#95be97', '#83b18f', '#77a888'][Math.min(i, 5)],
      0,
      true,
    );
    c.globalAlpha = 0.47;
    line(rim, '#e0e8c8', width(2, 0.75));
    c.globalAlpha = 1;
  }
  function tree(x: number, z: number, r: number) {
    dot(x + 3, z + 5, r, '#88aa80');
    dot(x, z, r, ink.tree);
    dot(x - r * 0.18, z - r * 0.24, r * 0.76, '#9ac686');
  }
  for (let i = 0; i < 1500; i++) {
    const x = rand() * 15000 - 2500,
      z = -1160 - rand() * 1780,
      r = 8 + rand() * 30;
    if (visible(x, z) && Math.abs(x - river(z)) > 180) tree(x, z, r);
  }
  for (const district of districts) line(district.area, blocks[district.station], 0, true);
  const banks = samples(top, shore(5525), river).map(([z, x]): Point => [x, z]);
  c.lineCap = 'butt';
  line(banks, ink.park, 353);
  line(banks, ink.white, 263);
  line(banks, ink.river, 250);
  c.lineCap = 'round';
  // Relief on the inland side of the harbour and hill estates.
  for (const x of [4100, 8000]) {
    for (let i = 0; i < 7; i++) {
      const rim = samples(
        x - 1050,
        x + 1050,
        (u) => -250 - i * 125 - (u - x) ** 2 / 1350 + 45 * Math.sin(u / 140),
      );
      c.globalAlpha = 0.13;
      line([...rim, [x + 1050, -2150], [x - 1050, -2150]], ink.park, 0, true);
      if (k > 0.23) line(rim, ink.tree, width(2, 1));
      c.globalAlpha = 1;
    }
  }
  // Woodland frames the park paths. Reserve space around gates and road edges.
  const groves: Point[] = [
    [1320, -750],
    [2240, -700],
    [3750, -820],
    [4470, -685],
    [3430, -510],
    [6290, -728],
    [8050, -666],
    [7620, -924],
    [8750, -570],
    [7760, -340],
    [10450, -730],
    [9830, -340],
    [9650, -700],
    [10290, -198],
    [9830, -830],
    [10810, -415],
  ];
  for (const [u, y] of groves) {
    const park = u > 9000;
    if (!visible(u, y)) continue;
    seed = u * 21 + y;
    for (let i = 0; i < (park ? 85 : 26); i++) {
      const angle = rand() * Math.PI * 2,
        r = rand() * (park ? 228 : 118);
      const x = u + Math.cos(angle) * r,
        z = y + Math.sin(angle) * r * 0.78;
      tree(x, z, 6 + rand() * (park ? 19 : 10));
    }
  }
  for (const x of [2000, 4000, 8000]) {
    if (!visible(x, -500, 950)) continue;
    for (let i = 0; i < 90; i++) {
      const u = x + 870 * Math.sin(i * 20.6),
        y = -1020 + 132 * Math.sin(i * 7.5);
      tree(u, y, 10 + (i % 9));
    }
  }
  // A wide beach beyond the terminus, away from the marina.
  for (let i = 0; i < 105; i++) {
    const x = 10110 + i * 9;
    dot(x, shore(x) - 2, 12 + 44 * Math.sin((i / 105) * Math.PI), ink.sand);
  }
  for (const outer of [true, false])
    for (const road of roads) {
      const { kind, width: m, points } = road;
      if (k < 0.18 && m < 8) continue;
      if (
        !points.some((p) => visible(p[0], p[1], 300)) &&
        points.every((p) => p[0] < left || p[0] > right) &&
        (points[0][0] - v.x) * (points.at(-1)![0] - v.x) > 0
      )
        continue;
      const green = kind === '緑道' || kind === '堤防',
        main = m >= 12;
      line(
        points,
        outer
          ? green
            ? ink.tree
            : kind === '橋'
              ? ink.office
              : ink.wall
          : kind === '旧街道'
            ? ink.sand
            : ink.road,
        width(m, main ? 1.7 : 0.85) + (outer ? width(green ? 24 : 3, 0.8) : 0),
      );
      if (!outer && kind === '階段' && k > 0.45) {
        c.setLineDash([2, 4]);
        line(points, ink.roof, 7);
        c.setLineDash([]);
      }
    }
  for (let x = 0; x <= 10000; x += 2000) box(x, -47, x ? 98 : 190, 47, ink.sand);
  for (const { x, z, w: bw, h: bh, f } of parcels) {
    if (!visible(x, z)) continue;
    line(
      f.site,
      f.kind === '公園'
        ? ink.park
        : f.kind === '教育'
          ? '#efd399'
          : f.kind === '商業'
            ? '#f2c19e'
            : '#d8dfd8',
      0,
      true,
    );
    if (f.id === 'mall' || f.id === 'dept' || f.id === 'resort' || f.id === 'bus') {
      box(x, z + bh * 0.28, bw * 0.74, bh * 0.28, ink.office);
      if (k > 0.4)
        for (let i = -8; i <= 8; i++) {
          box(x + i * bw * 0.042, z + bh * 0.28, 1.4, bh * 0.26, ink.white);
          if (i % 3)
            box(
              x + (i + 0.5) * bw * 0.042,
              z + bh * 0.24,
              bw * 0.026,
              bh * 0.14,
              i % 2 ? ink.white : ink.rail,
            );
        }
    }
    if (f.id === 'shrine') {
      for (const side of [-1, 1]) for (let i = -3; i <= 3; i++) tree(x + side * 39, z + i * 13, 11);
      box(x, z - 18, 45, 28, ink.roof);
      box(x, z - 19, 54, 10, ink.rail);
      box(x, z + 24, 9, 74, ink.sand);
      box(x, z + 40, 29, 6, ink.red);
    }
    if (f.id === 'aqua') {
      c.beginPath();
      c.ellipse(x, z - 13, 109, 64, 0, 0, 7);
      c.fillStyle = ink.river;
      c.fill();
      c.strokeStyle = ink.white;
      c.lineWidth = 7;
      c.stroke();
    }
    if (f.id === 'beach' || f.id === 'park') {
      c.beginPath();
      c.ellipse(x, z, bw * 0.35, bh * 0.37, 0, 0, 7);
      c.strokeStyle = ink.white;
      c.lineWidth = 6;
      c.stroke();
      dot(x, z, 25, ink.river);
      for (let i = -2; i < 3; i++) tree(x + i * 15, z - 35, 10);
    }
    if (f.id === 'estate') for (let i = -5; i <= 5; i++) tree(x, z + i * 13, 7);
    if (f.kind === '教育') {
      c.beginPath();
      c.ellipse(x + bw * 0.075, z + bh * 0.18, bw * 0.235, bh * 0.19, 0, 0, 7);
      c.strokeStyle = ink.white;
      c.lineWidth = 3;
      c.stroke();
    }
    if (k > 0.58 && f.kind === '教育') {
      for (let i = 0; i < 2; i++) {
        const u = x + bw * 0.36,
          y = z + bh * (i * 0.18 - 0.27);
        box(u, y, 35, 21, ink.tree);
        box(u, y, 31, 17, ink.white);
        box(u, y, 29, 15, ink.tree);
        box(u, y, 1, 19, ink.white);
      }
      box(x + bw * 0.075, z + bh * 0.18, 62, 29, ink.white);
      box(x + bw * 0.075, z + bh * 0.18, 60, 27, ink.park);
    }
    if (k > 0.42) {
      box(f.entry[0], f.entry[1], 12, 6, ink.rail);
    }
  }
  for (const house of buildings) {
    const { x, z, w: bw, h: bh, angle, role, height } = house;
    if (!visible(x, z, 85) || (k < 0.14 && bw < 23) || house.owner === 'aqua' || house.owner === 'shrine')
      continue;
    if (k < 0.33) {
      box(
        x,
        z,
        bw,
        bh,
        role === '業務' ? ink.office : role === '店' ? ink.shop : role === '瓦' ? ink.roof : ink.white,
      );
      continue;
    }
    c.save();
    c.translate(x, z);
    c.rotate(angle);
    const shade = height * 0.23;

    box(shade, shade, bw, bh, '#0003');
    const roof =
      role === '業務' || role === '倉庫'
        ? ink.office
        : role === '店' || role === '商業'
          ? ink.shop
          : role === '瓦'
            ? ink.roof
            : role === '校舎'
              ? ink.school
              : role === '住宅'
                ? ink.white
                : '#a3b6b0';
    box(0, 0, bw, bh, roof);
    if (k > 0.9 && role === '店')
      for (let j = -2; j <= 2; j++) box(j * bw * 0.17, bh * 0.43, bw * 0.17, 4, j % 2 ? ink.white : ink.red);
    if (k > 0.9 && role === '住棟')
      for (let j = -3; j <= 3; j++) box(j * bw * 0.13, bh * 0.3, bw * 0.08, 3, ink.white);
    if (k > 0.37) {
      box(0, 0, bw, 1.6, role === '住宅' ? ink.wall : ink.white);
      if (height > 12) box(-bw * 0.21, bh * 0.2, bw * 0.24, bh * 0.24, ink.white);
    }
    c.restore();
  }
  // Ferries, jetties and harbour entrances
  for (const { x } of geography.ports) {
    const z = shore(x);
    line(
      [
        [x, z],
        [x, z + 258],
        [x + 380, z + 258],
      ],
      ink.office,
      width(23, 3),
    );
    line(
      [
        [x + 520, shore(x + 520)],
        [x + 520, z + 160],
        [x + 462, z + 160],
      ],
      ink.office,
      width(21, 3),
    );
    for (let j = 1; j <= 4; j++) {
      const u = x + j * 82;
      line(
        [
          [u, shore(u)],
          [u, z + 123],
        ],
        ink.roof,
        width(12, 1),
      );
      for (let l = 0; l < 3; l++) box(u + 18, z + 48 + l * 27, 31, 13, ink.white);
    }
  }
  for (const [x, z] of [
    [570, 990],
    [3030, 1530],
    [4530, 630],
    [6960, 1120],
    [8780, 680],
    [11300, 1890],
  ]) {
    if (!visible(x, z)) continue;
    const r = width(32, 5);
    line(
      [
        [x - 4 * r, z - r],
        [x, z],
        [x - 4 * r, z + r],
      ],
      ink.white,
      width(2, 0.9),
    );
    line(
      [
        [x - 1.6 * r, z - r * 0.46],
        [x + r, z - r * 0.46],
        [x + 1.7 * r, z],
        [x + r, z + r * 0.46],
        [x - 1.6 * r, z + r * 0.46],
      ],
      ink.white,
      0,
      true,
    );
    box(x, z, r * 1.4, r * 0.58, ink.rail);
    box(x - r * 0.8, z, r * 0.35, r * 0.5, ink.red);
  }
  if (k > 0.14) {
    for (const edge of edges) {
      const {
        road: { kind },
        a: [x, y],
        b: [u, v],
      } = edge;
      if (kind !== '大道' && kind !== '旧街道' && kind !== '生活') continue;
      const n = Math.floor(Math.hypot(x - u, y - v) / (kind === '生活' ? 72 : 32));
      if (kind === '大道')
        line(
          [
            [x, y],
            [u, v],
          ],
          ink.park,
          6,
        );
      for (let i = 1; i < n; i++) {
        const px = x + ((u - x) * i) / n,
          py = y + ((v - y) * i) / n;
        if (!visible(px, py, 10)) continue;
        if (kind === '旧街道' && px < 3100) {
          dot(px, py - 10, 8, '#d99789');
          dot(px - 2, py - 12, 7, '#ffd4c5');
        } else tree(px + (kind === '大道' ? 0 : 7), py, kind === '大道' ? 6 : 4);
      }
    }
    for (const x of [0, 6000]) {
      c.beginPath();
      c.ellipse(x, -45, x ? 37 : 68, 16, 0, 0, 7);
      c.strokeStyle = ink.white;
      c.lineWidth = 8;
      c.stroke();
      for (let j = 0; j < 3; j++) box(x - 27 + j * 27, -45, 17, 7, ink.rail);
    }
    for (const { x } of geography.ports) {
      const z = shore(x);
      dot(x + 376, z + 258, 14, ink.white);
      dot(x + 376, z + 258, 9, ink.red);
      for (let i = 0; i < 5; i++) {
        const u = x + 35 + i * 71;
        box(u, z + 175, 38, 13, ink.rail);
        box(u + 1, z + 172, 36, 11, ink.white);
        box(u - 6, z + 172, 8, 8, i % 2 ? ink.red : ink.office);
      }
    }
    for (const x of [7410, 7550, 7710, 8170, 8440, 8770]) dot(x - 36, -235, 10, ink.road);
  }
  const bridge = geography.riverBridge;
  line(samples(bridge.from, bridge.to, coast, 5), ink.red, width(17, 9));
  const rails = k > 0.5 ? [false, true] : [false];
  for (const up of rails) {
    const route = samples(0, 10000, (x) => (k > 0.5 ? track(x, up) : coast(x)), 10);
    line(route, ink.white, width(5, k > 0.5 ? 4 : 8));
    line(route, ink.rail, width(3, k > 0.5 ? 2 : 5));
  }
  if (k > 0.18)
    for (const [start, end] of [
      [0, 50],
      [3800, 4150],
    ])
      line(
        samples(start, end, (x) => track(x, false, start > 0, start === 0), 5),
        ink.rail,
        width(3, 2),
      );
  if (k > 0.26)
    for (const s of districts) {
      const x = s.point[0];
      box(x - 36, s.station === 0 ? -6 : -7.5, 105, 4, ink.school);
      box(x + 36, 7.5, 105, 4, ink.school);
    }
  function path(points: Point[], walk: boolean) {
    line(points, ink.white, 7 / k);
    if (walk) c.setLineDash([2 / k, 7 / k]);
    line(points, ink.red, 4 / k);
    c.setLineDash([]);
  }
  if (k > 0.68 && visible(4140, -587))
    label('正門 · 標高' + Math.round(elevation([4140, -587])) + 'm', 4213, -602, ink.print, 11);
  if (k > 0.63) {
    for (const [x, z, name] of [
      [2090, -247, '桜街道'],
      [4112, -512, '石段'],
      [3790, -103, '魚河岸通り'],
      [5830, -538, '病院前'],
      [7950, -526, '中央緑道'],
      [9940, -205, '潮風の道'],
      [-140, -315, '市役所通り'],
    ] as const)
      if (visible(x, z)) label(name, x, z, ink.print, 11);
  }
  if (journey) {
    path(journey.rail, false);
    path(journey.access, true);
    path(journey.exit, true);
    for (let x = journey.from; x !== journey.to; x += Math.sign(journey.to - journey.from)) {
      const dir = Math.sign(journey.to - journey.from),
        u = x * 2000 + 1000 * dir,
        z = track(u, dir < 0, dir > 0);
      line(
        [
          [u - (dir * 5) / k, z - 5 / k],
          [u + (dir * 3) / k, z],
          [u - (dir * 5) / k, z + 5 / k],
        ],
        ink.red,
        4 / k,
      );
    }
  } else if (selected) path(selected.walk, true);
  if (k > 0.18) for (const s of districts) label(s.name, s.point[0], -1260, ink.print, 14);
  if (k > 0.08 && visible(5525, -680)) label('青葉川', 5525, -680, ink.print, 12);
  c.restore();
}
