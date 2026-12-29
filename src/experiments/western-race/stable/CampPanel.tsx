import { DAYS, FEEDS, WORKS, signsOf, verdictOf } from './condition';
import type { CampControls } from './use-camp';

function Pick<T extends string>({ name, all, value, onPick }: { name: string; all: readonly [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="wr-plan" role="group" aria-label={name}>
      <span>{name}</span>
      {all.map(([id, label]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => onPick(id)}>{label}</button>)}
    </div>
  );
}

/** 体調の見方。直し方もここで分かる */
function Guide() {
  return (
    <details className="wr-guide">
      <summary>見方</summary>
      <ul>
        <li><b>目や耳に力がなく、歩みが重い</b>疲れている。休ませる。</li>
        <li><b>耳がせわしなく、急いで歩く</b>元気が余っている。運動させる。</li>
        <li><b>あばらが浮き、つやがない</b>やせている。麦を多めにする。</li>
        <li><b>お腹が丸い</b>重い。干し草だけにする。</li>
      </ul>
    </details>
  );
}

/** 体調を見て、レースまでの日々の過ごし方を決める */
export function CampPanel({ camp: c, onRace }: { camp: CampControls; onRace: () => void }) {
  const { camp, walked, walking, doing } = c;
  const left = DAYS - camp.day;
  if (doing) {
    return (
      <div className="wr-camp" data-testid="camp" data-day={camp.day} data-busy="true">
        <div className="wr-camp__head">
          <p role="status">{doing}</p>
          <button type="button" onClick={c.skip}>とばす</button>
        </div>
      </div>
    );
  }
  const signs = signsOf(camp);
  const verdict = left === 0 ? verdictOf(camp) : null;
  const rows: [string, string][] = [['目', signs.eyes], ['耳', signs.ears], ['体', signs.coat], ['歩き方', walked ? signs.walk : '歩かせると分かる']];
  return (
    <div className="wr-camp" data-testid="camp" data-day={camp.day}>
      <div className="wr-camp__head">
        <p role="status">
          <b>{left === 0 ? 'レースの日' : `レースまで あと${left}日`}</b>
          <span>{c.news}</span>
        </p>
        {!verdict && <Guide />}
      </div>
      <dl className="wr-signs">
        {rows.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}
      </dl>
      {verdict ? (
        <div className="wr-camp__go">
          <p className="wr-verdict" data-testid="verdict"><b>{verdict.title}</b>{verdict.note}</p>
          <button type="button" onClick={c.walk}>{walking ? '馬房へ戻す' : '歩かせて見る'}</button>
          <button type="button" className="wr-go" onClick={onRace}>この馬でレースへ</button>
        </div>
      ) : (
        <div className="wr-camp__go">
          <Pick name="運動" all={WORKS} value={c.work} onPick={c.setWork} />
          <Pick name="飼い葉" all={FEEDS} value={c.feed} onPick={c.setFeed} />
          <button type="button" onClick={c.walk}>{walking ? '馬房へ戻す' : '歩かせて見る'}</button>
          <button type="button" className="wr-go" onClick={c.pass}>この日を過ごす</button>
        </div>
      )}
    </div>
  );
}
