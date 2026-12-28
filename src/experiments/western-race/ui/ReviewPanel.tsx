/** ゴールの後のふり返り。次に直すこと 1 つ、走りの図、操作ごとの採点の順に見せる */
import { LENGTH } from '../race/course';
import { WORTH } from '../race/review';
import type { Dot, Review } from '../race/review';
import { followUp, lessonOf, marksOf, secs } from './advice';
import type { Aim, Lesson, Mark } from './advice';

const at = (x: number): string => `${((x / LENGTH) * 100).toFixed(2)}%`;
const points = (all: number[]): string => all.map((v, i) => `${(i / (all.length - 1)) * 100},${(100 - v).toFixed(1)}`).join(' ');
/** 図に出す、拍からのずれの幅（秒） */
const REACH = 0.36;
const sunk = (d: Dot): string => `${(50 + (Math.max(-REACH, Math.min(REACH, d.error)) / REACH) * 42).toFixed(1)}%`;

function Stamina({ review, focus }: { review: Review; focus: Lesson['focus'] | null }) {
  const { stamina, spentAt, reins, spurs } = review;
  const level = (x: number) => `${(100 - stamina.own[Math.round(x / 10)]).toFixed(1)}%`;
  return (
    <div className="wr-plot">
      <span className="wr-plot__name wr-plot__name--low">体力</span>
      <svg role="img" aria-label={`体力の移り変わり。町の入口で ${Math.round(review.atGate.own)}、手本は ${Math.round(review.atGate.model)}`}>
        {focus && <rect className="wr-plot__focus" x={at(focus[0])} width={at(focus[1] - focus[0])} height="100%" />}
        {review.zones.slice(1).map((z) => <line key={z.name} className="wr-plot__rule" x1={at(z.from)} x2={at(z.from)} y1="0" y2="100%" />)}
        <line className="wr-plot__rule" x1="0" x2="100%" y1="50%" y2="50%" />
        {reins.map(([a, b]) => <rect key={a} className="wr-plot__rein" x={at(a)} width={at(b - a)} y="0" height="5" />)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline className="wr-plot__model" points={points(stamina.model)} />
          <polyline className="wr-plot__own" points={points(stamina.own)} />
        </svg>
        {spurs.at.map((x) => <svg key={x} x={at(x)} y={level(x)}><path className="wr-plot__spur" d="M0 -7 L6 5 L-6 5 Z" /></svg>)}
        {spentAt !== null && <circle className="wr-plot__out" cx={at(spentAt)} cy="100%" r="6" />}
      </svg>
      {spentAt !== null && <span className="wr-plot__note" style={spentAt < 660 ? { left: at(spentAt) } : { right: 0 }}>体力切れ</span>}
    </div>
  );
}

function Beats({ dots }: { dots: Dot[] }) {
  return (
    <div className="wr-plot wr-plot--beats">
      <span className="wr-plot__name">早い</span>
      <span className="wr-plot__name wr-plot__name--low">遅い</span>
      <svg role="img" aria-label="「追う」を押した瞬間と、輪が重なる瞬間とのずれ">
        <rect className="wr-plot__band" y="30%" width="100%" height="40%" />
        <line className="wr-plot__rule" x1="0" x2="100%" y1="50%" y2="50%" />
        {dots.map((d, i) => (d.hit === 'just' || d.hit === 'good'
          ? <circle key={i} className="wr-plot__hit" cx={at(d.x)} cy={sunk(d)} r="4" />
          : <svg key={i} x={at(d.x)} y={sunk(d)}><path className="wr-plot__miss" d="M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5" /></svg>))}
      </svg>
    </div>
  );
}

const GRADES: Record<Mark['grade'], [string, string]> = { good: ['◎', 'よい'], near: ['○', 'あと少し'], fix: ['△', '直したい'] };

export function ReviewPanel({ review, place, before }: { review: Review; /** 今回の着順 */ place: number; before: Aim | null }) {
  const lesson = lessonOf(review);
  return (
    <section className="wr-review" data-testid="review" aria-label="走りのふり返り">
      {before && <p className="wr-review__before" data-testid="follow-up"><b>前回の目標</b>{before.goal}<em>{followUp(before, review)}</em></p>}
      <div className="wr-lesson" data-testid="lesson" data-lever={lesson?.lever ?? 'none'}>
        <small>{lesson ? '次はここを直そう' : '今回の走り'}</small>
        <h3>{lesson ? lesson.title : '直すほどの所がない、見事な走りです'}</h3>
        <p>{lesson ? lesson.what : '「追う」の押しどきも、体力の配分も、手本とほとんど変わりません。'}</p>
        {lesson && <p><b className="wr-lesson__next">次は</b>{lesson.how}</p>}
        {lesson && <p className="wr-lesson__gain">これだけで約 <b>{secs(review.gain[lesson.lever])}</b> 秒縮みます{review.place !== null && review.place < place && <>（今回なら <b>{review.place}</b> 着の時計）</>}</p>}
      </div>
      <figure className="wr-chart">
        <figcaption>
          <span><i data-key="own" />あなた</span>
          <span><i data-key="model" />手本</span>
          {review.spurs.at.length > 0 && <span><i data-key="spur" />気合い</span>}
          {review.reins.length > 0 && <span><i data-key="rein" />抑える</span>}
        </figcaption>
        <Stamina review={review} focus={lesson?.focus ?? null} />
        <Beats dots={review.dots} />
        <ol className="wr-zones" aria-label="区間ごとに追った回数">
          {review.zones.map((z) => (
            <li key={z.name} style={{ flexGrow: z.to - z.from }}>
              <b>{z.name}</b><span>追う {z.own}回</span><small>手本 {z.model}回</small>
            </li>
          ))}
        </ol>
      </figure>
      <ul className="wr-marks" aria-label="操作ごとの採点">
        {marksOf(review).map((m) => (
          <li key={m.lever} data-grade={m.grade} data-top={m.lever === lesson?.lever}>
            <b role="img" aria-label={GRADES[m.grade][1]}>{GRADES[m.grade][0]}</b>
            <span>{m.name}<small>{m.fact}</small></span>
            <em>{m.gain >= WORTH ? `直せば −${secs(m.gain)}秒` : ''}</em>
          </li>
        ))}
      </ul>
      <p className="wr-review__note">秒数は、その 1 つだけを直して走らせ直した計算による目安です。</p>
    </section>
  );
}
