import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createRig } from './rig';
import type { Rig } from './rig';
import { createWoman } from './woman';
import type { PathSampler } from './util';

/** Independent walker; expression and gait state belong to this character. */
export function createVisitor(scene: THREE.Scene, path: PathSampler) {
  const woman = createWoman(scene, path);
  woman.root.name = 'Park_Visitor';
  woman.place(10);
  // Reuse the existing palette while making the visitor's outfit distinct.
  for (const index of [2, 4, 5]) {
    const material = woman.materials[index];
    if (material instanceof THREE.MeshStandardMaterial) material.color.offsetHSL(0.28, 0, 0.08);
  }
  let rig: Rig | null = null;
  const lookAhead = new THREE.Vector3();
  function showModel(show: boolean) {
    const visible = show && rig !== null;
    if (rig) rig.model.visible = visible;
    woman.parts.forEach(part => { part.visible = !visible; });
  }
  function install(source: THREE.Object3D) {
    // SkeletonUtils preserves an independent skeleton. Geometry and materials
    // must also be independent because createRig modifies both.
    const model = clone(source);
    model.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry = object.geometry.clone();
      const copy = (material: THREE.Material) => {
        const result = material.clone();
        if (result instanceof THREE.MeshStandardMaterial
          && /vest|skirt|ribbon|bow/i.test(result.name)) result.color.offsetHSL(0.28, 0, 0.08);
        return result;
      };
      object.material = Array.isArray(object.material) ? object.material.map(copy) : copy(object.material);
    });
    // Capture the rest pose while detached: the walker's position/heading must
    // not enter the bone reference transforms. createRig attaches on success.
    try { rig = createRig(model, woman.root); }
    catch (error) {
      // Keep failed resources in the scene for disposal, only after rig setup.
      model.visible = false;
      woman.root.add(model);
      console.error('Visitor rig unavailable', error);
    }
  }
  function step(dt: number, useModel: boolean) {
    const ahead = path(woman.state.distance + 2);
    lookAhead.set(ahead.p.x, 0, ahead.p.y);
    const pose = woman.step(dt, 'walk', { gap: 2, waiting: false, position: lookAhead });
    // A gentle smile distinct from the chase character's excited expression.
    if (rig) {
      try { rig.drive(pose, woman.legs, 0.45 + 0.08 * Math.sin(woman.state.time * 0.7), 0.025); }
      catch (error) {
        rig.model.visible = false; rig = null;
        console.error('Visitor animation unavailable', error);
      }
    }
    woman.face.material.map = (woman.state.time + 1.7) % 4.7 < 0.12 ? woman.face.closed : woman.face.open;
    showModel(useModel);
  }
  return {
    install, step,
    dispose() { woman.face.open.dispose(); woman.face.closed.dispose(); },
  };
}
