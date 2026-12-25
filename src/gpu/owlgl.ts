import rigSrc from '../shaders/rig.wgsl?raw';
import { BACK_VS, COAT_FS, DUSK, EMPTY, HEAD, SHADOW, SOLID_FS } from './coatgl';
import { F, FRAME_WORDS, strip } from './frame';
import type { Assets, OwlEngine } from './owl';
import { SOLID, type Owl } from '../owl/build';
import { VOL } from '../owl/volume';
import { wgslToGlsl } from './translate';
/**
 * The owl on WebGL2, for browsers without WebGPU. Posing is the same source as the WebGPU path (rig.wgsl, translated);
 * feathers are read from float textures instead of storage buffers. Colouring is the translated plume code.
 */
const v3 = (a: readonly number[]) => `vec3(${a.map((x) => x.toFixed(4)).join(', ')})`, PER = 256;
const DATA = `uniform highp sampler2D featT; uniform highp sampler2D poseT; uniform highp sampler2D layerT; uniform highp sampler3D volT; uniform vec4 rig[24]; uniform int base;
const vec3 VMIN = ${v3(VOL.min)}; const vec3 VSIZE = ${v3(VOL.size)}; const float VSPAN = ${VOL.dspan.toFixed(4)}; const float VDMIN = ${VOL.dmin.toFixed(4)};
Feather featherAt(int i) { ivec2 p = ivec2((i % ${PER}) * 5, i / ${PER}); return Feather(texelFetch(featT, p, 0), texelFetch(featT, p + ivec2(1, 0), 0), texelFetch(featT, p + ivec2(2, 0), 0), texelFetch(featT, p + ivec2(3, 0), 0), texelFetch(featT, p + ivec2(4, 0), 0)); }
Pose poseAt(int i) { ivec2 p = ivec2((i % ${PER}) * 3, i / ${PER}); return Pose(texelFetch(poseT, p, 0), texelFetch(poseT, p + ivec2(1, 0), 0), texelFetch(poseT, p + ivec2(2, 0), 0)); }
vec4 rigAt(int i) { return rig[i]; }
vec4 layerAt(int x, int y) { return texelFetch(layerT, ivec2(x, y), 0); }
float volumeAt(vec3 p) { return textureLod(volT, (p - VMIN) / VSIZE, 0.0).r * VSPAN + VDMIN; }
${wgslToGlsl(rigSrc)}
`;
const OWL_VS = HEAD + DATA + `layout(location=0) in vec2 at; out vec2 vS; out vec3 vP, vN, vT; out vec2 vZ; flat out vec4 gE, gK;
void main() { int i = gl_InstanceID + base; Feather f = featherAt(i); Pose q = poseAt(i); KindRow k = kindRow(int(f.a.w + 0.5)); k.e.x *= q.g.w; k.e.y *= q.g.w; bool wingy = q.b.w > 3.5;
  float hand = sign(wingy ? f.c.z : f.c.w), fold = clamp(rig[hand < 0.0 ? 14 : 8].z, 0.0, 1.0), L = wingy ? (f.b.w + fold * f.c.w) * CMU : f.b.w, s = wingy ? at.x : at.x - sin(at.x * 6.28318) * 0.115, side = (at.y > 0.0 ? 1.0 : -1.0) * hand;
  float wd = vaneWidth(k, s, side, L); if (wingy) wd = max(wd, max(vaneWidth(k, max(s - 0.036, 0.0), side, L), vaneWidth(k, min(s + 0.036, 1.0), side, L)));
  float x = at.y * (toSun ? 0.9 : 1.0) * (wd + (toSun ? 0.0 : 0.012) * L); Pt P; if (wingy) P = wingPt(f, s, x * hand / CMU, hand); else P = bodyPt(f, q, s, x / CMU);
  vP = P.p * CMU; vN = P.n; vT = P.t; vS = vec2(s, x); vZ = vec2(L, hand); gE = f.e; gK = vec4(f.a.w, f.d.w, q.g.w, q.b.w > 2.5 ? 1.0 : 0.0); gl_Position = clip((toSun ? F.svp : F.vp) * vec4(vP, 1.0)); }`;
