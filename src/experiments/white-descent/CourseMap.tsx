import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { courses, type Course, type CourseId } from "./courses";
import { loadBest, loadSights } from "./records";
import { conditions, weatherOrder, weathers, type Weather } from "./weather";

// The course map (#153 phase 3): every course on one mountain, its line
// drawn in the piste colour of its level, with the numbers and the best run
// beside it. Tapping a line or a card picks that course, in the condition
// chosen above the list (phase 4). Closing keeps a changed condition.
const colour: Record<Course["difficulty"], string> = {
  初級: "#2e9d62",
  中級: "#2f6fd0",
  上級: "#d23c3c",
};
// Where each course runs on the drawing (viewBox 400 x 240): from its
// start near the ridge to its finish in the valley.
const lines: Record<CourseId, string> = {
  "snow-garden": "M66 112 C 82 140, 56 168, 78 196 S 70 222, 92 230",
  "white-forest": "M150 70 L 136 96 L 162 120 L 136 146 L 162 172 L 140 200 L 156 228",
  "north-ridge": "M218 38 C 236 80, 200 118, 222 158 S 206 210, 226 230",
  "frozen-canyon":
    "M362 74 C 384 92, 340 104, 362 122 S 384 150, 360 164 S 344 190, 366 202 S 372 222, 360 230",
  "heavens-edge": "M258 60 C 268 84, 246 104, 262 126 S 246 160, 264 180 S 254 214, 268 230",
  "secret-valley": "M20 146 C 34 158, 12 172, 26 186 S 16 212, 30 226",
  "bear-hollow": "M388 150 C 398 166, 378 180, 390 196 S 380 220, 392 232",
  "mirror-lake": "M112 128 C 122 146, 98 158, 114 176 S 104 208, 116 232",
  "alpine-express": "M300 26 C 306 90, 318 150, 312 230",
};

export function CourseMap({
  current,
  weather: before,
  onPick,
  onClose,
}: {
  current: CourseId;
  weather: Weather;
  onPick: (id: CourseId, weather: Weather) => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    return () => before?.focus();
  }, []);
  const [found] = useState(loadSights);
  const [weather, setWeather] = useState(before);
  const pick = (id: CourseId) =>
    id === current && weather === before ? onClose() : onPick(id, weather);
  const close = () => pick(current);
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    close();
  };
  return (
    <div
      className="wd-map"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wd-map-title"
      data-testid="wd-map"
      onKeyDown={keys}
    >
      <div className="wd-map-card">
        <header>
          <h2 id="wd-map-title">コースマップ</h2>
          <button className="wd-map-close" onClick={close} aria-label="閉じる">
            ×
          </button>
        </header>
        <svg viewBox="0 0 400 240" aria-hidden="true" className="wd-map-art">
          <path className="wd-map-far" d="M0 120 L60 70 L110 96 L190 20 L250 64 L300 12 L360 70 L400 50 L400 240 L0 240 Z" />
          <path className="wd-map-near" d="M0 160 L50 104 L120 66 L170 100 L220 30 L270 84 L310 22 L370 110 L400 96 L400 240 L0 240 Z" />
          <path className="wd-map-valley" d="M0 214 C 120 200, 260 226, 400 206 L400 240 L0 240 Z" />
          {courses.map((c) => (
            <g
              key={c.id}
              className="wd-map-line"
              data-current={c.id === current}
              data-secret={c.secret}
              onClick={() => pick(c.id)}
            >
              <path d={lines[c.id]} className="wd-map-hit" />
              <path d={lines[c.id]} stroke={colour[c.difficulty]} className="wd-map-run" />
            </g>
          ))}
          {courses.map((c) => {
            const [x, y] = lines[c.id].slice(1).split(/[ ,]/).map(Number);
            return (
              <text key={c.id} x={Math.max(48, Math.min(x, 346))} y={y - 7} className="wd-map-label" textAnchor="middle">
                {c.name}
              </text>
            );
          })}
        </svg>
        <div className="wd-weather">
          <div role="group" aria-label="天候">
            {weatherOrder.map((w) => (
              <button
                key={w}
                aria-pressed={w === weather}
                data-testid={`wd-weather-${w}`}
                onClick={() => setWeather(w)}
              >
                {weathers[w].label}
              </button>
            ))}
          </div>
          <p role="status">{weathers[weather].note}。記録は天候ごとに残ります。</p>
        </div>
        <ul className="wd-map-list">
          {courses.map((c, i) => {
            const best = loadBest(conditions(c, weather));
            return (
              <li key={c.id}>
                <button
                  ref={i === 0 ? first : undefined}
                  aria-pressed={c.id === current}
                  data-testid={`wd-course-${c.id}`}
                  onClick={() => pick(c.id)}
                >
                  <i style={{ background: colour[c.difficulty] }} aria-hidden="true" />
                  <b>
                    {c.name}
                    {c.secret && <mark>裏</mark>}
                  </b>
                  <small>
                    {c.difficulty} · {c.stats.km} km · {c.stats.drop} m · ~{c.stats.seconds} 秒
                  </small>
                  <span>{c.note}</span>
                  <em>
                    {best ? `自己ベスト ${best.score.toFixed(2)} 秒` : "記録なし"} · 発見{" "}
                    {c.sights.filter((s) => found.includes(s.id)).length}/{c.sights.length}
                  </em>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
