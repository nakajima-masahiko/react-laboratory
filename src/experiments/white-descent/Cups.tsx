import type { MouseEvent } from "react";
import { courseById } from "./courses";
import { cupById, lastRace, margin, placeOf, starOf, trophy, type CupId, type CupRun, type Standing } from "./cups";
import type { Ranked } from "./field";
import { rivals } from "./rivals";
import type { CupBook } from "./progress";

/** The cups of a course map: one tap enters. */
export function CupList({ of, won, onEnter }: { of: readonly CupId[]; won: CupBook; onEnter: (id: CupId) => void }) {
  return (
    <section className="wd-cups" aria-labelledby="wd-cups-title">
      <h3 id="wd-cups-title">
        グランプリ <small>AIスキーヤー3人と続けて競う</small>
      </h3>
      <div>
        {of.map(cupById).map((c) => {
          const place = won[c.id];
          return (
            <button key={c.id} data-testid={`wd-cup-${c.id}`} onClick={() => onEnter(c.id)}>
              <b>{c.name}</b>
              <small>{c.note}</small>
              <span data-place={place}>{place ? (trophy(place) ? `${trophy(place)}のトロフィー` : `最高 ${place}位`) : "未挑戦"}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Where the cup stands, on the title in the place of the picks. */
export function CupStrip({
  run,
  press,
  onQuit,
}: {
  run: CupRun;
  press: (act: () => void) => (e: MouseEvent<HTMLButtonElement>) => void;
  onQuit: () => void;
}) {
  const cup = cupById(run.id);
  return (
    <div className="wd-cup" data-testid="wd-cup">
      <p>
        <b>{cup.name}</b> 第{run.at + 1}戦 / 全{cup.courses.length}戦
      </p>
      <ol>
        {cup.courses.map((id, i) => (
          <li key={id} aria-current={i === run.at ? "step" : undefined} data-done={i < run.at}>
            {courseById(id).name}
          </li>
        ))}
      </ol>
      <div>
        <span>
          ここは <b>{rivals[starOf(run)].name}</b> が得意
          {run.at > 0 && ` · あなた ${run.totals.you}点`}
        </span>
        <button className="wd-secondary" onClick={press(onQuit)}>
          やめる
        </button>
      </div>
    </div>
  );
}

/** The table of the cup after a race. */
export function CupTable({ run, table, ranking }: { run: CupRun; table: readonly Standing[]; ranking: readonly Ranked[] }) {
  const close = margin(ranking);
  const over = lastRace(run),
    place = placeOf(table),
    top = table[0].points;
  const me = table[place - 1];
  return (
    <div className="wd-cup-table" data-testid="wd-cup-table">
      {close && (
        <p data-testid="wd-cup-margin">
          この一戦 <b>{close.place}位</b> · {close.name} {close.place === 1 ? "に" : "まで"} {close.gap.toFixed(2)} 秒{close.place === 1 ? "差で勝ち" : ""}
          {close.gap < 0.5 && " · 接戦！"}
        </p>
      )}
      <p>
        <b>{over ? `${cupById(run.id).name} 総合${place}位` : `総合 第${run.at + 1}戦まで`}</b>
        {over && trophy(place) && (
          <strong className={`wd-medal wd-medal-${["gold", "silver", "bronze"][place - 1]}`} data-testid="wd-trophy">
            {trophy(place)}のトロフィー
          </strong>
        )}
        {!over && place > 1 && <span> 首位まで{top - me.points}点</span>}
        {!over && place === 1 && <span> 首位！</span>}
      </p>
      <ol className="wd-ranking" aria-label="総合順位">
        {table.map((s) => (
          <li key={s.id} data-you={s.id === "you"}>
            <b>{s.name}</b> {s.points}点<small> +{s.won}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
