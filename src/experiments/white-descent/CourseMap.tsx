import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { courses, type Course, type CourseId } from "./courses";
import { loadBest, loadSights } from "./records";
import { conditions, weatherOrder, weathers, type Weather } from "./weather";
import { paced, paceOrder, paces, type Pace } from "./pace";
import { rides, stops } from "./secret-park";
import { ParkScenery, RideSign } from "./SecretPark";
import { CupList } from "./Cups";
import type { CupId } from "./cups";
import { DailyCard, StampBook, StampRow } from "./Goals";
import { loadCups, loadStamps } from "./progress";
import type { WearId } from "./goals";
import { WorldScenery } from "./WorldTour";

// The course map (#153 phase 3): every course on one mountain, its line
// drawn in the piste colour of its level, with the numbers and the best run
// beside it. Tapping a line or a card picks that course, in the condition
// chosen above the list (phase 4). Closing keeps a changed condition.
// Courses marked secret are kept off that mountain: they have one of their
// own under the list, a snow park with their rides on it (secret-park.ts).
// So have the courses of the world tour, between the two (WorldTour.tsx).
const colour: Record<Course["difficulty"], string> = {
  初級: "#2e9d62",
  中級: "#2f6fd0",
  上級: "#d23c3c",
};
// Where each course runs on its drawing (viewBox 400 x 240): from its start
// near the ridge to its finish in the valley. The secret courses share the
// drawing of the park, so theirs may cross those of the open ones here.
const lines: Record<CourseId, string> = {
  "snow-garden": "M66 112 C 82 140, 56 168, 78 196 S 70 222, 92 230",
  "white-forest": "M150 70 L 136 96 L 162 120 L 136 146 L 162 172 L 140 200 L 156 228",
  "north-ridge": "M218 38 C 236 80, 200 118, 222 158 S 206 210, 226 230",
  "frozen-canyon":
    "M362 74 C 384 92, 340 104, 362 122 S 384 150, 360 164 S 344 190, 366 202 S 372 222, 360 230",
  "heavens-edge": "M258 60 C 268 84, 246 104, 262 126 S 246 160, 264 180 S 254 214, 268 230",
  "secret-valley": "M172 78 C 190 96, 140 108, 150 126 S 96 142, 104 168 S 64 196, 88 228",
  "bear-hollow": "M241 107 C 241 111, 241 112, 241 116 241 122, 221 122, 221 128 221 133, 241 134, 241 139 241 145, 221 145, 221 151 221 156, 241 157, 241 162 241 168, 221 168, 221 174 221 180, 241 180, 241 186 241 191, 221 192, 221 197 221 203, 241 203, 241 209 241 214, 221 215, 221 220 221 227, 230 227, 230 234",
  "mirror-lake": "M46 144 C 60 160, 30 168, 38 182 S 56 200, 42 212 S 28 222, 34 232",
  "reindeer-pass": "M322 130 C 308 138, 290 150, 296 166 S 312 184, 302 200 S 296 220, 306 232",
  "avalanche-run": "M165 167 C 184 172, 158 177, 158 185 S 178 188, 176 195 S 159 199, 160 207 S 175 213, 172 222 S 166 230, 174 235",
  "aurora-pipe": "M116 176 C 130 182, 110 188, 122 196 S 142 206, 128 214 S 116 226, 128 234",
  "alpen-bahn": "M122 154 C 144 166, 98 178, 120 194 S 134 220, 120 234",
  "snow-shrine": "M280 154 C 262 170, 302 182, 280 200 S 270 222, 284 234",
  "fjord-run": "M48 136 C 66 154, 30 170, 48 190 S 58 216, 46 234",
  "prayer-ridge": "M200 136 C 182 154, 220 170, 202 190 S 194 218, 204 234",
  "ember-run": "M346 136 C 330 154, 366 170, 348 190 S 338 216, 352 234",
  "alpine-express": "M300 26 C 306 90, 318 150, 312 230",
};

const open = courses.filter((c) => !c.secret && !c.world);
const world = courses.filter((c) => c.world);
const secret = courses.filter((c) => c.secret);

