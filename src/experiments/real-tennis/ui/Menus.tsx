import { useState } from 'react';
import type { Difficulty, Mode, StartOptions, Tennis } from '../game/engine';
import type { RivalStyle } from '../game/rival';
import type { Look } from '../players';
import { BUILD_NAMES, faceName } from './looks';
import { SHOTS } from './shots';

export type MatchSettings = StartOptions;

/** simple = タップだけ、skill = 力をためて、打ち方も選ぶ、full = 移動も自分で */
type Control = 'simple' | 'skill' | 'full';

const CONTROLS: Record<Control, { name: string; note: string }> = {
  simple: { name: 'タップだけ', note: '球が来たら、打ちたい側を押すだけ。走るのも構えるのも自動です。' },
  skill: { name: '打ち分け', note: '打ち方のボタンを押し続けて力をため、離して打ちます。走るのは自動です。' },
  full: { name: '移動も自分で', note: '走って、狙って、打ちます。打つ直前の足の位置と、打った後の戻りだけ手伝います。' },
};

const DIFFICULTY: [Difficulty, string][] = [['easy', 'やさしい'], ['normal', 'ふつう'], ['hard', 'つよい']];

/** 相手のタイプ。強さとは別に選ぶ */
const RIVALS: Record<RivalStyle, { name: string; note: string; tip: string }> = {
  counter: { name: '粘る', note: '足が速く、何でも拾う。球は軽い', tip: '中央へ返し続けると粘り負けします。左右に走らせて、後ろに下がったらドロップが効きます。' },
  power: { name: '攻める', note: '重い強打。踏み出しと、打った後の戻りが遅い', tip: '左右に振ると崩れます。走らされたら、スライスかロブで時間を作れます。' },
};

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

export function TitleScreen({ hidden, look, onPick, learned, onStart, onLab, onVideo }: {
  hidden: boolean; look: Look; onPick: () => void;
  learned: { simple: boolean; skill: boolean };   onStart: (s: MatchSettings) => void; onLab: () => void; onVideo: () => void;
}) {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [style, setStyle] = useState<RivalStyle>('counter');
  const [games, setGames] = useState(2);
  const [control, setControl] = useState<Control>('simple');
  const start = (mode: Mode, lesson = false) =>
    onStart({ mode, difficulty, games, style, assist: control !== 'full', simple: control === 'simple' || (lesson && control === 'full'), skill: control === 'skill', lesson });
  const known = control === 'full' || learned[control];
  return (
    <section className="rt-title" aria-label="スタート画面" hidden={hidden}>
      <header>
        <h1>REAL TENNIS</h1>
        <button type="button" className="rt-pick" onClick={onPick}><span>選手を選ぶ</span><small>{faceName(look.face)}・{BUILD_NAMES[look.build]}</small></button>
      </header>
      <p>{CONTROLS[control].note}</p>
      <Choice label="相手の強さ" value={difficulty} options={DIFFICULTY} onChange={setDifficulty} />
      <div className="rt-pair">
        <Choice label="相手のタイプ" value={style} options={(['counter', 'power'] as const).map((k) => [k, RIVALS[k].name])} onChange={setStyle} />
        <Choice label="先取ゲーム数" value={games} options={[[2, '2'], [4, '4'], [6, '6']]} onChange={setGames} />
      </div>
      <p className="rt-rival">{RIVALS[style].name}相手: {RIVALS[style].note}</p>
      <Choice label="操作" value={control} options={(Object.keys(CONTROLS) as Control[]).map((k) => [k, CONTROLS[k].name])} onChange={setControl} />
      <div className="rt-actions">
        <button type="button" className={known ? 'is-wide' : 'is-wide is-primary'} onClick={() => start('practice', true)}>遊び方を体験</button>
        <button type="button" className={known ? 'is-wide is-primary' : 'is-wide'} onClick={() => start('match')}>試合をはじめる</button>
        <button type="button" onClick={() => start('practice')}>練習</button>
        <button type="button" onClick={onLab}>フォーム研究</button>
        <button type="button" onClick={onVideo}>自分の動画</button>
      </div>
    </section>
  );
}

