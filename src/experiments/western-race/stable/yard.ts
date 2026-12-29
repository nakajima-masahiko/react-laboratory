/** 厩舎の外の牧場。馬はその場で歩き、地面と柵が後ろへ流れる。歩き方を見るときと、運動させるときに使う */
import * as THREE from 'three';
import type { RunState } from '../motion/gait';
import { createDesert } from '../render/desert';
import { Solids, planks } from '../render/solids';

/** 柵の柱の間と、馬から柵までの距離（m） */
const [POST, FAR] = [3, 3.6];

export class Yard {
  readonly group = new THREE.Group();
  private readonly desert = createDesert();
  private readonly rails: { side: number; mesh: THREE.Mesh }[];

  constructor() {
    const s = new Solids();
    for (let z = -60; z <= 60; z += POST) s.box(0, 0, z, 0.14, 1.36, 0.14, '#5d4838');
    for (const y of [0.52, 0.98]) s.box(0.09, y, 0, 0.05, 0.13, 120 + POST, '#84684e');
    const wood = new THREE.MeshStandardMaterial({ vertexColors: true, map: planks(), roughness: 0.9 });
    const fence = s.build();
    this.rails = [-1, 1].map((side) => {
      const mesh = new THREE.Mesh(fence, wood);
      mesh.position.x = FAR * side;
      mesh.receiveShadow = true;
      return { side, mesh };
    });
    this.group.add(this.desert.group, ...this.rails.map((r) => r.mesh));
    this.group.visible = false;
  }
  update(run: RunState, camera: THREE.Vector3): void {
    this.desert.update(run.x, run.y, run.t, [run.prints]);
    // カメラと馬のあいだに来た柵は隠す
    for (const { side, mesh } of this.rails) {
      mesh.position.z = run.x % POST;
      mesh.visible = camera.x * side < FAR - 1.2;
    }
  }
}
