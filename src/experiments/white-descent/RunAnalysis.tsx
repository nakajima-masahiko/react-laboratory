import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Course } from "./courses";
import type { Tape } from "./ghost";
import { rateOf } from "./pace";
import {
  gapAt,
  ridden,
  seconds,
  sections,
  traceOf,
  underAt,
  underNames,
  verdict,
  type Trace,
} from "./analysis";

// The finished race on the course's map (#154): against the best run before
// it, by speed, or by the snow under the skis. The slider, or a finger on either picture, reads it off.
type Show = "gap" | "speed" | "snow";
// Slow to fast, one hue.
const ramp = ["#84b9f3", "#519ced", "#257de0", "#1757ac", "#0c3a78"];
const STEP = 10;

export function RunAnalysis({
  course,
  tape,
  before,
  onClose,
}: {
  course: Course;
  tape: Tape;
  // The best run before this one, if there was any.
  before: Tape | null;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [show, setShow] = useState<Show>(before ? "gap" : "speed");
  const [z, setZ] = useState<number | null>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => from?.focus();
  }, []);
  useEffect(() => {
    const el = paper.current!;
    const seen = new ResizeObserver(() => setWidth(Math.max(200, Math.round(el.clientWidth))));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const run = useMemo(() => traceOf(tape, rateOf(course)), [tape, course]);
  const best = useMemo(() => before && traceOf(before, rateOf(course)), [before, course]);
  const parts = useMemo(() => sections(course, run, best), [course, run, best]);
  const snow = useMemo(() => ridden(course, tape), [course, tape]);
  const ways = useMemo(() => {
    const out: number[] = [];
    for (let at = 0; at < course.length; at += STEP) out.push(at);
    return [...out, course.length];
  }, [course]);
  const fastest = useMemo(() => Math.max(...ways.map((w) => run.at(w).speed)), [ways, run]);
  const slowest = fastest * 0.5;

  const tall = Math.round(Math.max(92, Math.min(150, width * 0.24)));
  const X = (at: number) => 6 + (at / course.length) * (width - 12);
  // Drawn wider than it is, or left and right could not be told apart.
  const wide = useMemo(
    () =>
      Math.max(
        20,
        ...course.gates.map((g) => Math.abs(g.x) + g.half),
        ...ways.flatMap((w) => [Math.abs(run.at(w).x), best ? Math.abs(best.at(w).x) : 0]),
      ),
    [course, ways, run, best],
  );
  const Y = (x: number) => tall / 2 + (x / wide) * (tall / 2 - 17);
  const path = (t: Trace, from = 0, to = course.length) =>
    [from, ...ways.filter((w) => w > from && w < to), to]
      .map((w) => `${X(w).toFixed(1)},${Y(t.at(w).x).toFixed(1)}`)
      .join(" ");
  const tone = (speed: number) =>
    ramp[Math.max(0, Math.min(4, Math.floor(((speed - slowest) / (fastest - slowest || 1)) * 5)))];

  // The graph under the map, on the same way down the course.
  const high = 122;
  const gaps = best ? ways.map((w) => gapAt(run, best, w)) : [];
  const values =
    show === "gap"
      ? gaps
      : ways.flatMap((w) => [run.at(w).speed * 3.6, best ? best.at(w).speed * 3.6 : 0]);
  const range = [Math.min(0, ...values), Math.max(show === "gap" ? 0.5 : 10, ...values)];
  const span = range[1] - range[0];
  const step = [0.5, 1, 2, 5, 10, 25, 50, 100, 250].find((s) => span / s <= 4) ?? 500;
  const ticks: number[] = [];
  for (let t = Math.ceil(range[0] / step); t * step <= range[1]; t++) ticks.push(t * step);
  const V = (v: number) => 18 + ((range[1] - v) / span) * (high - 26);
  const line = (f: (w: number, i: number) => number) =>
    ways.map((w, i) => `${X(w).toFixed(1)},${V(f(w, i)).toFixed(1)}`).join(" ");

  const ranked = [...parts].sort((a, b) => (b.lost ?? 0) - (a.lost ?? 0));
  const lost = ranked.filter((p) => verdict(p.lost) === "lost").slice(0, 3);
  const bySpeed = [...parts].sort((a, b) => a.speed - b.speed);
  const end = best ? run.time - best.time : 0;
  const most = snow.totals
    .filter((t) => t.under !== "air")
    .reduce((a, b) => (b.way > a.way ? b : a));
  const percent = (share: number) => (share < 0.01 ? "1%未満" : `${Math.round(share * 100)}%`);
  const here = z === null ? null : run.at(z);
  const read = (e: PointerEvent<SVGSVGElement>) => {
    if (e.type === "pointermove" && e.pointerType !== "mouse" && !e.buttons) return;
    const box = e.currentTarget.getBoundingClientRect();
    const f = (e.clientX - box.left - 6) / (box.width - 12);
    setZ(Math.round(Math.max(0, Math.min(1, f)) * course.length));
  };
  const keys = (e: KeyboardEvent) => {
    // The game's own keys rest while this is open.
    e.stopPropagation();
    if (e.key === "Escape") onClose();
  };
  const cursor = (h: number) =>
    z !== null && <line className="wd-an-here" x1={X(z)} x2={X(z)} y1={0} y2={h} />;
  return (
    <div
      className="wd-map"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wd-analysis-title"
      data-testid="wd-analysis"
      onKeyDown={keys}
    >
      <div className="wd-map-card wd-an">
        <header>
          <h2 id="wd-analysis-title">滑りの分析</h2>
          <button ref={close} className="wd-map-close" onClick={onClose} aria-label="閉じる">
            ×
          </button>
        </header>
        <div className="wd-an-tabs" role="group" aria-label="表示">
          {best && (
            <button aria-pressed={show === "gap"} onClick={() => setShow("gap")}>
              ベストとの差
            </button>
          )}
          <button aria-pressed={show === "speed"} onClick={() => setShow("speed")}>
            速さ
          </button>
          <button aria-pressed={show === "snow"} onClick={() => setShow("snow")}>
            雪の種類
          </button>
        </div>
        <p data-testid="wd-an-note">
          {show === "gap" ? (
            <>
              {lost.length > 0 ? (
                <>
                  <b>ゲート {lost[0].name}</b> で一番遅れました（
                  <b>{seconds(lost[0].lost!)} 秒</b>）。
                </>
              ) : (
                "遅れた区間はありません。"
              )}
              ゴールでは {seconds(end)} 秒。
            </>
          ) : show === "snow" ? (
            <>
              一番長く滑った雪は <b>{underNames[most.under]}</b>（全体の{" "}
              <b>{percent(most.share)}</b>、平均 {Math.round(most.speed)} km/h）。
            </>
          ) : (
            <>
              一番速い区間は <b>ゲート {bySpeed.at(-1)!.name}</b>（平均{" "}
              {Math.round(bySpeed.at(-1)!.speed)} km/h）、スタート直後を除いて一番遅い区間は{" "}
              <b>ゲート {bySpeed.find((p) => p.from > 0)!.name}</b>（
              {Math.round(bySpeed.find((p) => p.from > 0)!.speed)} km/h）。
            </>
          )}
        </p>
        <div ref={paper}>
          <svg
            className="wd-an-map"
            data-testid="wd-an-map"
            viewBox={`0 0 ${width} ${tall}`}
            role="img"
            aria-label="通ったライン。左がスタート、右がゴール"
            onPointerDown={read}
            onPointerMove={read}
          >
            {course.gates.map((g, i) => (
              <g key={g.z} className="wd-an-gate">
                <line x1={X(g.z)} x2={X(g.z)} y1={Y(g.x - g.half)} y2={Y(g.x + g.half)} />
                {/* Numbers on the free side, clear of the line. */}
                <text x={X(g.z)} y={g.x > 0 ? 11 : tall - 4}>
                  {i + 1}
                </text>
              </g>
            ))}
            {show === "gap"
              ? parts.map((p) => (
                  <polyline
                    key={p.from}
                    className="wd-an-run"
                    data-verdict={verdict(p.lost)}
                    points={path(run, p.from, p.to)}
                  />
                ))
              : show === "snow"
                ? snow.spans.map((s) => (
                    <polyline
                      key={s.from}
                      className="wd-an-run"
                      data-under={s.under}
                      points={path(run, s.from, s.to)}
                    />
                  ))
              : ways.slice(1).map((w, i) => (
                  <polyline
                    key={w}
                    className="wd-an-run"
                    style={{ stroke: tone(run.at((w + ways[i]) / 2).speed) }}
                    points={path(run, ways[i], w)}
                  />
                ))}
            {best && <polyline className="wd-an-best" points={path(best)} />}
            {cursor(tall)}
            {here && <circle className="wd-an-dot" cx={X(z!)} cy={Y(here.x)} r={5} />}
          </svg>
          {show === "snow" && (
            <div className="wd-an-share" aria-hidden="true">
              {snow.totals.map((t) => (
                <i key={t.under} data-under={t.under} style={{ flexGrow: t.way }} />
              ))}
            </div>
          )}
          <div className="wd-an-key" data-testid="wd-an-key">
            {show === "gap" ? (
              <>
                <span data-verdict="lost">遅れた</span>
                <span data-verdict="even">ほぼ同じ</span>
                <span data-verdict="won">速かった</span>
              </>
            ) : show === "snow" ? (
              snow.totals.map((t) => (
                <span key={t.under} data-under={t.under}>
                  {underNames[t.under]} {percent(t.share)}
                </span>
              ))
            ) : (
              <em>
                遅い
                {ramp.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
                速い
              </em>
            )}
            {best && <span data-verdict="best">これまでのベスト</span>}
          </div>
          <h3>{show === "gap" ? "ベストとの差（上ほど遅れ）" : "速さ"}</h3>
          <svg
            className="wd-an-graph"
            viewBox={`0 0 ${width} ${high}`}
            role="img"
            aria-label={show === "gap" ? "ベストとの差の移り変わり" : "速さの移り変わり"}
            onPointerDown={read}
            onPointerMove={read}
          >
            {show === "gap" ? (
              <>
                <polygon points={`${X(0)},${V(0)} ${line((_, i) => gaps[i])} ${X(course.length)},${V(0)}`} />
                <polyline className="wd-an-gap" points={line((_, i) => gaps[i])} />
              </>
            ) : (
              <>
                {best && <polyline className="wd-an-best" points={line((w) => best.at(w).speed * 3.6)} />}
                {show === "speed" ? (
                  <polyline className="wd-an-speed" points={line((w) => run.at(w).speed * 3.6)} />
                ) : (
                  snow.spans.map((s) => (
                    <polyline
                      key={s.from}
                      className="wd-an-speed"
                      data-under={s.under}
                      points={[s.from, ...ways.filter((w) => w > s.from && w < s.to), s.to]
                        .map((w) => `${X(w).toFixed(1)},${V(run.at(w).speed * 3.6).toFixed(1)}`)
                        .join(" ")}
                    />
                  ))
                )}
              </>
            )}
            {ticks.map((t) => (
              <g key={t} className="wd-an-tick" data-zero={t === 0}>
                <line x1={X(0)} x2={X(course.length)} y1={V(t)} y2={V(t)} />
                <text x={X(0) + 2} y={V(t) - 3}>
                  {show !== "gap" ? `${t}${t ? " km/h" : ""}` : t ? `${t > 0 ? "+" : "−"}${Math.abs(t)} 秒` : "同じ"}
                </text>
              </g>
            ))}
            {cursor(high)}
          </svg>
          <input
            type="range"
            min={0}
            max={course.length}
            step={STEP}
            value={z ?? 0}
            aria-label="コース上の位置"
            aria-valuetext={`${z ?? 0} m`}
            onChange={(e) => setZ(Number(e.target.value))}
          />
          <p className="wd-an-read" data-testid="wd-an-read" aria-live="polite">
            {here ? (
              <>
                <b>{z} m</b>
                <span>{Math.round(here.speed * 3.6)} km/h</span>
                <span>{underNames[underAt(snow, z!)]}</span>
                {best && (
                  <>
                    <span>ベスト {Math.round(best.at(z!).speed * 3.6)} km/h</span>
                    <span>差 {seconds(gapAt(run, best, z!))} 秒</span>
                  </>
                )}
              </>
            ) : (
              "地図やグラフをなぞると、その場所の速さと雪が出ます。"
            )}
          </p>
        </div>
        {show === "gap" && lost.length > 0 && (
          <>
            <h3>見直すとよい区間</h3>
            <ul className="wd-an-list">
              {lost.map((p) => (
                <li key={p.from}>
                  <button
                    onClick={() => {
                      setZ(Math.round((p.from + p.to) / 2));
                      paper.current?.scrollIntoView({ block: "start" });
                    }}
                  >
                    <span>ゲート {p.name}</span>
                    <b>{seconds(p.lost!)} 秒</b>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {show === "snow" && (
          <table data-testid="wd-an-snow">
            <thead>
              <tr>
                <th scope="col">雪</th>
                <th scope="col">距離</th>
                <th scope="col">時間</th>
                <th scope="col">平均の速さ</th>
              </tr>
            </thead>
            <tbody>
              {snow.totals.map((t) => (
                <tr key={t.under}>
                  <th scope="row">{underNames[t.under]}</th>
                  <td>{Math.round(t.way)} m</td>
                  <td>{t.time.toFixed(1)} 秒</td>
                  <td>{Math.round(t.speed)} km/h</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <details className="wd-an-all">
          <summary>すべての区間</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">ゲート</th>
                <th scope="col">平均の速さ</th>
                {best && <th scope="col">ベスト</th>}
                {best && <th scope="col">差</th>}
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => (
                <tr key={p.from}>
                  <th scope="row">{p.name}</th>
                  <td>{Math.round(p.speed)} km/h</td>
                  {p.best !== null && <td>{Math.round(p.best)} km/h</td>}
                  {p.lost !== null && <td>{seconds(p.lost)} 秒</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <small>
          タイムは滑走時間で、ゲート不通過の加算は含みません。
        </small>
      </div>
    </div>
  );
}