export function PauseMenu({ simple, skill, touch, onResume, onQuit }: { simple: boolean; skill: boolean; touch: boolean; onResume: () => void; onQuit: () => void }) {
  return (
    <div className="rt-modal" role="dialog" aria-modal="true" aria-label="一時停止">
      <h2>一時停止</h2>
      {skill ? (
        <dl className="rt-help">
          <div><dt>ためて打つ</dt><dd>ボタンを押し続け、輪が重なる瞬間に離す</dd></div>
          <div><dt>狙い</dt><dd>押したまま左右へずらす{touch ? '' : '（矢印キーでも可）'}</dd></div>
          {(Object.keys(SHOTS) as (keyof typeof SHOTS)[]).map((k) => (
            <div key={k}><dt>{SHOTS[k].name}</dt><dd>{SHOTS[k].note}{touch ? '' : `（${SHOTS[k].key}）`}</dd></div>
          ))}
          <div><dt>ための注意</dt><dd>ためるほど強いが、走りが遅くなり、乱れやすい</dd></div>
        </dl>
      ) : simple ? (
        <dl className="rt-help">
          <div><dt>サーブ</dt><dd>画面を1回{touch ? 'タップ' : 'クリック（SPACE でも可）'}</dd></div>
          <div><dt>打ち返す</dt><dd>外の輪が内側に重なる瞬間に{touch ? 'タップ' : 'クリック'}</dd></div>
          <div><dt>狙い</dt><dd>画面の右側なら右へ、左側なら左へ飛ぶ</dd></div>
          <div><dt>押さないと</dt><dd>自動でゆるく返す。走るのも自動</dd></div>
        </dl>
      ) : <dl className="rt-help">
        <div><dt>ドライブ</dt><dd>SPACE / Z。サーブのトスと打球も同じ</dd></div>
        <div><dt>スライス</dt><dd>X。手前を狙うとドロップショット</dd></div>
        <div><dt>ロブ</dt><dd>C。サーブでは入りやすいスピン</dd></div>
        <div><dt>狙いと移動</dt><dd>矢印 / WASD / スティック</dd></div>
        <div><dt>自動の手伝い</dt><dd>押した後は打点まで足を合わせ、打った後は何も倒さなければ中央へ戻る</dd></div>
      </dl>}
      <div className="rt-actions">
        <button type="button" className="is-primary" autoFocus onClick={onResume}>続ける</button>
        <button type="button" onClick={onQuit}>タイトルへ</button>
      </div>
    </div>
  );
}

export function LessonDone({ skill, onMatch, onAgain, onQuit }: { skill: boolean; onMatch: () => void; onAgain: () => void; onQuit: () => void }) {
  return (
    <div className="rt-modal" role="dialog" aria-modal="true" aria-label="体験の終わり">
      <h2>これで遊べます！</h2>
      <p>試合も同じ操作です。{skill ? 'サーブも、ボタンを押し続けて離すだけ。' : 'サーブは画面を1回押すだけ。'}押し遅れても自動で返すので、気楽に続けてください。</p>
      <div className="rt-actions">
        <button type="button" className="is-primary" autoFocus onClick={onMatch}>試合をはじめる</button>
        <button type="button" onClick={onAgain}>もう一度体験</button>
        <button type="button" onClick={onQuit}>タイトルへ</button>
      </div>
    </div>
  );
}

export function ResultScreen({ game, full, onAgain, onQuit }: { game: Tennis; /** 移動も自分で動かす操作だった */ full: boolean; onAgain: () => void; onQuit: () => void }) {
  const { stats: s, score } = game;
  const finishes = Object.entries(s.wonBy).sort((a, b) => b[1] - a[1]);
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
      {finishes.length > 0 && <p>決め手: {finishes.map(([k, n]) => `${k} ${n}`).join(' / ')}</p>}
      {score.winner === 1 && <p className="rt-tip">次は: {game.simple && !game.skill ? RIVALS[game.style].tip.split('。')[0] + '。狙いは押す場所で変わります。' : RIVALS[game.style].tip}{full ? '' : '輪が重なる瞬間に近いほど、球が速くなります。'}</p>}
      <div className="rt-actions">
        <button type="button" className="is-primary" autoFocus onClick={onAgain}>もう一度</button>
        <button type="button" onClick={onQuit}>タイトルへ</button>
      </div>
    </div>
  );
}
