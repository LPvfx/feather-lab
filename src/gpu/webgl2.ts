import * as G from '../shaders/gl';
import { F, FRAME_WORDS, POSE_FLOATS, SOLID_FLOATS, skinIndex, strip, type Engine } from './frame';
import { FEATHER_FLOATS } from '../bird/plumage';

/** Same bird and same movement, with textures in place of storage buffers and fewer feathers. */
export function createWebGL2(canvas: HTMLCanvasElement, o: { max: number; seg: number; shadow: number }): Engine {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })!; if (!gl) throw new Error('not available');
  const full = gl.getExtension('EXT_color_buffer_float'); if (!full && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float render targets');
  const PW = 128, PH = Math.ceil(o.max / PW), dbg = gl.getExtension('WEBGL_debug_renderer_info'), detail = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const prog = (vs: string, fs: string) => {
    const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link: ' + gl.getProgramInfoLog(p));
    gl.useProgram(p); const b = gl.getUniformBlockIndex(p, 'FrameU'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0);
    ['skinT', 'featherT', 'poseA', 'poseB', 'poseG', 'goalT', 'nearT', 'shadowT'].forEach((n, i) => { const l = gl.getUniformLocation(p, n); if (l) gl.uniform1i(l, i); }); return { p, sun: gl.getUniformLocation(p, 'toSun'), reg: gl.getUniformLocation(p, 'regions') };
  };
  const P = { sim: prog(G.QUAD_VS, G.SIM_FS), feather: prog(G.FEATHER_VS, G.FEATHER_FS), fsh: prog(G.FEATHER_VS, G.FEATHER_SHADOW_FS), skin: prog(G.SKIN_VS, G.SKIN_FS), ssh: prog(G.SKIN_VS, G.EMPTY_FS), solid: prog(G.SOLID_VS, G.SOLID_FS), osh: prog(G.SOLID_VS, G.EMPTY_FS), back: prog(G.BACK_VS, G.BACK_FS), leaf: prog(G.LEAF_VS, G.LEAF_FS) };
  const tex = (w: number, h: number, fmt: number = gl.RGBA32F) => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; };
  const put = (t: WebGLTexture, w: number, h: number, d: Float32Array) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, d); };
  const pad = (d: ArrayLike<number>, w: number, h: number) => { const q = new Float32Array(w * h * 4); q.set(Array.prototype.slice.call(d, 0, q.length)); return q; };
  const skinT = tex(64, 588), featherT = tex(PW * 5, PH), goalT = tex(PW, PH), nearT = tex(PW, PH);
  let fmt: number = full ? gl.RGBA32F : gl.RGBA16F; const mkPose = () => { const t = [0, 1, 2].map(() => tex(PW, PH, fmt)), f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]); return { t, f, ok: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE }; };
  let pose = [mkPose(), mkPose()]; if (!pose[0].ok) { fmt = gl.RGBA16F; pose = [mkPose(), mkPose()]; if (!pose[0].ok) throw new Error('float targets do not work'); }
  const shadowT = tex(o.shadow, o.shadow, gl.DEPTH_COMPONENT24); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LESS); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const shF = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  const ubo = gl.createBuffer()!; gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo); gl.bufferData(gl.UNIFORM_BUFFER, FRAME_WORDS * 4, gl.DYNAMIC_DRAW);
  const buf = (t: number, d: BufferSource) => { const b = gl.createBuffer()!; gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
  const st = strip(o.seg), si = skinIndex(), vao = () => { const v = gl.createVertexArray()!; gl.bindVertexArray(v); return v; };
  const vNone = vao(), vF = vao(); buf(gl.ARRAY_BUFFER, st.v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); buf(gl.ELEMENT_ARRAY_BUFFER, st.i);
  const vK = vao(); buf(gl.ELEMENT_ARRAY_BUFFER, si); const vO = vao(), sb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, sb); [[3, 0], [3, 12], [4, 24], [2, 40]].forEach(([n, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, SOLID_FLOATS * 4, off); }); gl.bindVertexArray(null);
  let count = 0, cur = 0, solidN = 0, dead = false, lastGoals: Float32Array = new Float32Array(0);
  const unit = (i: number, t: WebGLTexture | null) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
  const bind = (sh: boolean) => { [skinT, featherT, ...pose[cur].t, goalT, nearT].forEach((t, i) => unit(i, t)); unit(7, sh ? shadowT : null); };
  const eng: Engine = {
    kind: 'WebGL2', detail, software: /swiftshader|llvmpipe|software|basic render/i.test(detail), maxFeathers: o.max, gpuMs: 0, onLost: null,
    resize(w, h) { canvas.width = w; canvas.height = h; },
    setBird(b, g, grown) {
      count = Math.min(b.count, o.max); put(featherT, PW * 5, PH, pad(b.feathers.subarray(0, count * FEATHER_FLOATS), PW * 5, PH)); put(nearT, PW, PH, pad(b.near.subarray(0, count * 4), PW, PH)); lastGoals = pad(g.subarray(0, count * 4), PW, PH); put(goalT, PW, PH, lastGoals);
      const A = new Float32Array(PW * PH * 4), B = A.slice(), C = A.slice(); for (let i = 0; i < count; i++) { B[i * 4 + 3] = grown; C[i * 4] = g[i * 4]; C[i * 4 + 1] = g[i * 4 + 1]; C[i * 4 + 2] = g[i * 4 + 2]; }
      for (const p of pose) [A, B, C].forEach((d, i) => put(p.t[i], PW, PH, d));
    },
    setGoals(g) { lastGoals.set(g.subarray(0, count * 4)); put(goalT, PW, PH, lastGoals); },
    setSkin(t) { put(skinT, 64, 588, t); },
    setRegions(r) { for (const p of [P.feather, P.skin, P.ssh]) if (p.reg) { gl.useProgram(p.p); gl.uniform4fv(p.reg, r); } },
    setSolid(v) { gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, v as BufferSource, gl.DYNAMIC_DRAW); solidN = v.length / SOLID_FLOATS; },
    frame(u, times, draw) {
      if (dead || gl.isContextLost()) return; const t = u[F.cam + 3]; u[F.res + 2] = o.shadow; u[F.misc] = count; gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(vNone); gl.useProgram(P.sim.p); gl.viewport(0, 0, PW, PH);
      // Half the steps of the WebGPU version would change the movement, so all of them run.
      for (const x of times) { u[F.cam + 3] = x; gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u); bind(false); gl.bindFramebuffer(gl.FRAMEBUFFER, pose[1 - cur].f); gl.drawArrays(gl.TRIANGLES, 0, 3); cur = 1 - cur; }
      u[F.cam + 3] = t; gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u); if (!draw) return;
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); bind(false);
      const all = (sun: boolean) => {
        const use = (p: { p: WebGLProgram; sun: WebGLUniformLocation | null }) => { gl.useProgram(p.p); if (p.sun) gl.uniform1i(p.sun, sun ? 1 : 0); };
        if (!sun) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); use(sun ? P.fsh : P.feather); gl.bindVertexArray(vF); gl.drawElementsInstanced(gl.TRIANGLES, st.i.length, gl.UNSIGNED_SHORT, 0, count); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use(sun ? P.ssh : P.skin); gl.bindVertexArray(vK); gl.drawElements(gl.TRIANGLES, si.length, gl.UNSIGNED_SHORT, 0); use(sun ? P.osh : P.solid); gl.bindVertexArray(vO); gl.drawArrays(gl.TRIANGLES, 0, solidN);
      };
      gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, o.shadow, o.shadow); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); all(true); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); bind(true);
      gl.depthMask(false); gl.depthFunc(gl.ALWAYS); gl.useProgram(P.back.p); gl.bindVertexArray(vNone); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); gl.depthFunc(gl.LESS); all(false);
      gl.depthMask(false); gl.depthFunc(gl.ALWAYS); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.leaf.p); gl.bindVertexArray(vNone); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 4); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null);
    },
    async idle() { gl.finish(); },
    async peek() { const d = new Float32Array(count * POSE_FLOATS), b = new Float32Array(PW * PH * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, pose[cur].f); for (let k = 0; k < 3; k++) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + k); gl.readPixels(0, 0, PW, PH, gl.RGBA, gl.FLOAT, b); for (let i = 0; i < count; i++) for (let c = 0; c < 4; c++) d[i * 12 + k * 4 + c] = b[i * 4 + c]; } return d; },
    async capture(draw) { draw(); const { width: w, height: h } = canvas, b = new Uint8Array(w * h * 4), out = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); for (let y = 0; y < h; y++) out.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < out.length; i += 4) out[i] = 255; return new ImageData(out, w, h); },
    destroy() { dead = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!dead) { dead = true; eng.onLost?.('context lost'); } });
  const er = gl.getError(); if (er) throw new Error('GL error ' + er); return eng;
}
