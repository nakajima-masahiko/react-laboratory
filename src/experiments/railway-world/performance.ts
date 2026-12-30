// Quality levels remain fixed for explicit choices. Auto adapts the render
// scale without recompiling materials or changing the simulation clock.
export function governor() {
  let tier = 0,
    last = 0,
    since = 0,
    slow = 0,
    fast = 0,
    frames = 0,
    ignore = 4;
  const factors = [1, 0.89, 0.8, 0.72];
  function restart() {
    last = since = slow = fast = frames = 0;
    ignore = 4;
  }
  return {
    restart,
    step(now: number, playing: boolean) {
      const dt = last ? now - last : 0;
      last = now;
      if (!playing || document.hidden || dt > 3000) {
        restart();
        return factors[tier];
      }
      if (ignore > 0) {
        ignore--;
        since = now;
        return factors[tier];
      }
      frames++;
      if (dt > 35) slow++;
      if (dt < 26) fast++;
      if (now - since >= 2250 && frames >= 8) {
        const next =
          slow / frames > 0.72 ? Math.min(3, tier + 1) : fast / frames > 0.93 ? Math.max(0, tier - 1) : tier;
        if (tier !== next) {
          tier = next;
          restart();
          ignore = 12;
        }
        since = now;
        frames = slow = fast = 0;
      }
      return factors[tier];
    },
  };
}

// At most one outstanding nonblocking query. Drop disjoint samples.
export function gpuTimer(gl: WebGL2RenderingContext) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let pending: WebGLQuery | null = null,
    ms: number | undefined,
    active = false,
    next = 0;
  function dispose() {
    if (pending) gl.deleteQuery(pending);
    pending = null;
    ms = undefined;
  }
  return {
    begin(now: number) {
      if (!ext) return;
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        dispose();
        return;
      }
      if (pending && gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) {
        ms = gl.getQueryParameter(pending, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(pending);
        pending = null;
      }
      if (pending || now < next) return;
      pending = gl.createQuery();
      if (pending) {
        gl.beginQuery(ext.TIME_ELAPSED_EXT, pending);
        active = true;
        next = now + 500;
      }
    },
    end() {
      if (active) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        active = false;
      }
    },
    read: () => ms,
    dispose,
  };
}
