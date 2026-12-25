import common from './common.wgsl?raw';
import { wgslToGlsl } from '../gpu/translate';
const parts = wgslToGlsl(common), at = parts.indexOf('const float PI');
/** Declarations and shared functions. Textures stand in for storage buffers. */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
#define select(f,t,c) ((c) ? (t) : (f))
${parts.slice(0, at)}
layout(std140) uniform FrameU { Frame F; };
uniform sampler2D skinT, featherT, poseA, poseB, poseG;
vec4 skinAt(int x, int y) { return texelFetch(skinT, ivec2(x, y), 0); }
Feather featherOf(int i) { ivec2 p = ivec2((i % 128) * 5, i / 128); return Feather(texelFetch(featherT, p, 0), texelFetch(featherT, p + ivec2(1, 0), 0), texelFetch(featherT, p + ivec2(2, 0), 0), texelFetch(featherT, p + ivec2(3, 0), 0), texelFetch(featherT, p + ivec2(4, 0), 0)); }
Pose poseOf(int i) { ivec2 p = ivec2(i % 128, i / 128); return Pose(texelFetch(poseA, p, 0), texelFetch(poseB, p, 0), texelFetch(poseG, p, 0)); }
${parts.slice(at)}
`;
const CLIP = `vec4 clip(vec4 p) { return vec4(p.xy, 2.0 * p.z - p.w, p.w); }\n`;
const SHADOW = `uniform sampler2DShadow shadowT;
float shadow(vec3 p, vec3 n) { vec4 q = F.svp * vec4(p + n * 0.0016 + F.sun.xyz * 0.0035, 1.0); vec2 uv = q.xy * 0.5 + 0.5; float e = 1.1 / F.res.z, s = 0.0;
  for (int i = 0; i < 4; i++) s += texture(shadowT, vec3(uv + vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * e * 1.6, q.z)); return s * 0.25; }\n`;
export const QUAD_VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; gl_Position = vec4(p, 0.0, 1.0); }`;
export const SIM_FS = HEAD + `uniform sampler2D goalT, nearT; layout(location=0) out vec4 oa; layout(location=1) out vec4 ob; layout(location=2) out vec4 og;
vec4 A(float i) { int k = int(i + 0.5); return texelFetch(poseA, ivec2(k % 128, k / 128), 0); }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); int i = p.y * 128 + p.x; if (i >= int(F.misc.x)) { oa = vec4(0.0); ob = vec4(0.0); og = vec4(1.0, 0.0, 0.0, 0.0); return; }
  vec4 n = texelFetch(nearT, p, 0), a = A(n.x), b = A(n.y), c = A(n.z), d = A(n.w);
  Pose q = stepPose(featherOf(i), poseOf(i), texelFetch(goalT, p, 0), vec2(a.x, b.x), vec2(c.x, d.x), vec2(a.z + b.z, c.z + d.z) * 0.5); oa = q.a; ob = q.b; og = q.g; }`;
export const FEATHER_VS = HEAD + CLIP + `layout(location=0) in vec2 sx; uniform bool toSun; out vec2 vS; out vec3 vP, vN, vT; out vec2 vZ, vO; flat out int vI;
void main() { int i = gl_InstanceID; Feather f = featherOf(i); Pose q = poseOf(i); Vert v = featherAt(f, q, sx.x, sx.y); float g = q.b.w; vP = v.p; vN = v.n; vT = v.t; vS = sx; vI = i; vO = vec2(q.b.x, q.a.x);
  vZ = vec2(f.b.x * q.g.x * (0.12 + 0.88 * g), f.b.y * mix(1.0, q.g.x, 0.5) * (0.25 + 0.75 * g)); gl_Position = clip((toSun ? F.svp : F.vp) * vec4(v.p, 1.0)); }`;
