import common from '../shaders/common.wgsl?raw';
import plume from '../shaders/plume.wgsl?raw';
import { F, FRAME_WORDS, SOLID_FLOATS, strip, type Engine } from './frame';
import { wgslToGlsl } from './translate';
/** The whole owl on WebGL2, for browsers without WebGPU. The colouring code is the same source, translated; only corners and passes are written again here. */
const src = wgslToGlsl(common), cut = src.indexOf('const float PI');
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
#define select(f,t,c) ((c) ? (t) : (f))
${src.slice(0, cut)}
layout(std140) uniform FrameU { Frame F; };
vec4 skinAt(int x, int y) { return vec4(0.0); }
${src.slice(cut)}
${wgslToGlsl(plume)}
uniform vec4 regions[100]; uniform bool toSun;
KindRow kindRow(int i) { int r = i * 5; return KindRow(regions[r], regions[r + 1], regions[r + 2], regions[r + 3], regions[r + 4]); }
vec4 clip(vec4 p) { return vec4(p.xy, 2.0 * p.z - p.w, p.w); }
`;
export const SHADOW = `uniform sampler2DShadow shadowT;
float inMap(vec2 uv) { return step(abs(uv.x - 0.5), 0.5) * step(abs(uv.y - 0.5), 0.5); }
float tapSun(vec2 uv, float z) { return mix(1.0, texture(shadowT, vec3(clamp(uv.x, 0.002, 0.998) * 0.5, uv.y, z)), inMap(uv)); }
float shadowSoft(vec3 p, vec3 n, float off) { vec4 q = F.svp * vec4(p + n * (0.0016 + off) + F.sun.xyz * (0.0035 + off * 0.5), 1.0); vec2 uv = q.xy * 0.5 + 0.5; float e = 2.1 / F.res.z; if (F.look.w > 0.5) return tapSun(uv, q.z); return tapSun(uv, q.z) * 0.28 + (tapSun(uv + vec2(0.6, -0.9) * e, q.z) + tapSun(uv + vec2(-0.9, -0.6) * e, q.z) + tapSun(uv + vec2(-0.6, 0.9) * e, q.z) + tapSun(uv + vec2(0.9, 0.6) * e, q.z)) * 0.18; }
float shadow(vec3 p, vec3 n) { return shadowSoft(p, n, 0.0); }
float skySeen(vec3 p, vec3 n) { vec4 q = F.skyVp * vec4(p + n * 0.024 + vec3(0.0, 0.012, 0.0), 1.0); vec2 uv = q.xy * 0.5 + 0.5; float r = F.look.x, s = 0.0; int taps = F.look.z < 1.5 ? 8 : int(F.look.z); for (int i = 0; i < taps; i++) { float a = float(i) * 2.399963, d = sqrt((float(i) + 0.5) / float(taps)) * r; vec2 c = uv + vec2(cos(a), -sin(a)) * d; s += mix(1.0, texture(shadowT, vec3(clamp(c.x, 0.002, 0.998) * 0.5 + 0.5, c.y, q.z - 0.004 * d / max(r, 1e-5))), inMap(c)); } return mix(0.30, 1.0, s / float(taps)); }
`;
const COAT_VS = HEAD + `layout(location=0) in vec2 at; layout(location=1) in vec4 fa; layout(location=2) in vec4 fb; layout(location=3) in vec4 fc; layout(location=4) in vec4 fd; layout(location=5) in vec4 fe; layout(location=6) in vec4 qa; layout(location=7) in vec4 qb; layout(location=8) in vec4 qg;
layout(location=9) in vec4 w0; layout(location=10) in vec4 ha; layout(location=11) in vec4 hb; layout(location=12) in vec4 ra; layout(location=13) in vec4 rb; uniform vec4 bendU[8];
out vec2 vS; out vec3 vP, vN, vT; out vec2 vZ; flat out vec4 gE, gK; // K: kind, seed, width scale, below
const float CMU = 0.0227272727;
float pick(vec4 a, vec4 b, int i) { return i < 4 ? a[i] : b[i - 4]; }
float piece(vec4 a, vec4 b, float s) { float g = clamp(s, 0.0, 1.0) * 7.0; int i = int(min(floor(g), 6.0)); return mix(pick(a, b, i), pick(a, b, i + 1), g - float(i)); }
float slopeAt(vec4 a, vec4 b, float s) { float g = clamp(s, 0.0, 1.0) * 7.0; int i = int(min(floor(g), 6.0)); float t = g - float(i), d1 = (pick(a, b, i + 1) - pick(a, b, max(i - 1, 0))) * (i == 0 ? 1.0 : 0.5), d2 = (pick(a, b, min(i + 2, 7)) - pick(a, b, i)) * (i == 6 ? 1.0 : 0.5); return mix(d1, d2, t) * 7.0; }
vec3 bend(vec3 q, int w) { vec4 O = bendU[w], T = bendU[w + 1], E = bendU[w + 2], N = bendU[w + 3]; float f = O.w, t = -q.y, roll = f * smoothstep(8.0, 26.0, t), p = q.x * T.w + E.w + 0.8 * roll, c = cos(p), s = sin(p), sink = f * (3.7 * smoothstep(7.0, 25.0, t) + 1.4 * (1.0 - smoothstep(-1.5, 4.0, t)) + 1.5 * (1.0 - smoothstep(-2.2, 1.0, q.x)) * (1.0 - smoothstep(7.0, 15.0, t)));
  return O.xyz + T.xyz * t + E.xyz * ((s / T.w + q.z * s) * mix(1.0, 0.80, f) - 3.4 * roll) + N.xyz * ((c - 1.0) / T.w - sink + q.z * c + (1.0 - f) * (N.w * (q.x * q.x + t * t) - 0.0006 * t * t)); }
