import { LENGTH, ZONES } from '../race/course';
import { progress } from '../race/race';
import type { RaceState } from '../race/race';
import { clock, hintFor } from './hints';

/** 上の帯: 時計、コースのどこにいるか、体力 */
export function RaceHud({ race }: { race: RaceState }) {
  const gone = Math.min(LENGTH, Math.max(0, progress(race)));
  const left = Math.ceil(LENGTH - gone);
  const low = race.spent || race.stamina < 25;
  const hint = hintFor(race);
  return (
    <>
      <div className="wr-hud">
        <div className="wr-hud__row">
          <b className="wr-clock" data-testid="clock">{clock(Math.max(0, race.finish ?? race.t))}</b>
          <span>残り <b data-testid="left">{left}</b> m</span>
          <span>時速 <b>{Math.round(race.run.v * 3.6)}</b> km</span>
        </div>
        <div className="wr-line" role="img" aria-label={`残り ${left} m`}>
          {ZONES.map((z) => <span key={z.id} style={{ flexGrow: z.to - z.from }} data-now={gone >= z.from && gone < z.to}>{z.name}</span>)}
          <i style={{ left: `${(gone / LENGTH) * 100}%` }} />
        </div>
        <div className="wr-power" data-low={low}>
          <span>体力</span>
          <div role="meter" aria-label="体力" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(race.stamina)}>
            <i style={{ width: `${race.stamina}%` }} />
          </div>
          <b>{Math.round(race.stamina)}</b>
        </div>
      </div>
      {hint && <p className="wr-hint" data-testid="hint" role="status" data-big={race.t < 1.3 || race.finish !== null}>{hint}</p>}
    </>
  );
}
