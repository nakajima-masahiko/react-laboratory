/** 再生・視点操作・描画ループ。React の再描画を介さずに毎フレーム動く */
import { END, poseAt, START } from './model/pose';
import { clamp } from './model/vec';
import type { Camera } from './render/renderer';
import { createRenderer } from './render/renderer';

export interface ViewerEvents {
  onFrame: (t: number) => void;
  onPlayingChange: (playing: boolean) => void;
}

const TURN = Math.PI * 2;
/** 最後の姿を見せてから先頭へ戻るまでの秒数 */
const HOLD = 0.9;

export function createViewer(canvas: HTMLCanvasElement, events: ViewerEvents) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return null;
  const gl = context;
  let renderer = createRenderer(gl);
  let time = START;
  let playing = false;
  let speed = 0.25;
  let skinAlpha = 1;
  let held = 0;
  let last = 0;
  let dirty = true;
  let visible = true;
  let frameId = 0;
  const camera: Camera = { yaw: 0.88, pitch: 0.13, zoom: 1 };
  const goal: Camera = { ...camera };
  const pointers = new Map<number, [number, number]>();
  const abort = new AbortController();
  const { signal } = abort;

  function setPlaying(next: boolean) {
    if (next && time >= END) time = START;
    held = 0;
    playing = next;
    events.onPlayingChange(next);
  }
  function seek(t: number) {
    time = clamp(t, START, END);
    held = 0;
    dirty = true;
  }
  function zoomBy(factor: number) {
    goal.zoom = clamp(goal.zoom * factor, 0.35, 2.4);
    dirty = true;
  }
  function turn(yaw: number, pitch: number) {
    goal.yaw += yaw;
    goal.pitch = clamp(goal.pitch + pitch, 0.02, 1.4);
    dirty = true;
  }
  /** 近い方の回り方で、決められた視点へ動かす */
  function setView(view: Camera) {
    Object.assign(goal, view);
    camera.yaw += Math.round((goal.yaw - camera.yaw) / TURN) * TURN;
    dirty = true;
  }

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const from = pointers.get(e.pointerId);
      if (!from) return;
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const before = Math.hypot(from[0] - other[0], from[1] - other[1]);
        const after = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
        if (after > 5) zoomBy(before / after);
      } else {
        turn((e.clientX - from[0]) * 0.008, (e.clientY - from[1]) * 0.006);
        camera.yaw = goal.yaw;
        camera.pitch = goal.pitch;
      }
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
    },
    { signal },
  );
  const release = (e: PointerEvent) => void pointers.delete(e.pointerId);
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomBy(Math.exp(e.deltaY * 0.005));
    },
    { signal, passive: false },
  );
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.key === ' ') setPlaying(!playing);
      else if (e.key === 'ArrowLeft') turn(-0.15, 0);
      else if (e.key === 'ArrowRight') turn(0.15, 0);
      else if (e.key === 'ArrowUp') turn(0, 0.08);
      else if (e.key === 'ArrowDown') turn(0, -0.08);
      else return;
      e.preventDefault();
    },
    { signal },
  );
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal });
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      renderer = createRenderer(gl);
      dirty = true;
    },
    { signal },
  );

  const resize = new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    dirty = true;
  });
  resize.observe(canvas);
  const visibility = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
  });
  visibility.observe(canvas);

  function advance(seconds: number) {
    if (time < END) time = Math.min(END, time + seconds * speed);
    else if ((held += seconds) > HOLD) seek(START);
    dirty = true;
  }
  function easeCamera(seconds: number) {
    for (const axis of ['yaw', 'pitch', 'zoom'] as const) {
      const rest = goal[axis] - camera[axis];
      if (Math.abs(rest) < 1e-4) continue;
      camera[axis] += rest * Math.min(1, seconds * 8);
      dirty = true;
    }
  }
  function frame(now: number) {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (visible && !gl.isContextLost()) {
      if (playing) advance(seconds);
      easeCamera(seconds);
      if (dirty) {
        dirty = false;
        renderer.draw(poseAt(time), camera, skinAlpha, now / 1000);
        events.onFrame(time);
      }
    }
    frameId = requestAnimationFrame(frame);
  }
  frameId = requestAnimationFrame(frame);

  return {
    setPlaying,
    seek,
    zoomBy,
    setView,
    toggle: () => setPlaying(!playing),
    setSpeed: (next: number) => {
      speed = next;
    },
    setSkinAlpha: (next: number) => {
      skinAlpha = next;
      dirty = true;
    },
    dispose: () => {
      cancelAnimationFrame(frameId);
      abort.abort();
      resize.disconnect();
      visibility.disconnect();
      renderer.dispose();
    },
  };
}

export type Viewer = NonNullable<ReturnType<typeof createViewer>>;
