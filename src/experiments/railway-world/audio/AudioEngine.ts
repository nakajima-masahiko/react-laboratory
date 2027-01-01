import { frame, position, type Run, type Train } from '../engine';
import { mixer } from './mixer';
import { impacts } from './impacts';
import { station, type Announcement } from './station';
import { environment } from './environment';
import { trainVoice } from './train';
import { Listener } from './spatial';
import { rail } from '../routeGeometry';

export class AudioEngine {
  readonly mix: ReturnType<typeof mixer>;
  private hum: ReturnType<ReturnType<typeof mixer>['source']>;
  private hits: ReturnType<typeof impacts>;
  private station: ReturnType<typeof station>;
  private environment: ReturnType<typeof environment>;
  private listener = new Listener();
  private voices = new Map<Train, ReturnType<typeof trainVoice>>();
  private last = -1;
  private stamp = -1;
  private rate = -1;
  private run: Run;
  private announce?: (message: Announcement) => void;
  constructor(c: BaseAudioContext, run: Run, announce?: (message: Announcement) => void) {
    this.run = run;
    this.mix = mixer(c);
    this.announce = announce;
    this.hum = this.mix.source('station', 'sine', 0);
    this.hits = impacts(this.mix);
    this.station = station(this.mix, this.hits, run, this.hum, announce);
    this.environment = environment(this.mix);
  }
  reset(at = this.mix.c.currentTime) {
    this.hits.clear(at);
    for (const voice of this.voices.values()) voice.stop(at);
    this.voices.clear();
    this.last = -1;
  }
  scenario(run: Run) {
    if (run === this.run) return;
    this.reset();
    this.run = run;
    this.station = station(this.mix, this.hits, run, this.hum, this.announce);
  }
  update(
    time: number,
    stationIndex: number,
    mode: number,
    selected: number,
    rate: number,
    minute: number,
    at = this.mix.c.currentTime,
    roadTime = time,
  ) {
    const dt = time - this.last;
    if (rate !== this.rate || dt < 0 || dt > Math.min(4, (at - this.stamp) * rate + 0.6)) this.reset(at);
    const prev = this.last < 0 ? time : this.last;
    this.rate = rate;
    this.last = time;
    if (dt !== 0 || this.stamp < 0) this.stamp = at;
    const l = this.listener;
    l.update(this.run, time, stationIndex, mode, selected);
    this.environment(at, time, minute, l, roadTime);
    this.station(at, prev, time, l, rate);
    if (!rate || rate >= 30) return;
    const nearby: Train[] = [];
    for (const t of this.run.trains) {
      const f = frame(t, time);
      if (f && Math.abs(position(t.s, f.x - 40) - l.camera.position.x) < 630) nearby.push(t);
    }
    const distance = (t: Train) => Math.abs(position(t.s, frame(t, time)!.x - 40) - l.camera.position.x);
    if (nearby.length > 3) {
      nearby.sort((a, b) => distance(a) - distance(b));
      nearby.length = 3;
    }
    for (const [train, voice] of this.voices)
      if (!nearby.includes(train)) {
        voice.stop(at);
        this.voices.delete(train);
      }
    for (const t of nearby) {
      let voice = this.voices.get(t);
      if (!voice) {
        voice = trainVoice(this.mix, this.hits, t, at);
        this.voices.set(t, voice);
      }
      voice.update(at, time, l, rate, t === this.run.trains[selected]);
      if (rate >= 5 || prev === time) continue;
      const f = frame(t, time)!;
      const x = position(t.s, f.x);
      const p = l.at(
        x + Math.max(-78, Math.min(-2, (l.camera.position.x - x) * (t.s.up ? -1 : 1))) * (t.s.up ? -1 : 1),
        rail(t.s, x),
      );
      const gain = 1 / (1 + p.d / 10);
      const before = frame(t, prev);
      if (!before || p.d > 100) continue;
      if (!before.door && f.door) {
        this.hits.play('hiss', 'train', at, 0.26 * gain, p.pan);
        this.hits.play('lock', 'train', at, 0.12 * gain, p.pan);
      }
      if (f.reason === '閉扉中' && before.reason !== '閉扉中') {
        this.hits.play('hiss', 'train', at, 0.19 * gain, p.pan);
        this.hits.play('beep', 'train', at, 0.095 * gain, p.pan);
      }
      if (before.door && !f.door) this.hits.play('lock', 'train', at, 0.34 * gain, p.pan);
      if (!before.v && f.v) this.hits.play('hiss', 'train', at, 0.24 * gain, p.pan, 0.85);
    }
  }
}