/** The lines of some courses on a drawing, and their names above them. */
function Lines({
  of,
  current,
  onPick,
}: {
  of: Course[];
  current: CourseId;
  onPick: (id: CourseId) => void;
}) {
  return (
    <>
      {of.map((c) => (
        <g
          key={c.id}
          className="wd-map-line"
          data-current={c.id === current}
          data-secret={c.secret}
          onClick={() => onPick(c.id)}
        >
          <path d={lines[c.id]} className="wd-map-hit" />
          {c.secret && <path d={lines[c.id]} className="wd-park-ties" />}
          <path d={lines[c.id]} stroke={colour[c.difficulty]} className="wd-map-run" />
          {c.secret &&
            stops[c.id]?.map(([ride, x, y]) => (
              <g key={ride} transform={`translate(${x} ${y})`}>
                <RideSign ride={ride} />
              </g>
            ))}
        </g>
      ))}
      {of.map((c) => {
        const [x, y] = lines[c.id].slice(1).split(/[ ,]/).map(Number);
        return (
          <text key={c.id} x={Math.max(48, Math.min(x, 346))} y={y - 7} className="wd-map-label" textAnchor="middle">
            {c.name}
          </text>
        );
      })}
    </>
  );
}

export function CourseMap({
  current,
  weather: before,
  pace: paceBefore,
  crystals,
  wear,
  onWear,
  onPick,
  onCup,
  onClose,
}: {
  current: CourseId;
  weather: Weather;
  pace: Pace;
  crystals: boolean;
  wear: WearId;
  onWear: (id: WearId) => void;
  onPick: (id: CourseId, weather: Weather, pace: Pace) => void;
  onCup: (id: CupId) => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    return () => before?.focus();
  }, []);
  const [found] = useState(loadSights);
  const [book] = useState(loadStamps);
  const [weather, setWeather] = useState(before);
  const [pace, setPace] = useState(paceBefore);
  const pick = (id: CourseId) =>
    id === current && weather === before && pace === paceBefore
      ? onClose()
      : onPick(id, weather, pace);
  const close = () => pick(current);
  // The focus starts on the first card, or down on the course chosen there.
  const start = [...world, ...secret].some((c) => c.id === current) ? current : open[0].id;
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    close();
  };
  const card = (base: Course) => {
    const c = paced(conditions(base, weather), pace);
    const best = loadBest(c);
    return (
      <li key={c.id}>
        <button
          ref={c.id === start ? first : undefined}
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
          {c.secret && stops[c.id] ? (
            <span className="wd-park-rides">
              {stops[c.id]!.map(([ride]) => (
                <span key={ride}>
                  <svg viewBox="-11 -11 22 22" aria-hidden="true">
                    <RideSign ride={ride} />
                  </svg>
                  {rides[ride]}
                </span>
              ))}
            </span>
          ) : (
            <span>{c.note}</span>
          )}
          <em>
            {best ? `自己ベスト ${best.score.toFixed(2)} 秒` : "記録なし"} · 発見{" "}
            {c.sights.filter((s) => found.includes(s.id)).length}/{c.sights.length}
          </em>
          <StampRow have={book[c.id]} crystals={crystals} />
        </button>
      </li>
    );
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
          <Lines of={open} current={current} onPick={pick} />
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
          <p role="status">{weathers[weather].note}</p>
          <div className="wd-paces" role="group" aria-label="滑る速さ">
            {paceOrder.map((p) => (
              <button
                key={p}
                aria-pressed={p === pace}
                data-testid={`wd-pace-${p}`}
                onClick={() => setPace(p)}
              >
                {paces[p].label}
              </button>
            ))}
          </div>
          <p role="status">{paces[pace].note}。記録は天候と速さごとに残ります。</p>
        </div>
        <DailyCard
          crystals={crystals}
          onPick={(id, w, p) =>
            id === current && w === before && p === paceBefore ? onClose() : onPick(id, w, p)
          }
        />
        <CupList won={loadCups()} onEnter={onCup} />
        <StampBook book={book} crystals={crystals} wear={wear} onWear={onWear} />
        <ul className="wd-map-list">{open.map(card)}</ul>
        <section className="wd-secret" aria-labelledby="wd-world-title">
          <svg viewBox="0 0 400 240" aria-hidden="true" className="wd-park-art">
            <WorldScenery />
            <Lines of={world} current={current} onPick={pick} />
          </svg>
          <h3 id="wd-world-title">
            世界の山<small>名峰めぐり</small>
          </h3>
          <ul className="wd-map-list">{world.map(card)}</ul>
        </section>
        <section className="wd-secret" aria-labelledby="wd-secret-title">
          <svg viewBox="0 0 400 240" aria-hidden="true" className="wd-park-art">
            <ParkScenery />
            <Lines of={secret} current={current} onPick={pick} />
          </svg>
          <h3 id="wd-secret-title">
            裏の山<small>アトラクションマップ</small>
          </h3>
          <ul className="wd-map-list">{secret.map(card)}</ul>
        </section>
      </div>
    </div>
  );
}
