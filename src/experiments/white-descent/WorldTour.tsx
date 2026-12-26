import type { ReactNode } from "react";
import { alpine as p } from "./palette";

const at = (x: number, y: number, body: ReactNode, size = 1) => (
  <g key={`${x} ${y}`} transform={`translate(${x} ${y}) scale(${size})`}>
    {body}
  </g>
);
const fir = <path d="M0 -15 L6 0 H-6 Z" fill={p.pine} />;
const chalet = (
  <>
    <path d="M-8 0 V-8 L0 -14 L8 -8 V0 Z" fill={p.chalet} />
    <path d="M-12 -5 L0 -15 L12 -5 L12 -9 L0 -19 L-12 -9 Z" fill={p.white} stroke={p.frost} strokeWidth="0.6" />
    <path d="M-4.5 -6 h3 v3 h-3 Z M1.5 -6 h3 v3 h-3 Z" fill={p.lamplight} />
  </>
);
// A fisherman's hut on its stilts.
const hut = (
  <>
    <path d="M-7 0 v5 M7 0 v5 M0 0 v5" stroke={p.chaletDark} strokeWidth="1.4" />
    <path d="M-9 0 V-8 L0 -15 L9 -8 V0 Z" fill={p.railRed} />
    <path d="M-11 -7 L0 -16 L11 -7 V-10 L0 -19 L-11 -10 Z" fill={p.white} stroke={p.frost} strokeWidth="0.6" />
    <path d="M-5 -7 h3.5 v3.5 h-3.5 Z M1.5 -7 h3.5 v3.5 h-3.5 Z" fill={p.lamplight} />
  </>
);
const torii = (
  <>
    <path d="M-10 0 L-8 -22 h3 L-6 0 Z M10 0 L8 -22 h-3 L6 0 Z M-11 -18 H11 V-15 H-11 Z" fill={p.vermilion} />
    <path d="M-15 -27 Q0 -23 15 -27 L14 -22 Q0 -19.5 -14 -22 Z" fill={p.vermilionDark} />
  </>
);
// A stupa with its gold spire.
const stupa = (
  <>
    <path d="M-13 0 V-4 H13 V0 Z M-10 -4 a10 10 0 0 1 20 0 Z M-4 -13 h8 v-4 h-8 Z" fill={p.white} stroke={p.frost} strokeWidth="0.7" />
    <path d="M-3.5 -17 L0 -28 L3.5 -17 Z" fill={p.flagYellow} />
  </>
);
const flags = [p.flagBlue, p.white, p.flagRed, p.flagGreen, p.flagYellow];
const cars = [0, 23, 46];

/** The drawing behind the courses of the world tour, a country for each from
 *  the left: the fjord of Norway, the lone peak and the red train of the
 *  Alps, the Himalayas with their flags, the white cone and the shrine gate
 *  of Japan, and the fire and ice of Iceland. */
