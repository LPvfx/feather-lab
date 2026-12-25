import { add, cross, mix, mul, norm, sub, type V3 } from '../app/math.ts';
import { CM } from './catalogue.ts';
import { HEAD, NU, NV, PIVOT, apply, discR, type Body, type M3 } from './body.ts';
import { EYE, LEGS, dish } from './coat.ts';
/** Everything that is not a feather: eyes, lids, bill, feet, the skin under the coat, and the post it stands on. Triangles, in world units. */
const TAU = Math.PI * 2, W = 12;
class Mesh {
  a: number[] = [];
  vert(p: V3, n: V3, c: number[], m: number, u: number, v: number) { this.a.push(p[0] * CM, p[1] * CM, p[2] * CM, n[0], n[1], n[2], c[0], c[1], c[2], m, u, v); }
  sheet(na: number, nb: number, f: (a: number, b: number) => V3, c: (a: number, b: number) => number[], m: number, flip = 1, uv?: (n: V3) => number) {
    const P: V3[] = [], N: V3[] = [], at = (i: number, j: number) => i * (nb + 1) + j, e = 1e-3; for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) { const a = i / na, b = j / nb; P.push(f(a, b)); N.push(mul(norm(cross(sub(f(Math.min(1, a + e), b), f(Math.max(0, a - e), b)), sub(f(a, b + e), f(a, b - e)))), flip)); }
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const k = at(i + x, j + y); this.vert(P[k], N[k], c((i + x) / na, (j + y) / nb), m, uv ? uv(N[k]) : (i + x) / na, (j + y) / nb); }
  }
  /** A tapering tube along a curve. */
  tube(path: (t: number) => V3, r: (t: number) => number, c: (t: number) => number[], m: number, na = 10, nb = 10, squash = 1) { const side = (t: number): [V3, V3] => { const d = norm(sub(path(Math.min(1, t + 0.02)), path(Math.max(0, t - 0.02)))), a = norm(cross(d, Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])); return [a, cross(a, d)]; };
    this.sheet(na, nb, (t, b) => { const [x, y] = side(t), k = r(t); return add(path(t), add(mul(x, Math.cos(b * TAU) * k), mul(y, Math.sin(b * TAU) * k * squash))); }, c, m); }
}
const curveTo = (a: V3, b: V3, c: V3) => (t: number): V3 => { const s = 1 - t; return [0, 1, 2].map((i) => a[i] * s * s + 2 * b[i] * s * t + c[i] * t * t) as V3; };
/** Parts that never move. */
export function still(): Float32Array {
  const M = new Mesh(), skin = [0.30, 0.20, 0.155], horn = [0.035, 0.028, 0.026];
  for (const s of [1, -1]) { const A = LEGS.ankle, foot: V3 = [s * A[0], 0.62, A[2]]; M.tube((t) => [s * mix(LEGS.hip[0], A[0], t), mix(LEGS.hip[1], 0.7, t), mix(LEGS.hip[2], A[2], t)], (t) => mix(1.7, 0.55, Math.min(1, t * 1.35)), () => [0.62, 0.58, 0.52], 0, 8, 12);
    for (const [ang, L] of [[-12, 3.5], [22, 3.7], [118, 2.6], [186, 2.2]] as const) { const a = (ang * s) * Math.PI / 180, d: V3 = [Math.sin(a), 0, Math.cos(a)], tip = add(foot, add(mul(d, L), [0, -0.30, 0])), knee = add(foot, add(mul(d, L * 0.5), [0, 0.50, 0])); // toes with knuckles, then a claw
      M.tube(curveTo(foot, knee, tip), (t) => 0.42 * (1 - 0.30 * t) * (1 + 0.09 * Math.cos(t * 21)), (t) => skin.map((x) => x * (0.82 + 0.28 * Math.cos(t * 42) ** 2)), 0, 22, 9); const c1 = add(tip, add(mul(d, 0.95), [0, 0.22, 0])), c2 = add(tip, add(mul(d, 1.45), [0, -0.42, 0])); M.tube(curveTo(add(tip, mul(d, -0.12)), c1, c2), (t) => 0.23 * (1 - t) + 0.015, () => horn, 1, 8, 8); } }
  // a weathered post
  const R = (b: number, y: number) => 6.6 * (1 + 0.035 * Math.sin(b * TAU * 3 + 1) + 0.02 * Math.sin(b * TAU * 7 + y * 0.3) + 0.012 * Math.sin(b * TAU * 17)); M.sheet(26, 72, (a, b) => { const y = -a * 46, e = Math.exp(y * 2.2); return [Math.cos(b * TAU) * (R(b, y) - 0.5 * e), y - 0.02, Math.sin(b * TAU) * (R(b, y) - 0.5 * e) + 0.6]; }, () => [0.25, 0.215, 0.175], 3, 1);
  M.sheet(10, 72, (a, b) => { const r = Math.max(a, 1e-3) * (R(b, 0) - 0.5); return [Math.cos(b * TAU) * r, 0.10 * (1 - a * a) + 0.05 * Math.sin(b * TAU * 2 + a * 9) * a, Math.sin(b * TAU) * r + 0.6]; }, () => [0.27, 0.235, 0.19], 3, -1); return new Float32Array(M.a);
}
/** Parts carried by the head. `lid` closes the eyes from above, 0 open to 1 shut. */
export function face(head: M3, lid: number): Float32Array {
  const M = new Mesh(), to = (p: V3): V3 => apply(head, [HEAD[0] + p[0], HEAD[1] + p[1], HEAD[2] + p[2]], PIVOT), white = [0.70, 0.67, 0.62];
  M.sheet(16, 44, (a, b) => { const t = b * TAU, r = Math.max(a, 1e-3) * discR(t) * 0.97, x = Math.sin(t) * r, y = Math.cos(t) * r; return to([x, y, dish(x, y) - 0.10]); }, (a, b) => { const t = b * TAU, r = a * discR(t), x = Math.abs(Math.sin(t) * r), y = Math.cos(t) * r, k = Math.exp(-(((x - 1.4) / 0.4) ** 2 + ((y + 0.1) / 0.9) ** 2)); return [mix(white[0], 0.36, k), mix(white[1], 0.20, k), mix(white[2], 0.10, k)]; }, 0, 1);
  for (const s of [1, -1]) { const n = norm([s * 0.30, 0.02, 1] as V3), z = dish(EYE.x * s, EYE.y), c: V3 = [EYE.x * s, EYE.y, z - 0.42], a = norm(cross([0, 1, 0], n)), b = cross(n, a), fw = apply(head, n, [0, 0, 0]);
    M.sheet(12, 24, (u, v) => { const t = u * Math.PI * 0.56, k = v * TAU, q = Math.sin(t) * EYE.r; return to(add(c, add(mul(n, Math.cos(t) * EYE.r), add(mul(a, q * Math.cos(k)), mul(b, q * Math.sin(k)))))); }, () => [0.012, 0.007, 0.005], 2, 1, (m) => m[0] * fw[0] + m[1] * fw[1] + m[2] * fw[2]);
    // lids: a rim round the eye, and a pale skin that slides down over it
    const rim = (v: number) => add(c, add(mul(n, EYE.r * 0.52), add(mul(a, Math.cos(v * TAU) * EYE.r * 0.90), mul(b, Math.sin(v * TAU) * EYE.r * 0.86)))); M.sheet(28, 8, (u, v) => { const o = norm(sub(rim(u), add(c, mul(n, EYE.r * 0.52)))), t = v * TAU; return to(add(rim(u), mul(add(mul(o, Math.cos(t)), mul(n, Math.sin(t))), 0.09))); }, () => [0.075, 0.045, 0.034], 0, -1);
    if (lid > 0.01) M.sheet(10, 20, (u, v) => { const el = mix(1.35, mix(1.2, -1.15, lid), u), az = (v - 0.5) * 2.7, r = EYE.r * 1.05, q = Math.cos(el); return to(add(c, add(mul(n, q * Math.cos(az) * r), add(mul(a, q * Math.sin(az) * r), mul(b, Math.sin(el) * r))))); }, () => [0.52, 0.42, 0.36], 0, -1); }
  // bill: mostly buried in feathers, only the hook shows
  const z = dish(0, -2.1), top: V3 = [0, -1.75, dish(0, -1.75) - 0.35]; M.tube((t) => to(curveTo(top, [0, -2.35, z + 0.50], [0, -3.25, z - 0.15])(t)), (t) => 0.46 * Math.pow(1 - t, 0.62) + 0.02, (t) => [mix(0.62, 0.50, t), mix(0.46, 0.36, t), mix(0.38, 0.27, t)], 1, 16, 14, 1.15);
  M.tube((t) => to(curveTo([0, -2.0, z - 0.25], [0, -2.7, z - 0.05], [0, -3.0, z - 0.32])(t)), (t) => 0.32 * Math.pow(1 - t, 0.6) + 0.02, () => [0.46, 0.33, 0.27], 1, 8, 10); return new Float32Array(M.a);
}
/** The skin under the feathers, coloured like down so a parted coat shows no hole. */
export function under(body: Body): Float32Array {
  const o = new Float32Array(NU * NV * 6 * W), { p, n } = body, G = NV + 1; let k = 0; for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const q = ((i + a) * G + j + b) * 3, f = 0.5 - 0.5 * Math.cos((j + b) / NV * TAU), w = Math.min(1, Math.max(0, (f - 0.35) / 0.3)); for (let c = 0; c < 3; c++) { o[k + c] = (p[q + c] - n[q + c] * 0.1) * CM; o[k + 3 + c] = n[q + c]; } o[k + 6] = mix(0.34, 0.62, w); o[k + 7] = mix(0.21, 0.58, w); o[k + 8] = mix(0.105, 0.51, w); o[k + 9] = 0; o[k + 10] = (i + a) / NU; o[k + 11] = (j + b) / NV; k += W; } return o;
}
