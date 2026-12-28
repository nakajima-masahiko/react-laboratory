/** 骨格の表示。関節と骨を線と点で重ねる。つなぐ 3 か所には大きな印を付ける */
import * as THREE from 'three';
import type { HorsePose } from '../motion/horse';
import type { RiderPose } from '../motion/rider';
import type { Vec3 } from '../motion/vec';

const LINES = 64;
const POINTS = 64;

export class BonesView {
  readonly group = new THREE.Group();
  private readonly lines: THREE.LineSegments;
  private readonly dots: THREE.InstancedMesh;
  private readonly links: THREE.InstancedMesh;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINES * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(LINES * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, toneMapped: false, fog: false }));
    const dot = (r: number, color: string, n: number) => new THREE.InstancedMesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false, fog: false }), n);
    this.dots = dot(0.017, '#fff6d8', POINTS);
    this.links = dot(0.027, '#ff4fa3', 5);
    [this.lines, this.dots, this.links].forEach((o, i) => { o.frustumCulled = false; o.renderOrder = 20 + i; });
    this.group.add(this.lines, this.dots, this.links);
    this.group.visible = false;
  }

  update(h: HorsePose, r: RiderPose): void {
    if (!this.group.visible) return;
    const pos = this.lines.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.lines.geometry.attributes.color as THREE.BufferAttribute;
    const M = new THREE.Matrix4();
    let [n, d] = [0, 0];
    const chain = (points: Vec3[], color: string) => {
      const c = new THREE.Color(color);
      points.forEach((p, i) => {
        this.dots.setMatrixAt(d++, M.makeTranslation(...p));
        if (i === 0) return;
        pos.setXYZ(n, ...points[i - 1]); pos.setXYZ(n + 1, ...p);
        col.setXYZ(n, c.r, c.g, c.b); col.setXYZ(n + 1, c.r, c.g, c.b);
        n += 2;
      });
    };
    const nose: Vec3 = [h.head.o[0] - h.head.y[0] * 0.56, h.head.o[1] - h.head.y[1] * 0.56, h.head.o[2] - h.head.y[2] * 0.56];
    chain([h.pelvis.o, h.lumbar.o, h.neck[0].o, h.neck[1].o, h.neck[2].o, h.head.o, nose], '#ffd166');
    // 左の脚と右の脚を色で分ける
    h.legs.forEach((l, i) => chain([...l.joints, l.toe], i % 2 === 0 ? '#5ad1ff' : '#8dff7a'));
    const j = r.joints;
    chain([j.hip, j.waist, j.collar, j.crown], '#ffffff');
    [0, 1].forEach((i) => {
      chain([j.shoulder[i], j.elbow[i], j.wrist[i]], '#ffffff');
      chain([j.hipJoint[i], j.knee[i], j.ankle[i]], '#ffffff');
    });
    [r.seat, r.stirrup[0].o, r.stirrup[1].o, r.hand[0].o, r.hand[1].o].forEach((p, i) => this.links.setMatrixAt(i, M.makeTranslation(...p)));
    this.lines.geometry.setDrawRange(0, n);
    this.dots.count = d;
    pos.needsUpdate = col.needsUpdate = true;
    this.dots.instanceMatrix.needsUpdate = this.links.instanceMatrix.needsUpdate = true;
  }
}