void main() { KindRow k = kindRow(int(fa.w + 0.5)); k.e.x *= qg.w; k.e.y *= qg.w; bool on = qb.w > 1.5; float s = on ? at.x : at.x - sin(at.x * 6.28318) * 0.115, L = fb.w, hand = sign(fc.w), side = (at.y > 0.0 ? 1.0 : -1.0) * hand, wd = vaneWidth(k, s, side, L); if (on) wd = max(wd, max(vaneWidth(k, max(s - 0.036, 0.0), side, L), vaneWidth(k, min(s + 0.036, 1.0), side, L)));
  float x = at.y * (wd + (toSun ? 0.0 : 0.012) * L) * (toSun ? 0.9 : 1.0); vec3 P, N, T;
  if (on) { float l = L / CMU, xc = x * hand / CMU, roll = piece(ra, rb, s); vec3 T0 = vec3(-sin(w0.z), -cos(w0.z), 0.0), B0 = vec3(cos(w0.z), -sin(w0.z), 0.0), c0 = vec3(w0.xy, 0.0) + T0 * (s * l) + B0 * xc + vec3(0.0, 0.0, piece(ha, hb, s) + roll * xc); float slope = (slopeAt(ha, hb, s) + slopeAt(ra, rb, s) * xc) / l;
    int wn = hand < 0.0 ? 4 : 0; vec3 p = bend(c0, wn), tt = normalize(bend(c0 + (T0 + vec3(0.0, 0.0, slope)) * 0.15, wn) - p), bb = bend(c0 + (B0 + vec3(0.0, 0.0, roll)) * 0.15, wn) - p, mir = vec3(hand, 1.0, 1.0); P = p * mir * CMU; T = tt * mir; N = normalize(cross(tt, bb)) * mir; }
  else { vec4 w = vec4((1.0 - 3.0 * s) * (1.0 - 1.5 * s) * (1.0 - s), 9.0 * s * (1.0 - 1.5 * s) * (1.0 - s), -4.5 * s * (1.0 - 3.0 * s) * (1.0 - s), s * (1.0 - 3.0 * s) * (1.0 - 1.5 * s)), d = vec4(-5.5 + 18.0 * s - 13.5 * s * s, 9.0 - 45.0 * s + 40.5 * s * s, -4.5 + 36.0 * s - 40.5 * s * s, 1.0 - 9.0 * s + 13.5 * s * s);
    vec3 c = fa.xyz * w.x + fb.xyz * w.y + fc.xyz * w.z + fd.xyz * w.w; T = normalize(fa.xyz * d.x + fb.xyz * d.y + fc.xyz * d.z + fd.xyz * d.w); vec3 n0 = normalize(qa.xyz * (1.0 - s) * (1.0 - 3.0 * s) + qg.xyz * 4.5 * s * (1.0 - s) + qb.xyz * s * (1.5 * s - 0.5)), b = normalize(cross(n0, T)), n = cross(T, b); P = c + b * x - n * (qa.w * x * x * 0.5); N = normalize(n + b * qa.w * x); }
  vP = P; vN = N; vT = T; vS = vec2(s, x); vZ = vec2(L, hand); gE = fe; gK = vec4(fa.w, fd.w, qg.w, qb.w); gl_Position = clip((toSun ? F.svp : F.vp) * vec4(P, 1.0)); }`;
export const COAT_FS = HEAD + SHADOW + `in vec2 vS; in vec3 vP, vN, vT; in vec2 vZ; flat in vec4 gE, gK; out vec4 o;
void main() { KindRow k = kindRow(int(gK.x + 0.5)); bool cov = (gK.x > 9.5 && gK.x < 11.5) || abs(gK.x - 16.0) < 0.5; if (cov) k.a = vec4(mix(k.a.xyz, k.b.xyz, 0.85), k.a.w); if (cov) k.b.w = 0.02 + 1.35 * max(-gE.w, 0.0); k.d.y *= 1.0 - max(-gE.w, 0.0); k.e.x *= gK.z; k.e.y *= gK.z;
  float L = vZ.x, xw = vS.y, hand = vZ.y; vec2 g1 = vec2(dFdx(vS.x), dFdy(vS.x)) * L, g2 = vec2(dFdx(xw), dFdy(xw)); float px = max(sqrt(max(dot(g1, g1), dot(g2, g2))), 1e-6), side = (xw > 0.0 ? 1.0 : -1.0) * hand, ax = abs(xw);
  float soft = max(clamp(k.e.w * 1.7, 0.0, 1.0) * (gK.x > 13.5 && gK.x < 14.5 ? 0.55 : 1.0), cov ? 0.62 : 0.0); Plume v = plume(k, vS.x, ax, side, L, gE.x, gE.y, gK.y, 0.0, px); if (v.cover < 0.04) discard; v.shaft *= (1.0 - min(k.e.w * 1.6, 1.0)) * (gK.x > 9.5 ? 0.7 * smoothstep(0.35, 0.65, vS.x) : 1.0);
  vec3 alb = plumeColour(k, v, vS.x, ax, side, L, gK.y, px); if (gK.x < 9.5) alb = mix(alb, vec3(dot(alb, vec3(0.35, 0.5, 0.15))), 0.16); float l = dot(alb, vec3(0.33)); alb = mix(alb, vec3(0.80, 0.775, 0.725) * (1.0 + 0.10 * v.clump), max(gE.w, 0.0) * smoothstep(0.03, 0.12, l));
  if (gK.w > 0.5 && dot(normalize(vN), F.cam.xyz - vP) < 0.0) alb = mix(vec3(0.80, 0.77, 0.72), vec3(0.42, 0.38, 0.34), (1.0 - smoothstep(0.05, 0.16, l)) * 0.75); if (F.res.w > 0.5) alb = mix(alb, vec3(0.75, 0.02, 0.02), gE.z);
  o = vec4(tone(plumeShade(vP, vN, vT, side * hand, gE.x, v, vS.x, alb, shadowSoft(vP, normalize(vN), 0.011 * soft), skySeen(vP, normalize(vN)), soft)), v.cover); }`;
const SOLID_VS = HEAD + `layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec2 uv; out vec3 vP, vN; out vec4 vC; out vec2 vU; void main() { vP = p; vN = n; vC = c; vU = uv; gl_Position = clip((toSun ? F.svp : F.vp) * vec4(p, 1.0)); }`;
export const SOLID_FS = HEAD + SHADOW + `in vec3 vP, vN; in vec4 vC; in vec2 vU; out vec4 o;
void main() { vec3 n = normalize(vN), V = normalize(F.cam.xyz - vP), a = vC.xyz; float m = vC.w, gloss = 0.25, pw = 40.0, ao = 1.0;
  if (m > 7.5) { if (F.look.y < 0.01 || vU.x > 0.06 + 0.94 * F.look.y) discard; m = 0.0; }
  if (m > 6.5) { gloss = 0.0; ao = 1.15; a *= 0.92 + 0.16 * noise2(vU * vec2(9.0, 60.0)); }
  else if (m > 5.5) { float x = vU.x, y = vU.y, ex = abs(x) - 2.0, ey = y - 0.75, er = length(vec2(ex, ey)), ang = atan(ey, ex), comb = noise2(vec2(ang * 26.0 + sign(x) * 9.0, er * 1.6)) * 0.6 + noise2(vec2(ang * 120.0, er * 5.0 + 3.0)) * 0.4;
    vec3 c = vec3(0.80, 0.775, 0.725) * (0.92 + 0.11 * comb); float rust = exp(-(pow((abs(x) - 1.12) / 0.40, 2.0) + pow((y + 0.45) / 1.2, 2.0))); c = mix(c, vec3(0.42, 0.25, 0.14), rust * 0.90 * (0.7 + 0.6 * comb)); float rid = exp(-pow((abs(x) - 0.66) / 0.36, 2.0)) * smoothstep(-3.5, -2.3, y) * (1.0 - smoothstep(0.6, 2.8, y)), brow = exp(-(pow((abs(x) - 2.0) / 1.4, 2.0) + pow((y - 1.85) / 0.6, 2.0))); c *= 1.0 - 0.22 * rid - 0.11 * brow; float wide = 1.0 - smoothstep(0.7, 2.7, er); a = mix(c, c * vec3(1.0, 0.95, 0.88), wide) * mix(1.0, 0.93, wide) * mix(1.0, 0.50, 1.0 - smoothstep(0.80, 1.20, er)); gloss = 0.0; }
  else if (m > 3.5) { vec2 w = fwidth(vU) + 1e-5, g = abs(fract(vU + 0.5) - 0.5) / w; float line = (1.0 - smoothstep(0.6, 1.5, min(g.x, g.y))) * (m > 4.5 ? 0.0 : 0.75) * (1.0 - smoothstep(0.25, 0.6, max(w.x, w.y))); a = mix(a, vec3(0.03), line); gloss = 0.10; pw = 24.0; }
  else if (m > 2.5) { float top = step(0.6, n.y), h = vP.y * 44.0; vec2 sd = vec2(h * 0.10, vU.y); float warp = noise2(vec2(h * 0.16, vU.y * 9.0)) * 0.05, fibre = noise2(vec2(sd.x * 1.3, (sd.y + warp) * 74.0)) * 0.55 + noise2(vec2(sd.x * 4.0, (sd.y + warp) * 230.0)) * 0.45, crack = smoothstep(0.70, 0.80, noise2(vec2(sd.x * 0.9 + 3.0, (sd.y + warp) * 41.0))), e = 0.0016;
    float f2 = noise2(vec2(sd.x * 1.3, (sd.y + warp + e) * 74.0)) * 0.55 + noise2(vec2(sd.x * 4.0, (sd.y + warp + e) * 230.0)) * 0.45, rr = length(vP.xz * 44.0 - vec2(0.0, 0.6)) + 0.35 * noise2(vP.xz * 30.0), ring = 0.5 + 0.5 * sin(rr * 9.0), split = smoothstep(0.72, 0.84, noise2(vec2(atan(vP.x, vP.z - 0.0136) * 5.0, rr * 0.22 + 7.0)));
    n = normalize(n + normalize(cross(n, vec3(0.0, 1.0, 0.02))) * (f2 - fibre) * 2.4 * (1.0 - top)); a *= mix(mix(0.50, 1.22, fibre) * (1.0 - 0.72 * crack), mix(0.80, 1.08, ring) * (1.0 - 0.6 * split), top);
    vec2 mp = top > 0.5 ? vP.xz * 26.0 : vec2(vU.y * 22.0, h * 0.42); float damp = noise2(mp) * 0.6 + noise2(mp * 3.7 + 5.0) * 0.4, li = smoothstep(0.52, 0.70, damp + 0.30 * smoothstep(-6.0, 0.3, h) * (1.0 - top) - 0.12 - 0.02 * top); a = mix(a, vec3(0.115, 0.150, 0.055) * (0.55 + 0.9 * noise2(mp * 11.0)), li * 0.85); gloss = 0.03; ao = 0.95; }
  else if (m > 1.5) { gloss = 1.6; pw = 420.0; float d = vU.x; a = mix(a * (0.55 + 0.7 * smoothstep(0.5, 0.74, d)) * smoothstep(0.28, 0.42, d), vec3(0.002), smoothstep(0.72, 0.76, d)); }
  else { a *= 0.85 + 0.3 * noise2(vU * vec2(30.0, 60.0)); if (a.x > 0.6) ao = 1.25; if (a.x < 0.06) gloss = 0.02; }
  vec3 L = F.sun.xyz, H = normalize(L + V); float sh = mix(1.0, shadowSoft(vP, n, m > 6.5 ? 0.03 : m > 5.5 ? 0.012 : 0.0), m > 5.5 && m < 6.5 ? 0.45 : 1.0), nl = m > 5.5 && m < 6.5 ? clamp((dot(n, L) + 0.55) / 1.55, 0.0, 1.0) : clamp(dot(n, L), 0.0, 1.0), fr = 0.04 + 0.5 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 c = a * (F.sunCol.xyz * nl * sh + skyLight(n) * ao * skySeen(vP, n)) + F.sunCol.xyz * pow(max(dot(n, H), 0.0), pw) * gloss * sh * nl + skyLight(reflect(-V, n)) * (fr * min(gloss * 1.5, 1.0) + (m > 1.5 && m < 2.5 ? 0.07 : 0.0) * smoothstep(0.35, 0.75, reflect(-V, n).y));
  o = vec4(tone(mix(c, (F.ground.xyz + F.sky.xyz) * 0.34, smoothstep(1.6, 7.5, length(vP)) * 0.92)), 1.0); }`;
export const BACK_VS = `#version 300 es
out vec2 vD; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; vD = p; gl_Position = vec4(p, 1.0, 1.0); }`;
export const DUSK = `vec3 duskAt(vec3 d) { float a = noise2(vec2(d.x * 3.1 + 13.0, d.z * 3.1 + d.y * 2.0 + 9.0)), b = noise2(vec2(d.x * 7.3 + 41.0, d.z * 7.3 + d.y * 6.0 + 19.0)), m = a * 0.65 + b * 0.35, rise = smoothstep(-0.30, 0.34, d.y + (m - 0.5) * 0.45);
  vec3 c = mix(vec3(0.085, 0.098, 0.058), vec3(0.225, 0.245, 0.215), rise); c = mix(c, vec3(0.205, 0.165, 0.115), smoothstep(0.52, 0.80, noise2(vec2(d.x * 4.4 + 3.0, d.z * 4.4 + 30.0))) * (1.0 - rise) * 0.7); c *= 0.84 + 0.36 * b; float az = atan(d.x, d.z); for (int i = 0; i < 40; i++) { float h = float(i), ca = (h + h11(h * 3.1 + 2.0)) * 0.15708 - 3.14159; vec2 q = vec2(az - ca - 6.28318 * floor((az - ca) / 6.28318 + 0.5), d.y - (h11(h * 7.7) * 0.55 - 0.20)); float l = length(q) / (0.045 + 0.06 * h11(h * 5.3)); c += vec3(0.070, 0.078, 0.060) * (1.0 - smoothstep(0.86, 1.0, l)) * (0.55 + 0.45 * l * l) * (0.25 + 0.75 * h11(h * 9.1)); }
  return c; }
