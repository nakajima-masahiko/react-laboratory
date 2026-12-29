import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { courseById, courses, type Course, type CourseId } from "./courses";
import { aimText, dailyOf, dayOf, isDaily, streak } from "./daily";
import { coursesOf, groupOrder, groups } from "./groups";
import { nextWear, shownStamps, stamps, wearOrder, wears, type StampId, type WearId } from "./goals";
import { paces, type Pace } from "./pace";
import { allStamps, countStamps, loadDays, loadStamps, type StampBook as Book } from "./progress";
import { weathers, type Weather } from "./weather";

type Press = (act: () => void) => (e: MouseEvent<HTMLButtonElement>) => void;
/** The run of the day on the first screen: one tap picks it. */
export function DailyCard({ crystals, press, onPick }: { crystals: boolean; press: Press; onPick: (id: CourseId, weather: Weather, pace: Pace) => void }) {
  const [day] = useState(() => dailyOf(dayOf(new Date()), courses.map((c) => c.id), crystals));
  const [days] = useState(loadDays);
  const done = days.includes(day.date),
    row = streak(days, day.date);
  const where = [weathers[day.weather].label, ...(day.pace === "standard" ? [] : [paces[day.pace].label])];
  return (
    <button className="wd-daily" data-testid="wd-daily" data-done={done} onClick={press(() => onPick(day.course, day.weather, day.pace))}>
      <small>
        今日の一本{done ? " · 達成" : ""}
        {row > 1 && ` · ${row}日連続`}
      </small>
      <b>{courseById(day.course).name}</b>
      <span>
        {where.join("・")} — {aimText(day)}
      </span>
    </button>
  );
}

/** What the run of the day asks for, on the title of its course. */
export function Today({ course, crystals }: { course: Course; crystals: boolean }) {
  const [day] = useState(() => dailyOf(dayOf(new Date()), courses.map((c) => c.id), crystals));
  const [done] = useState(() => loadDays().includes(day.date));
  if (!isDaily(day, course)) return null;
  return (
    <p className="wd-today" data-testid="wd-today-aim">
      <b>今日の一本</b> {done ? "達成しました。また明日。" : aimText(day)}
    </p>
  );
}

/** The stamps of one course, earned or still open. */
export function StampRow({ have, crystals }: { have: readonly StampId[]; crystals: boolean }) {
  const list = shownStamps(crystals, have);
  return (
    <span className="wd-marks" role="img" aria-label={`スタンプ ${have.length}/${list.length}`}>
      {list.map((s) => (
        <i key={s} data-done={have.includes(s)} title={`${stamps[s].name}: ${stamps[s].how}`}>
          {stamps[s].mark}
        </i>
      ))}
    </span>
  );
}

/** All stamps together, and the ski wear they have brought. */
function StampBook({ book, crystals, wear, onWear }: { book: Book; crystals: boolean; wear: WearId; onWear: (id: WearId) => void }) {
  const count = countStamps(book),
    next = nextWear(count);
  return (
    <section className="wd-book" aria-labelledby="wd-book-title">
      <h3 id="wd-book-title">
        山の手帳 <b data-testid="wd-book-count">{count}</b>
        <small>/{allStamps(book, crystals)} スタンプ</small>
      </h3>
      <div className="wd-wears" role="group" aria-label="ウェアの色">
        {wearOrder.map((id) => {
          const w = wears[id],
            open = w.needs <= count;
          return (
            <button
              key={id}
              aria-pressed={id === wear}
              aria-label={open ? w.label : `${w.label}（スタンプ${w.needs}個で解放）`}
              disabled={!open}
              data-testid={`wd-wear-${id}`}
              onClick={() => onWear(id)}
            >
              <i style={{ background: w.colour }} aria-hidden="true" />
              <span>{open ? w.label : `${w.needs}個`}</span>
            </button>
          );
        })}
      </div>
      <p>
        {shownStamps(crystals).map((s) => `${stamps[s].mark} ${stamps[s].name}`).join(" ／ ")}
        {next && `。あと${next.needs - count}個でウェア「${next.label}」`}
      </p>
    </section>
  );
}

/** The notebook: the stamps of every course, and the wear. */
export function Handbook({ crystals, wear, onWear, onClose }: { crystals: boolean; wear: WearId; onWear: (id: WearId) => void; onClose: () => void }) {
  const [book] = useState(loadStamps);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    return () => before?.focus();
  }, []);
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    onClose();
  };
  return (
    <div className="wd-map" role="dialog" aria-modal="true" aria-labelledby="wd-book-title" data-testid="wd-book" onKeyDown={keys}>
      <div className="wd-map-card wd-handbook">
        <button ref={first} className="wd-map-close" onClick={onClose} aria-label="閉じる">
          ×
        </button>
        <StampBook book={book} crystals={crystals} wear={wear} onWear={onWear} />
        {groupOrder.map((g) => (
          <section key={g} aria-label={groups[g].name}>
            <h4>{groups[g].name}</h4>
            <ul>
              {coursesOf(g).map((c) => (
                <li key={c.id} data-testid={`wd-stamps-${c.id}`}>
                  <span>{c.name}</span>
                  <StampRow have={book[c.id]} crystals={crystals} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
