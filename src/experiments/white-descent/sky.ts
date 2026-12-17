import * as T from "three";
import { alpine } from "./palette";

export type Sky = "classic" | "blue" | "sunrise";

// Only the strip above the horizon needs detail. Texture edges below it
// clamp to the fog colour. No time uniform, ray marching or network assets.
export function skyBand(style: Sky) {
  if (style === "classic") return;
  const light = style === "sunrise";
  const canvas = document.createElement("canvas");
  canvas.width = light ? 768 : 1;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const texture = new T.CanvasTexture(canvas);
  // Paint only the upper strip and let opaque ridges reject hidden pixels.
  // The canvas already contains display sRGB values. Keep both sampling and
  // output unconverted for the direct-to-screen renderer.
  const material = new T.ShaderMaterial({
    depthWrite: false,
    uniforms: {
      band: { value: texture },
      height: { value: 0.36 },
      pan: { value: 0.1 },
    },
    vertexShader: `
      uniform float height;
      uniform float pan;
      varying vec2 coord;
      void main() {
        coord = vec2(uv.x * 0.8 + pan, uv.y);
        gl_Position = vec4(position.x, 1.0 - 2.0 * height * (1.0 - uv.y), 1.0, 1.0);
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D band;
      void main() {
        gl_FragColor = texture2D(band, coord);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const blue = ctx.createLinearGradient(0, 0, 0, 256);
  blue.addColorStop(0, alpine.zenith);
  blue.addColorStop(0.34, alpine.cerulean);
  blue.addColorStop(0.67, alpine.haze);
  blue.addColorStop(0.86, alpine.white);
  blue.addColorStop(1, alpine.fog);
  function paint(aspect: number) {
    ctx.fillStyle = blue;
    ctx.fillRect(0, 0, canvas.width, 256);
    if (light) {
      ctx.save();
      // The game mirrors world X. The light appears to the skier's right.
      ctx.translate(aspect < 0.9 ? 462 : 278, aspect < 0.9 ? 76 : 102);
      ctx.scale(0.864 / aspect, 1);
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 144);
      glow.addColorStop(0, alpine.white);
      glow.addColorStop(0.11, alpine.sunlight + "ed");
      glow.addColorStop(0.42, alpine.sunlight + "64");
      glow.addColorStop(1, alpine.sunlight + "00");
      ctx.fillStyle = glow;
      ctx.fillRect(-144, -144, 288, 288);
      ctx.fillStyle = alpine.white;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Thin, curved brush strokes of cirrus, at two distances.
      for (const [x, y, w, dy] of [
        [78, 27, 247, 63],
        [45, 47, 224, 50],
        [370, 120, 281, -72],
        [478, 110, 220, -53],
        [290, 160, 159, -28],
      ]) {
        const veil = ctx.createLinearGradient(x, y, x + w, y + dy);
        veil.addColorStop(0, alpine.white + "00");
        veil.addColorStop(0.58, alpine.white + "58");
        veil.addColorStop(1, alpine.white + "00");
        ctx.fillStyle = veil;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + w * 0.56, y + dy * 0.65, x + w, y + dy);
        ctx.quadraticCurveTo(x + w * 0.38, y + dy * 0.49 + 10, x, y);
        ctx.fill();
      }
    }
    texture.needsUpdate = true;
  }
  function align(yaw: number, portraitStart: boolean) {
    material.uniforms.height.value = portraitStart ? 0.19 : 0.36;
    material.uniforms.pan.value = 0.1 + Math.sin(yaw) * 0.095;
  }
  return { mesh, texture, paint, align };
}
