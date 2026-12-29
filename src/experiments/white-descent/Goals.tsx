import { useState, type MouseEvent } from "react";
import { courseById, courses, type Course, type CourseId } from "./courses";
import { aimText, dailyOf, dayOf, isDaily, streak } from "./daily";
import { nextWear, shownStamps, stamps, wearOrder, wears, type StampId, type WearId } from "./goals";
import { paces, type Pace } from "./pace";
import { allStamps, countStamps, loadDays, type StampBook as Book } from "./progress";
import { weathers, type Weather } from "./weather";

/** The run of the day on the course map: one tap picks it. */
export function DailyCard({ crystals, onPick }: { crystals: boolean; onPick: (id: CourseId, weather: Weather, pace: Pace) => void }) {
  const [day] = useState(() => dailyOf(dayOf(new Date()), courses.map((c) => c.id), crystals));
  const [days] = useState(loadDays);
  const done = days.includes(day.date),
    row = streak(days, day.date);
  const where = [weathers[day.weather].label, ...(day.pace === "standard" ? [] : [paces[day.pace].label])];
  return (
    <button className="wd-daily" data-testid="wd-daily" data-done={done} onClick={() => onPick(day.course, day.weather, day.pace)}>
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

/**
 * The run of the day on the title: what it asks for once it is picked, and
 * before that a way to it where the screen has the room.
 */
export function Today({
  course,
  crystals,
  press,
  onPick,
}: {
  course: Course;
  crystals: boolean;
  press: (act: () => void) => (e: MouseEvent<HTMLButtonElement>) => void;
  onPick: (id: CourseId, weather: Weather, pace: Pace) => void;
}) {
  const [day] = useState(() => dailyOf(dayOf(new Date()), courses.map((c) => c.id), crystals));
  const [done] = useState(() => loadDays().includes(day.date));
  if (isDaily(day, course))
    return (
      <p className="wd-today" data-testid="wd-today-aim">
        <b>今日の一本</b> {done ? "達成しました。また明日。" : aimText(day)}
      </p>
    );
  if (done) return null;
  return (
    <button className="wd-today" data-testid="wd-today" onClick={press(() => onPick(day.course, day.weather, day.pace))}>
      <b>今日の一本</b> {courseById(day.course).name} ›
    </button>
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
export function StampBook({ book, crystals, wear, onWear }: { book: Book; crystals: boolean; wear: WearId; onWear: (id: WearId) => void }) {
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