export const FEATHER_SHADOW_FS = HEAD + `in vec2 vS; flat in int vI; void main() { Feather f = featherOf(vI); if (abs(vS.y) > halfWidth(vS.x, f.a.w, f.d.x) * 0.96 || f.a.w < 0.5) discard; }`;
export const FEATHER_FS = HEAD + SHADOW + `uniform vec4 regions[80]; in vec2 vS; in vec3 vP, vN, vT; in vec2 vZ, vO; flat in int vI; out vec4 o;
void main() { Feather f = featherOf(vI); int r = int(f.e.x) * 5; vec2 g1 = vec2(dFdx(vS.x), dFdy(vS.x)) * vZ.x, g2 = vec2(dFdx(vS.y), dFdy(vS.y)) * vZ.y; float px = max(sqrt(max(dot(g1, g1), dot(g2, g2))), 1e-6);
  Vane v = vane(vS.x, vS.y, vZ.x, vZ.y, f, vO.x, px); if (v.cover < 0.04) discard; vec3 alb = pattern(f, v, vS.x, vS.y, vZ.x, vZ.y, px, regions[r], regions[r + 1], regions[r + 2], regions[r + 3]);
  o = vec4(tone(shade(vP, vN, vT, f, v, vS.x, vS.y, alb, regions[r + 4], shadow(vP, normalize(vN)), vO.y)), v.cover); }`;
export const SKIN_VS = HEAD + CLIP + `uniform vec4 regions[80]; uniform bool toSun; out vec3 vP, vN, vC; out vec2 vU;
void main() { int s = gl_VertexID / 3136, k = gl_VertexID % 3136; float u = float(k % 64) / 63.0, v = float(k / 64) / 48.0; Skin S = skin(s, u, s == 0 ? min(v, 0.9999) : v); vN = S.n; vP = S.p - S.n * (s > 0 ? 0.004 : 0.0015); vU = vec2(u, v); vC = mix(regions[1].xyz * 0.75, regions[0].xyz * 0.62 + 0.02, s > 0 ? 1.0 : smoothstep(0.16, 0.30, u)); gl_Position = clip((toSun ? F.svp : F.vp) * vec4(toSun ? vP - vN * 0.004 : vP, 1.0)); }`;
export const EMPTY_FS = `#version 300 es
precision mediump float; void main() {}`;
export const SKIN_FS = HEAD + SHADOW + `in vec3 vP, vN, vC; in vec2 vU; out vec4 o; void main() { vec3 n = normalize(vN); float z = noise2(vU * vec2(260.0, 420.0)) * 0.6 + noise2(vU * vec2(90.0, 900.0)) * 0.6, l = clamp(dot(n, F.sun.xyz) * 0.6 + 0.3, 0.0, 1.0) * shadow(vP, n); o = vec4(tone(vC * (0.4 + z) * (F.sunCol.xyz * l + skyLight(n) * 0.45)), 1.0); }`;
export const SOLID_VS = HEAD + CLIP + `layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec2 uv; uniform bool toSun; out vec3 vP, vN; out vec4 vC; out vec2 vU; void main() { vP = p; vN = n; vC = c; vU = uv; gl_Position = clip((toSun ? F.svp : F.vp) * vec4(p, 1.0)); }`;
export const SOLID_FS = HEAD + SHADOW + `in vec3 vP, vN; in vec4 vC; in vec2 vU; out vec4 o;
void main() { vec3 n = normalize(vN), V = normalize(F.cam.xyz - vP), a = vC.xyz; float m = vC.w, gloss = 0.25, pw = 40.0, ao = 1.0;
  if (m > 2.5) { vec2 q = vU * vec2(9.0, 26.0), k = vec2(1.0, 0.55), e = vec2(0.06, 0.0); float r0 = noise2(q * k) + 0.5 * noise2(q * 3.1), r = r0 + 0.25 * noise2(q * 8.0), rx = noise2((q + e) * k) + 0.5 * noise2((q + e) * 3.1);
    n = normalize(n + normalize(cross(n, vec3(0.3, 0.05, 1.0))) * (rx - r0) * 3.2); a *= 0.35 + 0.65 * r; float li = smoothstep(0.62, 0.72, noise2(vU * vec2(5.0, 13.0) + 7.0) + 0.16 * noise2(q * 5.0) - 0.05 + 0.10 * n.y); a = mix(a, vec3(0.15, 0.19, 0.12) * (0.5 + 0.6 * r), li * 0.75); gloss = 0.03; ao = 0.45 + 0.4 * r; }
  else if (m > 1.5) { gloss = 1.6; pw = 420.0; float d = vU.x; a = mix(a * (0.55 + 0.7 * smoothstep(0.5, 0.74, d)) * smoothstep(0.28, 0.42, d), vec3(0.002), smoothstep(0.72, 0.76, d)); }
  else a *= 0.85 + 0.3 * noise2(vU * vec2(30.0, 60.0));
  vec3 L = F.sun.xyz, H = normalize(L + V); float sh = shadow(vP, n), nl = clamp(dot(n, L), 0.0, 1.0), fr = 0.04 + 0.5 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 c = a * (F.sunCol.xyz * nl * sh + skyLight(n) * ao) + F.sunCol.xyz * pow(max(dot(n, H), 0.0), pw) * gloss * sh * nl + skyLight(reflect(-V, n)) * (fr * min(gloss * 1.5, 1.0) + (m > 1.5 && m < 2.5 ? 1.0 : 0.0) * 0.30 * smoothstep(0.35, 0.75, reflect(-V, n).y));
  o = vec4(tone(mix(c, (F.ground.xyz + F.sky.xyz) * 0.34, smoothstep(1.6, 7.5, length(vP)) * 0.92)), 1.0); }`;
