import { CM, kind } from './catalogue.ts';
/**
 * A barn owl's left wing seen from above, in centimetres. Shoulder at the origin, wing tip towards -x, tail towards -y.
 * Three bones fold together. Every flight feather's angle is a straight-line function of the fold, after Matloff et al. 2020,
 * who found feather angles change linearly with wrist angle. Bone lengths and end angles here are estimates.
 */
export interface Quill { id: string; kind: number; x: number; y: number; angle: number; len: number; row: number; i: number; z: number }
const D = Math.PI / 180, mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const BONES = { humerus: 8.4, ulna: 9.2, hand: 7.6 };
const PRIMARY = [16.6, 17.4, 18.7, 20.1, 21.5, 22.8, 23.9, 24.6, 25, 24.5];
/** Bone directions in degrees above -x: spread, then folded. */
const POSE = { humerus: [-24, -126], ulna: [20, 61], hand: [-3, -84] };
export function skeleton(fold: number) {
  const step = (p: number[], a: number, l: number) => [p[0] - Math.cos(a * D) * l, p[1] + Math.sin(a * D) * l], g = (k: keyof typeof POSE) => mix(POSE[k][0], POSE[k][1], fold);
  const shoulder = [0, 0], elbow = step(shoulder, g('humerus'), BONES.humerus), wrist = step(elbow, g('ulna'), BONES.ulna), tip = step(wrist, g('hand'), BONES.hand);
  return { shoulder, elbow, wrist, tip, wristAngle: 180 - Math.abs(g('ulna') - g('hand')) };
}
/** Feather directions are degrees from straight back, positive towards the wing tip. */
export function wing(fold: number): Quill[] {
  const s = skeleton(fold), out: Quill[] = [], on = (a: number[], b: number[], t: number) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
  const put = (id: string, k: string, p: number[], spread: number, shut: number, len: number, row: number, i: number) => out.push({ id, kind: kind(k), x: p[0], y: p[1], angle: mix(spread, shut, fold), len, row, i, z: 0 });
  const P = (i: number) => mix(20, 76, Math.pow(i / 9, 1.08)), S = (i: number) => mix(20, -14, i / 13), Ps = (i: number) => mix(1, 6, i / 9), Ss = (i: number) => mix(-1, -13, Math.pow(i / 13, 1.1));
  for (let i = 9; i >= 0; i--) put('p' + (i + 1), i > 7 ? 'p10' : i > 2 ? 'p5' : 'p1', on(s.wrist, s.tip, 0.04 + 0.96 * i / 9), P(i), Ps(i), PRIMARY[i], 0, 9 - i);
  for (let i = 0; i < 14; i++) put('s' + (i + 1), i < 6 ? 's4' : 's8', on(s.wrist, s.elbow, 0.03 + 0.95 * i / 13), S(i), Ss(i), i < 10 ? mix(16.4, 15.4, i / 9) : mix(14.6, 11.5, (i - 10) / 3), 0, 10 + i);
  for (let i = 9; i >= 0; i--) put('gpc' + (i + 1), 'gpc', on(s.wrist, s.tip, 0.05 + 0.95 * i / 9), P(i) + 2, Ps(i), mix(8, 9.4, i / 9), 1, 9 - i);
  for (let i = 0; i < 14; i++) put('gsc' + (i + 1), 'gsc', on(s.wrist, s.elbow, 0.02 + 0.96 * i / 13), S(i) + 1, Ss(i), mix(8.6, 8, i / 13), 1, 10 + i);
  for (let i = 0; i < 3; i++) put('al' + (i + 1), 'alula', on(s.wrist, s.tip, 0.10 + 0.05 * i), mix(70, 58, i / 2), mix(2, -2, i / 2), mix(8.5, 6, i / 2), 3.8, i);
  // median and lesser coverts climb from the forearm over the skin fold in front of it
  const front = (t: number, h: number) => { const a = on(s.wrist, s.elbow, t), b = on(s.wrist, s.shoulder, t); return [mix(a[0], b[0], h), mix(a[1], b[1], h) + 0.5 * h]; };
  for (let r = 0; r < 6; r++) { const n = 15 + (r & 1), h = r / 5; for (let i = 0; i < n; i++) { const t = Math.min(1, Math.max(0, (i + 0.3 + (r & 1) * -0.2 + 0.32 * Math.sin(i * 7.3 + r * 21.7)) / (n - 0.6))); put(`c${r}-${i}`, r === 0 ? 'scap' : 'back', front(t, h * 0.92), mix(30, -16, t), mix(-1, -12, t), mix(6.4, 3.6, h) * (1 + 0.10 * Math.sin(i * 4.7 + r * 9.1)), 2 + r * 0.25, i); } }
  // marginal coverts: small, close and downless at the root, wrapping the front edge from shoulder to hand
  const jit = (i: number, r: number, k: number) => { const v = Math.sin(i * 12.9898 + r * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v) - 0.5; };
  for (let r = 0; r < 4; r++) for (let i = 0; i < 30; i++) { const t = Math.min(1, Math.max(0, (i + 0.5 * (r & 1) + 0.5 * jit(i, r, 0)) / 29.5)), a = front(t, 1); put(`m${r}-${i}`, 'edge', [a[0] + 0.2 * jit(i, r, 1) + fold * (1.5 - r) * 0.5 * jit(i, r, 14), a[1] + 0.55 - 0.52 * r + 0.3 * jit(i, r, 2)], mix(36, -14, t) + 12 * jit(i, r, 3), mix(0, -12, t) + 16 * fold * jit(i, r, 16), (1.9 + 0.32 * r + 0.7 * fold) * (1 + 0.45 * jit(i, r, 4)), 3.75 - 0.14 * r, i); }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 18; i++) { const t = Math.min(1, Math.max(0, (i + 0.5 * (r & 1) + 0.4 * jit(i, r, 5)) / 17.5)), a = on(s.wrist, s.tip, 0.94 * t); put(`n${r}-${i}`, 'edge', [a[0] + fold * ((r - 1) * 0.95 + 0.9 * jit(i, r, 12)), a[1] + 0.45 - 0.42 * r + 0.2 * jit(i, r, 6)], mix(42, 78, t) + 10 * jit(i, r, 7), mix(0, 5, t) + mix(9, 24, fold) * jit(i, r, 13), (mix(1.9, 1.5, t) + 0.25 * r + 1.3 * fold) * (1 + 0.5 * jit(i, r, 15)), 4.5 - 0.14 * r, i); }
  for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) put(`h${r}-${i}`, r ? 'back' : 'scap', on(s.wrist, s.tip, 0.02 + (0.80 - r * 0.12) * i / 8).map((v, k) => v + k * 0.35 * r), mix(30, 72, i / 8), mix(-2, 4, i / 8), mix(5, 3.4, i / 8) - r * 0.6, 2 + r * 0.25, 30 + i);
  // scapulars: long soft feathers along the upper arm that close the gap between wing and back
  for (let c = 0; c < 3; c++) for (let i = 0; i < 7; i++) { const t = (i + 0.5 * (c & 1)) / 6.5, p = on(s.shoulder, s.elbow, Math.min(1, t)), side = c * 1.75 + 0.6; put(`sc${c}-${i}`, 'scap', [p[0] + side * mix(0.35, 1, fold) + 0.25 * jit(i, c, 9), p[1] - side * 0.5 * (1 - fold) + 0.4 * jit(i, c, 10)], mix(4, -10, c / 2) + 5 * jit(i, c, 11), mix(-10, -14, c / 2) + 4 * jit(i, c, 11), mix(7.4, 6.2, t), 3.3 + 0.12 * (2 - c), i); }
  // roof tiles: inner feathers lie over outer ones, and each row lies over the row behind it
  for (const q of out) q.z = (q.row * 0.22 + (q.row === 0 ? q.i : q.i % 24) * 0.0075) * CM;
  return out;
}
/** What the pose does to the outline: span, area and the widest gap between neighbouring flight feather tips. */
export function measure(fold: number) {
  const w = wing(fold).filter((q) => q.row === 0), tip = (q: Quill) => [q.x - Math.sin(q.angle * D) * q.len, q.y - Math.cos(q.angle * D) * q.len], t = w.map(tip); let gap = 0;
  for (let i = 1; i < t.length; i++) gap = Math.max(gap, Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]));
  const s = skeleton(fold), poly = [s.shoulder, ...t.slice().reverse(), s.tip, s.wrist]; let area = 0; poly.forEach((p, i) => { const n = poly[(i + 1) % poly.length]; area += p[0] * n[1] - n[0] * p[1]; });
  return { reach: -Math.min(...t.map((p) => p[0])), area: Math.abs(area) / 2, gap, wrist: s.wristAngle };
}
/** Bounds of every feather, for framing. */
export function bounds(fold: number) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of wing(fold)) for (const [x, y] of [[q.x, q.y], [q.x - Math.sin(q.angle * D) * q.len, q.y - Math.cos(q.angle * D) * q.len]]) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return { x: (a + b) / 2, y: (c + d) / 2, w: b - a + 3, h: d - c + 3 }; }

