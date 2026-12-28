/** 建物や柵を、色つきの箱と板からまとめて 1 つの形にする。描く回数を増やさないための道具 */
import * as THREE from 'three';

type P = [number, number, number];

/** 横張りの板の模様。色は頂点が持つので、明るさだけを描く */
export function planks(): THREE.CanvasTexture {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#e9e9e9';
    g.fillRect(0, 0, n, n);
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const y = (r * n) / rows;
      g.fillStyle = `rgba(0,0,0,${0.03 + 0.09 * ((r * 7) % 5) / 5})`;
      g.fillRect(0, y, n, n / rows);
      for (let k = 0; k < 9; k++) {
        g.fillStyle = `rgba(0,0,0,${0.05 + 0.05 * ((k * 3) % 4)})`;
        g.fillRect(((k * 97 + r * 41) % n) - 20, y + 5 + ((k * 13) % 42), 60 + ((k * 31) % 70), 1);
      }
      g.fillStyle = 'rgba(0,0,0,.42)';
      g.fillRect(0, y, n, 3);
      g.fillRect((r * 101 + 30) % n, y, 2, n / rows);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class Solids {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly uv: number[] = [];

  /** 四隅は、表から見て反時計回り */
  quad(a: P, b: P, c: P, d: P, color: string, shade = 1): void {
    const [u, v] = [new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), new THREE.Vector3(...d).sub(new THREE.Vector3(...a))];
    const n = u.clone().cross(v).normalize();
    const k = new THREE.Color(color).multiplyScalar(shade);
    // 模様は 1.25m で 1 回り。横の向きは、板の長い方に合わせる
    const [w, h] = [u.length() / 1.25, v.length() / 1.25];
    // 細長い柱や横木は、木目を長い方へ通す
    const post = w < 0.5 && h > w * 3;
    const base = Math.abs(a[0] * 0.37 + a[2] * 0.53) % 1;
    const corners: [P, number, number][] = [[a, 0, 0], [b, w, 0], [c, w, h], [a, 0, 0], [c, w, h], [d, 0, h]];
    for (const [p, s, t] of corners) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(k.r, k.g, k.b);
      if (post) this.uv.push(t + base, s); else this.uv.push(s + base, t);
    }
  }
  tri(a: P, b: P, c: P, color: string): void {
    const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize();
    const k = new THREE.Color(color);
    for (const p of [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(k.r, k.g, k.b);
      this.uv.push(p[2] / 1.25, p[1] / 1.25);
    }
  }
  /** 中心の底 (x, y, z) と大きさ。底の面は省く */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string): void {
    const [l, r, b, t, n, f] = [x - w / 2, x + w / 2, y, y + h, z + d / 2, z - d / 2];
    this.quad([l, b, n], [r, b, n], [r, t, n], [l, t, n], color);
    this.quad([r, b, f], [l, b, f], [l, t, f], [r, t, f], color);
    this.quad([r, b, n], [r, b, f], [r, t, f], [r, t, n], color);
    this.quad([l, b, f], [l, b, n], [l, t, n], [l, t, f], color);
    this.quad([l, t, n], [r, t, n], [r, t, f], [l, t, f], color);
    if (y > 0.4) this.quad([l, b, f], [r, b, f], [r, b, n], [l, b, n], color, 0.7);
  }
  /** 2 点を結ぶ角材 */
  beam(a: P, b: P, size: number, color: string): void {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const d = q.clone().sub(p).normalize();
    const s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(size / 2);
    const u = new THREE.Vector3().crossVectors(s, d).normalize().multiplyScalar(size / 2);
    const ring = (o: THREE.Vector3): P[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => o.clone().addScaledVector(s, i).addScaledVector(u, j).toArray() as P);
    const [m, n] = [ring(p), ring(q)];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(m[j], m[i], n[i], n[j], color);
    }
  }
  /** 前後に長い切妻屋根。軒の高さ y、棟の高さ top */
  gable(x: number, y: number, z: number, w: number, d: number, top: number, roof: string, wall: string, along: 'x' | 'z' = 'z'): void {
    const [a, b] = [w / 2, d / 2];
    const p = (u: number, h: number, v: number): P => (along === 'z' ? [x + u, h, z + v] : [x + v, h, z - u]);
    const [u, v] = along === 'z' ? [a, b] : [b, a];
    const o = 0.35;
    const eave = y - (o * (top - y)) / u;
    this.quad(p(u + o, eave, v + o), p(u + o, eave, -v - o), p(0, top, -v - o), p(0, top, v + o), roof);
    this.quad(p(-u - o, eave, -v - o), p(-u - o, eave, v + o), p(0, top, v + o), p(0, top, -v - o), roof);
    this.tri(p(-u, y, v), p(u, y, v), p(0, top, v), wall);
    this.tri(p(u, y, -v), p(-u, y, -v), p(0, top, -v), wall);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}
