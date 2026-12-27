import { useState } from 'react';
import type { Difficulty, Mode, Tennis } from '../game/engine';

export interface MatchSettings { mode: Mode; difficulty: Difficulty; games: number; assist: boolean }

const DIFFICULTY: [Difficulty, string][] = [['easy', 'やさしい'], ['normal', 'ふつう'], ['hard', 'つよい']];

function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div className="rt-choice" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {options.map(([v, name]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

export function TitleScreen({ onStart, onLab, onVideo }: {
  onStart: (s: MatchSettings) => void; onLab: () => void; onVideo: () => void;
}) {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [games, setGames] = useState(2);
  const [assist, setAssist] = useState(true);
  const start = (mode: Mode) => onStart({ mode, difficulty, games, assist });
  return (
    <section className="rt-title" aria-label="スタート画面">
      <h1>REAL TENNIS</h1>
      <p>上級者 24 人の動画を骨格推定AIで解析し、そのフォームで打つテニス。</p>
      <Choice label="相手の強さ" value={difficulty} options={DIFFICULTY} onChange={setDifficulty} />
      <Choice label="試合の長さ" value={games} options={[[2, '2 ゲーム先取'], [4, '4 ゲーム'], [6, '6 ゲーム']]} onChange={setGames} />
      <Choice label="移動" value={assist ? 1 : 0} options={[[1, '自動で追う'], [0, '自分で動く']]} onChange={(v) => setAssist(v === 1)} />
      <div className="rt-actions">
        <button type="button" className="is-primary" onClick={() => start('match')}>試合をはじめる</button>
        <button type="button" onClick={() => start('practice')}>練習</button>
        <button type="button" onClick={onLab}>フォーム研究</button>
        <button type="button" onClick={onVideo}>自分の動画</button>
      </div>
    </section>
  );
}

export function PauseMenu({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  return (
    <div className="rt-modal" role="dialog" aria-modal="true" aria-label="一時停止">
      <h2>一時停止</h2>
      <dl className="rt-help">
        <div><dt>ドライブ</dt><dd>SPACE / Z。サーブのトスと打球も同じ</dd></div>
        <div><dt>スライス</dt><dd>X。手前を狙うとドロップショット</dd></div>
        <div><dt>ロブ</dt><dd>C。サーブでは入りやすいスピン</dd></div>
        <div><dt>狙いと移動</dt><dd>矢印 / WASD / スティック</dd></div>
      </dl>
      <div className="rt-actions">
        <button type="button" className="is-primary" autoFocus onClick={onResume}>続ける</button>
        <button type="button" onClick={onQuit}>タイトルへ</button>
      </div>
    </div>
  );
}

export function ResultScreen({ game, onAgain, onQuit }: { game: Tennis; onAgain: () => void; onQuit: () => void }) {
  const { stats: s, score } = game;
  const rows: [string, number, number][] = [
    ['エース', s.aces[0], s.aces[1]],
    ['ウィナー', s.winners[0], s.winners[1]],
    ['ミス', s.errors[0], s.errors[1]],
  ];
  return (
    <div className="rt-modal" role="dialog" aria-modal="true" aria-label="試合結果">
      <h2>{score.winner === 0 ? '勝利！' : '惜敗'} {score.games[0]} – {score.games[1]}</h2>
      <table className="rt-stats">
        <thead><tr><th /><th scope="col">あなた</th><th scope="col">相手</th></tr></thead>
        <tbody>
          {rows.map(([n, a, b]) => <tr key={n}><th scope="row">{n}</th><td>{a}</td><td>{b}</td></tr>)}
        </tbody>
      </table>
      <p>最長ラリー {s.longestRally} 本 / 最速サーブ {Math.round(s.topServe)} km/h / PERFECT {s.perfect} 回</p>
      <div className="rt-actions">
        <button type="button" className="is-primary" autoFocus onClick={onAgain}>もう一度</button>
        <button type="button" onClick={onQuit}>タイトルへ</button>
      </div>
    </div>
  );
}
