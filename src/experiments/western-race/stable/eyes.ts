/** 近くで見る馬の目。茶色のひとみと、動くまぶた */
import * as THREE from 'three';
import { HEAD_BONE } from '../motion/horse';
import type { HorseModel } from '../render/horse-model';

const R = 0.0205;
/** 近くで見て表情が分かるように、レースの目より少し大きくする */
const BIG = 1.22;

/** 球の横（u = 0.5）を向いた、横長の瞳孔 */
function iris(): THREE.CanvasTexture {
  const [w, h] = [512, 256];
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#0d0705';
    g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    const brown = g.createRadialGradient(0, 0, 10, 0, 0, 62);
    [[0, '#170d07'], [0.55, '#3f2814'], [0.85, '#5e4022'], [1, '#0d0705']].forEach(([p, k]) => brown.addColorStop(Number(p), String(k)));
    g.fillStyle = brown;
    g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill();
    g.strokeStyle = 'rgba(150,112,66,.3)';
    for (let i = 0; i < 70; i++) {
      const a = i * 0.0898;
      g.beginPath(); g.moveTo(Math.cos(a) * 32, Math.sin(a) * 32); g.lineTo(Math.cos(a) * (48 + (i % 5) * 2), Math.sin(a) * (48 + (i % 5) * 2)); g.stroke();
    }
    g.fillStyle = '#050304';
    g.beginPath(); g.ellipse(0, 0, 40, 23, 0, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Eyes {
  private readonly lids: { side: number; upper: THREE.Mesh; lower: THREE.Mesh }[];
  private readonly skin = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });

  constructor(horse: HorseModel) {
    const clear = new THREE.MeshPhysicalMaterial({ map: iris(), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 });
    horse.eyes.forEach((e, i) => {
      e.material = clear;
      e.scale.setScalar(BIG);
      e.position.x *= 1.03;
      // ひとみの光。目の上の前寄りに、いつも小さく宿る
      const side = i === 0 ? -1 : 1;
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff4e0' }));
      const way = new THREE.Vector3(side * 0.86, 0.3, -0.38).normalize().multiplyScalar(R * BIG * 0.985);
      glint.position.copy(e.position).add(way);
      glint.scale.set(1, 1.3, 1);
      horse.armature.fix(HEAD_BONE, glint);
      glint.castShadow = false;
      // 頭の傾きを戻して、瞳孔を水平に近づける
      e.rotation.set(0, i === 0 ? Math.PI : 0, 0);
    });
    this.lids = horse.eyes.map((e, i) => {
      const side = i === 0 ? -1 : 1;
      const lid = () => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(R * BIG * 1.07, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.skin);
        m.position.copy(e.position);
        horse.armature.fix(HEAD_BONE, m);
        return m;
      };
      return { side, upper: lid(), lower: lid() };
    });
  }
  tint(color: string, dark: string): void {
    this.skin.color.set(color).lerp(new THREE.Color(dark), 0.62);
  }
  /** 閉じ具合 0..1 */
  close(k: number): void {
    // 半球の頂を、額の側（-z）と顎の側（+z）から、目の正面（横）へ回す
    for (const { side, upper, lower } of this.lids) {
      this.aim(upper, side, -1, -0.95 + 1.43 * k);
      this.aim(lower, side, 1, -1.02 + 0.6 * k);
    }
  }
  private aim(m: THREE.Mesh, side: number, from: number, a: number): void {
    const top = new THREE.Vector3(side * Math.sin(a), 0, from * Math.cos(a));
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top);
  }
}
