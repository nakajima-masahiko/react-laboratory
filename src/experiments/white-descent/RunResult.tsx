import type { ReactNode } from "react";
import type { Best } from "./records";
import { GATE_PENALTY, medal, type Medal } from "./trial";
import type { Ranked } from "./field";
import { Flake } from "./Flake";
import { stamps, wearOrder, wears } from "./goals";
import type { Reward } from "./use-descent";
import type { Landing } from "./tricks";
import { northRidge, type Course } from "./courses";

const medalNames: Record<Medal, string> = {
  gold: "金メダル",
  silver: "銀メダル",
  bronze: "銅メダル",
};

// Full course (#151): the confirmed result of a finished run. It renders as
// soon as the run ends; the celebration plays behind it and retry never
// waits for it.
export function RunResult({
  run,
  best,
  improved,
  scored = true,
  course = northRidge,
  ranking = [],
  tricks,
  found = [],
  bells = null,
  reward = null,
  cup,
}: {
  run: Best;
  best: Best | null;
  improved: boolean;
  // Free Ride and the lesson: time, speed and falls only, no gates.
  scored?: boolean;
  course?: Course;
  // The order at the finish when AI skiers were along (#153 phase 5).
  ranking?: Ranked[];
  // Free Ride (#153 phase 6).
  tricks?: { score: number; top: Landing | null; best: number; improved: boolean };
  found?: string[];
  bells?: { rung: number; all: number } | null;
  // Highlights, crystals, new stamps and the next goal.
  reward?: Reward | null;
  // The table of the cup it was a race of, in the place of the next goal.
  cup?: ReactNode;
}) {
  const played = bells && bells.rung > 0 && (
    <p className="wd-result-note" data-testid="wd-result-bells">
      鐘の演奏 {bells.rung}/{bells.all}
      {bells.rung === bells.all && " · 一曲を弾ききった"}
    </p>
  );
  if (!scored)
    return (
      <div className="wd-result" data-testid="wd-result" data-scored="false">
        {(tricks?.improved || (reward && reward.stamps.length > 0)) && (
          <div className="wd-badges">
            {tricks?.improved && <strong className="wd-record">最高得点を更新</strong>}
            <News reward={reward} />
          </div>
        )}
        <dl>
          {tricks && (
            <>
              <div>
                <dt>技の得点</dt>
                <dd data-testid="wd-result-tricks">
                  {tricks.score.toLocaleString("en-US")} <small>点</small>
                </dd>
              </div>
              <div>
                <dt>最高得点</dt>
                <dd data-testid="wd-best-tricks">
                  {tricks.best.toLocaleString("en-US")} <small>点</small>
                </dd>
              </div>
              <div>
                <dt>発見</dt>
                <dd data-testid="wd-result-found">
                  {found.length}/{course.sights.length}
                </dd>
              </div>
            </>
          )}
          <div>
            <dt>タイム</dt>
            <dd data-testid="wd-result-time">
              {run.time.toFixed(2)} <small>秒</small>
            </dd>
          </div>
          <div>
            <dt>最高速</dt>
            <dd>
              {Math.round(run.topSpeed)} <small>km/h</small>
            </dd>
          </div>
          <div>
            <dt>転倒</dt>
            <dd>
              {run.falls} <small>回</small>
            </dd>
          </div>
        </dl>
        {tricks?.top && (
          <p className="wd-result-note">
            いちばんの技: {tricks.top.name}
            {tricks.top.bonus && `（${tricks.top.bonus}）`} +{tricks.top.points}
          </p>
        )}
        {played}
      </div>
    );
  const won = medal(run.score, course.medals);
  return (
    <div className="wd-result" data-testid="wd-result">
      <div className="wd-badges">
        {won && (
          <strong className={`wd-medal wd-medal-${won}`} data-medal={won}>
            {medalNames[won]}
          </strong>
        )}
        {improved && <strong className="wd-record">自己ベスト更新</strong>}
        {ranking[0]?.id === "you" && <strong className="wd-record">{ranking.length}人中 1位！</strong>}
        <News reward={reward} />
      </div>
      {cup}
      {!cup && ranking.length > 0 && (
        <ol className="wd-ranking" aria-label="順位" data-testid="wd-ranking">
          {ranking.map((r) => (
            <li key={r.id} data-you={r.id === "you"}>
              <b>{r.name}</b> {r.score.toFixed(2)}
            </li>
          ))}
        </ol>
      )}
      <dl>
        <div>
          <dt>記録</dt>
          <dd data-testid="wd-result-score">
            {run.score.toFixed(2)} <small>秒</small>
          </dd>
        </div>
        <div>
          <dt>ゲート</dt>
          <dd data-testid="wd-result-gates">
            {course.gates.length - run.missed}/{course.gates.length}
            {run.missed > 0 && (
              <small> +{(run.missed * GATE_PENALTY).toFixed(0)}秒</small>
            )}
          </dd>
        </div>
        <div>
          <dt>最高速</dt>
          <dd>
            {Math.round(run.topSpeed)} <small>km/h</small>
          </dd>
        </div>
        <div>
          <dt>転倒</dt>
          <dd>
            {run.falls} <small>回</small>
          </dd>
        </div>
        {reward && (
          <div>
            <dt>見せ場{reward.record && <em className="wd-new"> 最高</em>}</dt>
            <dd data-testid="wd-result-show">
              {reward.score.toLocaleString("en-US")} <small>点</small>
            </dd>
          </div>
        )}
        {best && (
          <div>
            <dt>自己ベスト</dt>
            <dd data-testid="wd-best">
              {best.score.toFixed(2)} <small>秒</small>
            </dd>
          </div>
        )}
      </dl>
      <p className="wd-result-note">
        滑走 {run.time.toFixed(2)} 秒
        {run.missed > 0 &&
          ` ＋ ゲート不通過 ${run.missed} × ${GATE_PENALTY} 秒`}
        {reward && reward.all > 0 && (
          <>
            {" · "}
            <Flake arms={6} /> 結晶 {reward.crystals}/{reward.all}
          </>
        )}
        {reward && reward.chain > 1 && ` · 最高 ${reward.chain} 連続`}
      </p>
      {!cup && reward?.goal && (
        <p className="wd-goal" data-testid="wd-goal">
          <small>次の目標</small> {reward.goal}
        </p>
      )}
      {played}
    </div>
  );
}

// What this run has added: the run of the day, stamps, a colour to wear.
function News({ reward }: { reward: Reward | null }) {
  if (!reward) return null;
  const now = reward.had + reward.stamps.length;
  const won = wearOrder.map((id) => wears[id]).filter((w) => w.needs > reward.had && w.needs <= now);
  return (
    <>
      {reward.daily?.done && (
        <strong className="wd-chip" data-testid="wd-result-daily">
          今日の一本 達成{reward.daily.days > 1 && ` · ${reward.daily.days}日連続`}
        </strong>
      )}
      {reward.stamps.length > 0 && (
        <strong className="wd-chip" data-testid="wd-result-stamps">
          スタンプ {reward.stamps.map((s) => stamps[s].name).join("・")}
        </strong>
      )}
      {won.map((w) => (
        <strong key={w.label} className="wd-chip" style={{ borderColor: w.colour }}>
          新しいウェア「{w.label}」
        </strong>
      ))}
    </>
  );
}
