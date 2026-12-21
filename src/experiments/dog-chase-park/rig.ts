import * as THREE from 'three';
import { installMouth } from './mouth';
import { V } from './util';
import { TOE_OUT } from './woman';
import type { WomanLeg, WomanPose } from './woman';

const BONES = ['Root', 'Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_R', 'Forearm_R', 'Hand_R', 'UpperArm_L', 'Forearm_L', 'Hand_L', 'Thigh_R', 'Shin_R', 'Foot_R', 'Thigh_L', 'Shin_L', 'Foot_L'] as const;
type BoneName = typeof BONES[number];
interface RestPose { world: THREE.Quaternion; position: THREE.Vector3 }

/**
 * hotel-concierge.glb（白の宿のコンシェルジュ）の18本の骨を、歩行計算の姿勢に合わせて動かす。
 * アニメーションクリップは使わず、関節の位置・向きから骨の回転を毎フレーム求める。
 */
export function createRig(model: THREE.Object3D, parent: THREE.Object3D) {
  model.updateMatrixWorld(true);
  const bones = {} as Record<BoneName, THREE.Bone>;
  const materials = new Set<THREE.Material>();
  // GLTFLoader は同じ名前のノード（頭のメッシュと頭の骨）を Head_1 のように改名するので、末尾の番号を外して引く
  model.traverse(o => {
    if (o instanceof THREE.Bone) { const key = o.name.replace(/_\d+$/, '') as BoneName; if (!bones[key]) bones[key] = o; }
    if (o instanceof THREE.Mesh) {
      o.castShadow = true; o.frustumCulled = false;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => materials.add(m));
    }
  });
  for (const name of BONES) if (!bones[name]) throw new Error(`bone ${name} is missing`);

  const rest = {} as Record<BoneName, RestPose>;
  for (const name of BONES) rest[name] = { world: bones[name].getWorldQuaternion(new THREE.Quaternion()), position: bones[name].getWorldPosition(V()) };
  const direction = (from: BoneName, to: BoneName) => rest[to].position.clone().sub(rest[from].position).normalize();
  const restDir: Partial<Record<BoneName, THREE.Vector3>> = {};
  for (const s of ['L', 'R'] as const) {
    restDir[`Thigh_${s}`] = direction(`Thigh_${s}`, `Shin_${s}`); restDir[`Shin_${s}`] = direction(`Shin_${s}`, `Foot_${s}`);
    restDir[`UpperArm_${s}`] = direction(`UpperArm_${s}`, `Forearm_${s}`); restDir[`Forearm_${s}`] = direction(`Forearm_${s}`, `Hand_${s}`);
  }
  const hipsParentInverse = (bones.Hips.parent ?? model).matrixWorld.clone().invert();
  const hipLift = rest.Thigh_L.position.y - rest.Hips.position.y;

  // スカートは全体が腰の骨だけに付いているので、裾に近いほど左右の太ももにも引っぱられるようにつなぎ直す
  model.traverse(o => {
    if (!(o instanceof THREE.SkinnedMesh) || Array.isArray(o.material) || o.material.name !== 'Pencil_Skirt') return;
    const index = (name: string) => o.skeleton.bones.findIndex(b => b.name.replace(/_\d+$/, '') === name);
    const hips = index('Hips'), left = index('Thigh_L'), right = index('Thigh_R');
    if (hips < 0 || left < 0 || right < 0) return;
    const pos = o.geometry.attributes.position, n = pos.count, skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const leg = 0.88 * (1 - THREE.MathUtils.smoothstep(pos.getY(i), 0.6, 1.0)), toLeft = 0.5 + 0.5 * Math.tanh(pos.getX(i) / 0.035);
      skinIndex.set([hips, left, right, hips], i * 4); skinWeight.set([1 - leg, leg * toLeft, leg * (1 - toLeft), 0], i * 4);
    }
    o.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
    o.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  });

  // 脚のメッシュは膝の少し上までしかないので、スカートの中に太ももを足す（裾が上がったときだけ見える）
  const thighMaterial = new THREE.MeshStandardMaterial({ color: 0xebc6b4, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 12 });
  materials.add(thighMaterial);
  for (const s of ['L', 'R'] as const) {
    const geometry = new THREE.CylinderGeometry(0.0565, 0.05, 0.25, 20, 4); geometry.translate(0, 0.23, 0);
    const thigh = new THREE.Mesh(geometry, thighMaterial); thigh.castShadow = true; bones[`Thigh_${s}`].add(thigh);
  }

  let mouth: ReturnType<typeof installMouth> | null = null;
  try { mouth = installMouth(model); } catch (error) { console.error(error); }
  parent.add(model);

  const current = new Map<THREE.Object3D, THREE.Quaternion>();
  const parentInverse = parent.quaternion.clone();
  const setWorld = (name: BoneName, world: THREE.Quaternion) => {
    const bone = bones[name], parentWorld = bone.parent ? current.get(bone.parent) : undefined;
    bone.quaternion.copy(parentWorld ? parentWorld.clone().invert().multiply(world) : world);
    current.set(bone, world);
  };
  const align = (name: BoneName, dir: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(restDir[name] ?? dir, dir).multiply(rest[name].world);
  /** 向きに加えて、腕を振る面に合わせて前腕のねじれもそろえる（手のひらが上を向かないように） */
  const alignTwisted = (name: BoneName, dir: THREE.Vector3, front: THREE.Vector3) => {
    const from = restDir[name] ?? dir, swing = new THREE.Quaternion().setFromUnitVectors(from, dir);
    const restFront = V(0, 0, 1); restFront.addScaledVector(from, -restFront.dot(from)).normalize().applyQuaternion(swing);
    const wantFront = front.clone().addScaledVector(dir, -front.dot(dir)).normalize();
    const angle = Math.atan2(restFront.clone().cross(wantFront).dot(dir), restFront.dot(wantFront));
    return new THREE.Quaternion().setFromAxisAngle(dir, angle).multiply(swing).multiply(rest[name].world);
  };

  function drive(pose: WomanPose, legs: WomanLeg[], smile: number, open: number) {
    current.clear();
    const rootParent = bones.Root.parent;
    if (rootParent) current.set(rootParent, rootParent.getWorldQuaternion(new THREE.Quaternion()).premultiply(parentInverse.copy(parent.quaternion).invert()));
    setWorld('Root', rest.Root.world.clone());
    const hips = pose.pelvis.clone().sub(V(0, hipLift, 0).applyQuaternion(pose.qPelvis));
    bones.Hips.position.copy(hips.applyMatrix4(hipsParentInverse));
    setWorld('Hips', pose.qPelvis.clone().multiply(rest.Hips.world));
    setWorld('Spine', pose.qPelvis.clone().slerp(pose.qThorax, 0.45).multiply(rest.Spine.world));
    setWorld('Chest', pose.qThorax.clone().multiply(rest.Chest.world));
    setWorld('Neck', pose.qNeck.clone().multiply(rest.Neck.world));
    setWorld('Head', pose.qHead.clone().multiply(rest.Head.world));
    mouth?.set(open, smile);
    legs.forEach((leg, i) => {
      const s = leg.side > 0 ? 'L' : 'R';
      setWorld(`Thigh_${s}`, align(`Thigh_${s}`, leg.knee.clone().sub(leg.hip).normalize()));
      setWorld(`Shin_${s}`, align(`Shin_${s}`, leg.ankle.clone().sub(leg.knee).normalize()));
      setWorld(`Foot_${s}`, new THREE.Quaternion().setFromEuler(new THREE.Euler(-leg.pitch, leg.yaw - leg.side * TOE_OUT, 0, 'YXZ')).multiply(rest[`Foot_${s}`].world));
      const arm = pose.armDirs[i];
      setWorld(`UpperArm_${s}`, alignTwisted(`UpperArm_${s}`, arm.upper, arm.upperFront));
      const forearm = alignTwisted(`Forearm_${s}`, arm.fore, arm.foreFront);
      setWorld(`Forearm_${s}`, forearm);
      setWorld(`Hand_${s}`, forearm.clone().multiply(rest[`Forearm_${s}`].world.clone().invert()).multiply(rest[`Hand_${s}`].world));
    });
  }

  return { model, materials: [...materials], drive };
}
export type Rig = ReturnType<typeof createRig>;
