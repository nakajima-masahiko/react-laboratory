import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { simulate, stations, frame } from '../src/experiments/railway-world/engine.ts';
import { Listener } from '../src/experiments/railway-world/audio/spatial.ts';
import { cameraPose, isTrainCamera } from '../src/experiments/railway-world/routeGeometry.ts';
const run = simulate();
for (const [id, name] of stations.entries())
  test(name + '：床面範囲・固定位置・音像', () => {
    const camera = new PerspectiveCamera(),
      listener = new Listener();
    const t = id
      ? run.events.find((e) => e.station === id && e.kind === '着' && e.id === '101').time + 3
      : 12;
    assert.equal(frame(run.trains[0], t).x, id * 2000);
    const views = new Set();
    for (const mode of [0, 4, 5]) {
      assert.equal(isTrainCamera(mode), false);
      const center = cameraPose(camera, run, t, id, mode, 0);
      assert.equal(center.x, id * 2000);
      const eye = camera.position.clone(),
        axis = camera.getWorldDirection(new Vector3());
      const offset = eye.x - center.x;
      assert.ok(offset >= (id ? -92 : -88) && offset < 0);
      assert.ok(id ? eye.z > -10.43 && eye.z < -4.57 : eye.z > -7.35 && eye.z < -4.65);
      assert.ok(eye.y > 2.4 && eye.y < 3 && Math.abs(axis.y) < 0.2);
      views.add(eye.toArray().join());
      for (const time of [0, t, 1200]) {
        listener.update(run, time, id, mode, 1);
        assert.deepEqual(listener.camera.position, eye);
        assert.deepEqual(listener.forward, axis);
        assert.equal(listener.vx, 0);
        assert.equal(listener.at(eye.x + 1, eye.z).doppler, 1);
        assert.equal(listener.at(3933, -6).d < 180, id === 2);
      }
    }
    assert.equal(views.size, 3);
  });
test('列車視点は選択駅から独立し、運行前後は端点へ戻る', () => {
  const camera = new PerspectiveCamera();
  for (const mode of [1, 2, 3]) {
    assert.ok(isTrainCamera(mode));
    for (const time of [0, 294, 1200]) {
      const a = cameraPose(camera, run, time, 1, mode, 1);
      assert.deepEqual(a, cameraPose(camera, run, time, 4, mode, 1));
      if (time !== 294) assert.equal(a.x, time ? 10000 : 0);
    }
  }
  assert.equal(cameraPose(camera, run, 275, 0, 6, 0).x, 4000);
});
