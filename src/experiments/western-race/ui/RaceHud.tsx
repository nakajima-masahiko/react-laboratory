import { LENGTH, ZONES } from '../race/course';
import { placeOf, wayOut } from '../race/field';
import type { Field } from '../race/field';
import { progress } from '../race/race';
import { GroundMap } from './GroundMap';
import { clock, hintFor } from './hints';

const along = (x: number): string => `${(Math.min(LENGTH, Math.max(0, x)) / LENGTH) * 100}%`;

/** 上の帯: 順位、時計、全頭がコースのどこにいるか、体力 */
export function RaceHud({ field, goal }: { field: Field; /** 前のレースから持ち越した目標 */ goal: string | null }) {
  const race = field.entries[0].state;
  const many = field.entries.length > 1;
  const gone = Math.min(LENGTH, Math.max(0, progress(race)));
  const left = Math.ceil(LENGTH - gone);
  const low = race.spent || race.stamina < 25;
  const hint = hintFor(field);
  const { open } = many ? wayOut(field, 0) : { open: 0 };
  return (
    <>
      <div className="wr-hud">
        <div className="wr-hud__row">
          {many && <span className="wr-place" data-testid="place"><b>{race.t > 0 ? placeOf(field, 0) : '–'}</b> / {field.entries.length}位</span>}
          <b className="wr-clock" data-testid="clock">{clock(Math.max(0, race.finish ?? race.t))}</b>
          <span>残り <b data-testid="left">{left}</b> m</span>
          <span className="wr-kmh">時速 <b>{Math.round(race.run.v * 3.6)}</b> km</span>
        </div>
        <div className="wr-line" role="img" aria-label={`残り ${left} m`}>
          {ZONES.map((z) => <span key={z.id} style={{ flexGrow: z.to - z.from }} data-now={gone >= z.from && gone < z.to}>{z.name}</span>)}
          {field.entries.slice(1).map((e) => <em key={e.horse.id} style={{ left: along(progress(e.state)), background: e.horse.silk }} />)}
          <i style={{ left: along(gone), background: many ? field.entries[0].horse.silk : undefined }} />
        </div>
        <div className="wr-power" data-low={low}>
          <span>体力</span>
          <div role="meter" aria-label="体力" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(race.stamina)}>
            <i style={{ width: `${race.stamina}%` }} />
          </div>
          <b>{Math.round(race.stamina)}</b>
        </div>
        {goal && <p className="wr-aim" data-testid="aim"><b>目標</b>{goal}</p>}
        {many && race.t < 0 && <GroundMap ground={field.ground} start={race.run.y} />}
      </div>
      {hint && <p className="wr-hint" data-testid="hint" role="status" data-wait={many && race.t < 0} data-big={race.t < 1.3 || race.finish !== null}>{hint}</p>}
      {open !== 0 && <span className="wr-open" data-side={open < 0 ? 'left' : 'right'} aria-hidden="true">{open < 0 ? '◀' : '▶'}</span>}
    </>
  );
}