export const BACK_VS = `#version 300 es
out vec2 vD; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; vD = p; gl_Position = vec4(p, 1.0, 1.0); }`;
export const BACK_FS = HEAD + `in vec2 vD; out vec4 o;
void main() { vec3 d = normalize(F.fwd.xyz + F.right.xyz * vD.x * F.right.w * F.up.w + F.up.xyz * vD.y * F.right.w); float az = atan(d.x, d.z), el = d.y, m = noise2(vec2(az * 2.4 + 3.0, el * 2.8)) * 0.6 + noise2(vec2(az * 5.3, el * 5.0 + 9.0)) * 0.4, trunk = smoothstep(0.55, 0.85, noise1(az * 6.5 + 4.0 + 0.4 * el));
  vec3 c = mix(vec3(0.050, 0.070, 0.026), vec3(0.24, 0.29, 0.13), smoothstep(0.22, 0.78, m + el * 0.35)) * (F.sky.xyz * 0.7 + F.sunCol.xyz * 0.22); c = mix(c, F.sky.xyz * vec3(0.62, 0.66, 0.60), smoothstep(0.0, 0.75, el + (m - 0.5) * 0.9) * 0.75); c *= 1.0 - 0.38 * trunk;
  for (int i = 0; i < 14; i++) { float h = float(i), a = (h11(h * 3.1 + 2.0) - 0.5) * 6.28; vec2 q = vec2(az - a - 6.2832 * floor((az - a) / 6.2832 + 0.5), el - (h11(h * 7.7) * 0.8 - 0.22)); float l = length(q) / (0.025 + 0.045 * h11(h * 5.3)); c += F.sunCol.xyz * vec3(0.80, 0.86, 0.42) * (1.0 - smoothstep(0.72, 1.12, l)) * (0.65 + 0.35 * l) * 0.075 * (0.35 + h11(h * 9.1)); }
  float g = h21(floor(gl_FragCoord.xy)) - 0.5; o = vec4(tone(c * (1.0 - 0.22 * dot(vD, vD))) + g / 255.0, 1.0); }`;
export const LEAF_VS = HEAD + CLIP + `out vec2 vD; void main() { vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; float h = float(gl_InstanceID); vD = q;
  float sway = sin(F.cam.w * (0.7 + 0.2 * h) + h * 2.0) * 0.02 * (0.4 + F.wind.w) + gustAt(vec3(0.0)) * 0.05, a = 0.9 + h * 1.3 + sway * 2.0; vec3 P[4] = vec3[4](vec3(0.42, -0.56, 1.35), vec3(0.62, -0.36, 1.15), vec3(-0.62, 0.52, 1.2), vec3(-0.80, 0.34, 1.4));
  vec2 e = q * vec2(0.24, 0.085) * (0.9 + 0.2 * h11(h * 3.0)) * 1.5, w = vec2(cos(a) * e.x - sin(a) * e.y, sin(a) * e.x + cos(a) * e.y); gl_Position = clip(F.vp * vec4(P[gl_InstanceID] + F.right.xyz * (w.x + sway) + F.up.xyz * w.y, 1.0)); }`;
export const LEAF_FS = HEAD + `in vec2 vD; out vec4 o; void main() { float w = 1.0 - pow(abs(vD.x), 2.2), a = smoothstep(1.0, 0.25, length(vec2(vD.x, vD.y / max(w, 0.15)))) * 0.80; o = vec4(tone(mix(vec3(0.05, 0.09, 0.025), vec3(0.22, 0.30, 0.07), 0.5 + 0.5 * vD.y) * (F.sunCol.xyz * 0.45 + F.sky.xyz * 0.4)) * a, a); }`;
