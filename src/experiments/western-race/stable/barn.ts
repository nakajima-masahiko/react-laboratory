/** 夕方の厩舎。馬房の板壁、わら、扉から入る光。カメラと馬のあいだに来た壁は隠す */
import * as THREE from 'three';
import { TAU } from '../motion/vec';
import { random, tuft } from '../render/desert';
import { Solids, planks } from '../render/solids';

/** 壁の位置。左右、奥（尾の側）、扉（顔の側）、壁の高さ */
const [SIDE, REAR, DOOR, HIGH] = [2.7, 3.1, -4.4, 5.6];
const WOOD = '#84705c';
const DARK = '#4d3d31';
/** 左右の壁の、外が見える窓。前後と高さの範囲 */
const OPEN = { z0: -2.35, z1: 0.75, y0: 1.32, y1: 2.45 } as const;

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d');
  if (g) draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const strawFloor = () => {
  const n = 1024;
  const t = canvas(n, n, (g) => {
    g.fillStyle = '#83704f';
    g.fillRect(0, 0, n, n);
    const r = random(23);
    for (let i = 0; i < 9000; i++) {
      const [x, y, a, l] = [r() * n, r() * n, r() * TAU, 14 + r() * 46];
      const k = r();
      g.strokeStyle = k > 0.66 ? 'rgba(226,206,150,.6)' : k > 0.3 ? 'rgba(176,148,96,.6)' : 'rgba(66,50,34,.5)';
      g.lineWidth = 1 + r() * 2.2;
      for (const [dx, dy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l);
        g.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
/** 扉の外の夕焼けと台地 */
const dusk = () => canvas(512, 512, (g) => {
  const sky = g.createLinearGradient(0, 0, 0, 400);
  [[0, '#c98f8a'], [0.45, '#f3b27c'], [0.8, '#ffdca0'], [1, '#fff0c8']].forEach(([at, c]) => sky.addColorStop(Number(at), String(c)));
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#c27a55';
  for (const [x, w, h] of [[-20, 150, 96], [210, 90, 62], [370, 190, 118]]) {
    g.beginPath();
    g.moveTo(x - 26, 400); g.lineTo(x, 400 - h); g.lineTo(x + w, 400 - h * 0.96); g.lineTo(x + w + 34, 400);
    g.fill();
  }
  g.fillStyle = '#c8875a';
  g.fillRect(0, 396, 512, 116);
});

/** 夕日の来る向き */
export const SUN = new THREE.Vector3(4.6, 4.2, -6.4).normalize();

interface Wall { group: THREE.Group; inside: (c: THREE.Vector3) => boolean }

export class Barn {
  readonly group = new THREE.Group();
  private readonly walls: Wall[] = [];
  private readonly motes: THREE.Points;
  private readonly drift: Float32Array;
  private readonly beams: THREE.Mesh[] = [];

  constructor() {
    const wood = new THREE.MeshStandardMaterial({ vertexColors: true, map: planks(), roughness: 0.88 });
    const hay = new THREE.MeshStandardMaterial({ map: strawFloor(), color: '#efe3bd', roughness: 1 });
    const sky = new THREE.MeshBasicMaterial({ map: dusk(), fog: false });
    const view = (wide: number, x: number, z: number, turn: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide * 0.62), sky);
      m.position.set(x, 1.5 + wide * 0.13, z);
      m.rotation.y = turn;
      return m;
    };
    const wall = (inside: Wall['inside'], draw: (s: Solids) => void, ...more: THREE.Object3D[]) => {
      const s = new Solids();
      draw(s);
      const m = new THREE.Mesh(s.build(), wood);
      m.receiveShadow = true;
      const group = new THREE.Group();
      group.add(m, ...more);
      this.group.add(group);
      this.walls.push({ group, inside });
    };
    // --- 左右の板壁: 柱、横木、馬房の低い仕切り ---
    for (const k of [-1, 1]) {
      const x = SIDE * k;
      wall((c) => c.x * k < SIDE - 0.1, (s) => {
        const [a, b] = k < 0 ? [REAR, DOOR] : [DOOR, REAR];
        const board = (z0: number, z1: number, y0: number, y1: number) => {
          const [p, q] = a > b ? [z1, z0] : [z0, z1];
          s.quad([x, y0, p], [x, y0, q], [x, y1, q], [x, y1, p], WOOD, 0.72);
        };
        board(DOOR, OPEN.z0, 0, HIGH);
        board(OPEN.z1, REAR, 0, HIGH);
        board(OPEN.z0, OPEN.z1, 0, OPEN.y0);
        board(OPEN.z0, OPEN.z1, OPEN.y1, HIGH);
        for (const z of [DOOR + 0.1, OPEN.z0, OPEN.z1, REAR - 0.1]) s.box(x - 0.09 * k, 0, z, 0.18, HIGH, 0.18, DARK);
        for (const y of [OPEN.y0 - 0.08, OPEN.y1]) s.box(x - 0.06 * k, y, (REAR + DOOR) / 2, 0.1, 0.13, REAR - DOOR, DARK);
        // 立てかけた熊手
        s.beam([x - 0.12 * k, 0.05, -3.1], [x - 0.12 * k, 1.85, -3.0], 0.035, '#a77b4a');
        for (const d of [-0.12, -0.04, 0.04, 0.12]) s.beam([x - 0.12 * k, 1.85, -3 + d], [x - 0.14 * k, 2.12, -2.98 + d * 1.2], 0.014, '#3a3330');
      }, view(9, x + 4 * k, 0, -k * Math.PI / 2));
    }
    // --- 奥の壁と、干し草 ---
    const bales = new THREE.Group();
    for (const [x, y, z, turn] of [[-1.75, 0, 2.45, 0.05], [-0.65, 0, 2.55, -0.04], [-1.25, 0.46, 2.5, 0.09], [1.95, 0, 2.5, -0.1]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.46, 0.52), hay);
      b.position.set(x, y + 0.23, z);
      b.rotation.y = turn;
      b.receiveShadow = true;
      bales.add(b);
    }
    wall((c) => c.z < REAR - 0.1, (s) => {
      s.quad([SIDE, 0, REAR], [-SIDE, 0, REAR], [-SIDE, HIGH, REAR], [SIDE, HIGH, REAR], WOOD, 0.66);
      for (const x of [-SIDE + 0.1, 0, SIDE - 0.1]) s.box(x, 0, REAR - 0.09, 0.18, HIGH, 0.18, DARK);
      s.box(0, 2.45, REAR - 0.06, 2 * SIDE, 0.13, 0.1, DARK);
    }, bales);
    // --- 扉の側: 開いた両開きの扉と、外の夕焼け ---
    wall((c) => c.z > DOOR + 0.1, (s) => {
      const w = 1.55;
      for (const k of [-1, 1]) {
        const [l, r] = k < 0 ? [-SIDE, -w] : [w, SIDE];
        s.quad([l, 0, DOOR], [r, 0, DOOR], [r, HIGH, DOOR], [l, HIGH, DOOR], WOOD, 0.5);
        s.box(w * k, 0, DOOR + 0.05, 0.2, 2.72, 0.2, DARK);
      }
      s.quad([-w, 2.62, DOOR], [w, 2.62, DOOR], [w, HIGH, DOOR], [-w, HIGH, DOOR], WOOD, 0.5);
      s.box(0, 2.58, DOOR + 0.05, 2 * w + 0.2, 0.2, 0.2, DARK);
    }, view(10, 0, DOOR - 4, 0));
    // --- 梁 ---
    const rafters = new Solids();
    for (const z of [DOOR + 0.1, OPEN.z0, OPEN.z1, REAR - 0.1]) rafters.box(0, 3.3, z, 2 * SIDE, 0.2, 0.16, DARK);
    this.group.add(new THREE.Mesh(rafters.build(), wood));
    // --- 床とわら ---
    const floor = new THREE.Mesh(new THREE.CircleGeometry(26, 48), new THREE.MeshStandardMaterial({ map: strawFloor(), roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    const uv = floor.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 22, uv.getY(i) * 22);
    floor.receiveShadow = true;
    const straw = new THREE.InstancedMesh(tuft(9, 0.09, 0.2, 0.004, 5), new THREE.MeshStandardMaterial({ color: '#cdb784', roughness: 1, side: THREE.DoubleSide }), 260);
    const r = random(41);
    const at = new THREE.Object3D();
    for (let i = 0; i < straw.count; i++) {
      at.position.set((r() * 2 - 1) * 2.5, 0, -3.6 + r() * 6.4);
      at.rotation.y = r() * TAU;
      at.scale.set(1, 0.35 + r() * 0.75, 1);
      at.updateMatrix();
      straw.setMatrixAt(i, at.matrix);
    }
    straw.receiveShadow = true;
    this.group.add(floor, straw);

    // --- 光の帯と、漂うほこり ---
    const beam = canvas(64, 256, (g) => {
      const fall = g.createLinearGradient(0, 0, 0, 256);
      fall.addColorStop(0, 'rgba(255,206,140,.55)');
      fall.addColorStop(1, 'rgba(255,190,120,0)');
      g.fillStyle = fall;
      g.fillRect(0, 0, 64, 256);
      const soft = g.createLinearGradient(0, 0, 64, 0);
      [[0, 1], [0.35, 0], [0.65, 0], [1, 1]].forEach(([p, a]) => soft.addColorStop(p, `rgba(0,0,0,${a})`));
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = soft;
      g.fillRect(0, 0, 64, 256);
    });
    const glow = new THREE.MeshBasicMaterial({ map: beam, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    // 夕日は右ななめ前から差す。馬に重ならないよう、壁ぎわに置く。帯は光の向きに寝かせ、いつもカメラへ面を向ける
    for (const [x, z] of [[-1.2, -2.5], [-1.75, -1.4], [-1.45, -3.3]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 5.2), glow);
      m.position.set(x, 1.5, z);
      this.beams.push(m);
      this.group.add(m);
    }
    const n = 150;
    this.drift = Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 0 ? (r() * 2 - 1) * 2.3 : i % 3 === 1 ? r() * 2.7 : -3.8 + r() * 6));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.drift.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ map: dot(), size: 0.018, color: '#ffd9a0', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.motes.frustumCulled = false;
    this.group.add(this.motes);
  }

  update(t: number, camera: THREE.Vector3): void {
    for (const w of this.walls) w.group.visible = w.inside(camera);
    for (const m of this.beams) {
      const out = camera.clone().sub(m.position);
      const side = new THREE.Vector3().crossVectors(SUN, out).normalize();
      m.setRotationFromMatrix(new THREE.Matrix4().makeBasis(side, SUN, side.clone().cross(SUN)));
    }
    const p = this.motes.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [this.drift[i * 3], this.drift[i * 3 + 1], this.drift[i * 3 + 2]];
      p.setXYZ(i, x + 0.16 * Math.sin(t * 0.21 + i), (y + t * 0.012 * (1 + (i % 3))) % 2.7, z + 0.16 * Math.cos(t * 0.17 + i * 2));
    }
    p.needsUpdate = true;
  }
}

/** ふちのぼけた丸 */
export const dot = (): THREE.CanvasTexture => canvas(32, 32, (g) => {
  const c = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  c.addColorStop(0, 'rgba(255,255,255,1)');
  c.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = c;
  g.fillRect(0, 0, 32, 32);
});

/** 毛並みと目に映り込む、厩舎の明るさ。扉と窓が明るく、ほかは暗い */
export function surroundings(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#2c1b12');
  const pane = (w: number, h: number, color: string, k: number, at: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  pane(5, 4, '#ffc587', 5, [1.5, 1.2, -6]);
  pane(2.4, 1.6, '#ffe0b0', 6, [6, 3.4, -2]);
  pane(2.4, 1.6, '#ffe0b0', 5, [-6, 3.4, -2]);
  pane(9, 9, '#7c5230', 0.7, [0, -5, 0]);
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(s, 0.03);
  maker.dispose();
  s.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  return texture;
}
