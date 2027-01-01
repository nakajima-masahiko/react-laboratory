import { advance } from './life/model';
import { vistas } from './views';
import { lazy, Suspense } from 'react';
import type { MapState } from './world/CityMap';
import { isTrainCamera } from './routeGeometry';
import { useSound } from './audio/useSound';
import { Speaker, SoundPanel } from './SoundPanel';
import { TrainPicker } from './TrainPicker';
import { DayPanel, SkyLabel } from './DayPanel';
import { wrap } from './day';
import { Monitor } from './Monitor';
import { useEffect, useRef, useState, useCallback } from 'react';
import { compare } from './compare';
import { decision, frame, stations } from './engine';
import { levels, type Quality } from './morning';
import { createScene } from './scene';
import { Comparison, Control } from './panels';
import { clock, label, late, names, status, type Case } from './presentation';
import './style.css';

const CityMap = lazy(() => import('./world/CityMap'));
const cameras = [
  'ホーム',
  '編成追尾',
  '運転席',
  '上空俯瞰',
  '車両近景',
  '駅設備',
  '乗降',
  ...vistas.map((v) => v.name),
];
const tabs = ['鑑賞', '指令', '比較', '地図'];
const opening = 259;
export default function Railway() {
  const [monitor, setMonitor] = useState(() =>
    [location.search, location.hash.split('?')[1]].some((s) => new URLSearchParams(s).get('perf') === '1'),
  );
  const [crowd, setCrowd] = useState(-1);
  const streetTime = useRef(0);
  const skyTime = useRef(420);
  const [minute, showMinute] = useState(420);
  const [speed, setSpeed] = useState(8);
  const [running, setRunning] = useState(false);
  const [panel, setPanel] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [job, setJob] = useState<Quality[] | null>(null);
  const [quality, setQuality] = useState<Quality>('Auto');
  const [options] = useState(() => compare());
  const [unsupported, setUnsupported] = useState(false);
  const [key, setKey] = useState<Case>('normal');
  const [tab, setTab] = useState(0);
  const [atlas] = useState(() => {
    let saved: MapState | undefined;
    return {
      read: () => saved,
      write: (state: MapState) => {
        saved = state;
      },
    };
  });
  const [mode, setMode] = useState(0);
  const [station, setStation] = useState(2);
  const [selected, setSelected] = useState(0);
  const [rate, setRate] = useState(2.5);
  const [playing, play] = useState(true);
  const [time, display] = useState(opening);
  const cursor = useRef(opening);
  const skyButton = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<ReturnType<typeof createScene> | null>(null);
  const run = options[key].run;
  const [soundPanel, setSoundPanel] = useState(false);
  const speaker = useRef<HTMLButtonElement>(null);
  const sound = useSound(
    run,
    cursor,
    skyTime,
    streetTime,
    station,
    mode,
    selected,
    playing ? rate : 0,
    !!tab || !!job,
  );
  const train = run.trains[selected];
  const f = frame(train, time);
  const follows = isTrainCamera(mode);
  const shownStation = follows && !f ? (time < train.begin !== train.s.up ? 0 : 5) : station;
  const go = useCallback((value: number) => {
    cursor.current = value;
    display(value);
  }, []);
  const resetSound = sound.seek;
  const pick = useCallback(
    (i: number) => {
      resetSound();
      setSelected(i);
      setMode(1);
      setTab(0);
    },
    [resetSound],
  );
  const openBoard = useCallback(() => {
    setPanel(false);
    setSoundPanel(false);
    setMonitor(false);
  }, []);
  function restart(scenario: Case, start: number, speed: number) {
    sound.seek();
    setKey(scenario);
    setMode(0);
    setSelected(0);
    setStation(start ? 2 : 0);
    setTab(0);
    setRate(speed);
    play(true);
    go(start);
  }
  useEffect(() => {
    function toggle(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (soundPanel) speaker.current?.focus();
        if (panel) skyButton.current?.focus();
        setHidden(false);
        setPanel(false);
        setSoundPanel(false);
      }
      if (
        !hidden &&
        !panel &&
        !soundPanel &&
        e.code === 'KeyP' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.repeat &&
        !job &&
        !tab &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)
      )
        setMonitor((v) => !v);
    }
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, [job, tab, hidden, panel, soundPanel]);
  useEffect(() => {
    if (job) return;
    if (!canvas.current!.getContext('webgl2', { antialias: true })) {
      const id = requestAnimationFrame(() => setUnsupported(true));
      return () => cancelAnimationFrame(id);
    }
    const scene = createScene(canvas.current!, quality);
    view.current = scene;
    return () => {
      view.current = null;
      scene.destroy();
    };
  }, [quality, job]);
  useEffect(() => {
    if (job || tab === 3) return;
    let previous = performance.now(),
      id = 0;
    function draw(now: number) {
      const delta = Math.max(0, now - previous) / 1000;
      previous = now;
      streetTime.current = advance(streetTime.current, delta, playing, running, tab);
      if (playing && tab !== 2) {
        cursor.current = Math.min(run.time, cursor.current + delta * rate);
        if (cursor.current >= run.time) play(false);
      }
      if (!tab && running) {
        skyTime.current = wrap(skyTime.current + delta * speed);
        showMinute(Math.floor(skyTime.current));
      }
      const value = cursor.current;
      display(Math.floor(value));
      if (tab === 0)
        view.current?.draw(
          run,
          value,
          station,
          mode,
          selected,
          playing || running,
          false,
          skyTime.current,
          streetTime.current,
          crowd,
        );
      if ((playing && tab !== 2) || (!tab && running)) id = requestAnimationFrame(draw);
    }
    function refresh() {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(draw);
    }
    refresh();
    const surface = canvas.current;
    surface?.addEventListener('districtready', refresh);
    window.addEventListener('resize', refresh);
    return () => {
      cancelAnimationFrame(id);
      surface?.removeEventListener('districtready', refresh);
      window.removeEventListener('resize', refresh);
    };
  }, [crowd, quality, mode, selected, station, rate, playing, tab, run, job, running, speed, hidden]);
  function seek(value: number) {
    sound.seek();
    play(false);
    go(value);
    if (!tab)
      view.current?.draw(
        run,
        value,
        station,
        mode,
        selected,
        false,
        false,
        skyTime.current,
        streetTime.current,
        crowd,
      );
  }
  function setMinute(m: number) {
    setRunning(false);
    skyTime.current = m;
    showMinute(m);
    if (!playing)
      view.current?.draw(
        run,
        cursor.current,
        station,
        mode,
        selected,
        false,
        false,
        m,
        streetTime.current,
        crowd,
      );
  }
  return (
    <main className={job ? 'railway rw-testing' : hidden ? 'railway rw-film' : 'railway'}>
      <canvas ref={canvas} aria-label="汐見線 3D風景" />
      {hidden && <button className="rw-restore" aria-label="操作を表示" onClick={() => setHidden(false)} />}
      {monitor && !tab && !unsupported && (
        <Monitor
          canvas={canvas}
          view={view}
          job={job}
          setJob={setJob}
          normal={options.normal.run}
          quality={quality}
          camera={cameras[mode]}
          playing={playing || running}
          hide={() => setMonitor(false)}
        />
      )}
      <header inert={!!job}>
        <strong>
          RAILWAY WORLD <small>汐見線の一日</small>
        </strong>
        <nav>
          {[0, 3, 1, 2].map((i) => (
            <button
              key={i}
              aria-pressed={tab === i}
              onClick={() => {
                setTab(i);
                setPanel(false);
                setSoundPanel(false);
              }}
            >
              {tabs[i]}
            </button>
          ))}
        </nav>
        <select aria-label="描画品質" value={quality} onChange={(e) => setQuality(e.target.value as Quality)}>
          {levels.map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
        {!tab && (
          <button
            className="rw-settings"
            aria-label="性能モニター設定"
            aria-pressed={monitor}
            onClick={() => {
              setPanel(false);
              setSoundPanel(false);
              setMonitor((v) => !v);
            }}
          >
            計測
          </button>
        )}
        {!tab && (
          <button
            ref={speaker}
            aria-label="音響設定"
            className="rw-speaker"
            aria-expanded={soundPanel}
            data-on={sound.enabled}
            onClick={() => {
              setMonitor(false);
              setPanel(false);
              setSoundPanel(!soundPanel);
            }}
          >
            <Speaker on={sound.enabled} />
          </button>
        )}
        {tab ? (
          <time>{clock(time)}</time>
        ) : (
          <button
            ref={skyButton}
            className="rw-sky"
            aria-label="光と時間"
            aria-describedby="rw-period"
            aria-expanded={panel}
            onClick={() => {
              setMonitor(false);
              setSoundPanel(false);
              setPanel(!panel);
            }}
          >
            <SkyLabel minute={minute} />
          </button>
        )}
      </header>
      {soundPanel && !tab && !job && !hidden && (
        <SoundPanel
          sound={sound}
          close={() => {
            setSoundPanel(false);
            speaker.current?.focus();
          }}
        />
      )}
      {sound.message && !hidden && !panel && !soundPanel && !monitor && (
        <div className="rw-caption" role="status">
          {sound.message}
        </div>
      )}
      {panel && !tab && !job && !hidden && (
        <DayPanel
          crowd={crowd}
          setCrowd={setCrowd}
          minute={minute}
          operation={clock(time)}
          running={running}
          speed={speed}
          setSpeed={setSpeed}
          setMinute={setMinute}
          setRunning={setRunning}
          close={() => {
            setPanel(false);
            setSoundPanel(false);
            skyButton.current?.focus();
          }}
          hide={() => {
            setPanel(false);
            setSoundPanel(false);
            setHidden(true);
          }}
        />
      )}
      {!tab ? (
        <section className="rw-landscape">
          <div className="rw-sign" data-testid="station-sign">
            <b>{follows && f ? (train.s.up ? '上' : '下') : '0' + (shownStation + 1)}</b>
            <div>
              {follows && f ? label(train) : stations[shownStation]}
              <small>
                {names[key]}
                {minute === 420 && !running ? ' · ' + clock(time) : ''}
              </small>
            </div>
          </div>
          {unsupported && <p>3D表示には WebGL 2 が必要です。指令・比較は利用できます。</p>}
          {!follows && (
            <div className="rw-town">
              <select
                aria-label={stations[station] + 'の街並み'}
                value={mode >= 7 ? mode : ''}
                onChange={(e) => {
                  resetSound();
                  setMode(Number(e.target.value));
                }}
              >
                <option value="">街並み</option>
                {vistas
                  .filter((v) => v.station === station)
                  .map((v) => (
                    <option key={v.name} value={v.id}>
                      {v.name}
                    </option>
                  ))}
              </select>
              {station === 2 && mode < 7 && (
                <div className="rw-signal">
                  {run.signals[Math.floor(time)] ? '◯ 進行' : '× 停止'} 汐見 待避線
                </div>
              )}
            </div>
          )}
        </section>
      ) : tab === 3 ? (
        <Suspense fallback={<p>地図を準備中…</p>}>
          <CityMap
            memory={atlas}
            visit={(id, camera) => {
              sound.seek();
              setStation(id);
              setMode(camera);
              setTab(0);
            }}
          />
        </Suspense>
      ) : (
        <article>
          {tab === 1 ? (
            <Control run={run} selected={selected} time={time} plan={options.normal.run} pick={pick} />
          ) : (
            <Comparison options={options} choose={(k) => restart(k, decision, 5)} />
          )}
        </article>
      )}
      {tab !== 3 && (
        <footer inert={!!job}>
          {tab !== 2 && (
            <>
              <div className="rw-row">
                <TrainPicker
                  trains={run.trains}
                  plan={options.normal.run.trains}
                  selected={selected}
                  time={time}
                  pick={pick}
                  onOpen={openBoard}
                />
                <b>{Math.round((f?.v ?? 0) * 3.6)} km/h</b>
                <span>
                  次 {f && f.next >= 0 ? stations[f.next] : '—'} +
                  {late(train, options.normal.run.trains[selected], time)}秒
                </span>
                <span className="rw-reason">{status(train, time)}</span>
                {!f && <button onClick={() => seek(train.begin)}>入線時刻へ</button>}
                {key === 'hold' && time < 1180 && (
                  <button
                    onClick={() => {
                      setStation(2);
                      setMode(0);
                      setSelected(0);
                      setTab(0);
                      seek(1188);
                    }}
                  >
                    遅延通過へ
                  </button>
                )}
              </div>
              {!tab && (
                <div className="rw-row rw-cameras">
                  <select
                    aria-label="駅"
                    value={follows ? '' : station}
                    onChange={(e) => {
                      resetSound();
                      setStation(+e.target.value);
                      if (follows || mode >= 7) setMode(0);
                    }}
                  >
                    {follows && (
                      <option value="" disabled>
                        駅を選択
                      </option>
                    )}
                    {stations.map((s, i) => (
                      <option key={s} value={i}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {[0, 4, 5, 1, 2, 3].map((i) => (
                    <button
                      key={i}
                      title={(isTrainCamera(i) ? '列車' : '駅') + '視点・' + cameras[i]}
                      className={i === 1 ? 'rw-train-group' : undefined}
                      aria-pressed={mode === i}
                      onClick={() => {
                        if (follows !== isTrainCamera(i)) resetSound();
                        setMode(i);
                      }}
                    >
                      {cameras[i]}
                    </button>
                  ))}
                </div>
              )}
              <div className="rw-row">
                <button
                  aria-label={playing ? '一時停止' : '再生'}
                  onClick={() => {
                    if (time >= run.time) go(0);
                    play(!playing);
                  }}
                >
                  {playing ? 'Ⅱ' : '▶'}
                </button>
                {[1, 2.5, 5, 30].map((r) => (
                  <button key={r} aria-pressed={r === rate} onClick={() => setRate(r)}>
                    {r}×
                  </button>
                ))}
                <input
                  aria-label="運行時刻"
                  type="range"
                  min="0"
                  max={run.time}
                  value={time}
                  onChange={(e) => seek(+e.target.value)}
                />
              </div>
            </>
          )}
          <div className="rw-row">
            <button onClick={() => restart('normal', 0, 5)}>朝の始発から</button>
            <button onClick={() => restart('normal', opening, 2.5)}>追い越しをもう一度</button>
            <button
              onClick={() => {
                restart('hold', 0, 30);
                setSelected(1);
              }}
            >
              15分遅延
            </button>
            <button
              onClick={() => {
                restart('hold', decision, 5);
                setSoundPanel(false);
                setTab(2);
                play(false);
              }}
            >
              判断へ
            </button>
            <button onClick={() => restart('normal', opening, 2.5)}>リセット</button>
          </div>
        </footer>
      )}
    </main>
  );
}
