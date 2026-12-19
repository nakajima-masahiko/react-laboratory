import { useLocation } from "react-router-dom";
import { BlindTrial } from "./BlindTrial";
import { Controls } from "./Controls";
import { useDescent } from "./use-descent";
import { LENGTH } from "./engine";
import { alpine } from "./palette";
import { pickSky, skies, skyChoices, type Sky } from "./sky";
import type { Edition } from "./edition";
import { cameraModes, cameraOrder, type CameraMode } from "./camera";
import { qualityModes, qualityOrder, type Quality } from "./quality";
import { loadSettings, saveSettings } from "./records";
import { GATE_PENALTY, gates } from "./trial";
import { RunResult } from "./RunResult";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import "./styles.css";
import "./cross.css";
export default function WhiteDescent() {
  const { pathname } = useLocation();
  if (pathname.endsWith("/play")) return <BlindTrial key="163" enhanced play />;
  if (pathname.endsWith("/trial-plus"))
    return <BlindTrial key="162" enhanced />;
  return pathname.endsWith("/trial") ? <BlindTrial /> : <FullCourse />;
}
// #162 adopted the cross pad, the sky gradient and the BGM. The full course
// defaults to them; the horizontal handle stays selectable.
function FullCourse() {
  // Settings come back from the last visit (#151).
  const [saved] = useState(loadSettings);
  const [cross, setCross] = useState(saved.cross);
  const [skyChoice, setSkyChoice] = useState<Sky | "auto">(saved.sky);
  // おまかせ is drawn once per visit from a seed, so retries keep the sky.
  const [skySeed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [music, setMusic] = useState(saved.music);
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState<CameraMode>(saved.camera);
  const [sfx, setSfx] = useState(saved.sfx);
  const [quality, setQuality] = useState<Quality>(saved.quality);
  const sky = skyChoice === "auto" ? pickSky(skySeed) : skyChoice;
  const edition = useMemo<Edition>(
    () => ({
      cross,
      expert: false,
      sky,
      music,
      camera,
      effects: sfx,
      quality,
    }),
    [cross, sky, music, camera, sfx, quality],
  );
  // V cycles the view, also mid-run; the scene reads it every frame.
  useEffect(() => {
    const cycle = (e: KeyboardEvent) => {
      if (e.code !== "KeyV" || e.repeat) return;
      if (
        e.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
      )
        return;
      setCamera(
        (c) => cameraOrder[(cameraOrder.indexOf(c) + 1) % cameraOrder.length],
      );
    };
    window.addEventListener("keydown", cycle);
    return () => window.removeEventListener("keydown", cycle);
  }, []);
  const {
    host,
    view,
    error,
    begin,
    count,
    result,
    course,
    pause,
    resume,
    touch,
    interrupt,
    configure,
    pad,
    toggleMute,
  } = useDescent(undefined, undefined, false, muted, edition);
  const playing = view.phase === "skiing";
  // Run time at the last gate against the best run's time there.
  const bestSplit = result.best?.splits[course.gate - 1];
  const delta = bestSplit === undefined ? undefined : course.split - bestSplit;
  const { assistance, sensitivity, lowMotion } = view.options;
  // The engine options were built before the saved ones were read.
  useEffect(() => {
    configure({
      assistance: saved.assistance,
      sensitivity: saved.sensitivity,
      lowMotion: saved.lowMotion,
    });
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    saveSettings({
      cross,
      sky: skyChoice,
      music,
      sfx,
      camera,
      quality,
      assistance,
      sensitivity,
      lowMotion,
    });
  }, [cross, skyChoice, music, sfx, camera, quality, assistance, sensitivity, lowMotion]);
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
        <button
          className="wd-mute"
          aria-label="ミュート"
          aria-pressed={muted}
          onClick={() => {
            toggleMute();
            setMuted(!muted);
          }}
        >
          {muted ? "消" : "♪"}
          <span>{muted ? "消音中" : "音あり"}</span>
        </button>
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
            <span>GATES</span>
            <b data-testid="wd-gates">
              {course.gate}
              <small>/{gates.length}</small>
              {course.missed > 0 && (
                <small className="wd-miss"> · MISS {course.missed}</small>
              )}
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
          <span>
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
          </span>
        </div>
      )}
      {playing && (
        <Controls
          pad={cross ? pad : undefined}
          expert={view.options.assistance === "expert"}
          touch={touch}
          interrupt={() => interrupt("pointercancel")}
        />
      )}
      {count > 0 && (
        <div className="wd-countdown" role="status" aria-live="assertive">
          <span key={count} data-testid="wd-countdown">
            {count}
          </span>
        </div>
      )}
      {playing && view.time < 0.7 && (
        <div className="wd-countdown wd-go" aria-hidden="true">
          <span>GO</span>
        </div>
      )}
      {playing && course.gate > 0 && view.time - course.split < 1.6 && (
        <div
          className={"wd-split" + (course.lastMissed ? " wd-split-miss" : "")}
          role="status"
          data-testid="wd-split"
        >
          GATE {course.gate}
          {course.lastMissed ? (
            <b> MISS +{GATE_PENALTY}s</b>
          ) : (
            delta !== undefined && (
              <b>
                {" "}
                {(delta < 0 ? "−" : "+") + Math.abs(delta).toFixed(2)}
              </b>
            )
          )}
        </div>
      )}
      {view.phase !== "skiing" && !count && (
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
              {view.phase === "ready" ? (
                result.best ? (
                  <span data-testid="wd-best">
                    自己ベスト {result.best.score.toFixed(2)} 秒。もう一度、白い斜面へ。
                  </span>
                ) : (
                  "深呼吸して、白い斜面へ。"
                )
              ) : view.phase === "finished" ? (
                "1,800 m の滑降を完走"
              ) : (
                "入力を解放して一時停止しました。"
              )}
            </p>
            {view.phase === "finished" && (
              <RunResult
                run={result.run}
                best={result.best}
                improved={result.improved}
              />
            )}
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
                  {cross
                    ? "左の十字で旋回・前傾・制動、右でジャンプ。"
                    : "左で旋回、右で前傾・制動・ジャンプ。"}
                  <span className="wd-keys">
                    <br />
                    矢印 / WASD · Space ジャンプ · Shift エッジ · V 視点
                    <br />
                    {view.options.assistance === "expert"
                      ? "旋回中はエッジを長押し。着地前に姿勢を戻そう。"
                      : "エッジと回避を補助します。Esc で停止・R で再挑戦。"}
                  </span>
                </p>
              </>
            )}
            {view.phase !== "finished" && (
              <fieldset className="wd-settings wd-settings-full">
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
                <label>
                  ハンドル
                  <select
                    aria-label="ハンドル"
                    value={cross ? "cross" : "horizontal"}
                    onChange={(e) => setCross(e.target.value === "cross")}
                  >
                    <option value="cross">十字</option>
                    <option value="horizontal">横＋ボタン</option>
                  </select>
                </label>
                <label>
                  空
                  <select
                    aria-label="空"
                    value={skyChoice}
                    onChange={(e) =>
                      setSkyChoice(e.target.value as Sky | "auto")
                    }
                  >
                    {skyChoices.map((k) => (
                      <option key={k} value={k}>
                        {skies[k].label}
                      </option>
                    ))}
                    <option value="auto">
                      おまかせ（{skies[pickSky(skySeed)].label}）
                    </option>
                  </select>
                </label>
                <label>
                  BGM
                  <select
                    aria-label="BGM"
                    value={music}
                    onChange={(e) => setMusic(Number(e.target.value))}
                  >
                    <option value={0}>オフ</option>
                    <option value={0.1}>小さめ</option>
                    <option value={0.18}>標準</option>
                  </select>
                </label>
                <label>
                  効果音
                  <select
                    aria-label="効果音"
                    value={sfx}
                    onChange={(e) => setSfx(Number(e.target.value))}
                  >
                    <option value={0}>オフ</option>
                    <option value={0.6}>小さめ</option>
                    <option value={1}>標準</option>
                  </select>
                </label>
                <label>
                  視点
                  <select
                    aria-label="視点"
                    value={camera}
                    onChange={(e) => setCamera(e.target.value as CameraMode)}
                  >
                    {cameraOrder.map((k) => (
                      <option key={k} value={k}>
                        {cameraModes[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  画質
                  <select
                    aria-label="画質"
                    value={quality}
                    onChange={(e) => setQuality(e.target.value as Quality)}
                  >
                    {qualityOrder.map((k) => (
                      <option key={k} value={k}>
                        {qualityModes[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>
            )}
            {view.phase === "paused" ? (
              <>
                <button className="wd-primary" onClick={resume}>
                  滑走を再開 <span aria-hidden="true">↗</span>
                </button>
                <button className="wd-secondary" onClick={begin}>
                  リトライ
                </button>
              </>
            ) : (
              <button className="wd-primary" onClick={begin}>
                {view.phase === "finished" ? "リトライ" : "滑走をはじめる"}{" "}
                <span aria-hidden="true">↗</span>
              </button>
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
