/**
 * 800m のコースの景色。馬は画面の中心にいて、コースの方が後ろへ流れる。
 * 前後の区切りごとにまとめ、見える範囲だけを描く。
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU } from '../motion/vec';
import { GATE, LENGTH, POSTS, RANCH, RUNOUT, TOWN, halfWidth } from '../race/course';
import type { Ground } from '../race/ground';
import { createCrowd } from './crowd';
import type { Crowd } from './crowd';
import { TILE, random, rock, tuft } from './desert';
import { GroundView } from './ground-view';
import { Solids, planks } from './solids';
import { buildTown, finishBanner, signTexture } from './town';

/** 描く範囲（馬から後ろと前。m） */
const BEHIND = 28;
const AHEAD = 430;
const CHUNK = 50;
const FROM = -60;
const TO = LENGTH + RUNOUT + 120;

export interface CourseView {
  group: THREE.Group;
  /** 馬の位置と、描く範囲。range を渡さなければ、馬の少し後ろから行く手まで */
  update: (x: number, y: number, range?: readonly [from: number, to: number]) => void;
  crowd: Crowd;
  /** レースごとの路面に差し替える */
  lay: (ground: Ground) => void;
}

export function createCourse(soil: THREE.Texture): CourseView {
  const group = new THREE.Group();
  const chunks: { from: number; to: number; item: THREE.Object3D }[] = [];
  const put = (from: number, to: number, item: THREE.Object3D) => {
    item.matrixAutoUpdate = false;
    item.updateMatrix();
    chunks.push({ from, to, item });
    group.add(item);
  };

  const wood = new THREE.MeshStandardMaterial({ map: planks(), vertexColors: true, roughness: 0.92 });
  const letters = new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.85 });
  // 店は 1 軒ずつではなく、区切りごとに 1 つの形へまとめる
  const parts = new Map<number, { s: Solids; signs: THREE.BufferGeometry[]; to: number }>();
  const part = (x: number, to: number) => {
    const key = Math.floor(x / CHUNK);
    const known = parts.get(key) ?? { s: new Solids(), signs: [], to: (key + 1) * CHUNK };
    known.to = Math.max(known.to, to);
    parts.set(key, known);
    return known;
  };
  const solid = (x: number, to = x) => part(x, to).s;

  const ruts = road(group, soil);
  const soils = new GroundView();
  group.add(soils.group);
  fences(solid);
  ranch(solid);
  poles(solid);
  buildTown((from, to, fill) => { const p = part(from, to); fill(p.s, p.signs); });
  const banner = finishBanner();
  banner.frame(solid(LENGTH));
  put(LENGTH - 5, LENGTH + 5, banner.cloth);
  parts.forEach(({ s, signs, to }, key) => {
    put(key * CHUNK, to, new THREE.Mesh(s.build(), wood));
    if (signs.length > 0) put(key * CHUNK, to, new THREE.Mesh(mergeGeometries(signs), letters));
  });
  distanceBoards(put);
  plants(put);

  const crowd = createCrowd(put);

  const update: CourseView['update'] = (x, y, [from, to] = [x - BEHIND, x + AHEAD]) => {
    group.position.set(-y, 0, x);
    for (const c of chunks) c.item.visible = c.to > from && c.from < to;
  };
  // 1 頭で走るときの道には、景色としてのわだちだけがある
  const lay = (ground: Ground) => {
    soils.show(ground);
    ruts.forEach((m) => { m.visible = ground.length === 0; });
  };
  return { group, update, lay, crowd };
}

