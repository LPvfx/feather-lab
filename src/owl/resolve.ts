import { CM, WING_KINDS } from './catalogue.ts';
import { wing, type Quill } from './wing.ts';
/**
 * The wing in three dimensions, in centimetres. In plan each feather is fixed by the rig. What is solved is its height and roll
 * at K stations along the shaft. `natural` is what the feather would do alone; the methods differ in how they stop feathers
 * passing through each other.
 *  layers   each feather on its own offset of one shared surface        after Weber and Gornowicz 2009
 *  pushout  bottom to top, each lifted clear of a height field below it after Liu et al. 2015
 *  contact  all together: contacts share the correction, vanes spring back  position based dynamics, Mueller et al. 2007
 *  both     start from the layers, then let contact finish the job
 */
export type Method = 'none' | 'layers' | 'pushout' | 'contact' | 'both';
export const K = 8, CELL = 0.5, GAP = 0.012;
export interface Stack { q: Quill[]; n: number; h: Float32Array; r: Float32Array; h0: Float32Array; r0: Float32Array; out: Float32Array; inn: Float32Array; seed: Float32Array }
const D = Math.PI / 180, sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number) => { const v = Math.sin(x * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
/** Vane width, the same shape the shader draws. */
export function vaneWidth(kind: number, s: number, inner: boolean, len: number) {
  const k = WING_KINDS[kind], b = 0.035 + 0.13 * sm(0.17, 0.34, len * CM), tip = Math.pow(Math.max(1 - Math.pow(s, 5 + 12 * k.tip), 0), 0.80 - 0.34 * k.tip), root = sm(b * 0.75, b + 0.09, s) * (0.74 + 0.26 * sm(b, b + 0.22, s)), swell = 0.66 + 0.56 * Math.exp(-(((s - k.peak) / 0.36) ** 2));
  return (inner ? k.inn * swell : k.out * (Math.abs(k.out - k.inn) < 0.12 * k.inn ? swell : 1.06)) * tip * root;
}
export function natural(fold: number): Stack {
  const q = wing(fold).sort((a, b) => a.z - b.z), n = q.length, mk = () => new Float32Array(n * K), S: Stack = { q, n, h: mk(), r: mk(), h0: mk(), r0: mk(), out: mk(), inn: mk(), seed: new Float32Array(n) };
  q.forEach((f, i) => {
    let id = 0; for (const c of f.id) id = id * 31 + c.charCodeAt(0); const e = hash(id % 9973), e2 = hash(id % 7919 + 0.5); S.seed[i] = e;
    // roots sit deeper for flight feathers and climb over the thick front edge; long feathers droop towards the tip
    const row = f.row, z0 = row === 0 ? -0.30 : row === 1 ? 0.0 : row >= 4 ? 0.42 : row >= 3.75 && row < 3.85 ? 0.34 : row >= 3.2 ? 0.66 : 0.22 + 0.42 * (row - 2), pitch = (row === 0 ? 1.6 : row === 1 ? 2.6 : 4) * D, droop = (row === 0 ? 0.060 : row === 1 ? 0.085 : row >= 3 ? 0.13 : 0.12) * (0.85 + 0.3 * e);
    for (let k = 0; k < K; k++) { const s = k / (K - 1), j = i * K + k; S.h0[j] = z0 + f.len * (Math.tan(pitch) * s - droop * s * s) + 0.06 * (e2 - 0.5) * s; S.r0[j] = (-0.085 + 0.05 * (e2 - 0.5)) * (1 - 0.35 * s); S.out[j] = vaneWidth(f.kind, Math.max(s, 0.03), false, f.len); S.inn[j] = vaneWidth(f.kind, Math.max(s, 0.03), true, f.len); }
  });
  S.h.set(S.h0); S.r.set(S.r0); return S;
}
/** Samples of every feather on a plan grid: cell, feather, station and blend, side, offset across. Built once per pose. */
interface Samples { cell: Int32Array; f: Int16Array; k: Uint8Array; t: Float32Array; x: Float32Array; count: number; start: Int32Array; cells: number }
export function sampleAll(S: Stack): Samples {
  const cell: number[] = [], f: number[] = [], kk: number[] = [], tt: number[] = [], xx: number[] = [], W = 260, seen = new Set<number>();
  for (let i = 0; i < S.n; i++) {
    const q = S.q[i], a = q.angle * D, dx = -Math.sin(a), dy = -Math.cos(a), bx = Math.cos(a), by = -Math.sin(a), m = Math.ceil(q.len / (CELL * 0.7)); seen.clear();
    for (let u = 1; u <= m; u++) { const s = Math.min(u / m, 0.985), g = s * (K - 1), k = Math.min(K - 2, Math.floor(g)), t = g - k, j = i * K + k, wo = S.out[j] + (S.out[j + 1] - S.out[j]) * t, wi = S.inn[j] + (S.inn[j + 1] - S.inn[j]) * t, c = Math.max(1, Math.ceil((wo + wi) / (CELL * 0.7)));
      for (let v = 0; v <= c; v++) { const x = (-wo + (wo + wi) * v / c) * 0.94, px = q.x + dx * s * q.len + bx * x, py = q.y + dy * s * q.len + by * x, id = (Math.floor(py / CELL) + 130) * W + Math.floor(px / CELL) + 180; if (seen.has(id)) continue; seen.add(id); cell.push(id); f.push(i); kk.push(k); tt.push(t); xx.push(x); } }
  }
  const order = cell.map((_, i) => i).sort((a, b) => cell[a] - cell[b] || f[a] - f[b]), n = order.length, start: number[] = []; let last = -1;
  const o: Samples = { cell: new Int32Array(n), f: new Int16Array(n), k: new Uint8Array(n), t: new Float32Array(n), x: new Float32Array(n), count: n, start: new Int32Array(0), cells: 0 };
  order.forEach((p, i) => { o.cell[i] = cell[p]; o.f[i] = f[p]; o.k[i] = kk[p]; o.t[i] = tt[p]; o.x[i] = xx[p]; if (cell[p] !== last) { start.push(i); last = cell[p]; } }); start.push(n); o.start = new Int32Array(start); o.cells = start.length - 1; return o;
}
const zAt = (S: Stack, m: Samples, i: number) => { const j = m.f[i] * K + m.k[i], t = m.t[i]; return S.h[j] + (S.h[j + 1] - S.h[j]) * t + (S.r[j] + (S.r[j + 1] - S.r[j]) * t) * m.x[i]; };
function lift(S: Stack, m: Samples, i: number, dz: number) { // move the feather at one sample, sharing it between height and roll
  const j = m.f[i] * K + m.k[i], t = m.t[i], x = m.x[i], a = 1 - t, w = 0.55; const den = (a * a + t * t) * (1 + w * x * x), l = dz / den; S.h[j] += l * a; S.h[j + 1] += l * t; S.r[j] += l * a * w * x; S.r[j + 1] += l * t * w * x;
}
export interface Report { pairs: number; crossing: number; depth: number; thick: number; bend: number; ms: number; hit: Uint8Array }
/** A pair crosses if one feather is clearly above the other in one place and clearly below it in another. */
export function report(S: Stack, m = sampleAll(S), ms = 0, drawn?: Float32Array): Report {
  const above = new Map<number, number>(), below = new Map<number, number>(); let thick = 0, deep = 0;
  for (let c = 0; c < m.cells; c++) { const a = m.start[c], b = m.start[c + 1]; let lo = 1e9, hi = -1e9; const z: number[] = []; for (let i = a; i < b; i++) { const v = drawn ? drawn[i] : zAt(S, m, i); z.push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); } thick += (hi - lo) * CELL * CELL;
    for (let i = a; i < b; i++) for (let j = i + 1; j < b; j++) { const id = m.f[i] * 1024 + m.f[j], d = z[j - a] - z[i - a]; if (d > (above.get(id) ?? 0)) above.set(id, d); else if (!above.has(id)) above.set(id, 0); if (-d > (below.get(id) ?? 0)) below.set(id, -d); } }
  const hit = new Uint8Array(S.n); let crossing = 0; for (const [id, u] of above) { const d = Math.min(u, below.get(id) ?? 0); if (d > 0.01) { crossing++; hit[id >> 10] = 1; hit[id & 1023] = 1; deep = Math.max(deep, d); } }
  let bend = 0; for (let i = 0; i < S.n * K; i++) bend += Math.abs(S.h[i] - S.h0[i]); return { pairs: above.size, crossing, depth: deep, thick, bend: bend / (S.n * K), ms, hit };
}
export function resolve(fold: number, method: Method, check = true): { S: Stack; R: Report | null } {
  const S = natural(fold); if (method === 'none') return { S, R: check ? report(S) : null }; const m = sampleAll(S), t0 = performance.now(), { h, r, h0, r0, n } = S;
  if (method === 'layers' || method === 'both') {
    // one shared surface: the average of what the feathers want, smoothed; each feather then keeps a fixed distance from it
    const G = new Map<number, number>(), W = 260; for (let c = 0; c < m.cells; c++) { let s = 0; for (let i = m.start[c]; i < m.start[c + 1]; i++) s += zAt(S, m, i); G.set(m.cell[m.start[c]], s / (m.start[c + 1] - m.start[c])); }
    let g = G; for (let p = 0; p < 10; p++) { const o = new Map<number, number>(); for (const [id, z] of g) { let s = z * 2, w = 2; for (const d of [1, -1, W, -W]) { const v = g.get(id + d); if (v !== undefined) { s += v; w++; } } o.set(id, s / w); } g = o; }
    const at = (x: number, y: number, z: number) => { const X = x / CELL + 180 - 0.5, Y = y / CELL + 130 - 0.5, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j; let s = 0, w = 0; for (const [a, b, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) { const q = g.get((j + b) * W + i + a); if (q !== undefined) { s += q * k; w += k; } } return w > 0.05 ? s / w : z; };
    const step = 1.5 / n; for (let i = 0; i < n; i++) { const q = S.q[i], a = q.angle * D; for (let k = 0; k < K; k++) { const j = i * K + k, s = k / (K - 1), x = q.x - Math.sin(a) * s * q.len, y = q.y - Math.cos(a) * s * q.len, c = Math.max(S.inn[j], 0.2), z = at(x, y, h0[j]); h[j] = z + (i - n / 2) * step; r[j] = (at(x + Math.cos(a) * c, y - Math.sin(a) * c, z) - at(x - Math.cos(a) * c, y + Math.sin(a) * c, z)) / (2 * c); } }
  } else if (method === 'pushout') {
    const H = new Float32Array(m.cells).fill(-1e9), own: number[][] = Array.from({ length: n }, () => []), cellOf = new Int32Array(m.count); for (let c = 0; c < m.cells; c++) for (let i = m.start[c]; i < m.start[c + 1]; i++) { own[m.f[i]].push(i); cellOf[i] = c; }
    for (let f = 0; f < n; f++) {
      // roll to match the slope of the coat beneath, within what a quill can turn
      for (let k = 0; k < K; k++) { let sx = 0, sy = 0, xx = 0, xy = 0, w = 0; for (const i of own[f]) { if (Math.abs(m.k[i] + m.t[i] - k) > 1 || H[cellOf[i]] < -1e8) continue; const x = m.x[i], z = H[cellOf[i]]; sx += x; sy += z; xx += x * x; xy += x * z; w++; } const den = w * xx - sx * sx; r[f * K + k] = w > 3 && den > 0.05 ? Math.max(-0.12, Math.min(0.12, 0.5 * (w * xy - sx * sy) / den + 0.5 * r0[f * K + k])) : r0[f * K + k]; }
      // never lifted above what is needed: small overshoots compound from layer to layer
      for (let p = 0; p < 6; p++) { let worst = 0; for (const i of own[f]) { const d = H[cellOf[i]] + GAP - zAt(S, m, i); if (d > 0) { const q = f * K + m.k[i], t = m.t[i], x = m.x[i], need = H[cellOf[i]] + GAP; h[q] = Math.max(h[q], need - r[q] * x); h[q + 1] = Math.max(h[q + 1], need - r[q + 1] * x); worst = Math.max(worst, d); void t; } } if (worst < 0.001) break; }
      for (let k = 1; k < K - 1; k++) { const q = f * K + k; h[q] = Math.max(h[q], (h[q - 1] + h[q + 1]) / 2 - 0.05); }
      for (const i of own[f]) H[cellOf[i]] = Math.max(H[cellOf[i]], zAt(S, m, i)); }
  }
  if (method === 'contact' || method === 'both') {
    // from the layers the springs pull more gently, and towards a coat whose order is already right
    const both = method === 'both', its = both ? 150 + Math.round(520 * sm(0.55, 1, fold)) : 90; for (let p = 0; p < its; p++) {
      const soft = p < its * (both ? 0.4 : 0.8) ? (both ? 0.018 : 0.045) : 0; // spring back early on, then only clear what is left
      if (soft) for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const j = i * K + k, s = k / (K - 1), hold = soft * (1 + 3 * (1 - s)); h[j] += (h0[j] - h[j]) * hold; r[j] += (r0[j] - r[j]) * hold; if (k && k < K - 1) { const e = (h[j - 1] - h0[j - 1] + h[j + 1] - h0[j + 1]) / 2 - (h[j] - h0[j]); h[j] += e * 0.30; } }
      const fwd = p & 1; for (let c0 = 0; c0 < m.cells; c0++) { const c = fwd ? c0 : m.cells - 1 - c0, a = m.start[c], b = m.start[c + 1]; for (let i = a; i < b - 1; i++) { const d = zAt(S, m, i) + GAP - zAt(S, m, i + 1); if (d > 0) { const wa = 1 / (S.q[m.f[i]].len + 4), wb = 1 / (S.q[m.f[i + 1]].len + 4), w = wa + wb; lift(S, m, i, -d * 0.62 * wa / w); lift(S, m, i + 1, d * 0.62 * wb / w); } } }
    }
  }
  const ms = performance.now() - t0; return { S, R: check ? report(S, m, ms) : null };
}
