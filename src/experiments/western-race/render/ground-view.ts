/** 路面の違いを、道に重ねる薄い面で見せる。計算が使う配置をそのまま描くので、見た目と走りがずれない */
import * as THREE from 'three';
import { smooth } from '../motion/vec';
import { centreOf } from '../race/ground';
import type { Ground, Patch, Soil } from '../race/ground';
import { random } from './desert';

/** 砂の風紋と、ぬかるみの濃淡 */
function texture(soil: Soil): THREE.CanvasTexture {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  if (g) {
    const r = random(soil === 'sand' ? 5 : 11);
    g.fillStyle = '#d8d8d8';
    g.fillRect(0, 0, n, n);
    if (soil === 'sand') {
      for (let y = 0; y < n; y += 16) {
        for (const [d, k] of [[0, 'rgba(255,255,255,.8)'], [7, 'rgba(90,60,40,.42)']] as const) {
          g.strokeStyle = k;
          g.lineWidth = 5;
          g.beginPath();
          for (let x = 0; x <= n; x += 8) g.lineTo(x, y + d + 4 * Math.sin((x / n) * Math.PI * 4 + y) + 2.5 * Math.sin((x / n) * Math.PI * 10));
          g.stroke();
        }
      }
    } else {
      for (let i = 0; i < 90; i++) {
        const [x, y, s] = [r() * n, r() * n, 6 + r() * 26];
        g.fillStyle = i % 3 ? 'rgba(40,24,18,.3)' : 'rgba(255,240,225,.28)';
        for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { g.beginPath(); g.ellipse(x + dx, y + dy, s, s * 0.5, 0, 0, 7); g.fill(); }
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** 断面の点: 中央からの割合と、濃さ、明るさ */
type Slice = readonly (readonly [side: number, alpha: number, light: number])[];
const WIDE: Slice = [[-1.12, 0, 1], [-0.88, 0.85, 1], [-0.4, 1, 1], [0, 1, 1], [0.4, 1, 1], [0.88, 0.85, 1], [1.12, 0, 1]];
/** 轍: 踏み固められた明るい帯に、車輪のみぞが 2 本 */
const RUT: Slice = [
  [-1.2, 0, 1], [-1, 0.55, 1], [-0.86, 0.6, 1], [-0.82, 0.95, 0.16], [-0.62, 0.95, 0.16], [-0.58, 0.6, 1],
  [0, 0.5, 1], [0.58, 0.6, 1], [0.62, 0.95, 0.16], [0.82, 0.95, 0.16], [0.86, 0.6, 1], [1, 0.55, 1], [1.2, 0, 1],
];

export class GroundView {
  readonly group = new THREE.Group();
  private readonly paints: Record<Soil, { material: THREE.MeshStandardMaterial; color: THREE.Color }>;
  private shown: Ground | null = null;

  constructor() {
    const over = { vertexColors: true, transparent: true, depthWrite: false } as const;
    this.paints = {
      rut: { material: new THREE.MeshStandardMaterial({ ...over, roughness: 0.8 }), color: new THREE.Color('#c9946a') },
      sand: { material: new THREE.MeshStandardMaterial({ ...over, map: texture('sand'), roughness: 1 }), color: new THREE.Color('#f7dca0') },
      mud: { material: new THREE.MeshStandardMaterial({ ...over, map: texture('mud'), roughness: 0.3 }), color: new THREE.Color('#75605f') },
    };
  }

  /** 新しいレースの配置に差し替える */
  show(ground: Ground): void {
    if (ground === this.shown) return;
    this.shown = ground;
    for (const o of [...this.group.children]) {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
      this.group.remove(o);
    }
    for (const soil of ['sand', 'mud', 'rut'] as const) {
      const list = ground.filter((p) => p.soil === soil);
      if (list.length === 0) continue;
      const m = new THREE.Mesh(this.strips(list, this.paints[soil].color), this.paints[soil].material);
      m.renderOrder = 2;
      m.receiveShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  private strips(list: readonly Patch[], tint: THREE.Color): THREE.BufferGeometry {
    const [pos, col, uv, nor, index]: number[][] = [[], [], [], [], []];
    for (const p of list) {
      const slice = p.soil === 'rut' ? RUT : WIDE;
      const rows = Math.max(4, Math.ceil((p.to - p.from) / 2));
      for (let r = 0; r <= rows; r++) {
        const x = p.from + ((p.to - p.from) * r) / rows;
        const edge = smooth(0, p.soil === 'rut' ? 6 : 3, Math.min(x - p.from, p.to - x));
        // 砂とぬかるみの縁は、まっすぐにしない
        const wavy = p.soil === 'rut' ? 1 : (0.62 + 0.38 * edge) * (1 + 0.09 * Math.sin(x * 0.9 + p.at * 9) + 0.05 * Math.sin(x * 2.3));
        slice.forEach(([s, a, k], i) => {
          const side = centreOf(p, x) + s * p.half * wavy;
          pos.push(side, 0, -x);
          col.push(tint.r * k, tint.g * k, tint.b * k, a * edge);
          uv.push(side / 2.4, x / 2.4);
          nor.push(0, 1, 0);
          if (r > 0 && i > 0) {
            const [n, w] = [pos.length / 3 - 1, slice.length];
            index.push(n - w - 1, n - w, n - 1, n - 1, n - w, n);
          }
        });
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(index);
    return g;
  }
}
