/** faces.bin の読み込み。形式は harness/real-tennis/build-faces.py が決める */
const url = new URL('./faces.bin', import.meta.url).href;

export interface FaceData {
  /** 3 つで 1 枚の三角形 */
  index: Uint16Array;
  /** 0 皮膚 1 唇 2 白目 3 虹彩 4 瞳 5 耳 */
  kind: Uint8Array;
  /** 平均の頭。髪や眉の範囲は、ここでの位置で決める */
  base: Float32Array;
  faces: Float32Array[];
}

const UNIT = 2e-5;

export function decodeFaces(raw: ArrayBuffer): FaceData {
  const [verts, tris, count] = new Uint32Array(raw, 0, 3);
  const kind = new Uint8Array(raw, 12, verts);
  const n = tris * 3 + (count + 1) * verts * 3;
  const low = new Uint8Array(raw, 12 + verts, n);
  const high = new Uint8Array(raw, 12 + verts + n, n);
  const value = (i: number) => ((low[i] | (high[i] << 8)) << 16) >> 16;
  const index = new Uint16Array(tris * 3);
  let sum = 0;
  for (let i = 0; i < index.length; i++) index[i] = sum += value(i);
  const block = (k: number, onto?: Float32Array) => {
    const out = new Float32Array(verts * 3);
    const from = index.length + k * verts * 3;
    for (let axis = 0; axis < 3; axis++) {
      for (let i = 0; i < verts; i++) out[i * 3 + axis] = value(from + axis * verts + i) * UNIT + (onto ? onto[i * 3 + axis] : 0);
    }
    return out;
  };
  const base = block(0);
  return { index, kind, base, faces: Array.from({ length: count }, (_, k) => block(k + 1, base)) };
}

let pending: Promise<FaceData> | null = null;
/** 失敗したら、次に呼ばれたときに読み直す */
export function loadFaces(): Promise<FaceData> {
  pending ??= (async () => {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const bytes = await res.arrayBuffer();
    // 配信側が展開して渡すこともあるので、gzip の印を見て決める
    const [a, b] = new Uint8Array(bytes, 0, 2);
    if (a !== 0x1f || b !== 0x8b) return decodeFaces(bytes);
    return decodeFaces(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  })().catch((e: unknown) => {
    pending = null;
    throw e;
  });
  return pending;
}