export function WorldScenery() {
  return (
    <>
      {/* Norway: steep walls straight out of the sea. */}
      <path d="M0 40 L14 56 L24 48 L44 92 L52 86 L74 140 H0 Z" fill={p.fjordRock} />
      <path d="M0 40 L14 56 L24 48 L35 72 L27 68 L20 78 L11 66 L0 74 Z M44 92 L52 86 L60 105 L51 101 Z" fill={p.white} />
      {/* The Alps: a lit face, a shaded one, and snow on both. */}
      <path d="M72 140 L98 88 L108 50 L118 34 L124 44 L126 140 Z" fill="#a58f86" />
      <path d="M118 34 L124 44 L134 72 L148 98 L172 140 H126 L121 74 Z" fill={p.cragDark} />
      <path d="M108 50 L118 34 L124 44 L121 64 L114 60 L109 70 Z M98 88 L104 80 L110 94 L118 84 L123 106 L110 102 L101 113 L89 106 Z" fill={p.white} />
      <path d="M124 44 L134 72 L128 70 L125 82 L121 64 Z M148 98 L140 96 L136 106 L128 97 L124 112 L158 115 Z" fill={p.frost} />
      {/* The Himalayas: the highest of all, over its clouds. */}
      <path d="M146 140 L168 70 L178 78 L202 12 L216 40 L224 34 L254 140 Z" fill={p.crag} />
      <path d="M202 12 L216 40 L224 34 L254 140 H214 L206 70 Z" fill={p.cragDark} />
      <path d="M202 12 L188 50 L196 46 L201 60 L208 44 L214 54 L216 40 Z M168 70 L159 98 L168 90 L174 98 L178 78 Z M224 34 L218 52 L226 48 L234 70 Z" fill={p.white} />
      <path d="M150 112 q8 -12 20 -5 q8 -11 21 -2 q12 -8 20 2 q14 -8 22 3 q13 -3 16 8 H146 Z" fill={p.white} opacity="0.85" />
      {/* Japan: the white cone. */}
      <path d="M234 140 Q264 108 273 64 Q281 60 289 64 Q298 108 330 140 Z" fill="#6d86a8" />
      <path d="M273 64 Q281 60 289 64 Q292 80 297 93 L290 87 L286 99 L280 88 L274 100 L271 87 L264 94 Q270 80 273 64 Z" fill={p.white} />
      {/* Iceland: a volcano alight, and what it throws up. */}
      <path d="M306 140 L338 74 L346 78 L356 74 L366 80 L400 130 V140 Z" fill={p.basalt} />
      <path d="M338 74 L346 78 L356 74 L366 80 L400 130 V140 H360 Z" fill={p.basaltDark} />
      <path d="M340 68 q-8 -14 4 -22 q-2 -14 12 -13 q10 -9 17 2 q12 2 6 13 q5 11 -9 12 q-6 11 -14 9 Z" fill={p.frost} opacity="0.9" />
      <path d="M346 78 L356 74 L355 92 L363 106 L357 122 L364 140 H351 L349 121 L354 107 L347 94 Z" fill={p.lava} />
      <path d="M349 78 L354 76 L352 93 L359 106 L354 121 L359 140 H355 L351.5 121 L356 107 L350 93 Z" fill={p.lavaHot} />

      <path d="M0 136 C 50 126, 96 136, 150 128 S 250 124, 300 132 S 370 128, 400 134 V240 H0 Z" fill={p.white} />
      <path d="M0 176 C 80 166, 140 184, 200 178 S 320 168, 400 180 V240 H0 Z" fill={p.snow} />
      {/* The sea at the foot of Norway, and the black beach of Iceland. */}
      <path d="M0 168 C 18 176, 6 194, 20 206 S 24 226, 42 240 H0 Z" fill={p.sea} />
      <path d="M400 166 C 384 176, 394 194, 380 206 S 378 226, 360 240 H400 Z" fill={p.basalt} />
      {at(16, 200, hut, 0.85)}
      {at(20, 228, hut)}

      {/* The red train on its viaduct. */}
      <path
        d={`M84 164 H168 V188 H84 Z ${[88, 104, 120, 136, 152].map((x) => `M${x} 188 V175 a6 6 0 0 1 12 0 V188 Z`).join(" ")}`}
        fillRule="evenodd"
        fill={p.masonry}
      />
      {cars.map((x, i) =>
        at(
          90 + x,
          164,
          <>
            <path d={i === 2 ? "M0 -10 H15 L20 -5 V0 H0 Z" : "M0 -10 H21 V0 H0 Z"} fill={p.railRed} />
            <path d="M1 -11.5 H15 V-9.5 H1 Z" fill={p.white} />
            <path d="M3 -7.5 h3.5 v3.5 h-3.5 Z M9 -7.5 h3.5 v3.5 h-3.5 Z" fill={p.lamplight} />
          </>,
        ),
      )}
      {at(94, 216, chalet, 0.9)}
      {at(150, 224, chalet)}
      {[[76, 200], [160, 206], [70, 230]].map(([x, y]) => at(x, y, fir, 0.9))}

      {/* The flags of the Himalayas, strung to the stupa. */}
      <path d="M174 176 Q200 196 232 176" fill="none" stroke={p.crag} strokeWidth="0.8" />
      {Array.from({ length: 10 }, (_, i) => {
        const t = (i + 0.7) / 10.4;
        const x = 174 + 52 * t + 6 * t * t;
        return <path key={i} d={`M${x} ${176 + 40 * t * (1 - t)} h4.2 v5.5 h-4.2 Z`} fill={flags[i % 5]} stroke={p.frost} strokeWidth="0.3" />;
      })}
      <path d="M174 190 V172 M232 190 V172" stroke={p.chaletDark} strokeWidth="1.6" />
      {at(182, 226, stupa)}
      {at(226, 222, stupa, 0.75)}

      {/* The gate of the shrine, in a wood of rime. */}
      {at(306, 192, torii, 0.95)}
      {[[250, 190], [260, 198], [326, 200], [252, 226], [318, 230]].map(([x, y]) =>
        at(x, y, <path d="M0 -17 Q5 -11 7 0 H-7 Q-5 -11 0 -17 Z" fill={p.white} stroke="#b4c9dc" />),
      )}

      {/* A geyser, and ice left on the beach. */}
      <path d="M384 172 Q382 152 376 146 Q384 138 388 146 Q396 142 394 150 Q389 156 389 172 Z" fill={p.white} stroke={p.frost} />
      {[[386, 206], [378, 230], [392, 224]].map(([x, y]) =>
        at(x, y, <path d="M-5 0 L-3 -7 L2 -9 L6 -3 L5 0 Z" fill="#a9dcef" stroke={p.white} strokeWidth="0.8" />),
      )}
    </>
  );
}