`;
export const BACK_FS = HEAD + DUSK + `in vec2 vD; out vec4 o;
void main() { vec3 d = normalize(F.fwd.xyz + F.right.xyz * vD.x * F.right.w * F.up.w + F.up.xyz * vD.y * F.right.w); o = vec4(tone(duskAt(d) * (1.0 - 0.18 * dot(vD, vD))) + (h21(floor(gl_FragCoord.xy)) - 0.5) / 255.0, 1.0); }`;
export const EMPTY = `#version 300 es
precision mediump float; void main() {}`;

export function createCoatGL(canvas: HTMLCanvasElement, o: { max: number; seg: number; shadow: number }): Engine {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('neither WebGPU nor WebGL 2 is available');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info'), detail = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); let dead = false, count = 0, wings = 0, solidN = 0;
  const prog = (vs: string, fs: string) => { const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link: ' + gl.getProgramInfoLog(p)); gl.useProgram(p); const b = gl.getUniformBlockIndex(p, 'FrameU'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0); const at = (n: string) => gl.getUniformLocation(p, n); return { p, sun: at('toSun'), reg: at('regions'), bend: at('bendU') }; };
  const P = { coat: prog(COAT_VS, COAT_FS), coatS: prog(COAT_VS, EMPTY), solid: prog(SOLID_VS, SOLID_FS), solidS: prog(SOLID_VS, EMPTY), back: prog(BACK_VS, BACK_FS) }, buf = (d?: BufferSource, t: number = gl.ARRAY_BUFFER) => { const b = gl.createBuffer()!; gl.bindBuffer(t, b); if (d) gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
  const ubo = gl.createBuffer()!; gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo); gl.bufferData(gl.UNIFORM_BUFFER, FRAME_WORDS * 4, gl.DYNAMIC_DRAW); const fB = buf(), pB = buf(), sB = buf(), oB = buf(); for (const [b, n] of [[fB, o.max * 80], [pB, o.max * 48], [sB, 800 * 80]] as const) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, n, gl.DYNAMIC_DRAW); }
  /** Per-feather numbers arrive as instanced attributes; the wings and the rest differ in mesh and in where they start. */
  const mesh = (seg: number, across: number, wing: boolean) => { const st = strip(seg, across), v = gl.createVertexArray()!; gl.bindVertexArray(v); buf(st.v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); buf(st.i, gl.ELEMENT_ARRAY_BUFFER);
    const point = (from: number) => { gl.bindVertexArray(v); const set = (b: WebGLBuffer, loc: number, n: number, stride: number, start: number) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < n; i++) { gl.enableVertexAttribArray(loc + i); gl.vertexAttribPointer(loc + i, 4, gl.FLOAT, false, stride, start + i * 16); gl.vertexAttribDivisor(loc + i, 1); } }; set(fB, 1, 5, 80, from * 80); set(pB, 6, 3, 48, from * 48); if (wing) set(sB, 9, 5, 80, 0); }; point(0); return { v, n: st.i.length, point }; };
  const wide = mesh(14, 9, true), slim = mesh(o.seg, 3, false), vO = gl.createVertexArray()!, vN = gl.createVertexArray()!; gl.bindVertexArray(vO); gl.bindBuffer(gl.ARRAY_BUFFER, oB); [[3, 0], [3, 12], [4, 24], [2, 40]].forEach(([n, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, SOLID_FLOATS * 4, off); }); gl.bindVertexArray(null);
  const sh = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, sh); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, o.shadow * 2, o.shadow); for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LESS], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const shF = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sh, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); const fill = (b: WebGLBuffer, d: Float32Array, n: number) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n); };
  const eng: Engine = {
    kind: 'WebGL2', detail, software: /swiftshader|llvmpipe|software|basic render/i.test(detail), maxFeathers: o.max, gpuMs: 0, onLost: null, resize(w, h) { canvas.width = w; canvas.height = h; },
    setBird() {}, setGoals() {}, setSkin() {}, setRegions(r) { for (const p of [P.coat, P.coatS]) { gl.useProgram(p.p); gl.uniform4fv(p.reg, r); } },
    setQuills(f, p, n) { count = Math.min(n, o.max); fill(fB, f, count * 20); fill(pB, p, count * 12); }, setSpine(d, n) { if (n !== wings) { wings = n; slim.point(n); gl.bindVertexArray(null); } fill(sB, d.subarray(32), n * 20); for (const p of [P.coat, P.coatS]) { gl.useProgram(p.p); gl.uniform4fv(p.bend, d, 0, 32); } },
    setSolid(v) { gl.bindBuffer(gl.ARRAY_BUFFER, oB); gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); solidN = v.length / SOLID_FLOATS; },
    frame(u, _t, draw) { if (dead || !draw || gl.isContextLost()) return; u[F.res + 2] = o.shadow; gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS);
      const all = (sun: boolean) => { const a = sun ? P.solidS : P.solid, b = sun ? P.coatS : P.coat; gl.useProgram(a.p); gl.uniform1i(a.sun, +sun); gl.bindVertexArray(vO); gl.drawArrays(gl.TRIANGLES, 0, solidN); gl.useProgram(b.p); gl.uniform1i(b.sun, +sun); if (!sun) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); for (const [m, n] of [[wide, wings], [slim, count - wings]] as const) { gl.bindVertexArray(m.v); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, n); } gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); };
      gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, o.shadow * 2, o.shadow); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); gl.viewport(0, 0, o.shadow, o.shadow); all(true); gl.bufferSubData(gl.UNIFORM_BUFFER, F.svp * 4, u, F.skyVp, 16); gl.viewport(o.shadow, 0, o.shadow, o.shadow); all(true); gl.bufferSubData(gl.UNIFORM_BUFFER, F.svp * 4, u, F.svp, 16); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, sh); all(false); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.useProgram(P.back.p); gl.bindVertexArray(vN); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); },
    async idle() { gl.finish(); }, async peek() { return new Float32Array(0); },
    async capture(draw) { draw(); const { width: w, height: h } = canvas, b = new Uint8Array(w * h * 4), out = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); for (let y = 0; y < h; y++) out.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return new ImageData(out, w, h); },
    destroy() { dead = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!dead) { dead = true; eng.onLost?.('context lost'); } }); const er = gl.getError(); if (er) throw new Error('GL error ' + er); return eng;
}
