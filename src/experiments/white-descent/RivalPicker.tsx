import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Course } from "./courses";
import { forecast, rivalOrder, rivals, type RivalId } from "./rivals";
import { paces } from "./pace";
import { weathers } from "./weather";

// Who to ski with (#153 phase 5): any of the AI skiers and the ghost of the
// best run, each switched on and off. The times are those of the very runs
// they will ski on this course, in this weather.
export function RivalPicker({
  course,
  seed,
  chosen,
  ghost,
  tape,
  onChange,
  onClose,
}: {
  course: Course;
  seed: number;
  chosen: readonly RivalId[];
  ghost: boolean;
  // The best score that has a ghost, if any.
  tape: number | null;
  onChange: (rivals: RivalId[], ghost: boolean) => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    return () => before?.focus();
  }, []);
  // Worked out one at a time, so the dialog is up at once on a slow phone.
  const [times, setTimes] = useState<Partial<Record<RivalId, number>>>({});
  useEffect(() => {
    let left = [...rivalOrder],
      timer = 0;
    const next = () => {
      const [id, ...rest] = left;
      const end = forecast(id, course, seed);
      if (end) setTimes((t) => ({ ...t, [id]: end.score }));
      left = rest;
      if (left.length) timer = window.setTimeout(next, 16);
    };
    timer = window.setTimeout(next, 16);
    return () => clearTimeout(timer);
  }, [course, seed]);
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
      aria-labelledby="wd-rivals-title"
      data-testid="wd-rivals"
      onKeyDown={keys}
    >
      <div className="wd-map-card wd-rival-card">
        <header>
          <h2 id="wd-rivals-title">一緒に滑る相手</h2>
          <button className="wd-map-close" onClick={onClose} aria-label="閉じる">
            ×
          </button>
        </header>
        <p>
          {course.name} · {weathers[course.weather ?? "clear"].label}
          {course.pace && ` · ${paces[course.pace].label}`}
          。同じ雪、同じ物理で滑ります。{course.pipe ? "相手も動物にぶつかると減速します。タイムはぶつからなかったときの目安です。" : "ぶつかることはありません。"}
        </p>
        <ul className="wd-map-list">
          {rivalOrder.map((id, i) => {
            const r = rivals[id];
            const time = times[id];
            return (
              <li key={id}>
                <button
                  ref={i === 0 ? first : undefined}
                  aria-pressed={chosen.includes(id)}
                  data-testid={`wd-rival-${id}`}
                  onClick={() =>
                    onChange(
                      rivalOrder.filter((o) => chosen.includes(o) !== (o === id)),
                      ghost,
                    )
                  }
                >
                  <i style={{ background: r.colour }} aria-hidden="true" />
                  <b>{r.name}</b>
                  <small>{r.note}</small>
                  <em>{time === undefined ? "計算中…" : `${time.toFixed(2)} 秒`}</em>
                </button>
              </li>
            );
          })}
          <li>
            <button
              aria-pressed={ghost}
              data-testid="wd-rival-ghost"
              onClick={() => onChange([...chosen], !ghost)}
            >
              <i style={{ background: "#8fd0ff" }} aria-hidden="true" />
              <b>ゴースト</b>
              <small>自己ベストの自分</small>
              <em>
                {tape === null
                  ? "次に自己ベストを出すと現れます"
                  : `${tape.toFixed(2)} 秒`}
              </em>
            </button>
          </li>
        </ul>
        <button className="wd-primary" onClick={onClose}>
          決定
        </button>
      </div>
    </div>
  );
}
