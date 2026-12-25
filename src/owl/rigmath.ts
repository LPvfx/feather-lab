import type { V3 } from '../app/math.ts';
import { HIP, PIVOT, turn } from './body.ts';
import { skeleton } from './wing.ts';
/**
 * The rig: a few joint values in, the numbers the vertex shader poses the whole bird from out (see docs/design.md).
 * A wing has `fold` (elbow and wrist together, as a bird's are linked), then a shoulder: `roll` about the body's long axis (up is
 * positive, about -82 degrees lays it on the flank), `sweep` forward, `twist` leading edge up. `wrap` lets it take the body's shape.
 */
export interface WingJ { fold: number; roll: number; sweep: number; twist: number; wrap: number; flex: number }
export interface Joints { L: WingJ; R: WingJ; lean: number; sink: number; air: number; swing: number; yaw: number; pitch: number; roll: number; tail: number; tailLift: number; ruffle: number; lid: number; travel: number }
export const SHOULDER: V3 = [3.4, 18.6, 0.9], AXIS: V3 = [0, 0.809, 0.588], DORSAL: V3 = [0, 0.588, -0.809], TAIL_BASE: V3 = [0, 6.6, -7.4], TAIL_AXIS: V3 = [0, 0.7547, -0.6561], D = Math.PI / 180;
const W0: WingJ = { fold: 0.06, roll: 0.07, sweep: 0.03, twist: 0, wrap: 0, flex: 0 };
/** The bind pose: a glide. Body near level, head level, wings open flat along the body, tail half fanned, legs trailing. It is 1.3 m short of the post and below it, because a bird of this size swoops up to a perch. `sink` is centimetres below standing height, `travel` centimetres along the flight line. */
export const GLIDE: Joints = { L: { ...W0 }, R: { ...W0 }, lean: 0.80, sink: 14, air: 1, swing: 1.15, yaw: 0, pitch: 0, roll: 0, tail: 0.5, tailLift: 0, ruffle: 0, lid: 0, travel: -130 };
/** The head stays level while the trunk tips under it: its pitch in trunk space for a given lean. */
export const level = (lean: number) => -0.92 * lean, HEAD_BIND = level(GLIDE.lean);
const rotAx = (v: V3, k: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c); return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d]; };
/** Head turn relative to the bind pose, as an axis and an angle. */
export function headTurn(yaw: number, pitch: number, roll: number, lean: number): [number, number, number, number] {
  const R = turn(yaw, level(lean) + pitch, roll), G = turn(0, HEAD_BIND, 0), m = [0, 1, 2].map((c) => [0, 1, 2].map((r) => R[0][r] * G[0][c] + R[1][r] * G[1][c] + R[2][r] * G[2][c])), tr = m[0][0] + m[1][1] + m[2][2], a = Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2)));
  if (a < 1e-5) return [0, 1, 0, 0]; const x = m[1][2] - m[2][1], y = m[2][0] - m[0][2], z = m[0][1] - m[1][0], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l, a];
}
/** Columns of the shoulder matrix: where flat x, y and z point in trunk space, for the left wing. */
export function shoulder(w: WingJ): [V3, V3, V3] { return ([[-1, 0, 0], AXIS, DORSAL] as V3[]).map((v) => rotAx(rotAx(rotAx(v, [1, 0, 0], -w.twist), DORSAL, -w.sweep), AXIS, w.roll)) as [V3, V3, V3]; }
export function rigOf(j: Joints, breath = 0, method = 0, out = new Float32Array(96)): Float32Array {
  out.set([...headTurn(j.yaw, j.pitch, j.roll, j.lean), ...PIVOT, j.ruffle, Math.cos(j.lean), Math.sin(j.lean), j.sink, breath, ...HIP, (5 + 43 * j.tail - 5) * D, j.tailLift, j.swing, j.air, method, ...TAIL_BASE, j.travel, ...TAIL_AXIS, 0]);
  [j.L, j.R].forEach((w, i) => { const s = skeleton(Math.min(1, Math.max(0, w.fold))), c = shoulder(w), o = 28 + i * 24; out.set([...s.elbow, ...s.wrist, ...s.tip, w.fold, w.flex], o); for (let r = 0; r < 3; r++) out.set([c[0][r], c[1][r], c[2][r], SHOULDER[r]], o + 8 + r * 4); out.set([w.wrap, 0, 0, 0], o + 20); });
  return out;
}

/** The neck as the vertex shader poses it (neckP in rig.wgsl), written again here so tests can measure it. Method 0 turns each point part of the way, 1 blends straight lines, 2 blends and then restores the distance from the axis. */
export function neckP(p: V3, w: number, h: readonly number[], method: number, pivot: V3 = PIVOT): V3 {
  const k: V3 = [h[0], h[1], h[2]], r: V3 = [p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], rot = (v: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c), x: V3 = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]]; return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
  if (method < 0.5) { const q = rot(r, h[3] * w); return [pivot[0] + q[0], pivot[1] + q[1], pivot[2] + q[2]]; }
  const t = rot(r, h[3]), lin: V3 = [r[0] + (t[0] - r[0]) * w, r[1] + (t[1] - r[1]) * w, r[2] + (t[2] - r[2]) * w]; if (method < 1.5) return [pivot[0] + lin[0], pivot[1] + lin[1], pivot[2] + lin[2]];
  const a = dot(k, lin), pe: V3 = [lin[0] - k[0] * a, lin[1] - k[1] * a, lin[2] - k[2] * a], a0 = dot(k, r), want = Math.hypot(r[0] - k[0] * a0, r[1] - k[1] * a0, r[2] - k[2] * a0), g = want / Math.max(Math.hypot(...pe), 1e-5);
  return [pivot[0] + k[0] * a + pe[0] * g, pivot[1] + k[1] * a + pe[1] * g, pivot[2] + k[2] * a + pe[2] * g];
}
