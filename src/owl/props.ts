import { add, cross, mix, mul, norm, sub, type V3 } from '../app/math.ts';
import { CM } from './catalogue.ts';
import { FACE, HEAD, NU, NV, discR, type Body } from './body.ts';
import { EYE, LEGS, bend, dish, wingBend, type Rig } from './coat.ts';
import { LEG_R, legAt, settle } from './anatomy.ts';
import { skeleton } from './wing.ts';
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
  for (const s of [1, -1]) { const A = LEGS.ankle, foot: V3 = [s * A[0], 0.62, A[2]];
    for (const [ang, L] of [[-12, 3.5], [22, 3.7], [118, 2.6], [186, 2.2]] as const) { const a = (ang * s) * Math.PI / 180, d: V3 = [Math.sin(a), 0, Math.cos(a)], tip = add(foot, add(mul(d, L), [0, -0.30, 0])), knee = add(foot, add(mul(d, L * 0.5), [0, 0.50, 0])); // toes with knuckles, then a claw
      M.tube(curveTo(foot, knee, tip), (t) => 0.42 * (1 - 0.30 * t) * (1 + 0.09 * Math.cos(t * 21)), (t) => skin.map((x) => x * (0.82 + 0.28 * Math.cos(t * 42) ** 2)), 0, 22, 9); const c1 = add(tip, add(mul(d, 0.95), [0, 0.22, 0])), c2 = add(tip, add(mul(d, 1.45), [0, -0.42, 0])); M.tube(curveTo(add(tip, mul(d, -0.12)), c1, c2), (t) => 0.23 * (1 - t) + 0.015, () => horn, 1, 8, 8); } }
  // a weathered post
  const R = (b: number, y: number) => 6.6 * (1 + 0.035 * Math.sin(b * TAU * 3 + 1) + 0.02 * Math.sin(b * TAU * 7 + y * 0.3) + 0.012 * Math.sin(b * TAU * 17)); M.sheet(26, 72, (a, b) => { const y = -a * 46, e = Math.exp(y * 2.2); return [Math.cos(b * TAU) * (R(b, y) - 0.5 * e), y - 0.02, Math.sin(b * TAU) * (R(b, y) - 0.5 * e) + 0.6]; }, () => [0.27, 0.25, 0.215], 3, -1);
  M.sheet(10, 72, (a, b) => { const r = Math.max(a, 1e-3) * (R(b, 0) - 0.5); return [Math.cos(b * TAU) * r, 0.10 * (1 - a * a) + 0.05 * Math.sin(b * TAU * 2 + a * 9) * a, Math.sin(b * TAU) * r + 0.6]; }, () => [0.27, 0.235, 0.19], 3, -1); return new Float32Array(M.a);
}
/** Parts carried by the head. `lid` closes the eyes from above, 0 open to 1 shut. Built shut with `lidMat` 8, the shader draws as much of the lid as the frame asks for. */
export function face(body: Body, lid: number, lidMat = 0): Float32Array {
  const M = new Mesh(), to = (p: V3): V3 => body.onHead([HEAD[0] + p[0] * FACE, HEAD[1] + p[1] * FACE, HEAD[2] + p[2] * FACE]), white = [0.86, 0.83, 0.77];
  const DN = 20, DM = 60, dp = (i: number, j: number): [number, number] => { const t = j / DM * TAU, r = Math.max(i / DN, 1e-3) * discR(t) * 0.975; return [Math.sin(t) * r, Math.cos(t) * r]; };
  for (let i = 0; i < DN; i++) for (let j = 0; j < DM; j++) for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const [x, y] = dp(i + p, j + q), e = 0.12, n = norm([-(dish(x + e, y) - dish(x - e, y)) / (2 * e), -(dish(x, y + e) - dish(x, y - e)) / (2 * e), 1]); M.vert(to([x, y, dish(x, y) - 0.02]), body.onHead(n, true), [1, 1, 1], 6, x, y); }
  // a collar behind the rim, so no gap shows between face and head
  M.sheet(3, DM, (u, v) => { const t = v * TAU, R = discR(t) * mix(0.96, 1.10, u); return to([Math.sin(t) * R, Math.cos(t) * R, mix(0.05, -1.5, u)]); }, () => [0.66, 0.52, 0.32], 7, -1);
  for (const s of [1, -1]) { const n = norm([s * 0.30, 0.02, 1] as V3), z = dish(EYE.x * s, EYE.y), c: V3 = [EYE.x * s, EYE.y, z - 1.30], a = norm(cross([0, 1, 0], n)), b = cross(n, a), fw = body.onHead(n, true);
    M.sheet(12, 24, (u, v) => { const t = u * Math.PI * 0.56, k = v * TAU, q = Math.sin(t) * EYE.r; return to(add(c, add(mul(n, Math.cos(t) * EYE.r), add(mul(a, q * Math.cos(k)), mul(b, q * Math.sin(k)))))); }, () => [0.012, 0.007, 0.005], 2, 1, (m) => m[0] * fw[0] + m[1] * fw[1] + m[2] * fw[2]);
    // lids: a rim round the eye, and a pale skin that slides down over it
    const rim = (v: number) => add(c, add(mul(n, EYE.r * 0.868), add(mul(a, Math.cos(v * TAU) * EYE.r * 0.52), mul(b, Math.sin(v * TAU) * EYE.r * 0.49)))); M.sheet(28, 8, (u, v) => { const o = norm(sub(rim(u), add(c, mul(n, EYE.r * 0.868)))), t = v * TAU; return to(add(rim(u), mul(add(mul(o, Math.cos(t)), mul(n, Math.sin(t))), 0.11))); }, () => [0.045, 0.028, 0.022], 0, -1);
    if (lid > 0.01) M.sheet(10, 20, (u, v) => { const el = mix(0.62, mix(0.6, -0.62, lid), u), az = (v - 0.5) * 1.5, r = EYE.r * 1.02, q = Math.cos(el); return to(add(c, add(mul(n, q * Math.cos(az) * r), add(mul(a, q * Math.sin(az) * r), mul(b, Math.sin(el) * r))))); }, () => [0.52, 0.42, 0.36], lidMat, -1); }
  // bill: mostly buried in feathers, only the hook shows
  const z = dish(0, -2.1), top: V3 = [0, -1.75, dish(0, -1.75) - 0.35]; M.tube((t) => to(curveTo(top, [0, -2.45, z + 0.34], [0, -3.3, z - 0.2])(t)), (t) => 0.33 * Math.pow(1 - t, 0.62) + 0.02, (t) => [mix(0.62, 0.50, t), mix(0.46, 0.36, t), mix(0.38, 0.27, t)], 1, 16, 14, 1.15);
  M.tube((t) => to(curveTo([0, -2.0, z - 0.25], [0, -2.7, z - 0.05], [0, -3.0, z - 0.32])(t)), (t) => 0.22 * Math.pow(1 - t, 0.6) + 0.02, () => [0.46, 0.33, 0.27], 1, 8, 10); return new Float32Array(M.a);
}
/** Leg and arm skins as clean grids. Legs are laid on the joined volumes once; arms are laid out flat and go through the wing's own bend. */
const LT = 18, LA = 16, AT = 20, AA = 10, legSkin: V3[][][] = [1, -1].map((side) => Array.from({ length: LT + 1 }, (_, i) => Array.from({ length: LA + 1 }, (_, j) => { const t = mix(0.05, 1, i / LT), c = legAt(t, side), a = j / LA * TAU, r = LEG_R(t), q: V3 = [c[0] + Math.sin(a) * r, c[1], c[2] + Math.cos(a) * r]; return t < 0.92 ? settle(q, 4) : q; })));
export type View = 'feathers' | 'skin' | 'groom' | 'volumes';
const down = [0.84, 0.80, 0.73];
/** Skins of trunk, legs and arms. Under the feathers they are coloured like down, so a parted coat shows no hole. In the other views they are clay with their mesh drawn on. */
export function under(body: Body, rig: Rig, view: View = 'feathers'): Float32Array {
  const M = new Mesh(), clay = view !== 'feathers', P = view === 'groom' ? body.g : body.p, N = body.gn, G = NV + 1, o = new Float32Array(NU * NV * 6 * W); let k = 0; const tone = view === 'groom' ? [0.30, 0.42, 0.40] : [0.46, 0.36, 0.32];
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const q = ((i + a) * G + j + b) * 3, f = 0.5 - 0.5 * Math.cos((j + b) / NV * TAU), w = clay ? 0 : Math.min(1, Math.max(0, (f - 0.35) / 0.3)); for (let c = 0; c < 3; c++) { o[k + c] = (P[q + c] - N[q + c] * (clay ? 0 : 0.30)) * CM; o[k + 3 + c] = N[q + c]; } const hd = Math.min(1, Math.max(0, ((i + a) / NU - 0.50) / 0.08)), ww = w * (1 - hd); o[k + 6] = clay ? tone[0] : mix(mix(0.62, 0.70, hd), down[0], ww); o[k + 7] = clay ? tone[1] : mix(mix(0.47, 0.55, hd), down[1], ww); o[k + 8] = clay ? tone[2] : mix(mix(0.27, 0.36, hd), down[2], ww); o[k + 9] = clay ? 4 : 7; o[k + 10] = clay ? i + a : (i + a) / NU; o[k + 11] = clay ? j + b : (j + b) / NV; k += W; }
  const grid = (na: number, nb: number, f: (i: number, j: number) => V3, col: number[], flip: number) => { const at: V3[] = []; for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) at.push(f(i, j)); const p = (i: number, j: number) => at[Math.min(na, Math.max(0, i)) * (nb + 1) + (j + nb) % nb], nn = at.map((_, x) => { const i = Math.floor(x / (nb + 1)), j = x % (nb + 1); return mul(norm(cross(sub(p(i + 1, j), p(i - 1, j)), sub(p(i, j + 1), p(i, j - 1)))), flip); });
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const h = (i + x) * (nb + 1) + (j + y); M.vert(at[h], nn[h], col, clay ? 4 : 7, i + x, j + y); } };
  legSkin.forEach((L, w) => grid(LT - (clay ? 5 : 8), LA, (i0, j) => { const i = i0 + (clay ? 5 : 8), c = legAt(mix(0.05, 1, i / LT), w ? -1 : 1), q = L[i][j], k = clay ? 1 : 0.80; return body.carry([mix(c[0], q[0], k), q[1], mix(c[2], q[2], k)]); }, clay ? tone : down, 1));
  rig.wing.forEach((wr, w) => { const side = w ? -1 : 1, B = wingBend(wr, (v, d) => body.place(v, d)), s = skeleton(wr.fold), path = [[1.2, -0.4], s.shoulder, s.elbow, s.wrist, s.tip];
    const line = (t: number) => { const g = t * 4, i = Math.min(3, Math.floor(g)), u = g - i; return [mix(path[i][0], path[i + 1][0], u), mix(path[i][1], path[i + 1][1], u)]; }, soft = (t: number) => { let x = 0, y = 0, n = 0; for (let k = -4; k <= 4; k++) { const q = line(Math.min(1, Math.max(0, t + k * 0.025))); x += q[0]; y += q[1]; n++; } return [x / n, y / n]; };
    grid(AT, AA, (i, j) => { const t = i / AT, c = soft(t), c2 = soft(Math.min(1, t + 0.03)), c0 = soft(Math.max(0, t - 0.03)), l = Math.hypot(c2[0] - c0[0], c2[1] - c0[1]) || 1, nx = -(c2[1] - c0[1]) / l, ny = (c2[0] - c0[0]) / l, a = j / AA * TAU, r = mix(1.05, 0.36, Math.pow(t, 0.8)) * (t > 0.97 ? 0.4 : 1), q = bend(B, c[0] + nx * Math.cos(a) * r, c[1] + ny * Math.cos(a) * r, Math.sin(a) * r * 0.26 + 0.10); return [q[0] * side, q[1], q[2]]; }, clay ? tone : down, side); });
  const out = new Float32Array(o.length + M.a.length); out.set(o); out.set(M.a, o.length); return out;
}
/** The volumes themselves, for looking at. */
export function volumes(body: Body, rig: Rig): Float32Array {
  const M = new Mesh(), ball = (c: V3, r: V3, col: number[], place: (v: V3) => V3) => M.sheet(12, 20, (a, b) => { const t = a * Math.PI, k = b * TAU; return place([c[0] + Math.sin(t) * Math.cos(k) * r[0], c[1] + Math.cos(t) * r[1], c[2] + Math.sin(t) * Math.sin(k) * r[2]]); }, () => col, 5, 1), pl = (v: V3) => body.place(v), hd = (v: V3) => body.onHead(v);
  ball([0, 13.2, -0.2], [4.7, 6.6, 4.4], [0.42, 0.30, 0.26], pl); ball([0, 14.6, 2.6], [3.8, 5.0, 3.0], [0.55, 0.22, 0.18], pl); ball([0, 8.6, -5.2], [3.0, 2.4, 3.4], [0.42, 0.30, 0.26], pl); ball([0, 25.2, 3.0], [4.0, 4.1, 3.4], [0.52, 0.50, 0.42], hd); ball([0, 20.8, 2.4], [3.2, 3.2, 3.0], [0.36, 0.38, 0.46], pl);
  for (const s of [1, -1]) { ball([s * 4.1, 18.4, 1.0], [1.9, 2.1, 1.9], [0.55, 0.22, 0.18], pl); M.tube((t) => body.carry(legAt(t, s)), (t) => LEG_R(t) * 0.82, () => [0.55, 0.22, 0.18], 5, 16, 14); const wr = rig.wing[s > 0 ? 0 : 1], B = wingBend(wr, (v, d) => body.place(v, d)), k = skeleton(wr.fold), J = [k.shoulder, k.elbow, k.wrist, k.tip]; for (let i = 0; i < 3; i++) M.tube((t) => { const q = bend(B, mix(J[i][0], J[i + 1][0], t), mix(J[i][1], J[i + 1][1], t), 0); return [q[0] * s, q[1], q[2]]; }, (t) => (0.35 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (i < 2 ? 1 : 0.3)), () => i < 2 ? [0.55, 0.22, 0.18] : [0.60, 0.57, 0.48], 5, 10, 10); }
  return new Float32Array(M.a);
}

/** The arm inside one wing, as the shader's wingSolid reads it: each corner is (place along the bones 0 to 3, angle round, radius). Ochre above, white below. */
export function arm(): Float32Array {
  const M = new Mesh(), NT = 36, NA = 10, R = (t: number) => { const k = [[0, 1.45], [1, 1.1], [2, 0.85], [2.7, 0.5], [3, 0.12]]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return mix(k[i - 1][1], k[i][1], (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return 0.12; };
  for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const t = Math.min(2.9999, (i + x) / NT * 3), a = (j + y) / NA * TAU, up = Math.min(1, Math.max(0, 0.5 + Math.sin(a) * 1.5)); M.a.push(t * CM, a * CM, R(t) * CM, 0, 0, 1, mix(0.60, 0.50, up), mix(0.58, 0.36, up), mix(0.54, 0.17, up), 7, t, a); }
  return new Float32Array(M.a);
}
