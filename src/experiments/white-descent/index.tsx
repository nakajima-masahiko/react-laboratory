import { useLocation } from "react-router-dom";
import { BlindTrial } from "./BlindTrial";
import { Controls } from "./Controls";
import { useDescent } from "./use-descent";
import { LENGTH } from "./engine";
import { alpine } from "./palette";
import type { CSSProperties } from "react";
import "./styles.css";
export default function WhiteDescent() {
  const { pathname } = useLocation();
  if (pathname.endsWith("/play")) return <BlindTrial key="163" enhanced play />;
  if (pathname.endsWith("/trial-plus"))
    return <BlindTrial key="162" enhanced />;
  return pathname.endsWith("/trial") ? <BlindTrial /> : <FullCourse />;
}
function FullCourse() {
  const {
    host,
    view,
    error,
    start,
    pause,
    resume,
    touch,
    interrupt,
    configure,
  } = useDescent();
  const playing = view.phase === "skiing";
  return (
    <main
      className="white-descent"
      data-testid="white-descent"
      data-phase={view.phase}
      style={
        Object.fromEntries(
          Object.entries(alpine).map(([k, v]) => [`--wd-${k}`, v]),
        ) as CSSProperties
      }
    >
      <div ref={host} className="wd-scene" />
      <div className="wd-shade" />
      <header className="wd-header">
        <a href="#/" aria-label="実験一覧へ戻る" className="wd-brand">
          W<span>╱</span>D <small>WHITE DESCENT</small>
        </a>
        <span className="wd-location">
          NORTH RIDGE <i /> 02
        </span>
        {playing && (
          <button onClick={pause} aria-label="一時停止">
            Ⅱ <span>PAUSE</span>
          </button>
        )}
      </header>
      <div className="wd-course-label">
        <span>白銀の滑降</span>
        <small>THE MOUNTAIN IS YOURS.</small>
      </div>
      {view.phase !== "ready" && (
        <section className="wd-hud" aria-label="滑走情報">
          <div className="wd-speed">
            <strong data-testid="wd-speed">
              {Math.round(view.speed * 3.6)}
            </strong>
            <span>KM/H</span>
          </div>
          <div>
            <span>ALTITUDE</span>
            <b>
              {Math.round(view.y)} <small>m</small>
            </b>
          </div>
          <div>
            <span>TO FINISH</span>
            <b data-testid="wd-remaining">
              {Math.ceil(view.remaining)} <small>m</small>
            </b>
          </div>
          <div className="wd-time">
            <span>RUN TIME</span>
            <b>
              {view.time.toFixed(1)} <small>s</small>
            </b>
          </div>
          <div
            className="wd-progress"
            role="progressbar"
            aria-label="コース進捗"
            aria-valuenow={Math.round((view.z / LENGTH) * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <i style={{ width: `${(view.z / LENGTH) * 100}%` }} />
          </div>
        </section>
      )}
      {playing && (
        <div className="wd-feel" role="status">
          <i style={{ transform: `rotate(${view.edgeAngle}rad)` }} />
          {view.fallRemaining > 0
            ? "転倒 · 自動復帰中"
            : !view.grounded
              ? "AIR · " + (view.y - view.ground.height).toFixed(1) + " m"
              : (view.snow === "ice"
                  ? "氷雪"
                  : view.snow === "powder"
                    ? "粉雪"
                    : "圧雪") +
                "  /  " +
                Math.round((Math.abs(view.edgeAngle) * 180) / Math.PI) +
                "°"}
        </div>
      )}
      {playing && (
        <Controls
          expert={view.options.assistance === "expert"}
          touch={touch}
          interrupt={() => interrupt("pointercancel")}
        />
      )}
      {view.phase !== "skiing" && (
        <div className="wd-overlay">
          <section className="wd-card" aria-labelledby="wd-title">
            <span className="wd-eyebrow">
              {view.phase === "finished"
                ? "DESCENT COMPLETE"
                : view.phase === "paused"
                  ? "TAKE A BREATH"
                  : "AN ALPINE ESCAPE / 02"}
            </span>
            <h1 id="wd-title">
              {view.phase === "finished" ? (
                <>
                  その一本を、
                  <br />
                  もう一度。
                </>
              ) : view.phase === "paused" ? (
                "雪山は、待っている。"
              ) : (
                <>
                  WHITE
                  <br />
                  <em>DESCENT</em>
                </>
              )}
            </h1>
            <p>
              {view.phase === "ready"
                ? "深呼吸して、白い斜面へ。"
                : view.phase === "finished"
                  ? `${view.time.toFixed(1)}秒 / 1,800 m の滑降を完走`
                  : "入力を解放して一時停止しました。"}
            </p>
            {view.phase === "ready" && (
              <>
                <div className="wd-stats">
                  <span>
                    <b>1.8</b> KM
                  </span>
                  <span>
                    <b>520</b> M DROP
                  </span>
                  <span>
                    <b>~90</b> SEC
                  </span>
                </div>
                <p className="wd-help">
                  左で旋回、右で前傾・制動・ジャンプ。
                  <br />
                  矢印 / WASD · Space ジャンプ · Shift エッジ
                  <br />
                  {view.options.assistance === "expert"
                    ? "旋回中はエッジを長押し。着地前に姿勢を戻そう。"
                    : "エッジと回避を補助します。Esc で停止・R で再挑戦。"}
                </p>
              </>
            )}
            {view.phase !== "finished" && (
              <fieldset className="wd-settings">
                <legend>滑走設定</legend>
                <label>
                  操作{" "}
                  <select
                    aria-label="操作方式"
                    value={view.options.assistance}
                    onChange={(e) =>
                      configure({
                        assistance: e.target.value as "beginner" | "expert",
                      })
                    }
                  >
                    <option value="beginner">簡易 / 自動エッジ</option>
                    <option value="expert">上級 / 手動エッジ</option>
                  </select>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={view.options.lowMotion}
                    onChange={(e) => configure({ lowMotion: e.target.checked })}
                  />
                  低モーション
                </label>
                <label>
                  感度
                  <select
                    aria-label="操作感度"
                    value={view.options.sensitivity}
                    onChange={(e) =>
                      configure({ sensitivity: Number(e.target.value) })
                    }
                  >
                    <option value={0.75}>穏やか</option>
                    <option value={1}>標準</option>
                    <option value={1.2}>俊敏</option>
                  </select>
                </label>
              </fieldset>
            )}
            {view.phase === "paused" ? (
              <>
                <button className="wd-primary" onClick={resume}>
                  滑走を再開 <span aria-hidden="true">↗</span>
                </button>
                <button className="wd-secondary" onClick={start}>
                  リトライ
                </button>
              </>
            ) : (
              <button className="wd-primary" onClick={start}>
                {view.phase === "finished" ? "リトライ" : "滑走をはじめる"}{" "}
                <span aria-hidden="true">↗</span>
              </button>
            )}
            {view.phase !== "paused" && (
              <a
                className="wd-adventure-link"
                href="#/experiments/white-descent/play"
              >
                02.7 雪の冒険へ（十字操作・キツネ） <span aria-hidden="true">↗</span>
              </a>
            )}
          </section>
        </div>
      )}
      <footer className="wd-footer">
        <span>
          47° N / 08° E <i /> NORTH RIDGE
        </span>
        <span>CARVE YOUR OWN LINE</span>
      </footer>
      {error && (
        <div className="wd-error" role="alert">
          {error}
          <a href="#/">実験一覧へ戻る</a>
        </div>
      )}
    </main>
  );
}