const SOLID_VS = HEAD + DATA + `layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec2 uv; layout(location=4) in vec2 sk; out vec3 vP, vN; out vec4 vC; out vec2 vU;
void main() { Pt q; if (sk.y > 3.5 && sk.y < 4.5) q = wingSolid(p / CMU, sk.x); else q = poseBody(Pt(p / CMU, n, n), sk.x, sk.y); vP = q.p * CMU; vN = q.n; vC = c; vU = uv; gl_Position = clip((toSun ? F.svp : F.vp) * vec4(vP, 1.0)); }`;
const SKY_BAKE_FS = HEAD + DUSK + `in vec2 vD; out vec4 o; void main() { float az = vD.x * 3.14159265, y = vD.y, r = sqrt(max(1.0 - y * y, 0.0)); o = vec4(tone(duskAt(vec3(sin(az) * r, y, cos(az) * r))), 1.0); }`;
const SKY_FS = HEAD + `uniform sampler2D skyT; in vec2 vD; out vec4 o;
void main() { vec3 d = normalize(F.fwd.xyz + F.right.xyz * vD.x * F.right.w * F.up.w + F.up.xyz * vD.y * F.right.w); vec3 c = textureLod(skyT, vec2(atan(d.x, d.z) / 6.2831853 + 0.5, d.y * 0.5 + 0.5), 0.0).rgb; o = vec4(c * (1.0 - 0.10 * dot(vD, vD)) + (h21(floor(gl_FragCoord.xy)) - 0.5) / 255.0, 1.0); }`;

