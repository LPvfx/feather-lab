import { cross, curve, mix, norm, type V3 } from '../app/math.ts';
import { settle } from './anatomy.ts';
import { RING_AT } from './rings.ts';
/**
 * The owl's body in centimetres. Origin between the feet, y up, z forward, x to the bird's own left. Two surfaces share one layout,
 * tail base to the rim of the facial disc (u) and once round (v), so a place on one is the same place on the other:
 *  skin    `p`, `n`. Moves with the bones and keeps its volume. Used for binding only.
 *  groom   `g`, `gn`. The posed skin smoothed out. Feathers take their spacing, their direction and the way they face from this.
 *
 * The head turns on the neck. Three ways of carrying the skin between them are kept so they can be compared:
 *  linear     positions blended between the two bones: the neck pinches as the head turns
 *  dual       one blended rotation, what dual quaternion skinning gives for a shared pivot (Kavan et al. 2007)
 *  volume     linear, then every slice widened or narrowed until each stretch of the neck holds its resting volume
 */
export type Skinning = 'linear' | 'dual' | 'volume';
export const NU = 64, NV = 48;
const D = Math.PI / 180;
export const PIVOT: V3 = [0, 21.9, 2.3], HEAD: V3 = [0, 25.6, 6.0];
/** Outline of the facial disc: a heart, widest above the eyes, notched between the brows, narrowing to the chin. Angle from straight up. */
export const discR = (a: number) => { const t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / D; return DISC(t); };
const DISC = curve([[0, 4.2], [12, 4.8], [30, 5.1], [55, 4.9], [85, 4.55], [115, 4.4], [150, 4.7], [180, 5.2]]);
/** The face is laid out in its own units and drawn this much smaller: the disc is about 9 cm across and 10 cm tall, filling the front of the head. */
export const FACE = 0.94;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Share of the head bone: nothing on the chest, all of it from the back of the skull forward. */
export const headShare = (u: number) => smooth(0.40, 0.80, u);
/** Muscle over the shoulder joint fills out as the wing leaves the flank. */
const deltoid = (u: number, v: number, side: number) => Math.exp(-(((u - 0.50) / 0.085) ** 2 + ((v - (side > 0 ? 0.23 : 0.77)) / 0.075) ** 2));
export interface Pose { arms?: [number, number]; yaw: number; pitch: number; roll: number; breath: number; lean: number; skin: Skinning; sink?: number }
/** Where the thigh meets the body. The trunk leans and sinks about here while the feet stay put. */
export const HIP: V3 = [0, 7.2, -0.9];
export type M3 = [V3, V3, V3]; // columns
export const turn = (yaw: number, pitch: number, roll: number): M3 => { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const f = (v: V3): V3 => { const x = v[0] * cr - v[1] * sr, y = v[0] * sr + v[1] * cr, z = v[2], y2 = y * cp - z * sp, z2 = y * sp + z * cp; return [x * cy + z2 * sy, y2, -x * sy + z2 * cy]; }; return [f([1, 0, 0]), f([0, 1, 0]), f([0, 0, 1])]; };
export const apply = (m: M3, v: V3, o: V3): V3 => { const x = v[0] - o[0], y = v[1] - o[1], z = v[2] - o[2]; return [m[0][0] * x + m[1][0] * y + m[2][0] * z + o[0], m[0][1] * x + m[1][1] * y + m[2][1] * z + o[1], m[0][2] * x + m[1][2] * y + m[2][2] * z + o[2]]; };
/** Axis and angle of a rotation, so a share of it can be taken. */
function part(m: M3, w: number): M3 {
  const tr = m[0][0] + m[1][1] + m[2][2], a = Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))); if (a < 1e-5) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const k = norm([m[1][2] - m[2][1], m[2][0] - m[0][2], m[0][1] - m[1][0]]), qw = Math.cos(a / 2), qs = Math.sin(a / 2); // blend unit quaternions, then normalise: dual quaternion blending without a translation
  const w1 = 1 - w + w * qw, s1 = w * qs, t = 2 * Math.atan2(s1, w1), c = Math.cos(t), s = Math.sin(t), v = 1 - c, [x, y, z] = k;
  return [[c + x * x * v, y * x * v + z * s, z * x * v - y * s], [x * y * v - z * s, c + y * y * v, z * y * v + x * s], [x * z * v + y * s, y * z * v - x * s, c + z * z * v]];
}
const W = NV + 1, LO = Math.floor(0.38 * NU), HI = Math.ceil(0.82 * NU); // the stretch of rings the head can move apart
export class Body {
  bind = new Float32Array((NU + 1) * W * 3); p = new Float32Array((NU + 1) * W * 3); n = new Float32Array((NU + 1) * W * 3); g = new Float32Array((NU + 1) * W * 3); gn = new Float32Array((NU + 1) * W * 3); private tmp = new Float32Array((NU + 1) * W * 3); head: M3 = turn(0, 0, 0); perU = new Float32Array((NU + 1) * W); perV = new Float32Array((NU + 1) * W);
  rest: number[]; neck = 1; pinch = 1; private area0: number[];
  constructor() {
    for (let i = 0; i <= NU; i++) { const u = i / NU, [z, y, tilt, a, back, front] = RING_AT.map((f) => f(u)), t = tilt * D, rim = smooth(0.82, 0.94, u);
      for (let j = 0; j <= NV; j++) { const v = j / NV * 2 * Math.PI, c = Math.cos(v), s = Math.sin(v), b = mix(back, front, (1 - c) / 2), R = discR(v) * FACE, q = 1 / Math.sqrt((s / a) ** 2 + (c / b) ** 2) * (1 - rim) + (R + 0.06 + 0.60 * Math.cos(1.5708 * smooth(0.93, 1, u))) * rim, X = s * q, U = c * q; this.bind.set([X, y + U * Math.cos(t), z - U * Math.sin(t)], (i * W + j) * 3); } }
    // thighs and belly run together: move the lower trunk out onto the joined volumes, then even the mesh out
    for (let i = 2; i <= NU * 0.46; i++) for (let j = 0; j <= NV; j++) { const k = (i * W + j) * 3, q = settle([this.bind[k], this.bind[k + 1], this.bind[k + 2]]), w = 1 - smooth(0.36, 0.46, i / NU); for (let c = 0; c < 3; c++) this.bind[k + c] = mix(this.bind[k + c], q[c], w); }
    this.relax(this.bind, 5, 2, Math.floor(NU * 0.5)); this.p.set(this.bind); this.normals(); this.rest = this.slices(this.bind); this.area0 = this.areas(this.bind);
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const d = (a: number, b: number, c: number, e: number) => { const k = (a * W + b) * 3, l = (c * W + e) * 3, P = this.g; return Math.hypot(P[k] - P[l], P[k + 1] - P[l + 1], P[k + 2] - P[l + 2]); }, i0 = Math.max(0, i - 1), i1 = Math.min(NU, i + 1); this.perU[i * W + j] = d(i0, j, i1, j) / ((i1 - i0) / NU); this.perV[i * W + j] = d(i, (j + NV - 1) % NV, i, (j + 1) % NV) / (2 / NV); }
  }
  /** Volume of each slab between neighbouring rings, by the divergence theorem about the slab's own middle. */
  private slices(P: Float32Array) { const out: number[] = []; for (let i = 0; i < NU; i++) { if (this.rest && (i < LO || i > HI)) { out.push(this.rest[i]); continue; } const m = [0, 0, 0], g = (a: number, j: number): V3 => { const k = (a * W + j % NV) * 3; return [P[k] - m[0], P[k + 1] - m[1], P[k + 2] - m[2]]; }, mid = (a: number): V3 => { const c: V3 = [0, 0, 0]; for (let j = 0; j < NV; j++) { const q = g(a, j); c[0] += q[0] / NV; c[1] += q[1] / NV; c[2] += q[2] / NV; } return c; }, tet = (a: V3, b: V3, c: V3) => { const x = cross(b, c); return (a[0] * x[0] + a[1] * x[1] + a[2] * x[2]) / 6; };
    const c0 = mid(i), c1 = mid(i + 1); m[0] = c0[0]; m[1] = c0[1]; m[2] = c0[2]; const top: V3 = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]]; let v = 0; for (let j = 0; j < NV; j++) { const a = g(i, j), b = g(i, j + 1), c = g(i + 1, j), d = g(i + 1, j + 1); v += tet(a, b, d) + tet(a, d, c) + tet(top, c, d); } out.push(Math.abs(v)); } return out; }
  private areas(P: Float32Array) { return Array.from({ length: NU + 1 }, (_, i) => { let r = 0; const c = this.centre(P, i); for (let j = 0; j < NV; j++) { const k = (i * W + j) * 3; r += Math.hypot(P[k] - c[0], P[k + 1] - c[1], P[k + 2] - c[2]) / NV; } return r; }); }
  private centre(P: Float32Array, i: number): V3 { const c: V3 = [0, 0, 0]; for (let j = 0; j < NV; j++) { const k = (i * W + j) * 3; c[0] += P[k] / NV; c[1] += P[k + 1] / NV; c[2] += P[k + 2] / NV; } return c; }
  private widen(i: number, s: number) { const P = this.p, c = this.centre(P, i); for (let j = 0; j <= NV; j++) { const k = (i * W + j) * 3; for (let a = 0; a < 3; a++) P[k + a] = c[a] + (P[k + a] - c[a]) * s; } }
  /** Averages each point with its neighbours, a little at a time, leaving rows outside lo..hi alone. */
  private relax(P: Float32Array, passes: number, lo: number, hi: number) { const T = this.tmp; for (let s = 0; s < passes; s++) { T.set(P); for (let i = lo; i <= hi; i++) for (let j = 0; j <= NV; j++) { const k = (i * W + j) * 3, a = ((i + 1) * W + j) * 3, b = ((i - 1) * W + j) * 3, c = (i * W + (j + 1) % NV) * 3, d = (i * W + (j + NV - 1) % NV) * 3; for (let x = 0; x < 3; x++) P[k + x] = T[k + x] * 0.4 + (T[a + x] + T[b + x] + T[c + x] + T[d + x]) * 0.15; } } }
  private normals() { this.face(this.p, this.n); this.g.set(this.p); this.relax(this.g, 12, 2, Math.floor(NU * 0.93)); this.face(this.g, this.gn); }
  private face(P: Float32Array, N: Float32Array) { for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const a = (Math.min(NU, i + 1) * W + j) * 3, b = (Math.max(0, i - 1) * W + j) * 3, c = (i * W + (j + 1) % NV) * 3, d = (i * W + (j + NV - 1) % NV) * 3, n = norm(cross([P[d] - P[c], P[d + 1] - P[c + 1], P[d + 2] - P[c + 2]], [P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]])); N.set(n, (i * W + j) * 3); } }
  private lc = 1; private ls = 0; private sk = 0;
  /** Carries a point (or, with dir, a direction) of the resting bird along with the trunk. */
  place(v: V3, dir = false): V3 { const y = v[1] - (dir ? 0 : HIP[1]), z = v[2] - (dir ? 0 : HIP[2]), a = y * this.lc - z * this.ls, b = y * this.ls + z * this.lc; return dir ? [v[0], a, b] : [v[0], a + HIP[1] - this.sk, b + HIP[2]]; }
  /** The same for something fixed to the skull. */
  onHead(v: V3, dir = false): V3 { return this.place(apply(this.head, v, dir ? [0, 0, 0] : PIVOT), dir); }
  /** Legs hang between trunk and post: the thigh goes with the trunk, the foot stays, the rest is shared by height. */
  carry(v: V3): V3 { const w = smooth(0.8, 7.0, v[1]), q = this.place(v); return [v[0], mix(v[1], q[1], w), mix(v[2], q[2], w)]; }
  pose(o: Pose) {
    this.lc = Math.cos(o.lean); this.ls = Math.sin(o.lean); this.sk = o.sink ?? 0;
    const M = this.head = turn(o.yaw, o.pitch, o.roll), B = this.bind, P = this.p;
    for (let i = 0; i <= NU; i++) { const u = i / NU, w = headShare(u), R = o.skin === 'dual' ? part(M, w) : M, air = 1 + 0.022 * o.breath * smooth(0.12, 0.32, u) * (1 - smooth(0.50, 0.64, u));
      for (let j = 0; j <= NV; j++) { const k = (i * W + j) * 3, b: V3 = [B[k] * air, B[k + 1], B[k + 2]]; const al = o.arms?.[0] ?? 0, ar = o.arms?.[1] ?? 0; if (al + ar > 0.01 && u > 0.25 && u < 0.75) { const v = j / NV, m = 1.5 * (al * deltoid(u, v, 1) + ar * deltoid(u, v, -1)); b[0] += Math.sign(b[0]) * m; b[1] += 0.35 * m; } let q = b; if (w > 0) { const r = apply(R, b, PIVOT); q = o.skin === 'dual' ? r : [mix(b[0], r[0], w), mix(b[1], r[1], w), mix(b[2], r[2], w)]; } P[k] = q[0]; P[k + 1] = q[1]; P[k + 2] = q[2]; } }
    if (o.skin === 'volume') for (let p = 0; p < 8; p++) { const v = this.slices(P), s = v.map((x, i) => Math.sqrt(this.rest[i] / Math.max(x, 0.05 * this.rest[i]))); for (let i = 1; i < NU; i++) { const w = headShare(i / NU); if (w > 0.001 && w < 0.999) this.widen(i, Math.min(1.5, Math.max(0.7, Math.pow((s[i - 1] + s[i]) / 2, 0.7)))); } }
    const v = this.slices(P); let a = 0, b = 0; const r = this.areas(P); this.pinch = 1; for (let i = 0; i < NU; i++) { const w = headShare((i + 0.5) / NU); if (w > 0.001 && w < 0.999) { a += v[i]; b += this.rest[i]; } this.pinch = Math.min(this.pinch, r[i] / this.area0[i]); } this.neck = a / b;
    if (o.lean || o.sink) for (let k = 0; k < P.length; k += 3) { const q = this.place([P[k], P[k + 1], P[k + 2]]); P[k + 1] = q[1]; P[k + 2] = q[2]; } this.normals();
  }
  /** Position, normal at (u, v), lifted h off the skin. Before the tail base the surface carries straight on. */
  sample(u: number, v: number, h: number, out: Float32Array, o: number, groom = 0) {
    const x = Math.min(NU - 1e-4, Math.max(0, u * NU)), y = (v - Math.floor(v)) * NV, i = Math.floor(x), j = Math.min(NV - 1, Math.floor(y)), a = x - i, b = y - j, k0 = (i * W + j) * 3, k1 = k0 + W * 3, w0 = (1 - a) * (1 - b), w1 = (1 - a) * b, w2 = a * (1 - b), w3 = a * b, n = this.gn, p0 = this.p, p1 = this.g, m = 1 - groom, P = (k: number) => p0[k] * m + p1[k] * groom;
    let nx = n[k0] * w0 + n[k0 + 3] * w1 + n[k1] * w2 + n[k1 + 3] * w3, ny = n[k0 + 1] * w0 + n[k0 + 4] * w1 + n[k1 + 1] * w2 + n[k1 + 4] * w3, nz = n[k0 + 2] * w0 + n[k0 + 5] * w1 + n[k1 + 2] * w2 + n[k1 + 5] * w3; const l = 1 / Math.hypot(nx, ny, nz); nx *= l; ny *= l; nz *= l;
    let px = P(k0) * w0 + P(k0 + 3) * w1 + P(k1) * w2 + P(k1 + 3) * w3, py = P(k0 + 1) * w0 + P(k0 + 4) * w1 + P(k1 + 1) * w2 + P(k1 + 4) * w3, pz = P(k0 + 2) * w0 + P(k0 + 5) * w1 + P(k1 + 2) * w2 + P(k1 + 5) * w3;
    if (u < 0) { const e = u * NU; px += (P(W * 3 + j * 3) - P(j * 3)) * e; py += (P(W * 3 + j * 3 + 1) - P(j * 3 + 1)) * e; pz += (P(W * 3 + j * 3 + 2) - P(j * 3 + 2)) * e; }
    out[o] = px + nx * h; out[o + 1] = py + ny * h; out[o + 2] = pz + nz * h; out[o + 3] = nx; out[o + 4] = ny; out[o + 5] = nz;
  }
  scale(u: number, v: number, which: 'perU' | 'perV') { const i = Math.round(Math.min(1, Math.max(0, u)) * NU), j = Math.round((v - Math.floor(v)) * NV); return this[which][i * W + j]; }
}