/** 踏み固められた道、わだち、線、建物の影。すべて地面に重ねる薄い面 */
function road(group: THREE.Group, soil: THREE.Texture): THREE.Mesh[] {
  const map = soil.clone();
  map.offset.set(0, 0);
  map.repeat.set(1, 1);
  const flat = (points: [number, number, number][][], color: THREE.Color, material: THREE.Material, order: number): THREE.Mesh => {
    const [pos, col, uv, index]: number[][] = [[], [], [], []];
    const k = color;
    const wide = points[0].length;
    points.forEach((row, r) => row.forEach(([side, x, a], i) => {
      pos.push(side, 0, -x);
      col.push(k.r, k.g, k.b, a);
      uv.push(side / TILE, x / TILE);
      if (r > 0 && i > 0) {
        const n = r * wide + i;
        index.push(n - wide - 1, n - wide, n - 1, n - 1, n - wide, n);
      }
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(index);
    const m = new THREE.Mesh(g, material);
    m.renderOrder = order;
    m.receiveShadow = material instanceof THREE.MeshStandardMaterial;
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const rows = (from: number, to: number, step: number) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
  const dirt = new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.97 });
  flat(rows(FROM, TO, 5).map((x) => {
    const w = halfWidth(x);
    const fade = x < 0 ? Math.max(0, 1 + x / 60) : x > LENGTH + RUNOUT ? Math.max(0, 1 - (x - LENGTH - RUNOUT) / 120) : 1;
    return [[-w - 2.2, 0], [-w + 0.4, 0.85], [0, 0.95], [w - 0.4, 0.85], [w + 2.2, 0]].map(([s, a]): [number, number, number] => [s, x, a * fade]);
  }), new THREE.Color(1.12, 1.16, 1.2), dirt, 1);

  const ink = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  // 馬車のわだち。少し蛇行する
  const ruts: THREE.Mesh[] = [];
  for (const c of [-3.4, 1.2, 4.1]) for (const gauge of [-0.72, 0.72]) {
    ruts.push(flat(rows(-20, TO - 20, 4).map((x) => {
      const s = (c + 0.5 * Math.sin(x / 37 + c)) * (halfWidth(x) / 11 + 0.15) + gauge;
      const a = 0.2 + 0.1 * Math.sin(x / 13 + c * 3);
      return [[s - 0.13, x, 0], [s, x, a], [s + 0.13, x, 0]];
    }), new THREE.Color('#6d3a24'), ink, 2));
  }
  // スタートとゴールの白い線
  for (const x of [0, LENGTH]) {
    const w = halfWidth(x) + 0.2;
    flat([x - 0.17, x + 0.17].map((p) => [[-w, p, 0.8], [w, p, 0.8]]), new THREE.Color('#fff2dc'), ink, 3);
  }
  // 右の店並みが道へ落とす影と、左の歩道ぎわの影
  flat(rows(TOWN - 6, LENGTH + 105, 8).map((x) => {
    const a = Math.min(1, (x - TOWN + 6) / 10, (LENGTH + 105 - x) / 10);
    return [[1.9 + 0.5 * Math.sin(x * 0.7), x, 0], [3.0, x, 0.4 * a], [9, x, 0.46 * a]];
  }), new THREE.Color('#3a1a1c'), ink, 4);
  flat(rows(TOWN - 6, LENGTH + 105, 8).map((x) => [[-6.4, x, 0.4], [-5.5, x, 0]]), new THREE.Color('#3a1a1c'), ink, 4);
  return ruts;
}

/** 荒野では布のついた杭、牧場から先は横木の柵 */
function fences(solid: (x: number) => Solids): void {
  for (let x = 0; x < RANCH - 6; x += 12.5) for (const side of [-1, 1]) {
    const w = (halfWidth(x) + 0.5) * side;
    const s = solid(x);
    s.box(w, 0, -x, 0.09, 1.25, 0.09, '#c7a27a');
    s.box(w - 0.2 * side, 0.86, -x, 0.4, 0.32, 0.03, x % 25 === 0 ? '#c23b2c' : '#efe0c0');
  }
  const gap = 3;
  for (let x = RANCH; x < TOWN - 3; x += gap) for (const side of [-1, 1]) {
    const s = solid(x);
    const at = (d: number) => (halfWidth(d) + 0.5) * side;
    s.box(at(x), 0, -x, 0.15, 1.35, 0.15, '#8a6a4c');
    for (const h of [0.5, 0.85, 1.18]) s.beam([at(x), h, -x], [at(x + gap), h + 0.03 * Math.sin(x * 3 + h * 9), -(x + gap)], 0.09, h > 1 ? '#a98560' : '#957350');
  }
}

/** 牧場: 納屋、母屋、風車、水桶、干し草。町の入口には看板の門柱 */
function ranch(solid: (x: number, to?: number) => Solids): void {
  const barn = (x: number, side: number, wall: string) => {
    const s = solid(x, x + 20);
    const [X, z] = [side * 30, -(x + 9)];
    s.box(X, 0, z, 12, 5.2, 18, wall);
    s.gable(X, 5.2, z, 12, 18, 9.4, '#5b4538', wall);
    s.box(X, 0, z + 9.03, 4, 3.9, 0.1, '#e3d3b2');
    s.box(X, 0, z + 9.08, 3.6, 3.7, 0.1, '#4a2b20');
    s.box(X, 5.6, z + 9.05, 1.5, 1.7, 0.1, '#33241d');
    s.box(X - side * 6.03, 0, z, 0.1, 3.4, 3.6, '#4a2b20');
  };
  barn(330, -1, '#8f3f2c');
  barn(405, 1, '#98775a');
  const home = solid(300, 312);
  home.box(27, 0, -306, 8, 3.2, 10, '#cdb893');
  home.gable(27, 3.2, -306, 8, 10, 5.6, '#6a4a3a', '#cdb893');
  home.box(22, 2.6, -306, 2.6, 0.12, 10, '#6a4a3a');
  for (const k of [-4.8, 0, 4.8]) home.box(20.9, 0, -306 + k, 0.14, 2.6, 0.14, '#7b5a40');
  home.box(22.96, 0, -306, 0.1, 2.2, 1.1, '#4b2d20');
  for (const k of [-3, 3]) home.box(22.96, 1, -306 + k, 0.1, 1.2, 1.2, '#ffce86');
  // 風車
  const mill = solid(372);
  const [mx, mz] = [-20, -372];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mill.beam([mx + a * 1.4, 0, mz + b * 1.4], [mx + a * 0.25, 10, mz + b * 0.25], 0.13, '#8d7256');
  for (const h of [2.6, 5.2, 7.6]) {
    const r = 1.4 - 0.115 * h;
    for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) mill.beam([mx + a * r, h, mz + b * r], [mx + c * r, h, mz + d * r], 0.08, '#8d7256');
  }
  for (let i = 0; i < 14; i++) {
    const [a, b] = [(i / 14) * TAU, (i / 14) * TAU + 0.28];
    const p = (t: number, r: number): [number, number, number] => [mx + Math.cos(t) * r, 10.3 + Math.sin(t) * r, mz + 0.5];
    mill.quad(p(a, 0.4), p(a, 1.9), p(b, 1.9), p(b, 0.4), '#d6c4a3');
    mill.quad(p(b, 0.4), p(b, 1.9), p(a, 1.9), p(a, 0.4), '#d6c4a3');
  }
  mill.box(mx, 10.2, mz - 1.3, 0.05, 0.9, 1.6, '#a34a35');
  solid(378).box(-17.5, 0, -378, 1.4, 0.75, 4, '#7b6350');
  // 積んだ干し草
  for (const [x, side] of [[285, -17], [292, -19], [352, 18], [450, -18], [456, -20.5], [462, 19]]) {
    const s = solid(x);
    s.box(side, 0, -x, 3.4, 1.1, 2.2, '#d8ab5a');
    s.box(side + 0.2, 1.1, -x, 2.2, 1.0, 2.0, '#e2b968');
  }
  // 囲い
  for (let k = 0; k < 9; k++) {
    const x = 425 + k * 3;
    const s = solid(x);
    for (const X of [17, 36]) {
      s.box(X, 0, -x, 0.14, 1.4, 0.14, '#80624a');
      if (k < 8) for (const h of [0.6, 1.2]) s.beam([X, h, -x], [X, h, -x - 3], 0.09, '#957350');
    }
  }
  // 町の入口の門柱。道がいちばん狭くなる所
  const gate = solid(POSTS);
  const wide = halfWidth(POSTS) + 0.55;
  for (const side of [-1, 1]) {
    gate.box(side * wide, 0, -POSTS, 0.4, 6.6, 0.4, '#6f4c33');
    gate.box(side * wide, 6.6, -POSTS, 0.6, 0.2, 0.6, '#a5352a');
  }
  gate.box(0, 6, -POSTS, 2 * wide + 1, 0.34, 0.3, '#7c573b');
}

/** 道の右に続く電信柱。速さの目安になる */
function poles(solid: (x: number, to?: number) => Solids): void {
  const gap = 38;
  for (let x = 8; x < TOWN - 20; x += gap) {
    const s = solid(x, x + gap);
    const X = halfWidth(x) + 4.4;
    const next = halfWidth(x + gap) + 4.4;
    s.box(X, 0, -x, 0.2, 7.4, 0.2, '#6b4d38');
    s.box(X, 6.7, -x, 1.7, 0.13, 0.13, '#6b4d38');
    if (x + gap < TOWN - 20) for (const k of [-0.75, 0.75]) for (let i = 0; i < 6; i++) {
      const p = (t: number): [number, number, number] => [X + k + (next - X) * t, 6.88 - 2.6 * t * (1 - t), -(x + gap * t)];
      s.beam(p(i / 6), p((i + 1) / 6), 0.025, '#33241d');
    }
  }
}

/** 残りの距離を書いた板。左右の両方に立てる */
function distanceBoards(put: (from: number, to: number, item: THREE.Object3D) => void): void {
  const frame = new THREE.MeshStandardMaterial({ color: '#7b5638', roughness: 0.9 });
  for (const left of [600, 400, 200, 100]) {
    const x = LENGTH - left;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 144;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#efe0bf';
      g.fillRect(0, 0, 256, 144);
      g.strokeStyle = '#a5352a';
      g.lineWidth = 10;
      g.strokeRect(9, 9, 238, 126);
      g.fillStyle = '#3a1f15';
      g.font = 'bold 92px "Rockwell", "Roboto Slab", Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(left), 128, 78);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.3, roughness: 0.9 });
    const both = new THREE.Group();
    for (const side of [-1, 1]) {
      const X = side * (halfWidth(x) + (x < TOWN ? 1.9 : 0.42));
      const board = new THREE.Mesh(new THREE.PlaneGeometry(x < TOWN ? 2.1 : 1.3, x < TOWN ? 1.18 : 0.73), face);
      board.position.set(X, x < TOWN ? 2.65 : 2.35, -x + 0.06);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, x < TOWN ? 3.2 : 2.7, 0.1), frame);
      post.position.set(X, x < TOWN ? 1.6 : 1.35, -x);
      both.add(board, post);
    }
    put(x - 2, x + 2, both);
  }
}

