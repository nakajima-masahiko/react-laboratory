import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Course, CourseId } from "./courses";
import { coursesOf, groups, type GroupId } from "./groups";
import { loadBest, loadSights } from "./records";
import { conditions, weatherOrder, weathers, type Weather } from "./weather";
import { paced, paceOrder, paces, type Pace } from "./pace";
import { rides, stops } from "./secret-park";
import { ParkScenery, RideSign } from "./SecretPark";
import { CupList } from "./Cups";
import type { CupId } from "./cups";
import { loadCups } from "./progress";
import { WorldScenery } from "./WorldTour";

// The course map (#153 phase 3), one for each group of courses (groups.ts):
// the drawing of its mountain, each line in the piste colour of its level, and
// its courses with what counts on them. Tapping a line or a card picks that
// course, in the condition chosen between the two (phase 4). Closing keeps a
// changed condition. The secret courses run through a snow park with their
// rides on it (secret-park.ts), the world tour past its peaks (WorldTour.tsx).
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


const levels: Course["difficulty"][] = ["初級", "中級", "上級"];
/** Where a line starts, below its name. */
const startOf = (id: CourseId) => lines[id].slice(1).trim().split(/[ ,]/).map(Number);

/** The lines of some courses on a drawing, and their names above them. */
function Lines({
  of,
  current,
  onPick,
}: {
  of: Course[];
  // Without one the drawing is a picture only: no names, nothing to tap.
  current?: CourseId;
  onPick?: (id: CourseId) => void;
}) {
  return (
    <>
      {of.map((c) => (
        <g
          key={c.id}
          className="wd-map-line"
          data-current={c.id === current}
          data-secret={c.secret}
          onClick={onPick && (() => onPick(c.id))}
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
      {onPick && of.map((c) => {
        const [x, y] = startOf(c.id);
        return (
          <text key={c.id} x={Math.max(48, Math.min(x, 346))} y={y - 7} className="wd-map-label" textAnchor="middle">
            {c.name}
          </text>
        );
      })}
    </>
  );
}

/** The drawing of a group: its map, or the picture on its door. */
export function GroupArt({ group, current, onPick }: { group: GroupId; current?: CourseId; onPick?: (id: CourseId) => void }) {
  return (
    <svg
      viewBox={onPick ? "0 0 400 240" : doorView[group]}
      preserveAspectRatio={onPick ? undefined : "xMidYMid slice"}
      aria-hidden="true"
      className="wd-map-art"
    >
      {group === "open" ? <OpenScenery /> : group === "world" ? <WorldScenery /> : <ParkScenery />}
      <Lines of={coursesOf(group)} current={current} onPick={onPick} />
    </svg>
  );
}
// The part of the drawing a door shows.
const doorView: Record<GroupId, string> = { open: "0 8 400 100", world: "0 26 400 100", secret: "0 136 400 100" };
function OpenScenery() {
  return (
    <>
      <path className="wd-map-far" d="M0 120 L60 70 L110 96 L190 20 L250 64 L300 12 L360 70 L400 50 L400 240 L0 240 Z" />
      <path className="wd-map-near" d="M0 160 L50 104 L120 66 L170 100 L220 30 L270 84 L310 22 L370 110 L400 96 L400 240 L0 240 Z" />
      <path className="wd-map-valley" d="M0 214 C 120 200, 260 226, 400 206 L400 240 L0 240 Z" />
    </>
  );
}
const lands: Partial<Record<CourseId, string>> = {
  "alpen-bahn": "スイス",
  "snow-shrine": "日本",
  "fjord-run": "ノルウェー",
  "prayer-ridge": "ヒマラヤ",
  "ember-run": "アイスランド",
};

export function CourseMap({
  group,
  current,
  weather: before,
  pace: paceBefore,
  onPick,
  onCondition,
  onCup,
  onHome,
  onClose,
}: {
  group: GroupId;
  current: CourseId;
  weather: Weather;
  pace: Pace;
  onPick: (id: CourseId, weather: Weather, pace: Pace) => void;
  // Closed without a pick, but in another condition.
  onCondition: (weather: Weather, pace: Pace) => void;
  onCup: (id: CupId) => void;
  // On to the first screen; absent when it was opened from there.
  onHome?: () => void;
  onClose: () => void;
}) {
  // The cards go from the easy to the hard, the countries as on the drawing.
  const rank = (c: Course) => (group === "open" ? levels.indexOf(c.difficulty) : group === "world" ? startOf(c.id)[0] : 0);
  const list = coursesOf(group).sort((a, b) => rank(a) - rank(b));
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    return () => before?.focus();
  }, []);
  const [found] = useState(loadSights);
  const [weather, setWeather] = useState(before);
  const [pace, setPace] = useState(paceBefore);
  const pick = (id: CourseId) => onPick(id, weather, pace);
  const changed = weather !== before || pace !== paceBefore;
  const leave = (to: () => void) => {
    if (changed) onCondition(weather, pace);
    to();
  };
  // The focus starts on the first card, or down on the course chosen there.
  const start = list.some((c) => c.id === current) ? current : list[0].id;
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    leave(onClose);
  };
  const card = (base: Course) => {
    const c = paced(conditions(base, weather), pace);
    const best = loadBest(c);
    const gold = c.medals.find(([m]) => m === "gold")![1];
    return (
      <li key={c.id}>
        <button
          ref={c.id === start ? first : undefined}
          aria-pressed={c.id === current}
          data-testid={`wd-course-${c.id}`}
          onClick={() => pick(c.id)}
        >
          <i style={{ background: colour[c.difficulty] }} aria-hidden="true" />
          <b>{c.name}</b>
          <small>
            {group === "world" && <strong>{lands[c.id]} · </strong>}
            {c.difficulty} · {c.stats.km} km · {c.stats.drop} m
          </small>
          {group === "world" && <span>{c.label}</span>}
          {stops[c.id] && (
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
          )}
          <em>
            {best ? `自己ベスト ${best.score.toFixed(2)} 秒` : "記録なし"} · 発見{" "}
            {c.sights.filter((s) => found.includes(s.id)).length}/{c.sights.length}
          </em>
          {group === "open" && (
            <span className="wd-gold">
              金メダル <b>{gold.toFixed(2)}</b> 秒
            </span>
          )}
          {stops[c.id] && <span className="wd-gold">仕掛け {stops[c.id]!.length}</span>}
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
      data-group={group}
      onKeyDown={keys}
    >
      <div className="wd-map-card">
        <header>
          <button className="wd-map-home" onClick={() => leave(onHome ?? onClose)} aria-label="入口へもどる">
            ‹
          </button>
          <h2 id="wd-map-title">{groups[group].name}</h2>
          {onHome && (
            <button className="wd-map-close" onClick={() => leave(onClose)} aria-label="閉じる">
              ×
            </button>
          )}
        </header>
        <div className="wd-map-side">
          <GroupArt group={group} current={current} onPick={pick} />
          <details className="wd-weather">
            <summary>
              <span>
                {weathers[weather].label} · {paces[pace].label}の速さ
              </span>
              <b>変える</b>
            </summary>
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
                <button key={p} aria-pressed={p === pace} data-testid={`wd-pace-${p}`} onClick={() => setPace(p)}>
                  {paces[p].label}
                </button>
              ))}
            </div>
            <p role="status">{paces[pace].note}。記録は天候と速さごとに残ります。</p>
          </details>
        </div>
        <div className="wd-map-main">
          <ul className="wd-map-list">{list.map(card)}</ul>
          <CupList of={groups[group].cups} won={loadCups()} onEnter={onCup} />
        </div>
      </div>
    </div>
  );
}
