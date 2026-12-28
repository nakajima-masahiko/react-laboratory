/** three.js の画面の土台。夕日の光、大きさ合わせ、描画の繰り返し、後片づけを受け持つ */
import * as THREE from 'three';
import { HAZE } from './desert';

/** 重い準備の合間に、画面へ順番を返す */
export const pause = () => new Promise<void>((r) => { setTimeout(r, 0); });

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.1, 1500);
  readonly sun = new THREE.DirectionalLight('#ffd3a1', 3.5);
  gone = false;
  fps = 60;
  private readonly host: HTMLElement;
  private readonly observer: ResizeObserver;
  private readonly onError: (message: string) => void;
  private frame = 0;
  /** 大きさを変えると画面が消えるので、必ず次に描く直前に行う */
  private stale = false;
  private scaleDown = 1;
  private slow = 0;

  constructor(host: HTMLElement, label: string, onError: (message: string) => void) {
    this.host = host;
    this.onError = onError;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer = renderer;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    canvas.addEventListener('webglcontextlost', this.lost);
    host.appendChild(canvas);

    const { scene, sun } = this;
    scene.fog = new THREE.Fog(HAZE, 40, 950);
    scene.add(new THREE.HemisphereLight('#cdbfe0', '#b0603a', 1.35));
    sun.position.set(9.5, 7, -5.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 1, far: 32 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.018;
    const rim = new THREE.DirectionalLight('#ff9e6b', 0.8);
    rim.position.set(-6, 3, 7);
    scene.add(sun, rim);

    this.observer = new ResizeObserver(() => { this.stale = true; });
    this.observer.observe(host);
    this.resize();
  }

  private readonly lost = (e: Event) => {
    e.preventDefault();
    if (!this.gone) this.onError('3D 表示が止まりました。もう一度表示してください。');
  };

  private resize(): void {
    const [w, h] = [Math.max(1, this.host.clientWidth), Math.max(1, this.host.clientHeight)];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * this.scaleDown);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** 毎コマ draw を呼ぶ。real は前のコマからの秒 */
  start(draw: (real: number, now: number) => void): void {
    let last = performance.now();
    const loop = (now: number) => {
      if (this.gone) return;
      this.frame = requestAnimationFrame(loop);
      const real = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (real > 0) this.fps += (1 / real - this.fps) * 0.06;
      if (this.stale) { this.stale = false; this.resize(); }
      draw(real, now);
      // 遅い端末では、細かさを落として滑らかさを守る
      this.slow = this.fps < 42 ? this.slow + real : 0;
      if (this.slow > 2 && this.scaleDown > 0.55) { this.scaleDown *= 0.82; this.slow = 0; this.stale = true; }
    };
    this.frame = requestAnimationFrame(loop);
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.lost);
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) m.map?.dispose();
        m.dispose();
      }
      if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
    });
    this.sun.dispose();
    this.renderer.dispose();
    canvas.remove();
  }
}
