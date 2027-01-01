/** WebGL2 の描画係。影、背景、翼竜の順に1フレームを描く */
import type { Pose } from '../model/pose';
import { add, cross, DEG, dot, mad, smooth, sub, unit, vec } from '../model/vec';
import type { Vec } from '../model/vec';
import { buildMesh, indices, STRIDE, vertices } from './creature';
import { DEPTH_SHADER, OBJECT_SHADER, SCENE_SHADER } from './shaders';

export interface Camera {
  yaw: number;
  pitch: number;
  zoom: number;
}
type Matrix = Float32Array;

const SHADOW_SIZE = 2048;
const SUN = unit(vec(0.42, 0.62, 0.6));

function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Float32Array(16);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) out[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
  return out;
}

function lookAt(eye: Vec, center: Vec): Matrix {
  const z = unit(sub(eye, center));
  const x = unit(cross(vec(0, 1, 0), z));
  const y = cross(z, x);
  return new Float32Array([
    x[0],
    y[0],
    z[0],
    0,
    x[1],
    y[1],
    z[1],
    0,
    x[2],
    y[2],
    z[2],
    0,
    -dot(x, eye),
    -dot(y, eye),
    -dot(z, eye),
    1,
  ]);
}

function perspective(fov: number, aspect: number, near: number, far: number): Matrix {
  const f = 1 / Math.tan(fov / 2);
  const d = near - far;
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / d, -1, 0, 0, (2 * far * near) / d, 0]);
}

/** ガウス・ジョルダン法による4x4の逆行列 */
function invert(m: Matrix): Matrix {
  const rows = [0, 1, 2, 3].map((i) =>
    [0, 1, 2, 3].map((j) => m[j * 4 + i]).concat([0, 1, 2, 3].map((j) => +(i === j))),
  );
  for (let c = 0; c < 4; c++) {
    let pivot = c;
    for (let r = c; r < 4; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[pivot][c])) pivot = r;
    [rows[c], rows[pivot]] = [rows[pivot], rows[c]];
    const d = rows[c][c];
    rows[c] = rows[c].map((v) => v / d);
    for (let r = 0; r < 4; r++) {
      if (r === c) continue;
      const k = rows[r][c];
      rows[r] = rows[r].map((v, i) => v - k * rows[c][i]);
    }
  }
  const out = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out[j * 4 + i] = rows[i][4 + j];
  return out;
}

function createProgram(gl: WebGL2RenderingContext, sources: readonly [string, string]) {
  const program = gl.createProgram();
  [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((type, i) => {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n${sources[i]}`);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost())
      console.error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  });
  gl.linkProgram(program);
  return { program, at: (name: string) => gl.getUniformLocation(program, name) };
}

export function createRenderer(gl: WebGL2RenderingContext) {
  const object = createProgram(gl, OBJECT_SHADER);
  const depth = createProgram(gl, DEPTH_SHADER);
  const scene = createProgram(gl, SCENE_SHADER);

  const mesh = gl.createVertexArray();
  const vertexBuffer = gl.createBuffer();
  const indexBuffer = gl.createBuffer();
  gl.bindVertexArray(mesh);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices.byteLength, gl.DYNAMIC_DRAW);
  [
    [3, 0],
    [3, 3],
    [3, 6],
    [2, 9],
  ].forEach(([size, offset], location) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
  });
  const fullscreen = gl.createVertexArray();

  const shadowMap = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowMap);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.DEPTH_COMPONENT24,
    SHADOW_SIZE,
    SHADOW_SIZE,
    0,
    gl.DEPTH_COMPONENT,
    gl.UNSIGNED_INT,
    null,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shadowTarget = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
  gl.drawBuffers([gl.NONE]);

  /** 翼を広げるにつれて引き、縦長の画面でも翼が収まる距離に置く */
  function placeCamera(o: Pose, camera: Camera, aspect: number) {
    const flying = smooth(0.95, 1.35, o.t);
    const fit = aspect < 1 ? Math.min(1.75, 1.12 / aspect) : Math.max(1, 1.25 / aspect);
    const distance = (3.9 + 2.9 * flying) * fit * camera.zoom;
    const center = add(o.S, vec(-0.02 + 0.15 * (1 - flying), (aspect < 1 ? 0.1 : 0.16) + 0.16 * flying, 0));
    const level = Math.cos(camera.pitch);
    const eye = add(
      center,
      vec(
        Math.cos(camera.yaw) * level * distance,
        Math.sin(camera.pitch) * distance,
        Math.sin(camera.yaw) * level * distance,
      ),
    );
    return { center, eye: vec(eye[0], Math.max(0.14, eye[1]), eye[2]) };
  }

  function draw(o: Pose, camera: Camera, skinAlpha: number, seconds: number) {
    const { width, height } = gl.canvas;
    const { vertexCount, bonesEnd, skinEnd, end } = buildMesh(o);
    const { center, eye } = placeCamera(o, camera, width / height);
    const view = multiply(perspective(34 * DEG, width / height, 0.08, 400), lookAt(eye, center));
    const lit = vec(o.S[0], Math.max(0.3, o.S[1] * 0.5), 0);
    const half = 3.2 + o.S[1] * 0.3;
    const light = multiply(
      new Float32Array([1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, -1 / 14, 0, 0, 0, -1, 1]),
      lookAt(mad(lit, SUN, 14), lit),
    );
    const range = (from: number, to: number) => gl.drawElements(gl.TRIANGLES, to - from, gl.UNSIGNED_INT, from * 4);

    gl.bindVertexArray(mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, vertexCount * STRIDE);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, indices, 0, end);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.program);
    gl.uniformMatrix4fv(depth.at('lp'), false, light);
    range(0, end);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);

    gl.useProgram(scene.program);
    gl.bindVertexArray(fullscreen);
    gl.uniformMatrix4fv(scene.at('iv'), false, invert(view));
    gl.uniformMatrix4fv(scene.at('vp'), false, view);
    gl.uniformMatrix4fv(scene.at('lp'), false, light);
    gl.uniform3fv(scene.at('eye'), new Float32Array(eye));
    gl.uniform1f(scene.at('tm'), seconds % 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(object.program);
    gl.bindVertexArray(mesh);
    gl.uniformMatrix4fv(object.at('vp'), false, view);
    gl.uniformMatrix4fv(object.at('lp'), false, light);
    gl.uniform3fv(object.at('eye'), new Float32Array(eye));
    gl.uniform1f(object.at('al'), 1);
    range(skinEnd, end);
    if (skinAlpha >= 1) {
      range(bonesEnd, skinEnd);
      return;
    }
    // 透視: 骨を描き、皮膚は最も手前の面だけを半透明で重ねる
    range(0, bonesEnd);
    gl.colorMask(false, false, false, false);
    range(bonesEnd, skinEnd);
    gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(object.at('al'), skinAlpha);
    range(bonesEnd, skinEnd);
    gl.disable(gl.BLEND);
  }

  function dispose() {
    for (const { program } of [object, depth, scene]) gl.deleteProgram(program);
    gl.deleteVertexArray(mesh);
    gl.deleteVertexArray(fullscreen);
    gl.deleteBuffer(vertexBuffer);
    gl.deleteBuffer(indexBuffer);
    gl.deleteFramebuffer(shadowTarget);
    gl.deleteTexture(shadowMap);
  }

  return { draw, dispose };
}
