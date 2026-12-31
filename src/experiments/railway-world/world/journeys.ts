import { shortest } from './routing.ts';
import { walkingGraph, findSite, rideLine, type Point } from './city.ts';
function journey(purpose: string, day: string, period: string, a: string, b: string, via?: string) {
  const origin = findSite(a),
    destination = findSite(b),
    stop = via ? findSite(via) : null;
  const from = origin.station,
    to = destination.station;
  const access = [...origin.walk].reverse();
  const exit: Point[] = stop
    ? [...stop.walk, ...shortest(walkingGraph, stop.entry, destination.entry).slice(1)]
    : destination.walk;
  return {
    purpose,
    day,
    period,
    origin,
    destination,
    stop,
    from,
    to,
    access,
    rail: rideLine(from, to),
    exit,
  };
}
export const journeys = [
  journey('通勤', '平日', '朝', 'estate', 'office'),
  journey('通学', '平日', '朝', 'home', 'school'),
  journey('帰宅', '平日', '夕方', 'office', 'home', 'arcade'),
  journey('買い物', '休日', '昼', 'suburb', 'mall'),
  journey('観光', '休日', '午前', 'hotel', 'aqua'),
];
export type Journey = (typeof journeys)[number];
