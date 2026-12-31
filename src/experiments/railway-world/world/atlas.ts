import { coast, track } from '../routeGeometry.ts';
import {
  avenues,
  columns,
  districts,
  facilities,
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
  // Curving ridge road and feeder streets between neighbourhoods.
  for (let x = -1000; x < 12000; x += 1000) {
    if (!visible(x, -1300, 800) || Math.abs(x - 5525) < 410) continue;
    const path: Point[] = [
      [x, -560],
      [x + 80, -710],
      [x + 110, -915],
      [x, geography.ridgeRoad(x)],
    ];
    if (Math.abs(x - Math.round(x / 2000) * 2000) > 855) line(path, ink.white, width(13, 1));
  }
  const arterial = [
    ...avenues.slice(0, 3).map(
      (z) =>
        [
          [left, z],
          [right, z],
        ] as Point[],
    ),
    xs(geography.ridgeRoad),
    xs(geography.quayRoad),
  ];
  for (const road of arterial) {
    line(road, '#d1bea3', width(23, 2.5));
    line(road, ink.road, width(17, 1.6));
  }
  for (const { z, from, to } of geography.roadBridges)
    line(
      [
        [from, z],
        [to, z],
      ],
      ink.wall,
      width(11, 1),
    );
  // Street blocks are deterministic even when individual parcels are culled.
  for (const {
    station: s,
    point: [x],
    density,
  } of districts) {
    const roads = columns(s);
    const depth = 4;
    for (const col of roads)
      line(
        [
          [col, geography.quayRoad(col)],
          [col, geography.ridgeRoad(col)],
        ],
        ink.road,
        width(col === x ? 21 : 9, 1),
      );
    for (const z of avenues.slice(3))
      line(
        [
          [roads[0], z],
          [roads.at(-1)!, z],
        ],
        ink.road,
        width(10, 1),
      );
    box(x, -51, 110, 44, ink.sand);
    for (let i = 0; i < roads.length - 1; i++)
      for (let row = 0; row < depth; row++) {
        const u = roads[i] + 140,
          z = -200 - row * 240;
        if (!visible(u, z) || facilities.some((f) => f.point[0] === u && f.point[1] === z)) continue;
        seed = 100003 + (s + 1) * 13421 + i * 231 + row * 53;
        // Mix the parcel seed before sampling to avoid correlated adjacent lots.
        rand();
        rand();
        const garden = s === 5 ? rand() > 0.25 : rand() > 0.65 + density * 0.28;
        box(u, z, 251, 214, garden ? ink.park : blocks[s]);
        if (garden) {
          line(
            [
              [u - 120, z - 80],
              [u - 45, z - 70],
              [u + 10, z],
              [u + 120, z + 42],
            ],
            ink.sand,
            width(12, 1.5),
          );
          for (let j = 0; j < 19; j++) tree(u + rand() * 192 - 96, z + rand() * 164 - 82, 8 + rand() * 14);
          continue;
        }
        const n = s === 0 ? 2 : s === 3 ? 4 : s === 4 && row > 1 ? 2 : 6;
        for (let j = 0; j < n; j++)
          for (let l = 0; l < 4; l++) {
            const xx = u + ((j + 0.5 - n / 2) * 240) / n,
              zz = z + (l - 1.5) * 52;
            if (rand() > 0.58 + density * 0.5) {
              tree(xx, zz, 12);
              continue;
            }
            const bw = ((0.53 + rand() * 0.32) * 240) / n,
              bh = 17 + rand() * 21;
            box(xx + (s === 0 ? 9 : 3), zz + (s === 0 ? 8 : 4), bw, bh, '#bfae95');
            box(xx, zz, bw, bh, s === 0 || s === 3 ? ink.office : rand() > 0.6 ? ink.wall : '#f5e9d4');
            if (k > 0.24) box(xx, zz, bw, 2, ink.white);
          }
        if (k > 0.14)
          line(
            [
              [u - 126, z],
              [u + 126, z],
            ],
            ink.white,
            5,
          );
        if (s === 1 || s === 2)
          line(
            [
              [u, z - 111],
              [u, z + 111],
            ],
            ink.white,
            width(5, 0.8),
          );
      }
    for (let j = 0; j < 13; j++) tree(x - 23, -110 - j * 68, 9);
  }
  // Old lanes on the inter-station flats follow the toe of the slope.
  for (const u of [-1050, 1000, 3000, 5000, 7000, 9000, 11000]) {
    if (!visible(u, -460, 750)) continue;
    seed = 63000 + u;
    for (const z of [-80, -320, -560]) {
      const bend: Point[] = [];
      for (let i = 0; i <= 12; i++) {
        const x = u + 50 * Math.sin(i * 0.49),
          y = z - 20 * i;
        bend.push([x, y]);
        if (i < 2 || i > 10) continue;
        if (u === 9000 || i % 4 === 0) {
          tree(x - 34, y, 13);
          tree(x + 38, y, 12);
        } else {
          const roof = rand() > 0.52 ? ink.roof : ink.wall;
          for (const sign of [-1, 1]) {
            c.save();
            c.translate(x + sign * 34, y);
            c.rotate(Math.atan(1.1 * Math.cos(i * 0.49)));
            box(0, 0, 26, 14, roof);
            box(0, 0, 23, 2, ink.white);
            c.restore();
          }
        }
      }
      line(bend, ink.road, width(10, 1));
    }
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
  for (const f of facilities) {
    const [x, z] = f.point;
    if (!visible(x, z)) continue;
    const school = f.kind === '教育',
      shop = f.kind === '商業';
    line(f.site, f.kind === '公園' ? ink.park : school ? '#efd399' : shop ? '#f2c19e' : '#d8dfd8', 0, true);
    if (f.kind === '公園') {
      c.beginPath();
      c.ellipse(x, z, 82, 63, 0, 0, 7);
      c.strokeStyle = ink.sand;
      c.lineWidth = 12;
      c.stroke();
      if (f.id === 'beach') dot(x, z, 41, ink.river);
      for (let j = 0; j < 6; j++)
        for (let l = 0; l < 3; l++) if (j !== 3) tree(x - 91 + j * 36, z - 60 + l * 57, 16);
    } else if (f.id === 'aqua') {
      c.beginPath();
      c.ellipse(x, z - 13, 99, 63, 0, 0, 7);
      c.fillStyle = ink.river;
      c.fill();
      c.lineWidth = 10;
      c.strokeStyle = ink.white;
      c.stroke();
      box(x, z + 57, 134, 28, ink.office);
    } else if (f.kind === '住宅') {
      for (const dz of [-53, 0, 53]) for (const dx of [-53, 53]) box(x + dx, z + dz, 85, 33, ink.roof);
    } else {
      box(x - 5, z - 25, 191, 92, ink.white);
      box(x - 5, z - 26, 177, 78, school ? ink.school : shop ? ink.shop : ink.office);
      box(x - 80, z + 18, 35, 74, ink.white);
      if (school) {
        c.beginPath();
        c.ellipse(x + 30, z + 57, 68, 24, 0, 0, 7);
        c.strokeStyle = ink.white;
        c.lineWidth = 4;
        c.stroke();
      }
      if (shop) {
        box(x + 28, z + 54, 141, 55, ink.office);
        for (let i = 0; i < 12; i++) box(x - 36 + i * 12, z + 54, 2, 45, ink.white);
      }
      if (f.kind === '医療') {
        box(x, z - 27, 50, 14, ink.red);
        box(x, z - 27, 14, 50, ink.red);
      }
    }
  }
  line(
    [
      [geography.crossing.x, -80],
      [geography.crossing.x, 15],
    ],
    ink.road,
    10,
  );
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
