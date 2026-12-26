import * as T from "three";
import type { Descent } from "./engine";
import { smooth } from "./traps";

// The northern lights over the ridge ahead: curtains that wave slowly, faint
// at the start and in full by the last slope (drawing only).
export function auroraSky(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const light = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, power: { value: 0 } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      varying vec2 at; uniform float time; uniform float power;
      vec3 curtain(float u, float v, float shift, vec3 low, vec3 high) {
        float hem = 0.2 + shift + 0.07 * sin(u * 11.0 + time * 0.21 + shift * 40.0) + 0.035 * sin(u * 27.0 - time * 0.33);
        float y = v - hem;
        float glow = smoothstep(0.0, 0.045, y) * exp(-max(y, 0.0) * 4.6);
        float rays = 0.55 + 0.3 * sin(u * 150.0 + 5.0 * sin(u * 19.0 + time * 0.4)) + 0.15 * sin(u * 61.0 - time * 0.9);
        return mix(low, high, clamp(y * 2.6, 0.0, 1.0)) * glow * rays;
      }
      void main() {
        vec3 c = curtain(at.x, at.y, 0.0, vec3(0.16, 1.0, 0.62), vec3(0.42, 0.3, 1.0))
          + 0.6 * curtain(at.x * 0.8 + 0.3, at.y, 0.2, vec3(0.2, 0.85, 0.95), vec3(1.0, 0.35, 0.75));
        float ends = smoothstep(0.0, 0.16, at.x) * smoothstep(1.0, 0.84, at.x) * smoothstep(1.0, 0.8, at.y);
        gl_FragColor = vec4(c * ends * power, 1.0);
      }`,
  });
  materials.push(light);
  // Bent round the skier, behind the ridge.
  const shape = new T.CylinderGeometry(1150, 1150, 620, 48, 1, true, -0.95, 1.9);
  const sky = new T.Mesh(shape, light);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);
  /** z: how far down one looks from; level: whether one looks straight
   *  ahead, not down the hill, where the sky above the ridge is lower. */
  return (z: number, level: boolean) => {
    sky.position.set(0, r.ground(0, z) + (level ? 235 : 40), z);
    light.uniforms.power.value = 0.3 + 0.7 * smooth((z - 700) / 550);
    if (!r.options.lowMotion) light.uniforms.time.value = (performance.now() / 1000) % 10000;
  };
}
