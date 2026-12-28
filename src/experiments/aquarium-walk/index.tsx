import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { tanks, type TankTheme } from "./data";
import { useAquariumControls, type MovementKey } from "./control-store";
import "./styles.css";
const AquariumScene = lazy(() => import("./AquariumScene"));
class SceneBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="walk-aquarium-loading" role="status">
        3D展示を読み込めませんでした。再読み込みをお試しください。館内案内の解説は引き続きご覧いただけます。
      </div>
    ) : (
      this.props.children
    );
  }
}
function TouchButton({
  control,
  label,
  symbol,
}: {
  control: MovementKey;
  label: string;
  symbol: string;
}) {
  const release = () =>
    useAquariumControls.getState().setPressed(control, false);
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        useAquariumControls.getState().setPressed(control, true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      {symbol}
    </button>
  );
}
export default function AquariumWalkLab() {
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [guide, setGuide] = useState(false);
  const [details, setDetails] = useState(false);
  const [notice, setNotice] = useState("");
  const root = useRef<HTMLElement>(null);
  const guideButton = useRef<HTMLButtonElement>(null);
  const current = useAquariumControls((s) => s.currentTank);
  const reducedMotion = useAquariumControls((s) => s.reducedMotion);
  const tank = tanks.find((t) => t.id === current) ?? tanks[0];
  const onReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () =>
      useAquariumControls.getState().setReducedMotion(media.matches);
    motion();
    media.addEventListener("change", motion);
    const lock = () => setPointerLocked(Boolean(document.pointerLockElement));
    document.addEventListener("pointerlockchange", lock);
    return () => {
      media.removeEventListener("change", motion);
      document.removeEventListener("pointerlockchange", lock);
      useAquariumControls.getState().setActive(false);
      if (document.pointerLockElement) document.exitPointerLock();
    };
  }, []);
  useEffect(() => {
    useAquariumControls.getState().setActive(started && !guide);
  }, [started, guide]);
  const enter = () => {
    setStarted(true);
    root.current?.focus();
  };
  const look = async () => {
    try {
      const canvas = root.current?.querySelector("canvas");
      if (!canvas?.requestPointerLock) throw new Error("unavailable");
      await canvas.requestPointerLock();
      setNotice("");
    } catch {
      setNotice(
        "視点ロックを利用できません。矢印キーか画面のボタンで見回せます。",
      );
    }
    root.current?.focus();
  };
  const visit = (id: TankTheme) => {
    useAquariumControls.getState().visit(id);
    setStarted(true);
    setGuide(false);
    setDetails(false);
    root.current?.focus();
  };
  const openGuide = () => {
    if (document.pointerLockElement) document.exitPointerLock();
    setGuide(true);
  };
  const closeGuide = () => {
    setGuide(false);
    guideButton.current?.focus();
  };
  return (
    <main
      ref={root}
      tabIndex={-1}
      className="walk-aquarium"
      data-testid="aquarium-walk"
      data-scene-ready={ready}
      onKeyDown={(e) => {
        if (e.key === "Escape" && guide) closeGuide();
      }}
    >
      <div className="aq-scene">
        <SceneBoundary>
          <Suspense
            fallback={
              <div className="walk-aquarium-loading">
                海の光を準備しています…
              </div>
            }
          >
            <AquariumScene onReady={onReady} />
          </Suspense>
        </SceneBoundary>
      </div>
      <div className="aq-shade" aria-hidden="true" />
      <header className="aq-header">
        <div className="aq-wordmark">
          <span className="aq-mark" aria-hidden="true">
            ≋
          </span>
          <div>
            <span>UMI / MEGURI</span>
            <small>日本の海をめぐる、空想水族館</small>
          </div>
        </div>
        <div className="aq-header-right">
          <span className="aq-live">SPECIAL EXHIBITION</span>
          <button ref={guideButton} onClick={openGuide} aria-expanded={guide}>
            館内案内 <span aria-hidden="true">↗</span>
          </button>
        </div>
      </header>
      {!started && !guide && (
        <section className="aq-welcome" aria-label="水族館を開始">
          <p className="aq-eyebrow">ひとつの館で、日本の海を旅する。</p>
          <h2>
            海の、
            <br />
            忘れられない
            <br />
            <em>瞬間を。</em>
          </h2>
          <p className="aq-lead">
            黒潮の巨影。銀色のうず。星のような海月。
            <br />
            日本各地の水族館に着想を得た、六つの企画展示。
          </p>
          <button className="aq-primary" onClick={enter}>
            海をめぐる <span aria-hidden="true">→</span>
          </button>
          <p className="aq-caption">自由に歩く / 展示を選んで移動 / 音声なし</p>
        </section>
      )}
      {!started && !guide && (
        <div className="aq-cover-note">
          <span>01 — THE KUROSHIO</span>
          <strong>黒潮の大きな旅</strong>
          <small>
            {ready ? "この青の向こうへ。" : "3D展示を準備しています…"}
          </small>
        </div>
      )}
      {started && !guide && (
        <>
          <section className="aq-exhibit" aria-live="polite">
            <p className="aq-eyebrow">
              {tank.number} / 06 <span>{tank.subtitle}</span>
            </p>
            <h2>{tank.title}</h2>
            <p>{tank.region}</p>
            <button
              className="aq-text-button"
              onClick={() => setDetails(!details)}
              aria-expanded={details}
            >
              {details ? "解説を閉じる −" : "この海を知る ＋"}
            </button>
            {details && (
              <div className="aq-description">
                <p>{tank.description}</p>
                <small>{tank.species}</small>
              </div>
            )}
          </section>
          <div className="aq-controls">
            <button
              onClick={() =>
                useAquariumControls.getState().setReducedMotion(!reducedMotion)
              }
              aria-pressed={reducedMotion}
            >
              {reducedMotion ? "生きものを動かす" : "動きを止める"}
            </button>
            {!pointerLocked && <button onClick={look}>マウスで見回す</button>}
            <span>
              {pointerLocked
                ? "ESC でカーソルを戻す"
                : "WASD 移動 / ← → 見回す"}
            </span>
            <div className="aq-pad" aria-label="移動と視点の操作">
              <TouchButton control="turnLeft" label="左を見る" symbol="↶" />
              <TouchButton control="forward" label="前へ進む" symbol="↑" />
              <TouchButton control="turnRight" label="右を見る" symbol="↷" />
              <TouchButton control="left" label="左へ移動" symbol="←" />
              <TouchButton control="backward" label="後ろへ戻る" symbol="↓" />
              <TouchButton control="right" label="右へ移動" symbol="→" />
            </div>
          </div>
          {notice && (
            <p className="aq-notice" role="status">
              {notice}
            </p>
          )}
        </>
      )}
      {guide && (
        <section className="aq-guide" aria-label="館内案内">
          <div className="aq-guide-heading">
            <div>
              <p className="aq-eyebrow">EXHIBITION GUIDE</p>
              <h2>六つの海、六つの出会い。</h2>
            </div>
            <button autoFocus onClick={closeGuide}>
              閉じる ×
            </button>
          </div>
          <p className="aq-guide-intro">
            気になる展示から、旅をはじめましょう。各展示へ直接移動できます。
          </p>
          <div className="aq-guide-grid">
            {tanks.map((t) => (
              <button
                key={t.id}
                className="aq-guide-card"
                onClick={() => visit(t.id)}
              >
                <img src={t.texture} alt="" />
                <span className="aq-card-number">{t.number}</span>
                <div>
                  <small>{t.subtitle}</small>
                  <strong>{t.title}</strong>
                  <p>{t.highlight}</p>
                  <span>{t.region} ↗</span>
                </div>
              </button>
            ))}
          </div>
          <p className="aq-disclaimer">
            実在の水族館の魅力に着想を得た非公式の創作展示です。施設の再現・監修・提携を示すものではありません。生きものの形や動きは鑑賞用に簡略化しています。
          </p>
          <details>
            <summary>着想を得た水族館</summary>
            <p>
              {tanks.map((t) => `${t.number} ${t.inspiration}`).join(" ／ ")}
            </p>
          </details>
        </section>
      )}
      {!guide && (
        <footer className="aq-footer">
          <span className="aq-footer-label">EXPLORE THE OCEAN</span>
          <nav aria-label="展示を選ぶ">
            {tanks.map((t) => (
              <button
                key={t.id}
                onClick={() => visit(t.id)}
                aria-label={`${t.number} ${t.title}へ移動`}
                aria-current={current === t.id ? "location" : undefined}
              >
                <span>{t.number}</span>
                <span>{t.title}</span>
              </button>
            ))}
          </nav>
          <span className="aq-footer-end">
            6 EXHIBITIONS
            <br />
            ONE OCEAN
          </span>
        </footer>
      )}
    </main>
  );
}