/**
 * The same feathers as fixed numbers, so they can be placed for any fold without running `wing`: root = wE*elbow + wW*wrist + wT*tip
 * + off0 + fold*off1, angle = a0 + a1*fold + a2*fold^2, length = l0 + l1*fold. Found by fitting `wing` at 17 folds; `err` is the worst miss in cm.
 * Order is by layer height, the order `resolve.ts` works in.
 */
export interface Fixed { id: string; kind: number; row: number; i: number; w: [number, number, number]; off0: [number, number]; off1: [number, number]; ang: [number, number, number]; len: [number, number] }
export function wingFixed(): { feathers: Fixed[]; err: number } {
  const N = 17, at = Array.from({ length: N }, (_, k) => ({ f: k / (N - 1), s: skeleton(k / (N - 1)), q: wing(k / (N - 1)).sort((a, b) => a.z - b.z) })), n = at[0].q.length, out: Fixed[] = []; let err = 0;
  for (let j = 0; j < n; j++) {
    const A: number[][] = Array.from({ length: 7 }, () => new Array(8).fill(0)); // normal equations for [wE, wW, wT, o0x, o0y, o1x, o1y]
    for (const { f, s, q } of at) for (const [row, y] of [[[s.elbow[0], s.wrist[0], s.tip[0], 1, 0, f, 0], q[j].x], [[s.elbow[1], s.wrist[1], s.tip[1], 0, 1, 0, f], q[j].y]] as [number[], number][]) for (let a = 0; a < 7; a++) { for (let b = 0; b < 7; b++) A[a][b] += row[a] * row[b]; A[a][7] += row[a] * y; }
    for (let a = 0; a < 7; a++) A[a][a] += 1e-9;
    for (let c = 0; c < 7; c++) { let p = c; for (let r = c + 1; r < 7; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < 7; r++) if (r !== c) { const m = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= m * A[c][k]; } }
    const x = A.map((r, i) => r[7] / r[i]), q0 = at[0].q[j], qm = at[8].q[j], q1 = at[16].q[j], a2 = 2 * (q1.angle - 2 * qm.angle + q0.angle);
    const F: Fixed = { id: q0.id, kind: q0.kind, row: q0.row, i: q0.i, w: [x[0], x[1], x[2]], off0: [x[3], x[4]], off1: [x[5], x[6]], ang: [q0.angle, q1.angle - q0.angle - a2, a2], len: [q0.len, q1.len - q0.len] }; out.push(F);
    for (const { f, s, q } of at) { const p = place(F, f, s); err = Math.max(err, Math.hypot(p.x - q[j].x, p.y - q[j].y), Math.abs(p.angle - q[j].angle) * 0.1, Math.abs(p.len - q[j].len)); }
  }
  return { feathers: out, err };
}
export function place(F: Fixed, f: number, s = skeleton(f)) { return { x: F.w[0] * s.elbow[0] + F.w[1] * s.wrist[0] + F.w[2] * s.tip[0] + F.off0[0] + f * F.off1[0], y: F.w[0] * s.elbow[1] + F.w[1] * s.wrist[1] + F.w[2] * s.tip[1] + F.off0[1] + f * F.off1[1], angle: F.ang[0] + f * (F.ang[1] + f * F.ang[2]), len: F.len[0] + f * F.len[1] }; }
