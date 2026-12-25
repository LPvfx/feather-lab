// Counts crossings on the owl as it is drawn. Feathers are solved flat, then each corner of each triangle goes through the bend.
// Between corners the triangles are straight, so every sample is placed on its triangle and carried back into the flat space,
// where above and below are plain. usage: drawn.ts [method] [steps along] [points across]
import { bend, wingBend } from '../src/owl/coat.ts'; import { K, report, resolve, sampleAll, vaneWidth, type Method } from '../src/owl/resolve.ts';
import { type Stack } from '../src/owl/resolve.ts';
const SEG = 14, AC = 9, D = Math.PI / 180;
const SV = Array.from({ length: SEG + 1 }, (_, i) => i / SEG);
export function drawn(S: Stack, fold: number) {
  const m = sampleAll(S), B = wingBend({ fold, wrap: fold, lift: 0, sweep: 0, arch: 0, flex: 0 }), z = new Float32Array(m.count); let off = 0;
  const flat = (f: number, s: number, x: number) => { const q = S.q[f], g = s * (K - 1), k = Math.min(K - 2, Math.floor(g)), u = g - k, o = f * K + k, a = q.angle * D; return [q.x - Math.sin(a) * s * q.len + Math.cos(a) * x, q.y - Math.cos(a) * s * q.len - Math.sin(a) * x, S.h[o] + (S.h[o + 1] - S.h[o]) * u + (S.r[o] + (S.r[o + 1] - S.r[o]) * u) * x]; };
  for (let i = 0; i < m.count; i++) { const f = m.f[i], q = S.q[f], s = Math.min(0.999, (m.k[i] + m.t[i]) / (K - 1)), x = m.x[i]; let a = 0; while (a < SEG - 1 && SV[a + 1] < s) a++; const u = (s - SV[a]) / (SV[a + 1] - SV[a]), w = Math.max(vaneWidth(q.kind, s, x > 0, q.len) + 0.012 * q.len, Math.abs(x)), g = Math.abs(x) / w * (AC - 1) / 2, c = Math.min((AC - 1) / 2 - 1, Math.floor(g)), v = g - c, sg = Math.sign(x);
    const at = (s1: number, c1: number) => bend(B, ...(flat(f, s1, sg * c1 / ((AC - 1) / 2) * w) as [number, number, number])), A = at(SV[a], c), Q = at(SV[a], c + 1), R = at(SV[a + 1], c), T = at(SV[a + 1], c + 1), p = [0, 1, 2].map((e) => (A[e] * (1 - v) + Q[e] * v) * (1 - u) + (R[e] * (1 - v) + T[e] * v) * u); let [X, Y, Z] = flat(f, s, x); const z0 = Z;
    for (let it = 0; it < 4; it++) { const P = bend(B, X, Y, Z), e = 1e-3, J = [bend(B, X + e, Y, Z), bend(B, X, Y + e, Z), bend(B, X, Y, Z + e)].map((h) => h.map((y, k) => (y - P[k]) / e)), r = p.map((y, k) => y - P[k]), cr = (g1: number[], h: number[]) => [g1[1] * h[2] - g1[2] * h[1], g1[2] * h[0] - g1[0] * h[2], g1[0] * h[1] - g1[1] * h[0]], dt = (g1: number[], h: number[]) => g1[0] * h[0] + g1[1] * h[1] + g1[2] * h[2], det = dt(J[0], cr(J[1], J[2])); X += dt(r, cr(J[1], J[2])) / det; Y += dt(J[0], cr(r, J[2])) / det; Z += dt(J[0], cr(J[1], r)) / det; }
    z[i] = Z; off = Math.max(off, Math.abs(Z - z0)); }
  return { ...report(S, m, 0, z), off };
}
if (import.meta.filename === process.argv[1]) { const method = (process.argv[2] ?? 'both') as Method; for (const f of [0, 0.25, 0.5, 0.75, 0.9375, 1]) { const S = resolve(f, method, false).S, a = report(S), b = drawn(S, f); console.log(method, 'fold', f, '| solved', a.crossing, '| drawn', b.crossing, 'of', b.pairs, '| deepest', b.depth.toFixed(3), 'cm'); } }
