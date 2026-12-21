import * as T from "three";
import { alpine } from "./palette";

export type Sky =
  | "classic"
  | "blue"
  | "sunrise"
  | "dawn"
  | "cloudsea"
  | "sunset"
  | "overcast"
  // Skies of the conditions (#153 phase 4), not in the selector.
  | "snowing"
  | "dusk"
  | "night";

type Sun = { x: number; y: number; portrait: [number, number]; glow: string };
// Brush stroke: start x, start y, width, rise.
type Stroke = [number, number, number, number];
export type Preset = {
  label: string;
  stops: [number, string][];
  sun?: Sun;
  cirrus?: { strokes: Stroke[]; alpha: string };
  sea?: string;
  veil?: string;
  // Number of stars.
  stars?: number;
  // Scene light. Only colour and intensity change: physics, snow type and
  // obstacles are identical under every sky.
  light: {
    fog: string;
    hemi: [string, string, number];
    sun: [string, number];
    elevation: number;
  };
};

const base = {
  fog: alpine.fog,
  hemi: [alpine.white, alpine.shadow, 2.2] as [string, string, number],
  sun: [alpine.gold, 2.7] as [string, number],
  elevation: 300,
};
const blueStops: [number, string][] = [
  [0, alpine.zenith],
  [0.34, alpine.cerulean],
  [0.67, alpine.haze],
  [0.86, alpine.white],
  [1, alpine.fog],
];
const cirrus: Stroke[] = [
  [78, 27, 247, 63],
  [45, 47, 224, 50],
  [370, 120, 281, -72],
  [478, 110, 220, -53],
  [290, 160, 159, -28],
];

export const skies: Record<Sky, Preset> = {
  classic: { label: "従来の空", stops: [], light: base },
  blue: { label: "快晴の青空", stops: blueStops, light: base },
  sunrise: {
    label: "朝の光とすじ雲",
    stops: blueStops,
    sun: { x: 278, y: 102, portrait: [462, 76], glow: alpine.sunlight },
    cirrus: { strokes: cirrus, alpha: "58" },
    light: base,
  },
  dawn: {
    label: "朝焼け",
    stops: [
      [0, "#304d8c"],
      [0.3, "#7c86c2"],
      [0.58, "#efa9a8"],
      [0.8, "#ffd6a0"],
      [1, "#f4e9e1"],
    ],
    sun: { x: 300, y: 150, portrait: [470, 172], glow: "#ffd08a" },
    cirrus: {
      strokes: [
        [60, 70, 260, 30],
        [420, 60, 240, -20],
        [200, 120, 200, 14],
      ],
      alpha: "70",
    },
    light: {
      fog: "#f4e9e1",
      hemi: ["#fff4ea", "#8d93b8", 2.25],
      sun: ["#ffd29c", 2.45],
      elevation: 170,
    },
  },
  cloudsea: {
    label: "すじ雲と雲海",
    stops: [
      [0, "#0f4a92"],
      [0.38, "#2f93d4"],
      [0.72, "#9fd8f2"],
      [1, "#e6eef2"],
    ],
    cirrus: {
      strokes: [
        [20, 18, 300, 40],
        [120, 40, 330, 26],
        [380, 22, 300, 52],
        [520, 64, 230, -30],
        [250, 92, 260, -18],
        [60, 112, 210, 12],
      ],
      alpha: "6c",
    },
    sea: "#ffffff",
    light: { ...base, fog: "#e6eef2" },
  },
  sunset: {
    label: "夕焼け",
    stops: [
      [0, "#2c2a5e"],
      [0.32, "#6a4382"],
      [0.6, "#d8667c"],
      [0.82, "#f6a25e"],
      [1, "#f1e0d6"],
    ],
    sun: { x: 250, y: 156, portrait: [440, 176], glow: "#ffb070" },
    cirrus: {
      strokes: [
        [40, 96, 280, 22],
        [400, 84, 300, -24],
        [180, 140, 240, 10],
      ],
      alpha: "48",
    },
    light: {
      fog: "#f1e0d6",
      hemi: ["#fff3ea", "#8a8fb0", 2.3],
      sun: ["#ffb98a", 2.2],
      elevation: 150,
    },
  },
  overcast: {
    label: "薄曇り",
    stops: [
      [0, "#8ea2b2"],
      [0.45, "#b8c6d0"],
      [0.8, "#d6dee3"],
      [1, "#e1e7ea"],
    ],
    sun: { x: 300, y: 92, portrait: [450, 80], glow: "#f6f2e6" },
    veil: "#eef2f4",
    light: {
      fog: "#e1e7ea",
      hemi: ["#ffffff", "#9aabb8", 2.75],
      sun: ["#f4f1ea", 1.3],
      elevation: 300,
    },
  },
  snowing: {
    label: "雪空",
    stops: [
      [0, "#8d9aa6"],
      [0.5, "#a9b5bf"],
      [1, "#bcc7cf"],
    ],
    veil: "#d3dbe0",
    light: {
      fog: "#bcc7cf",
      hemi: ["#f2f6f9", "#8c9dac", 2.45],
      sun: ["#e6ecf0", 0.6],
      elevation: 300,
    },
  },
  dusk: {
    label: "夕暮れ",
    stops: [
      [0, "#1f2654"],
      [0.34, "#54407f"],
      [0.62, "#c4607a"],
      [0.83, "#f2975a"],
      [1, "#dba793"],
    ],
    sun: { x: 250, y: 190, portrait: [440, 200], glow: "#ff9a55" },
    cirrus: {
      strokes: [
        [40, 96, 280, 22],
        [400, 84, 300, -24],
        [180, 140, 240, 10],
      ],
      alpha: "38",
    },
    light: {
      fog: "#dba793",
      hemi: ["#ffd9c8", "#5f628f", 1.5],
      sun: ["#ff9c62", 2.6],
      elevation: 85,
    },
  },
  night: {
    label: "夜空",
    stops: [
      [0, "#060b1c"],
      [0.5, "#0e1a38"],
      [1, "#1c2d4d"],
    ],
    sun: { x: 300, y: 70, portrait: [470, 60], glow: "#9db8e6" },
    stars: 150,
    light: {
      fog: "#1c2d4d",
      hemi: ["#b9cdf2", "#2c3a5c", 0.95],
      sun: ["#b4c8f0", 0.5],
      elevation: 300,
    },
  },
};

