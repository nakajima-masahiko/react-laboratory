import { useEffect, useRef, useState } from 'react';
import { FEET_OFF, HANDS_OFF, PHASES } from './content';
import Evidence from './Evidence';
import { END, START, trajectoryAt } from './model/pose';
import { createViewer } from './viewer';
import type { Viewer } from './viewer';
import './styles.css';

const SPEEDS = [
  { label: '等速', value: 1 },
  { label: '1/4', value: 0.25 },
  { label: '1/10', value: 0.1 },
];
const VIEWS = [
  { label: '斜め', value: { yaw: 0.88, pitch: 0.13, zoom: 1 } },
  { label: '横', value: { yaw: Math.PI / 2, pitch: 0.07, zoom: 1 } },
  { label: '正面', value: { yaw: 0.02, pitch: 0.1, zoom: 1 } },
  { label: '後ろ上', value: { yaw: 2.55, pitch: 0.42, zoom: 1.05 } },
];
const SKINS = [
  { label: '生体', value: 1 },
  { label: '骨格を透視', value: 0.28 },
];

interface ChoiceProps<T> {
  label: string;
  options: { label: string; value: T }[];
  initial: number;
  onChoose: (value: T) => void;
}

function Choice<T>({ label, options, initial, onChoose }: ChoiceProps<T>) {
  const [chosen, setChosen] = useState(initial);
  return (
    <div className="ptero-choice" role="group" aria-label={label}>
      {options.map((option, i) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={i === chosen}
          onClick={() => {
            setChosen(i);
            onChoose(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const phaseAt = (t: number) => PHASES.findLastIndex((phase) => t >= phase.start);
const contactAt = (t: number) => (t < FEET_OFF ? '手と足' : t < HANDS_OFF ? '手だけ' : 'なし');

export default function PterosaurLaunch() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [supported] = useState(() => !!document.createElement('canvas').getContext('webgl2'));
  const [playing, setPlaying] = useState(false);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!canvas.current) return;
    const created = createViewer(canvas.current, {
      // 毎フレーム変わる値は DOM へ直接書き、React の再描画は局面の切り替わりだけにする
      onFrame: (t) => {
        setPhase(Math.max(0, phaseAt(t)));
        if (slider.current) slider.current.value = String(t);
        if (!readout.current) return;
        const [, height, vx, vy] = trajectoryAt(t);
        readout.current.textContent = [
          `${t.toFixed(2)} 秒`,
          `肩の高さ ${height.toFixed(2)} m`,
          `速さ ${Math.hypot(vx, vy).toFixed(1)} m/s`,
          `接地 ${contactAt(t)}`,
          '地面の目盛り 1 m',
          '人型 170 cm',
        ].join('\n');
      },
      onPlayingChange: setPlaying,
    });
    viewer.current = created;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) created?.seek(0.93);
    else created?.setPlaying(true);
    return () => {
      created?.dispose();
      viewer.current = null;
    };
  }, []);

  const current = PHASES[phase];
  return (
    <article className="ptero">
      <section className="ptero-stage" aria-label="3D再現">
        {supported ? (
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label="翼竜の3Dモデル。ドラッグか矢印キーで回転、スペースキーで再生と停止"
          />
        ) : (
          <p className="ptero-unsupported">この端末ではWebGL2が使えないため、3D表示ができません。</p>
        )}
        <header>
          <h1>翼竜の離陸</h1>
          <p>
            アンハングエラ 翼幅約5m
            <br />
            四肢跳躍（quad launch）仮説
          </p>
        </header>
        <div ref={readout} className="ptero-readout" />
        <div className="ptero-zoom">
          <button type="button" aria-label="拡大" onClick={() => viewer.current?.zoomBy(0.8)}>
            +
          </button>
          <button type="button" aria-label="縮小" onClick={() => viewer.current?.zoomBy(1.25)}>
            −
          </button>
        </div>
      </section>

      <section className="ptero-controls" aria-label="再生の操作">
        <div className="ptero-caption">
          <h2>{current.name}</h2>
          <span data-assumed={current.assumed}>{current.assumed ? '本モデルの仮定を含む' : '順序は文献に基づく'}</span>
          <p>{current.text}</p>
        </div>
        <div className="ptero-phases" role="group" aria-label="局面へ移動">
          {PHASES.map((item, i) => (
            <button
              key={item.name}
              type="button"
              aria-current={i === phase ? 'step' : undefined}
              onClick={() => viewer.current?.seek(item.start + 0.001)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <input
          ref={slider}
          type="range"
          aria-label="時刻"
          min={START}
          max={END}
          step={0.005}
          defaultValue={START}
          onChange={(e) => {
            viewer.current?.setPlaying(false);
            viewer.current?.seek(Number(e.target.value));
          }}
        />
        <div className="ptero-row">
          <button type="button" className="ptero-play" onClick={() => viewer.current?.toggle()}>
            {playing ? '一時停止' : '再生'}
          </button>
          <Choice label="速さ" options={SPEEDS} initial={1} onChoose={(v) => viewer.current?.setSpeed(v)} />
          <Choice label="視点" options={VIEWS} initial={0} onChoose={(v) => viewer.current?.setView(v)} />
          <Choice label="表示" options={SKINS} initial={0} onChoose={(v) => viewer.current?.setSkinAlpha(v)} />
        </div>
      </section>
      <Evidence />
    </article>
  );
}
