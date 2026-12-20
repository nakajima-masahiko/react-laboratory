import { useEffect, useRef, type KeyboardEvent } from "react";
import { courses, type Course, type CourseId } from "./courses";
import { loadBest } from "./records";

// The course map (#153 phase 3): every course on one mountain, its line
// drawn in the piste colour of its level, with the numbers and the best run
// beside it. Tapping a line or a card picks that course.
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
  "alpine-express": "M300 26 C 306 90, 318 150, 312 230",
};

export function CourseMap({
  current,
  onPick,
  onClose,
}: {
  current: CourseId;
  onPick: (id: CourseId) => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    return () => before?.focus();
  }, []);
  const pick = (id: CourseId) => (id === current ? onClose() : onPick(id));
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    onClose();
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
          <button className="wd-map-close" onClick={onClose} aria-label="閉じる">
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
              onClick={() => pick(c.id)}
            >
              <path d={lines[c.id]} className="wd-map-hit" />
              <path d={lines[c.id]} stroke={colour[c.difficulty]} className="wd-map-run" />
            </g>
          ))}
          {courses.map((c) => {
            const [x, y] = lines[c.id].slice(1).split(/[ ,]/).map(Number);
            return (
              <text key={c.id} x={x} y={y - 7} className="wd-map-label" textAnchor="middle">
                {c.name}
              </text>
            );
          })}
        </svg>
        <ul className="wd-map-list">
          {courses.map((c, i) => {
            const best = loadBest(c);
            return (
              <li key={c.id}>
                <button
                  ref={i === 0 ? first : undefined}
                  aria-pressed={c.id === current}
                  data-testid={`wd-course-${c.id}`}
                  onClick={() => pick(c.id)}
                >
                  <i style={{ background: colour[c.difficulty] }} aria-hidden="true" />
                  <b>{c.name}</b>
                  <small>
                    {c.difficulty} · {c.stats.km} km · {c.stats.drop} m · ~{c.stats.seconds} 秒
                  </small>
                  <span>{c.note}</span>
                  <em>{best ? `自己ベスト ${best.score.toFixed(2)} 秒` : "記録なし"}</em>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