// Order of the selector (backgrounds for clear weather) and of the seeded "おまかせ" pick.
export const skyChoices: Sky[] = [
  "blue",
  "sunrise",
  "dawn",
  "cloudsea",
  "sunset",
  "overcast",
];
export function pickSky(seed: number): Sky {
  const n = Math.abs(Math.imul(seed | 0, 2654435761) >>> 0);
  return skyChoices[n % skyChoices.length];
}

// Only the strip above the horizon needs detail. Texture edges below it
// clamp to the fog colour. No time uniform, ray marching or network assets.
export function skyBand(style: Sky) {
  const preset = skies[style];
  if (!preset.stops.length) return;
  const wide = !!(preset.sun || preset.cirrus || preset.sea || preset.veil);
  const canvas = document.createElement("canvas");
  canvas.width = wide ? 768 : 1;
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
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [at, c] of preset.stops) gradient.addColorStop(at, c);
  function paint(aspect: number) {
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, 256);
    if (preset.veil) {
      // Layered stratus: horizontal soft bands, no hard edges.
      for (const [y, h, a] of [
        [40, 60, "40"],
        [118, 46, "52"],
        [176, 40, "60"],
      ] as const) {
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, preset.veil + "00");
        g.addColorStop(0.5, preset.veil + a);
        g.addColorStop(1, preset.veil + "00");
        ctx.fillStyle = g;
        ctx.fillRect(0, y, canvas.width, h);
      }
    }
    // Fixed stars, thinning out towards the horizon.
    for (let i = 0; i < (preset.stars ?? 0); i++) {
      const u = ((i * 0.618034) % 1) * canvas.width,
        v = ((i * 0.754878) % 1) ** 1.6 * 215,
        r = i % 9 === 0 ? 1.1 : 0.6;
      ctx.fillStyle = `rgba(226,236,255,${(0.35 + ((i * 7) % 10) * 0.06) * (1 - v / 240)})`;
      ctx.fillRect(u, v, (r * 2 * 0.864) / aspect, r * 2);
    }
    const sun = preset.sun;
    if (sun) {
      ctx.save();
      // The game mirrors world X. The light appears to the skier's right.
      const [px, py] = aspect < 0.9 ? sun.portrait : [sun.x, sun.y];
      ctx.translate(px, py);
      ctx.scale(0.864 / aspect, 1);
      const soft = !!preset.veil;
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, soft ? 120 : 144);
      glow.addColorStop(0, alpine.white + (soft ? "a0" : ""));
      glow.addColorStop(0.11, sun.glow + (soft ? "70" : "ed"));
      glow.addColorStop(0.42, sun.glow + (soft ? "30" : "64"));
      glow.addColorStop(1, sun.glow + "00");
      ctx.fillStyle = glow;
      ctx.fillRect(-144, -144, 288, 288);
      if (!soft) {
        ctx.fillStyle = alpine.white;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (preset.cirrus) {
      // Thin, curved brush strokes of cirrus, at two distances.
      for (const [x, y, w, dy] of preset.cirrus.strokes) {
        const veil = ctx.createLinearGradient(x, y, x + w, y + dy);
        veil.addColorStop(0, alpine.white + "00");
        veil.addColorStop(0.58, alpine.white + preset.cirrus.alpha);
        veil.addColorStop(1, alpine.white + "00");
        ctx.fillStyle = veil;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + w * 0.56, y + dy * 0.65, x + w, y + dy);
        ctx.quadraticCurveTo(x + w * 0.38, y + dy * 0.49 + 10, x, y);
        ctx.fill();
      }
    }
    if (preset.sea) {
      // A sea of cloud at the horizon: overlapping soft domes over a bank
      // that fades into the fog colour, so no seam with the terrain.
      const bank = ctx.createLinearGradient(0, 196, 0, 256);
      bank.addColorStop(0, preset.sea + "00");
      bank.addColorStop(0.45, preset.sea + "c8");
      bank.addColorStop(1, preset.light.fog);
      ctx.fillStyle = bank;
      ctx.fillRect(0, 196, canvas.width, 60);
      // Wide, flat billows; overlapping so no single dome reads as a blob.
      for (let i = 0; i < 34; i++) {
        const x = (i * 59) % canvas.width,
          y = 226 + ((i * 13) % 14),
          r = 22 + ((i * 37) % 18);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(2.6, 1);
        const dome = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
        dome.addColorStop(0, preset.sea + "9c");
        dome.addColorStop(0.6, preset.sea + "4a");
        dome.addColorStop(1, preset.sea + "00");
        ctx.fillStyle = dome;
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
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
