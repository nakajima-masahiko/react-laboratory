/** 夕日の荒野。馬はその場で走り、地面と草木が後ろへ流れる */
import * as THREE from 'three';
import type { Print } from '../motion/gait';
import { TAU, mix, smooth } from '../motion/vec';
import { noise } from './horse-model';

export const HAZE = '#e3a67c';
/** 地面の模様と、草木の並びの繰り返しの長さ（m） */
export const TILE = 12;
const LOOP = 180;

export function random(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function groundTexture(): THREE.CanvasTexture {
  const n = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#c48658';
    g.fillRect(0, 0, n, n);
    const r = random(7);
    // 端で途切れないように、はみ出した分を反対側にも描く
    const wrap = (x: number, y: number, size: number, draw: (x: number, y: number) => void) => {
      for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
        if (x + dx > -size && x + dx < n + size && y + dy > -size && y + dy < n + size) draw(x + dx, y + dy);
      }
    };
    for (let i = 0; i < 260; i++) {
      const [x, y, s] = [r() * n, r() * n, 30 + r() * 110];
      const light = r() > 0.5;
      wrap(x, y, s, (px, py) => {
        const grad = g.createRadialGradient(px, py, 0, px, py, s);
        grad.addColorStop(0, light ? 'rgba(222,160,112,.16)' : 'rgba(112,58,34,.15)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(px - s, py - s, s * 2, s * 2);
      });
    }
    for (let i = 0; i < 9000; i++) {
      const [x, y, s] = [r() * n, r() * n, 0.4 + r() ** 6 * 3.4];
      const dark = r() > 0.42;
      wrap(x, y, 6, (px, py) => {
        g.fillStyle = dark ? 'rgba(92,46,28,.34)' : 'rgba(236,186,142,.34)';
        g.beginPath();
        g.ellipse(px, py, s, s * 0.7, 0, 0, TAU);
        g.fill();
      });
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function sky(): THREE.Mesh {
  const g = new THREE.SphereGeometry(900, 32, 24);
  const p = g.attributes.position;
  const stops: [number, THREE.Color][] = [[-0.1, new THREE.Color(HAZE)], [0.0, new THREE.Color('#eeb184')], [0.07, new THREE.Color('#f0b98e')], [0.2, new THREE.Color('#d9a59b')], [0.42, new THREE.Color('#9d92ac')], [1, new THREE.Color('#5f6f9b')]];
  const color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 900;
    let k = 1;
    while (k < stops.length - 1 && stops[k][0] < h) k++;
    const [a, b] = [stops[k - 1], stops[k]];
    const c = a[1].clone().lerp(b[1], Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0]))));
    color.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10;
  return m;
}

