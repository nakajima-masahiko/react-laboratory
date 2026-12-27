import { useRef } from 'react';
import type { PointerEvent, WheelEvent } from 'react';
import { STANDARD } from '../forms';
import type { FormEntry } from '../forms';
import { jointsAt, musclesAt } from '../motion/anatomy';
import { JOINT_LABELS, RANGE } from '../motion/joints';
import type { JointId } from '../motion/joints';
import { STROKES, STROKE_LABELS } from '../motion/library';
import { indexAtTime, timeAtIndex } from '../motion/skeleton';
import { FRAME_COUNT, IMPACT_INDEX, PREP } from '../motion/types';
import type { StrokeId } from '../motion/types';
import type { LabState } from '../render/scene';

interface Props {
  lab: LabState;
  forms: FormEntry[];
  chosen: Partial<Record<StrokeId, string>>;
  onChoose: (stroke: StrokeId, id: string) => void;
  onDelete: (id: string) => void;
  onVideo: () => void;
  onClose: () => void;
  edit: (patch: Partial<LabState>) => void;
}

const ROWS: JointId[] = ['twist', 'raiseR', 'rotateR', 'elbowR', 'kneeL', 'kneeR', 'hipL', 'hipR', 'bend'];
const place = (id: JointId, v: number) => Math.max(0, Math.min(100, ((v - RANGE[id][0]) / (RANGE[id][1] - RANGE[id][0])) * 100));

export function FormLab({ lab, forms, chosen, onChoose, onDelete, onVideo, onClose, edit }: Props) {
  const drag = useRef<{ x: number; y: number } | null>(null);
  const { motion } = lab;
  const { stroke } = motion;
  const start = timeAtIndex(motion, 0);
  const end = timeAtIndex(motion, FRAME_COUNT - 1);
  const joints = jointsAt(motion, indexAtTime(motion, lab.time));
  const muscles = musclesAt(motion, lab.time);
  const list = forms.filter((f) => f.motion.stroke === stroke);
  const current = list.find((f) => f.motion.id === motion.id);
  const inUse = (chosen[stroke] ?? STANDARD[stroke].id) === motion.id;
  const show = (f: FormEntry) => edit({ motion: f.motion, compare: null, time: timeAtIndex(f.motion, 0) });
  const jump = (index: number) => edit({ playing: false, time: timeAtIndex(motion, index) });
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    edit({
      yaw: lab.yaw - (e.clientX - drag.current.x) * 0.008,
      pitch: Math.max(-0.15, Math.min(1.3, lab.pitch + (e.clientY - drag.current.y) * 0.006)),
    });
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const zoom = (e: WheelEvent) =>
    edit({ distance: Math.max(2.4, Math.min(8, lab.distance * (1 + e.deltaY * 0.001))) });
  const overhead = stroke === 'serve' || stroke === 'smash';
  const other = list.find((f) => f.motion.id !== motion.id);
  return (
    <div className="rt-lab">
      <div
        className="rt-orbit"
        role="application"
        aria-label="ドラッグで視点を回す"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={move}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onWheel={zoom}
      />
      <section className="rt-lab-panel" aria-label="フォーム研究">
        <header>
          <h2>フォーム研究</h2>
          <button type="button" onClick={onClose}>閉じる</button>
        </header>
        <div className="rt-chips" role="group" aria-label="種目">
          {STROKES.map((s) => (
            <button
              key={s} type="button" aria-pressed={s === stroke}
              onClick={() => { const f = forms.find((v) => v.motion.stroke === s && v.motion.id === (chosen[s] ?? STANDARD[s].id)); if (f) show(f); }}
            >
              {STROKE_LABELS[s]}
            </button>
          ))}
        </div>
        <label className="rt-select">
          フォーム
          <select value={motion.id} onChange={(e) => { const f = list.find((v) => v.motion.id === e.target.value); if (f) show(f); }}>
            {list.map((f) => <option key={f.motion.id} value={f.motion.id}>{f.name}</option>)}
          </select>
        </label>
        <p className="rt-note">
          {current?.source === 'custom'
            ? '1 本の動画から解析。ラケットの向きは動画から測れないため、標準フォームのものを使います。'
            : '要所の姿勢を手で作り、間をつないだフォームです。選手の計測データは使っていません。'}
        </p>
        <div className="rt-lab-actions">
          <button type="button" className="is-primary" disabled={inUse} onClick={() => onChoose(stroke, motion.id)}>
            {inUse ? '試合で使用中' : '試合で使う'}
          </button>
          <button type="button" onClick={onVideo}>動画から取り込む</button>
          {other && (
            <button type="button" aria-pressed={lab.compare !== null} onClick={() => edit({ compare: lab.compare ? null : other.motion })}>並べて比較</button>
          )}
          {current?.source === 'custom' && <button type="button" onClick={() => onDelete(motion.id)}>削除</button>}
        </div>
        <table className="rt-angles" aria-label="関節の角度と可動域">
          <tbody>
            {ROWS.map((id) => (
              <tr key={id}>
                <th scope="row">{JOINT_LABELS[id]}</th>
                <td>{Math.round(Math.abs(joints[id]))}°</td>
                <td title={`一般の成人の可動域 ${RANGE[id][0]}〜${RANGE[id][1]}°`}><i style={{ left: `${place(id, joints[id])}%` }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="rt-muscles" aria-label="働いている筋肉">
          <h3>いま働いている筋肉（推定）</h3>
          <ul>{muscles.map((m) => <li key={m.name}><b data-mode={m.mode}>{m.mode}</b> {m.name}</li>)}</ul>
          <p className="rt-note">関節の動きから推定したもので、測った値ではありません。横棒の点は、一般の成人の可動域のどこにいるかを示します。</p>
        </div>
      </section>
      <div className="rt-timeline">
        <button type="button" onClick={() => edit({ playing: !lab.playing })}>{lab.playing ? '停止' : '再生'}</button>
        <input
          type="range" aria-label="再生位置" min={start} max={end} step={0.005} value={Math.min(end, lab.time)}
          onChange={(e) => edit({ playing: false, time: Number(e.target.value) })}
        />
        <div className="rt-keys" role="group" aria-label="要所へ移動">
          <button type="button" onClick={() => jump(8)}>構え</button>
          <button type="button" onClick={() => jump(PREP)}>{overhead ? 'トロフィー' : '振り出し'}</button>
          <button type="button" onClick={() => jump(IMPACT_INDEX)}>インパクト</button>
          <button type="button" onClick={() => jump(FRAME_COUNT - 6)}>振り抜き</button>
        </div>
        <div className="rt-keys" role="group" aria-label="再生の速さ">
          {[0.15, 0.35, 1].map((v) => (
            <button key={v} type="button" aria-pressed={lab.speed === v} onClick={() => edit({ speed: v, playing: true })}>{v === 1 ? '実速' : `${v}×`}</button>
          ))}
          <button type="button" aria-pressed={lab.skeleton} onClick={() => edit({ skeleton: !lab.skeleton })}>骨格</button>
        </div>
      </div>
    </div>
  );
}
