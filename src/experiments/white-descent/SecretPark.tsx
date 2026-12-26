import type { ReactNode } from "react";
import type { Ride } from "./secret-park";

// The drawing the secret courses run on: the same plain snow and sky as the
// main mountain, laid out as the guide map of an amusement park.
const cabins = ["coral", "gold", "blue", "green"];

const signs: Record<Ride, ReactNode> = {
  hare: (
    <>
      <ellipse cx="-2.6" cy="-4" rx="1.7" ry="4.6" className="wd-park-snow" />
      <ellipse cx="2.6" cy="-4" rx="1.7" ry="4.6" className="wd-park-snow" />
      <circle cy="2.4" r="4.8" className="wd-park-snow" />
      <path d="M-1.8 1.8v.1M1.8 1.8v.1M0 4v.1" className="wd-park-dot" />
    </>
  ),
  cliff: (
    <>
      <path d="M-8 -5 L-3 -5 L-1.6 7 L-8 7 Z M8 -5 L3 -5 L1.6 7 L8 7 Z" className="wd-park-rock" />
      <path d="M-8 -5 L-3 -5 L-2.6 -2 L-8 -3 Z M8 -5 L3 -5 L2.6 -2 L8 -3 Z" className="wd-park-snow" />
    </>
  ),
  crevasse: <path d="M-8 -3 L-3 -1 L1 -4 L8 -2 L4 3 L0 1 L-4 5 L-8 3 Z" className="wd-park-ice" />,
  birch: (
    <>
      <circle cx="-3.4" cy="-3.4" r="3.8" className="wd-park-leaf" />
      <circle cx="3.6" cy="-1.8" r="3.4" className="wd-park-leaf" />
      <path d="M-3.4 -2.6 V7 M3.6 -1 V7.4" className="wd-park-trunk" />
    </>
  ),
  bells: (
    <>
      <path d="M0 -7 V-5 M-5.6 3.6 Q-3.6 2 -3.6 -1 Q-3.6 -5 0 -5 Q3.6 -5 3.6 -1 Q3.6 2 5.6 3.6 Z" className="wd-park-sun" />
      <circle cy="5.2" r="1.5" className="wd-park-ink" />
    </>
  ),
  owl: (
    <>
      <path d="M-5.6 -7.6 L-2.6 -5.6 H2.6 L5.6 -7.6 Q7.4 0 4.6 5 Q0 9 -4.6 5 Q-7.4 0 -5.6 -7.6 Z" className="wd-park-fur" />
      <circle cx="-2.5" cy="-1.6" r="2.7" className="wd-park-snow" />
      <circle cx="2.5" cy="-1.6" r="2.7" className="wd-park-snow" />
      <path d="M-2.3 -1.6v.1M2.3 -1.6v.1M0 1v.8" className="wd-park-dot" />
    </>
  ),
  logs: (
    <>
      <path d="M-8 -2.6 L6 -5.4 L6.8 -1 L-7.2 1.8 Z M-7 3.4 L7 3 L7.2 7 L-6.8 7.4 Z" className="wd-park-snow" />
      <path d="M-4 -2.4v1.6M0 -3.2v1.6M3.4 -2.6v1.4M-3.4 4.4v1.6M1 4v1.6M4.4 4.8v1.2" className="wd-park-ink" />
    </>
  ),
  field: (
    <>
      <circle cx="3.6" cy="-3.6" r="2.6" className="wd-park-sun" />
      <path d="M-8 3 Q-4 -3 0 1 T8 1 L7 6 Q0 9 -7 6 Z" className="wd-park-snow" />
    </>
  ),
  monkey: (
    <>
      <circle cx="-5.8" r="2" className="wd-park-face" />
      <circle cx="5.8" r="2" className="wd-park-face" />
      <circle cy="0" r="6.4" className="wd-park-fur" />
      <ellipse cy="1" rx="4.4" ry="4.4" className="wd-park-face" />
      <path d="M-1.7 -.4v.1M1.7 -.4v.1" className="wd-park-dot" />
      <path d="M-1.6 2.6 Q0 4 1.6 2.6" className="wd-park-ink" />
      <circle cx="6.4" cy="-6.4" r="2.6" className="wd-park-snow" />
    </>
  ),
  bear: (
    <>
      <circle cx="-4" cy="-3.6" r="2.3" className="wd-park-fur" />
      <circle cx="4" cy="-3.6" r="2.3" className="wd-park-fur" />
      <circle cy="1" r="5.8" className="wd-park-fur" />
      <ellipse cy="3" rx="2.7" ry="2" className="wd-park-snow" />
      <path d="M-2.2 -.6v.1M2.2 -.6v.1M0 2.4v.1" className="wd-park-dot" />
    </>
  ),
  thrower: (
    <>
      <circle cx="-4.6" cy="-2.6" r="2" className="wd-park-fur" />
      <circle cx="2.6" cy="-2.6" r="2" className="wd-park-fur" />
      <circle cx="-1" cy="2" r="5.2" className="wd-park-fur" />
      <ellipse cx="-1" cy="3.8" rx="2.4" ry="1.8" className="wd-park-snow" />
      <path d="M-3 .8v.1M1 .8v.1M-1 3.2v.1" className="wd-park-dot" />
      <circle cx="6" cy="-6" r="2.8" className="wd-park-snow" />
    </>
  ),
  dash: (
    <>
      <ellipse cx="1" cy="-.6" rx="6" ry="3.4" className="wd-park-fur" />
      <circle cx="-5.6" cy="-1.6" r="3" className="wd-park-fur" />
      <circle cx="-4.4" cy="-4.4" r="1.3" className="wd-park-fur" />
      <path d="M-2.4 1 L-6.6 4.6 M-.6 1.6 L-3.8 5.6 M4.4 1 L7.8 4.8 M2.8 1.6 L5 5.8" stroke="var(--wd-bough)" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M-6.4 -2.2v.1M-8.2 -1v.1" className="wd-park-dot" />
      <path d="M8.6 -4h3M9 -1h3" stroke="var(--wd-white)" strokeWidth="1.2" strokeLinecap="round" />
    </>
  ),
  cubs: (
    <>
      <circle cx="-5" cy="-4.8" r="1.8" className="wd-park-fur" />
      <circle cx="1.4" cy="-4.8" r="1.8" className="wd-park-fur" />
      <circle cx="-1.8" cy="-1" r="4.8" className="wd-park-fur" />
      <ellipse cx="-1.8" cy=".6" rx="2.2" ry="1.6" className="wd-park-snow" />
      <path d="M-3.6 -2v.1M0 -2v.1M-1.8 .2v.1" className="wd-park-dot" />
      <circle cx="2.4" cy="2" r="1.2" className="wd-park-fur" />
      <circle cx="6.8" cy="2" r="1.2" className="wd-park-fur" />
      <circle cx="4.6" cy="4.6" r="3.2" className="wd-park-fur" />
      <path d="M3.4 4v.1M5.8 4v.1M4.6 5.6v.1" className="wd-park-dot" />
    </>
  ),
  fork: (
    <>
      <path d="M0 8 V2 Q0 -2 -5 -4.4 M0 2 Q0 -2 5 -4.4" className="wd-park-trunk" />
      <path d="M-8.6 -5.8 L-3.6 -8 L-4 -2.6 Z M8.6 -5.8 L3.6 -8 L4 -2.6 Z" className="wd-park-hole" />
    </>
  ),
  nap: (
    <>
      <ellipse cx="1.2" cy="4" rx="6.8" ry="3.8" className="wd-park-fur" />
      <circle cx="-7" cy="1.6" r="1.3" className="wd-park-fur" />
      <circle cx="-3" cy="1.6" r="1.3" className="wd-park-fur" />
      <circle cx="-5" cy="4.4" r="3.2" className="wd-park-fur" />
      <path d="M-6.8 4.2h1.2M-4.4 4.2h1.2" className="wd-park-ink" />
      <path d="M0 -8.4 H5.2 L0 -3 H5.2" className="wd-park-ink" />
    </>
  ),
  shake: (
    <>
      <path d="M3 -8.4 L8 4 H-2 Z" className="wd-park-leaf" />
      <path d="M3 -8.4 L5 -3.4 H1 Z" className="wd-park-snow" />
      <path d="M3 4 V8" className="wd-park-trunk" />
      <circle cx="-5.8" cy="1" r="1.3" className="wd-park-fur" />
      <circle cx="-2" cy="1" r="1.3" className="wd-park-fur" />
      <circle cx="-4" cy="4" r="3.4" className="wd-park-fur" />
      <circle cx="-4.6" cy="-5" r="1.7" className="wd-park-snow" />
    </>
  ),
  romp: (
    <>
      <circle cx="-6.4" cy="-2.8" r="1.4" className="wd-park-fur" />
      <circle cx="-2.4" cy="-3.6" r="1.4" className="wd-park-fur" />
      <circle cx="-4" cy=".4" r="3.7" className="wd-park-fur" />
      <circle cx="2.4" cy="-3.6" r="1.4" className="wd-park-fur" />
      <circle cx="6.4" cy="-2.8" r="1.4" className="wd-park-fur" />
      <circle cx="4" cy=".4" r="3.7" className="wd-park-fur" />
      <path d="M-5.2 0v.1M-2.8 -.4v.1M2.8 -.4v.1M5.2 0v.1" className="wd-park-dot" />
      <path d="M-2.4 6.6 L0 4.6 L2.4 6.6 M0 -5.6 V-8 M-2 -5.8 L-3.4 -7.6 M2 -5.8 L3.4 -7.6" className="wd-park-ink" />
    </>
  ),
  pit: (
    <>
      <ellipse cy="1" rx="7.6" ry="4.6" className="wd-park-ice" />
      <ellipse cy="2" rx="5.6" ry="3" className="wd-park-hole" />
    </>
  ),
  jumps: (
    <>
      <path d="M-8 6 L-1 6 L-1 1 Q-3 5 -8 6 Z M2 6 L8 6 L8 2 Q6 5 2 6 Z" className="wd-park-ice" />
      <path d="M-3 0 Q1 -8 5.6 -1.6 M5.8 -5 V-1.4 H2.4" className="wd-park-ink" />
    </>
  ),
  lake: (
    <>
      <path d="M-8 -1 L-3.6 -6 L-.6 -2.6 L2.6 -6.6 L8 -1 Z" className="wd-park-rock" />
      <ellipse cy="2.4" rx="8" ry="4" className="wd-park-ice" />
      <path d="M-4.6 2 L-1 3.4 L1 1.6 L4.6 3" className="wd-park-ink" />
    </>
  ),
  hole: (
    <>
      <path d="M-8 -2 L-2 -6 L6 -5 L8 2 L3 6.4 L-5 6 Z" className="wd-park-ice" />
      <path d="M-4 -1 L0 -3 L4 -1.4 L3.4 2.6 L-1 3.6 L-4.4 2 Z" className="wd-park-hole" />
    </>
  ),
  fish: (
    <>
      <path d="M-7.6 -4 L-3.6 -1.6 Q1 -6.6 7.4 -.4 Q2 4 -3.4 .8 L-7.4 3 L-6.4 -.6 Z" className="wd-park-ice" />
      <path d="M4.2 -1.2v.1" className="wd-park-dot" />
      <path d="M-6 7 Q-3 4.6 0 7 T6 7" className="wd-park-ink" />
    </>
  ),
  lord: (
    <>
      <path d="M-8.4 7 Q-9 -6.6 3 -6.4 Q8 -5.6 8.4 -.6 Q3 -2.6 0 .4 Q-3 3.6 -2.4 7 Z" className="wd-park-hole" />
      <path d="M2 -1.6 Q5 -2.4 8 -1" className="wd-park-ink" />
      <circle cx="4" cy="-4" r="1.3" className="wd-park-snow" />
      <path d="M4.2 -4v.1" className="wd-park-dot" />
      <path d="M-8.6 7.4 Q-5.6 5 -2.8 7.4 T3 7.4 T8.6 7.4" className="wd-park-ink" />
    </>
  ),
  skaters: (
    <>
      {[-4.4, 4.4].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path d="M-3.4 -2 L-3 -7 L0 -4.6 L3 -7 L3.4 -2 L0 3.4 Z" className="wd-park-sun" />
          <path d="M-1.4 -1.6v.1M1.4 -1.6v.1M0 2.4v.1" className="wd-park-dot" />
        </g>
      ))}
      <path d="M-7 6 Q0 3.6 7 6 M-5 8 Q0 6.4 5 8" className="wd-park-ink" />
    </>
  ),
  snowman: (
    <>
      <circle cy="3.4" r="4.6" className="wd-park-snow" />
      <circle cy="-3" r="3.2" className="wd-park-snow" />
      <path d="M-3.6 -5.6 H3.6 L2 -6 V-8.6 H-2 V-6 Z" className="wd-park-hole" />
      <path d="M-1.2 -3.4v.1M1.2 -3.4v.1M0 2v.1M0 4.4v.1" className="wd-park-dot" />
      <path d="M-3 -.6 H3 V.8 H-3 Z" className="wd-park-sun" />
    </>
  ),
  bridge: (
    <>
      <path d="M-9 0 L-6 0 L-4.6 8 L-7 7 Z M9 0 L6 0 L4.6 8 L7 7 Z" className="wd-park-rock" />
      <path d="M-6 0 V-7 M6 0 V-7 M-6 -6.6 Q0 -.6 6 -6.6 M-6 0 Q0 3.4 6 0 M-3 -4.4 V1.2 M0 -3.6 V1.7 M3 -4.4 V1.2" className="wd-park-ink" />
    </>
  ),
  ball: (
    <>
      <path d="M-8.4 -6 L-3 -2.4 M-8.6 -1.4 L-4.6 .6" className="wd-park-ink" />
      <circle cx="1.6" cy="1" r="6" className="wd-park-snow" />
      <path d="M-1.4 -1 Q1 -3.6 4 -2 M.2 4 Q3 5 5 2.4" className="wd-park-ink" />
    </>
  ),
  slide: (
    <>
      <path d="M-8.6 6 L6 -8 L8.6 6 Z" className="wd-park-rock" />
      <circle cx="3.6" cy="-2.4" r="2.6" className="wd-park-snow" />
      <circle cx="-.4" cy="1" r="3.2" className="wd-park-snow" />
      <circle cx="-4.6" cy="4.4" r="3" className="wd-park-snow" />
      <circle cx="2.4" cy="5" r="2.8" className="wd-park-snow" />
    </>
  ),
  eagle: (
    <>
      <path d="M0 -3 Q4 -6.4 9 -4 L7.4 -2 L7 .4 L5 .2 L2 2.6 L2.4 6.4 L0 7.4 L-2.4 6.4 L-2 2.6 L-5 .2 L-7 .4 L-7.4 -2 L-9 -4 Q-4 -6.4 0 -3 Z" className="wd-park-fur" />
      <circle cy="-3.4" r="2" className="wd-park-sun" />
    </>
  ),
  pipe: (
    <>
      <path d="M-8.6 -5 H-6 Q-5.6 4 0 4 Q5.6 4 6 -5 H8.6 V7 H-8.6 Z" className="wd-park-ice" />
      <circle cx="1.4" cy="-1.8" r="2.4" className="wd-park-snow" />
      <path d="M.4 -4 L-.8 -8 M2.2 -4 L3 -8.2 M-2.6 .8 L5 2.4" className="wd-park-ink" />
    </>
  ),
  parade: (
    <>
      <ellipse cx="1.4" cy="1.4" rx="7" ry="3.8" className="wd-park-hole" />
      <ellipse cx="1" cy="3" rx="5.6" ry="2.2" className="wd-park-snow" />
      <circle cx="-5.4" cy="-.6" r="3" className="wd-park-hole" />
      <path d="M-8 -.8 L-10 .4 L-7.6 1 Z" className="wd-park-sun" />
      <path d="M-6 -1.4v.1" stroke="var(--wd-white)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M-8 7.4 H8" className="wd-park-ink" />
    </>
  ),
  champion: (
    <>
      <circle cx="-4.4" cy="-4.4" r="2" className="wd-park-rock" />
      <circle cx="4.4" cy="-4.4" r="2" className="wd-park-rock" />
      <circle r="6" className="wd-park-snow" />
      <path d="M-5.6 -1.8 H5.6 L4.8 1.4 H1 L0 -.4 L-1 1.4 H-4.8 Z" className="wd-park-hole" />
      <path d="M-1.4 3.6 Q.6 4.6 2.2 3" className="wd-park-ink" />
    </>
  ),
  leap: (
    <>
      <path d="M-9 0 L-4.4 1 L-3.4 8 L-8 7 Z M9 3 L4.4 3 L3.4 8 L8 7 Z" className="wd-park-rock" />
      <path d="M-6 -2 Q0 -10 5.4 -1.4 M5.8 -5.2 V-1 H1.8" className="wd-park-ink" />
    </>
  ),
  deer: (
    <>
      <path d="M-1.6 -2 L-4.6 -4.4 L-6.8 -8 M-4.6 -4.4 L-7.4 -4.2 M1.6 -2 L4.6 -4.4 L6.8 -8 M4.6 -4.4 L7.4 -4.2" className="wd-park-ink" />
      <path d="M-3 -2.4 H3 L2 4.6 Q0 7.4 -2 4.6 Z M-3 -1.6 L-6 -.2 L-3 .6 Z M3 -1.6 L6 -.2 L3 .6 Z" className="wd-park-fur" />
      <circle cy="5" r="1.7" className="wd-park-sun" />
      <path d="M-1.4 .4v.1M1.4 .4v.1" className="wd-park-dot" />
    </>
  ),
  sleigh: (
    <>
      <circle cx="-1.6" cy="-4.4" r="3" className="wd-park-snow" />
      <path d="M-6.6 -4.6 V3 H4.4 Q6.6 1.6 6.4 -1.6 H1 Q-1 -1.6 -2.6 -4.6 Z" className="wd-park-sun" />
      <path d="M-7 6.4 H5 Q8.4 6.2 8 3 M-4 3 V6.4 M3 3 V6.4" className="wd-park-ink" />
    </>
  ),
};