/** 地層の縞が入った台地 */
function mesa(seed: number, wide: number, tall: number): THREE.BufferGeometry {
  const [cols, rows] = [56, 18];
  const profile: [number, number][] = [[0, 1.75], [0.22, 1.4], [0.42, 1.14], [0.46, 1.03], [0.7, 0.99], [0.74, 0.95], [0.97, 0.92], [1, 0.86]];
  const at = (h: number) => {
    let i = 1;
    while (i < profile.length - 1 && profile[i][0] < h) i++;
    const [a, b] = [profile[i - 1], profile[i]];
    return mix(a[1], b[1], (h - a[0]) / (b[0] - a[0]));
  };
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const [red, pale, dark] = ['#a24e30', '#cf8157', '#7c3a2b'].map((c) => new THREE.Color(c));
  for (let r = 0; r <= rows + 1; r++) {
    const h = Math.min(1, r / rows);
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols) * TAU;
      const rough = 1 + 0.16 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 7 + seed * 2.3) + 0.05 * Math.sin(a * 17 + seed * 5) + 0.03 * Math.sin(a * 31 + h * 3);
      const rad = r > rows ? 0 : at(h) * rough;
      pos.push(Math.cos(a) * rad * wide, h * tall * (1 + 0.03 * Math.sin(a * 5 + seed)), Math.sin(a) * rad * wide * 0.7);
      const band = 0.5 + 0.5 * Math.sin(h * 34 + seed + 0.5 * Math.sin(a * 4));
      const k = red.clone().lerp(band > 0.62 ? pale : dark, h > 0.42 ? 0.45 : 0.2);
      col.push(k.r, k.g, k.b);
      if (r <= rows && c < cols) {
        const i = r * (cols + 1) + c;
        index.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** 細い葉の束。やぶと枯れ草に使う */
export function tuft(blades: number, tall: number, spread: number, width: number, seed: number): THREE.BufferGeometry {
  const r = random(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = r() * TAU;
    const lean = r() ** 0.7 * spread;
    const h = tall * (0.55 + 0.45 * r()) * (1 - 0.45 * (lean / spread) ** 2);
    const root = [Math.cos(a) * lean * 0.3, 0, Math.sin(a) * lean * 0.3];
    const tip = [Math.cos(a) * lean, h, Math.sin(a) * lean];
    const b = r() * TAU;
    const [wx, wz] = [Math.cos(b) * width, Math.sin(b) * width];
    const mid = [mix(root[0], tip[0], 0.55), h * 0.62, mix(root[2], tip[2], 0.55)];
    pos.push(root[0], 0, root[2], mid[0] + wx, mid[1], mid[2] + wz, mid[0] - wx, mid[1], mid[2] - wz);
    pos.push(mid[0] + wx, mid[1], mid[2] + wz, tip[0], tip[1], tip[2], mid[0] - wx, mid[1], mid[2] - wz);
    for (let k = 0; k < 6; k++) nor.push(Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export function rock(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 0.8 + 0.2 * Math.sin(x * 2.7 + seed) + 0.13 * Math.sin(y * 4.1 + z * 3.3 + seed * 2);
    p.setXYZ(i, x * k, Math.max(-0.2, y * k * 0.62), z * k * 0.85);
  }
  g.computeVertexNormals();
  return g;
}

const PUFFS = 520;
const MARKS = 220;
/** 砂ぼこりや煙の丸い粒。いつもカメラを向き、縁がやわらかく消える。spot は中心と大きさ、fade は濃さ */
export function puffMesh(most: number, tint: string): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const q = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(q.index);
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('fade', new THREE.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { tint: { value: new THREE.Color(tint) } },
    vertexShader: 'attribute vec4 spot; attribute float fade; varying vec2 at; varying float a; void main(){ at = position.xy * 2.; a = fade; vec4 v = modelViewMatrix * vec4(spot.xyz, 1.); v.xy += position.xy * spot.w; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 tint; varying vec2 at; varying float a; void main(){ float r = dot(at, at); if (r > 1.) discard; float s = (1. - r); gl_FragColor = vec4(tint * (.9 + .16 * at.y), a * s * s);\n#include <colorspace_fragment>\n}',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

export interface Desert {
  group: THREE.Group;
  /** 進んだ距離、右へ寄った距離、時刻、蹄の跡。跡は馬ごとに渡す */
  update: (distance: number, aside: number, t: number, prints: readonly (readonly Print[])[]) => void;
  soil: THREE.Texture;
}

/** open は、見渡す限りの荒野。false なら、道ばたの物は別に置く */
export function createDesert(open = true): Desert {
  const group = new THREE.Group();
  group.add(sky());

  const texture = groundTexture();
  const size = 1600;
  texture.repeat.set(size / TILE, size / TILE);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.97 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  if (!open) {
    // 道や影を地面に重ねても、遠くでちらつかないようにする
    ground.renderOrder = -9;
    ground.material.depthWrite = false;
  }
  group.add(ground);

  // --- 遠くの台地 ---
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const far: [number, number, number, number, number][] = [
    [-330, -190, 62, 74, 1], [-420, 60, 95, 60, 2], [-300, 250, 40, 82, 3], [-470, -430, 120, 88, 4], [-120, -520, 46, 92, 5], [130, -600, 100, 66, 6],
    [330, -330, 58, 84, 7], [390, 60, 90, 58, 8], [310, 330, 52, 76, 9], [-90, 520, 84, 70, 10], [150, 560, 40, 88, 11], [-240, -330, 18, 70, 12],
  ];
  far.forEach(([x, z, w, h, s]) => {
    const m = new THREE.Mesh(mesa(s, w, h * 0.62), stone);
    m.position.set(x, -2, z);
    m.rotation.y = s;
    group.add(m);
  });

  // --- 流れていく草木と石 ---
  const moving = new THREE.Group();
  group.add(moving);
  const r = random(31);
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const scatter = (g: THREE.BufferGeometry, m: THREE.Material, count: number, near: number, wide: number, scale: () => number, colors: string[]) => {
    const inst = new THREE.InstancedMesh(g, m, count * 3);
    for (let i = 0; i < count; i++) {
      const left = r() < 0.58;
      const x = left ? -near - r() ** 1.6 * wide : near + 6.5 + r() ** 1.6 * wide;
      const z = r() * LOOP;
      const s = scale();
      Q.setFromAxisAngle(UP, r() * TAU);
      const c = new THREE.Color(colors[Math.floor(r() * colors.length)]);
      for (let k = 0; k < 3; k++) {
        M.compose(new THREE.Vector3(x, 0, z + (k - 2) * LOOP), Q, new THREE.Vector3(s, s, s));
        inst.setMatrixAt(i * 3 + k, M);
        inst.setColorAt(i * 3 + k, c);
      }
    }
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    moving.add(inst);
  };
  const leaf = () => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  if (open) {
    scatter(tuft(150, 0.62, 0.6, 0.02, 3), leaf(), 150, 4.5, 90, () => 0.7 + r() * 0.9, ['#8b8f6c', '#7d8462', '#a39a74']);
    scatter(tuft(46, 0.42, 0.24, 0.007, 9), leaf(), 260, 2.6, 60, () => 0.6 + r() * 0.8, ['#d8b06c', '#c99a58', '#e0bf82']);
    scatter(rock(2), new THREE.MeshStandardMaterial({ roughness: 0.95 }), 90, 3.6, 80, () => 0.08 + r() ** 3 * 0.8, ['#a5603f', '#8d4e35', '#bd7a54']);
  }

  // --- 足跡と砂ぼこり ---
  const shoe = new THREE.RingGeometry(0.036, 0.06, 18, 1, -0.75, Math.PI + 1.5);
  shoe.rotateX(-Math.PI / 2);
  const marks = new THREE.InstancedMesh(shoe, new THREE.MeshBasicMaterial({ color: '#5a2d1b', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MARKS);
  marks.frustumCulled = false;
  group.add(marks);
  const dust = puffMesh(PUFFS, '#e2ab7c');
  // 道に重ねる薄い面（1〜5）より後に描く。先に描くと、道に塗りつぶされて見えなくなる
  marks.renderOrder = 6;
  dust.renderOrder = 7;
  group.add(dust);
  const spot = dust.geometry.attributes.spot as THREE.InstancedBufferAttribute;
  const fade = dust.geometry.attributes.fade as THREE.InstancedBufferAttribute;

  const update = (distance: number, aside: number, t: number, prints: readonly (readonly Print[])[]) => {
    texture.offset.set((aside / TILE) % 1, (distance / TILE) % 1);
    moving.position.z = distance % LOOP;
    let n = 0;
    let seen = 0;
    prints.forEach((each, owner) => each.forEach((p) => {
      // ほかの馬の跡は、見える所だけに描く
      if (seen >= MARKS || (owner > 0 && (p.ground < distance - 10 || p.ground > distance + 45))) return;
      // 蹄先の位置から、蹄の中心へずらす
      const z = distance - p.ground;
      marks.setMatrixAt(seen++, M.makeTranslation(p.side - aside, 0.004, z + 0.06));
      const age = t - p.t;
      const strong = smooth(2, 15, p.v);
      // 前を行く馬の砂ぼこりは、後ろの馬に見えるよう、大きく長く残す
      const thick = owner > 0 && p.ground > distance + 1 ? 1 : 0;
      const life = mix(0.7, 1.5, strong) * (1 + 0.35 * thick);
      if (strong <= 0 || age < 0 || age > life) return;
      const seed = (Math.round(Math.abs(p.ground) * 1000) % 9973) + owner * 31;
      for (let k = 0; k < 7 && n < PUFFS; k++) {
        const [a, b, c] = [noise(seed + k * 7), noise(seed + k * 13 + 1), noise(seed + k * 19 + 2)];
        const u = age / life;
        const out = 1 - Math.exp(-age * 3.2);
        // 蹴られた砂は後ろへ飛び、すぐに止まって漂う
        spot.setXYZW(n, p.side - aside + (a - 0.5) * 0.7 * out, 0.05 + (0.12 + 0.5 * b * strong) * out - 0.06 * age, z + 0.08 + (0.2 + 0.7 * c * strong) * out, (0.12 + 0.75 * out * (0.5 + b * 0.6)) * mix(0.5, 1, strong) * (1 + 0.5 * thick));
        fade.setX(n, (0.42 + 0.2 * thick) * strong ** 0.6 * smooth(0, 0.05, age) * (1 - u) ** 1.5);
        n++;
      }
    }));
    marks.count = seen;
    marks.instanceMatrix.needsUpdate = true;
    dust.geometry.instanceCount = n;
    spot.needsUpdate = true;
    fade.needsUpdate = true;
  };
  return { group, update, soil: texture };
}
