import { useState, type MouseEvent, type ReactNode } from "react";
import type { CourseId } from "./courses";
import { GroupArt } from "./CourseMap";
import { DailyCard } from "./Goals";
import { coursesOf, groupOrder, groups, type GroupId } from "./groups";
import type { Pace } from "./pace";
import { countStamps, loadStamps } from "./progress";
import type { Weather } from "./weather";

/** The first screen: a door for each group of courses, and the last course
 *  again in one tap. The slope stays in sight behind it. */
export function Entrance({
  crystals,
  press,
  onGroup,
  onDaily,
  onBook,
  onReady,
  start,
}: {
  crystals: boolean;
  press: (act: () => void) => (e: MouseEvent<HTMLButtonElement>) => void;
  onGroup: (id: GroupId) => void;
  onDaily: (id: CourseId, weather: Weather, pace: Pace) => void;
  onBook: () => void;
  onReady: () => void;
  start: ReactNode;
}) {
  const [stamps] = useState(() => countStamps(loadStamps()));
  return (
    <section className="wd-entrance" aria-labelledby="wd-entrance-title" data-testid="wd-entrance">
      <h1 id="wd-entrance-title">
        WHITE <em>DESCENT</em>
      </h1>
      <nav className="wd-doors" aria-label="コースの種類">
        {groupOrder.map((id) => (
          <button
            key={id}
            className="wd-door"
            data-group={id}
            data-testid={`wd-door-${id}`}
            aria-haspopup="dialog"
            onClick={press(() => onGroup(id))}
          >
            <GroupArt group={id} />
            <span>
              <b>{groups[id].name}</b>
              <small>{groups[id].joy}</small>
            </span>
            <em>
              {coursesOf(id).length}
              {groups[id].unit}
            </em>
          </button>
        ))}
      </nav>
      <div className="wd-extras">
        <DailyCard crystals={crystals} press={press} onPick={onDaily} />
        <button className="wd-book-open" data-testid="wd-book-open" aria-haspopup="dialog" onClick={press(onBook)}>
          <small>山の手帳</small>
          <b>{stamps} スタンプ</b>
        </button>
      </div>
      <div className="wd-again">
        {start}
        <button className="wd-ready" data-testid="wd-ready" onClick={press(onReady)}>
          練習・設定
        </button>
      </div>
    </section>
  );
}