/** The sign of a ride, drawn round (0, 0), 22 across. */
export function RideSign({ ride }: { ride: Ride }) {
  return (
    <>
      <circle r="10.5" className="wd-park-sign" />
      {signs[ride]}
    </>
  );
}

const wheel = { x: 346, y: 172, r: 27 };
const around = Array.from({ length: 8 }, (_, i) => {
  const a = ((i + 0.5) * Math.PI) / 4;
  return { x: wheel.x + wheel.r * Math.cos(a), y: wheel.y + wheel.r * Math.sin(a) };
});
const flags = Array.from({ length: 20 }, (_, i) => {
  // Two swags of bunting, from one side to the other.
  const t = ((i % 10) + 0.5) / 10;
  return { x: i * 20 + 10, y: 3 + 44 * t * (1 - t) };
});

export function ParkScenery() {
  return (
    <g>
      <path className="wd-map-far" d="M0 128 L70 84 L120 112 L176 62 L250 100 L318 66 L400 118 L400 240 L0 240 Z" />
      <path className="wd-map-near" d="M0 178 L44 142 L88 156 L146 96 L188 48 L206 60 L222 50 L276 116 L310 104 L356 146 L400 132 L400 240 L0 240 Z" />
      <path className="wd-park-shade" d="M188 48 L206 60 L222 50 L276 116 L248 108 L238 128 L216 96 L206 112 L198 84 Z M310 104 L356 146 L332 142 L322 152 Z M44 142 L60 147 L52 162 Z" />
      <path className="wd-map-valley" d="M0 216 C 110 200, 250 226, 400 204 L400 240 L0 240 Z" />
      {/* The gondola to the top. */}
      <path className="wd-park-cable" d="M292 206 L216 56" />
      <path className="wd-park-frame" d="M286 212 V204 H298 V212 M212 62 V54 H221" />
      {cabins.map((c, i) => (
        <g key={c} transform={`translate(${282 - i * 19.2} ${186.3 - i * 38})`}>
          <path className="wd-park-cable" d="M0 0 V5" />
          <rect x="-5" y="5" width="10" height="8" rx="2.4" data-paint={c} />
          <rect x="-3.2" y="6.6" width="6.4" height="2.8" rx="0.8" className="wd-park-snow" />
        </g>
      ))}
      {/* The big wheel. */}
      <path className="wd-park-frame" d={`M${wheel.x - 15} 211 L${wheel.x} ${wheel.y} L${wheel.x + 15} 211`} />
      <circle className="wd-park-rim" cx={wheel.x} cy={wheel.y} r={wheel.r} />
      {around.map((p, i) => (
        <g key={i}>
          <path className="wd-park-cable" d={`M${wheel.x} ${wheel.y} L${p.x} ${p.y}`} />
          <circle cx={p.x} cy={p.y} r="4.6" data-paint={cabins[i % 4]} />
        </g>
      ))}
      <circle cx={wheel.x} cy={wheel.y} r="4" data-paint="coral" />
      {/* Bunting along the top. */}
      <path className="wd-park-cable" d="M0 3 Q100 25 200 3 Q300 25 400 3" />
      {flags.map((f, i) => (
        <path key={i} d={`M${f.x - 6} ${f.y} h12 l-6 11 Z`} data-paint={cabins[i % 4]} />
      ))}
    </g>
  );
}