export function createOwlGL(canvas: HTMLCanvasElement, owl: Owl, as: Assets, o: { seg: number; shadow: number }): OwlEngine {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('neither WebGPU nor WebGL 2 is available');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info'), detail = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); let dead = false, solidN = owl.solids.length / SOLID, feathers = true;
  const prog = (vs: string, fs: string) => { const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link: ' + gl.getProgramInfoLog(p)); gl.useProgram(p); const b = gl.getUniformBlockIndex(p, 'FrameU'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0); const at = (n: string) => gl.getUniformLocation(p, n);
    [['shadowT', 0], ['featT', 1], ['poseT', 2], ['layerT', 3], ['volT', 4], ['skyT', 5]].forEach(([n, u]) => { const l = at(n as string); if (l) gl.uniform1i(l, u as number); }); const reg = at('regions'); if (reg) gl.uniform4fv(reg, as.kinds); return { p, sun: at('toSun'), rig: at('rig'), base: at('base') }; };
  const P = { owl: prog(OWL_VS, COAT_FS), owlS: prog(OWL_VS, EMPTY), solid: prog(SOLID_VS, SOLID_FS), solidS: prog(SOLID_VS, EMPTY), back: prog(BACK_VS, SKY_FS), bake: prog(BACK_VS, SKY_BAKE_FS) }, buf = (d: BufferSource, t: number = gl.ARRAY_BUFFER) => { const b = gl.createBuffer()!; gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
  const ubo = gl.createBuffer()!; gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo); gl.bufferData(gl.UNIFORM_BUFFER, FRAME_WORDS * 4, gl.DYNAMIC_DRAW);
  /** Feather numbers as a float texture, a fixed number of feathers to a row. */
  const table = (unit: number, d: Float32Array, per: number) => { const rows = Math.ceil(owl.count / PER), w = PER * per, full = new Float32Array(w * rows * 4); full.set(d.subarray(0, owl.count * per * 4)); const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, rows, 0, gl.RGBA, gl.FLOAT, full); near(gl.TEXTURE_2D); return t; };
  const near = (k: number) => { for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(k, a, v); };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); table(1, owl.feathers, 5); table(2, owl.poses, 3); const lay = gl.createTexture()!; gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, lay); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 68, owl.perWing, 0, gl.RGBA, gl.FLOAT, as.layers); near(gl.TEXTURE_2D);
  const vol = gl.createTexture()!; gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, vol); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, VOL.n[0], VOL.n[1], VOL.n[2], 0, gl.RED, gl.UNSIGNED_BYTE, as.volume); for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, a, v);
  const mesh = (seg: number, across: number) => { const st = strip(seg, across), v = gl.createVertexArray()!; gl.bindVertexArray(v); buf(st.v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); buf(st.i, gl.ELEMENT_ARRAY_BUFFER); return { v, n: st.i.length }; };
  const wide = mesh(14, 9), slim = mesh(o.seg, 3), vO = gl.createVertexArray()!, vN = gl.createVertexArray()!, oB = gl.createBuffer()!; gl.bindVertexArray(vO); gl.bindBuffer(gl.ARRAY_BUFFER, oB); gl.bufferData(gl.ARRAY_BUFFER, owl.solids, gl.STATIC_DRAW); [[3, 0], [3, 12], [4, 24], [2, 40], [2, 48]].forEach(([n, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, SOLID * 4, off); }); gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE0); const sh = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, sh); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, o.shadow * 2, o.shadow); for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LESS], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const shF = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sh, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  // the backdrop, painted once
  { gl.activeTexture(gl.TEXTURE5); const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1024, 512); for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v);
    const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, 1024, 512); gl.disable(gl.DEPTH_TEST); gl.useProgram(P.bake.p); gl.bindVertexArray(vN); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.activeTexture(gl.TEXTURE0); }
  const eng: OwlEngine = {
    kind: 'WebGL2', detail, software: /swiftshader|llvmpipe|software|basic render/i.test(detail), gpuMs: 0, onLost: null, resize(w, h) { canvas.width = w; canvas.height = h; },
    setSolids(v, on) { gl.bindBuffer(gl.ARRAY_BUFFER, oB); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); solidN = v.length / SOLID; feathers = on; },
    frame(u, rig, draw = true) { if (dead || !draw || gl.isContextLost()) return; u[F.res + 2] = o.shadow; gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); for (const p of Object.values(P)) if (p.rig) { gl.useProgram(p.p); gl.uniform4fv(p.rig, rig); }
      const all = (sun: boolean) => { const a = sun ? P.solidS : P.solid, b = sun ? P.owlS : P.owl; gl.useProgram(a.p); gl.uniform1i(a.sun, +sun); gl.bindVertexArray(vO); gl.drawArrays(gl.TRIANGLES, 0, solidN); if (!feathers) return; gl.useProgram(b.p); gl.uniform1i(b.sun, +sun); if (!sun) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        for (const [m, from, n] of [[wide, 0, owl.wings], [slim, owl.wings, owl.count - owl.wings]] as const) { gl.uniform1i(b.base, from); gl.bindVertexArray(m.v); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, n); } gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); };
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, o.shadow * 2, o.shadow); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); gl.viewport(0, 0, o.shadow, o.shadow); all(true); gl.bufferSubData(gl.UNIFORM_BUFFER, F.svp * 4, u, F.skyVp, 16); gl.viewport(o.shadow, 0, o.shadow, o.shadow); all(true); gl.bufferSubData(gl.UNIFORM_BUFFER, F.svp * 4, u, F.svp, 16); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, sh); all(false); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.useProgram(P.back.p); gl.bindVertexArray(vN); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); },
    async idle() { gl.finish(); },
    async capture(draw) { draw(); const { width: w, height: h } = canvas, b = new Uint8Array(w * h * 4), out = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); for (let y = 0; y < h; y++) out.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return new ImageData(out, w, h); },
    destroy() { dead = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!dead) { dead = true; eng.onLost?.('context lost'); } }); const er = gl.getError(); if (er) throw new Error('GL error ' + er); return eng;
}
