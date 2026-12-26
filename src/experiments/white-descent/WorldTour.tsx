import { alpine as p } from "./palette";

/** The drawing behind the courses of the world tour: the lone peak of the
 *  Alps, the red train on its viaduct, and the village with the church. */
export function WorldScenery() {
  const chalet = (x: number, y: number, size = 1) => (
    <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M-8 0 V-8 L0 -14 L8 -8 V0 Z" fill={p.chalet} />
      <path d="M-12 -5 L0 -15 L12 -5 L12 -9 L0 -19 L-12 -9 Z" fill={p.white} stroke={p.frost} strokeWidth="0.6" />
      <path d="M-4.5 -6 h3 v3 h-3 Z M1.5 -6 h3 v3 h-3 Z" fill={p.lamplight} />
    </g>
  );
  const fir = (x: number, y: number) => <path key={x} d={`M${x} ${y - 15} l6 15 h-12 Z`} fill={p.pine} />;
  // The viaduct: a wall with round arches cut out of it.
  const bays = Array.from({ length: 7 }, (_, i) => 6 + i * 26);
  const arches = bays.map((x) => `M${x} 178 V152 a9 9 0 0 1 18 0 V178 Z`).join(" ");
  const cars = [40, 76, 112];
  return (
    <>
      <path d="M0 132 L44 92 L84 120 L128 84 L176 126 L0 170 Z M400 128 L356 84 L318 116 L286 96 L250 130 L400 170 Z" fill={p.frost} />
      {/* The peak: a lit face, a shaded one, and snow on both. */}
      <path d="M130 152 L176 92 L196 34 L212 12 L220 24 L214 60 L222 152 Z" fill="#a58f86" />
      <path d="M212 12 L220 24 L236 62 L258 100 L304 152 L222 152 L214 60 L220 24 Z" fill={p.cragDark} />
      <path d="M196 34 L212 12 L220 24 L215 48 L204 44 L198 58 Z M176 92 L188 80 L196 98 L208 84 L218 116 L196 112 L182 126 L160 113 Z" fill={p.white} />
      <path d="M220 24 L236 62 L228 60 L224 76 L215 54 Z M258 100 L246 98 L240 112 L226 98 L220 122 L250 128 L276 121 Z" fill={p.frost} />
      <path d="M0 162 C 70 146, 128 142, 200 134 S 330 146, 400 138 V240 H0 Z" fill={p.white} />
      <path d={`M0 134 H186 V178 H0 Z ${arches}`} fillRule="evenodd" fill={p.masonry} />
      <path d="M0 132 H188 V136 H0 Z" fill={p.masonryDark} />
      {cars.map((x, i) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path d={i === 2 ? "M0 117 H27 L34 124 V131 H0 Z" : "M0 117 H34 V131 H0 Z"} fill={p.railRed} />
          <path d="M1 115 H27 V117.5 H1 Z" fill={p.white} />
          <path d="M4 120 h5 v5 h-5 Z M12 120 h5 v5 h-5 Z M20 120 h5 v5 h-5 Z" fill={p.lamplight} />
        </g>
      ))}
      <path d="M0 178 C 80 168, 140 186, 200 180 S 320 168, 400 182 V240 H0 Z" fill={p.snow} />
      {[262, 280, 366, 384].map((x, i) => fir(x, 166 + (i % 2) * 6))}
      {[18, 36, 150].map((x, i) => fir(x, 208 + (i % 2) * 8))}
      <g>
        <path d="M318 214 V178 L325 154 L332 178 V214 Z" fill={p.white} stroke={p.frost} />
        <path d="M317 180 L325 150 L333 180 Z" fill={p.cragDark} />
        <path d="M332 196 L346 188 L360 196 V214 H332 Z" fill={p.white} stroke={p.frost} />
        <path d="M330 197 L346 186 L363 198 V194 L346 182 L330 193 Z" fill={p.cragDark} />
      </g>
      {[[284, 216, 1], [306, 232, 1.1], [352, 234, 1.15], [382, 218, 1], [84, 224, 1.1], [116, 232, 0.95]].map(([x, y, k]) => chalet(x, y, k))}
    </>
  );
}
