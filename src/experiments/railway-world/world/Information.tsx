import { siteView, vistas } from '../views';
import { districts, facilities, findSite, type Point, type Facility } from './city';
import { journeys, type Journey } from './journeys';
import type { MapState, Visit } from './CityMap';
const symbols = {
  住宅: 'M2 12 12 3 22 12M5 10V21H19V10M10 21V14H14V21',
  業務: 'M4 21V3H14V21M14 10H20V21H2M8 7H10M8 11H10M8 15H10',
  教育: 'M1 9 12 4 23 9 12 14Z M5 11V17Q12 22 19 17V11M22 10V17',
  観光: 'M3 12Q9 2 18 11L22 6V18L18 13Q9 22 3 12ZM8 11H9',
  公園: 'M12 2 4 12H8L3 18H21L16 12H20ZM12 18V22',
  商業: 'M3 9 5 3H19L21 9Q18 14 15 9Q12 14 9 9Q6 14 3 9M5 12V21H19V12M10 21V15H14V21',
  港: 'M12 6A2 2 0 1 0 11.9 6M12 6V21M7 10H17M3 14Q12 27 21 14',
  宿泊: 'M3 5V20M21 20V12H3M8 9H6M12 12V8H19L21 12',
  行政: 'M2 9 12 3 22 9ZM5 12V18M12 12V18M19 12V18M2 21H22',
  交通: 'M4 18V6Q4 3 12 3T20 6V18ZM4 12H20M7 18V21M17 18V21',
  医療: 'M9 3H15V9H21V15H15V21H9V15H3V9H9Z',
};
export function SymbolMark({ f }: { f: Facility }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={symbols[f.kind]} />
    </svg>
  );
}
function steps(j: Journey) {
  return [j.origin, districts[j.from], districts[j.to], ...(j.stop ? [j.stop] : []), j.destination];
}
export function Information({
  state,
  close,
  visit,
  focus,
  choose,
  showWalk,
  overview,
  nearby,
}: {
  nearby: (station: number) => void;
  overview: () => void;
  state: MapState;
  close: () => void;
  visit: Visit;
  focus: (p: Point) => void;
  showWalk: (f: Facility) => void;
  choose: (f: Facility) => void;
}) {
  const j = state.trip === undefined ? null : journeys[state.trip];
  const f = state.site ? findSite(state.site) : null;
  const s = districts[state.station ?? f?.station ?? 0];
  return (
    <aside aria-label="沿線情報" className="city-card">
      <button className="city-close" aria-label="選択解除" onClick={close}>
        ×
      </button>
      {j ? (
        <>
          <small>
            移動の例 ／ {j.day}の{j.period}
          </small>
          <h2>{j.purpose}</h2>
          <div className="city-steps">
            {steps(j).map((item, i) => (
              <button key={item.id} onClick={() => focus(item.point)}>
                <small>{i === 0 ? '出発' : i === 2 ? '鉄道' : '徒歩'}</small>{' '}
                {'title' in item ? item.title + '駅' : item.name}
              </button>
            ))}
          </div>
          <button onClick={() => overview()} className="city-overview">
            経路全体
          </button>
          <p>点線は徒歩、実線は鉄道。地名を押して経路をたどれます。</p>
        </>
      ) : f ? (
        <>
          <small>
            {f.kind} ／ {s.title}駅
          </small>
          <h2>{f.name}</h2>

          <strong>
            徒歩 約{Math.ceil(f.metres / 80)}分（推定） · {Math.round(f.metres)} m
          </strong>
          <div className="city-list">
            {siteView[f.id] && (
              <button onClick={() => visit(f.station, siteView[f.id])}>
                3D · {vistas.find((v) => v.id === siteView[f.id])?.name}
              </button>
            )}
            <button onClick={() => showWalk(f)}>徒歩経路を見る</button>
            <button onClick={() => nearby(s.station)}>駅周辺を見る · {s.title}駅</button>
          </div>
          <p>{f.description}</p>
          <p>
            {f.users} · {f.hours} · {f.week}
          </p>
          <small>3D {f.model}</small>
        </>
      ) : (
        <>
          <small>
            汐見線 {String(s.station + 1).padStart(2, '0')} ／ {s.station * 2} km
            {s.express ? ' · 快速停車' : ''}
          </small>
          <h2>{s.title}駅</h2>
          <div className="city-actions">
            {['ホームから見る', '車両近景', '駅設備'].map((name, i) => (
              <button key={name} onClick={() => visit(s.station, [0, 4, 5][i])}>
                {name}
              </button>
            ))}
          </div>
          <p>{s.description}</p>
          <small>主な利用者 {s.users}</small>
          <div className="city-list">
            {facilities
              .filter((item) => item.station === s.station)
              .map((item) => (
                <button key={item.id} onClick={() => choose(item)}>
                  <SymbolMark f={item} />
                  {item.name}
                </button>
              ))}
          </div>
        </>
      )}
    </aside>
  );
}