/** 道ばたの草と石。区切りごとに分け、道と町の中には置かない */
function plants(put: (from: number, to: number, item: THREE.Object3D) => void): void {
  const r = random(77);
  const leaf = () => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  const kinds: { g: THREE.BufferGeometry; m: THREE.Material; count: number; wide: number; size: () => number; colors: string[] }[] = [
    { g: tuft(90, 0.62, 0.6, 0.026, 3), m: leaf(), count: 44, wide: 80, size: () => 0.7 + r() * 0.9, colors: ['#8b8f6c', '#7d8462', '#a39a74'] },
    { g: tuft(34, 0.42, 0.24, 0.009, 9), m: leaf(), count: 80, wide: 50, size: () => 0.6 + r() * 0.8, colors: ['#d8b06c', '#c99a58', '#e0bf82'] },
    { g: rock(2), m: new THREE.MeshStandardMaterial({ roughness: 0.95 }), count: 20, wide: 80, size: () => 0.08 + r() ** 3 * 0.9, colors: ['#a5603f', '#8d4e35', '#bd7a54'] },
  ];
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const span = CHUNK * 2;
  for (let from = -100; from < TO + 300; from += span) for (const k of kinds) {
    const inst = new THREE.InstancedMesh(k.g, k.m, k.count);
    for (let i = 0; i < k.count; i++) {
      const x = from + r() * span;
      const side = r() < 0.5 ? -1 : 1;
      const town = x > TOWN - 12 && x < LENGTH + 165;
      const near = x > LENGTH + RUNOUT + 60 ? 0 : halfWidth(x) + (town ? 16 : x > RANCH && x < GATE + 100 ? 1.3 : 0.9);
      const s = k.size();
      Q.setFromAxisAngle(UP, r() * TAU);
      M.compose(new THREE.Vector3(side * (near + r() ** 1.7 * k.wide), 0, -x), Q, new THREE.Vector3(s, s, s));
      inst.setMatrixAt(i, M);
      inst.setColorAt(i, new THREE.Color(k.colors[Math.floor(r() * k.colors.length)]));
    }
    inst.computeBoundingSphere();
    put(from, from + span, inst);
  }
}
