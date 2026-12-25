import { clamp, curve, mix, rng, smooth } from '../app/math.ts';
import { BODY, NU, NV, TAIL, WING_L, sample, type Skin } from './shape.ts';
import type { Species } from './species.ts';

export const DOWN = 0, CONTOUR = 1, COVERT = 2, FLIGHT = 3, RECTRIX = 4;
/** Fixed facts about each feather, in vec4s. Mirrored by `struct Feather` in common.wgsl. */
export const FEATHER_FLOATS = 20;
/** Rise of every feather above the skin per unit of distance along the surface: the roof-tile pitch. */
export const PITCH = 0.085;

export interface Plumage { data: Float32Array; near: Uint32Array; count: number; kinds: number[]; }

export function growPlumage(sp: Species, skin: Skin, want: number, seed = 7): Plumage {
  const rand = rng(seed), out: number[][] = [];
  const push = (s: number, u: number, v: number, kind: number, L: number, W: number, dir: number, region: number, o: { bias?: number; round?: number; asym?: number; barb?: number; down?: number; stiff?: number } = {}) => {
    const tv = sample(skin.side, s, u, v, 1)[0], r0 = sample(skin.tan, s, u, v)[3];
    let tu = Math.max(r0, 0.05);
    if (s === BODY) for (let k = 0; k < 3; k++) { let sum = 0; for (let j = 0; j < 6; j++) sum += sample(skin.tan, s, Math.min(1, u + (j + 0.5) / 6 * L / tu), v)[3]; tu = Math.max(sum / 6, 0.05); }
    out.push([
      u, s === BODY ? v - Math.floor(v) : v, s, kind,
      L, W, dir, o.bias ?? 0,
      Math.max(tu, 0.05), Math.max(tv, 0.02), rand(), o.stiff ?? 1,
      o.round ?? 0.5, o.asym ?? 0, o.barb ?? 0.62, o.down ?? 0.4,
      region, skin.length[s], rand(), rand(),
    ]);
  };
  // ---- body: staggered rows, like tiles, with feather size following the tracts
  const size = curve([[0, 0.2], [0.05, 0.27], [0.13, 0.36], [0.24, 0.6], [0.4, 1], [0.65, 1.12], [0.85, 1.0], [0.95, 0.9]]);
  const lay = (k: number, dry: boolean) => {
    let n = 0, row = 0;
    for (let u = 0.002; u < 0.93; row++) {
      const z = size(u) * sp.size, gap = z * 0.23 * k, lu = Math.max(sample(skin.tan, BODY, u, 0.25)[3], 0.2, ...(u < 0.5 ? [0, 0.35, 0.42, 0.5].flatMap((q) => [0, 0.015, 0.03].map((e) => sample(skin.tan, BODY, u + e, q)[3])) : [])); // chin, brow and chest are longer than the side, so space rows for them
      let round = 0; for (let j = 0; j < 16; j++) round += sample(skin.side, BODY, u, (j + 0.5) / 16, 1)[0] / 16;
      const m = Math.max(7, Math.round(round / (z * 0.235 * k)));
      n += m; if (dry) { u += gap / lu; continue; }
      for (let i = 0; i < m; i++) {
        const v = (i + (row & 1) * 0.5 + (rand() - 0.5) * 0.34) / m, t = 1 - Math.abs(1 - 2 * (v - Math.floor(v))), uu = u + (rand() - 0.5) * 0.55 * gap / lu;
        const E = skin.head.eye, q0 = sample(skin.pos, BODY, uu, v), q1 = sample(skin.pos, BODY, uu + 0.55 * z / lu, v); if (Math.min(Math.hypot(q0[0] - E[0], q0[1] - E[1], Math.abs(q0[2]) - E[2]), Math.hypot(q1[0] - E[0], q1[1] - E[1], Math.abs(q1[2]) - E[2])) < sp.eyeR * 0.98) continue;
        const L = z * mix(0.88, 1.14, rand()) * mix(1, 1.18, smooth(0.6, 1, t) * smooth(0.35, 0.6, u)), region = sp.pick('body', u, t, rand());
        push(BODY, Math.max(0, uu), v, CONTOUR, L, L * mix(0.215, 0.255, rand()) * clamp(k, 1, 1.4), (rand() - 0.5) * 0.17, region,
          { bias: (i & 1) * 0.0007 + rand() * 0.0004, round: mix(0.35, 0.75, rand()), barb: mix(0.36, 0.46, rand()), down: mix(0.4, 0.5, sp.soft) * smooth(0.02, 0.3, u + 0.06), stiff: mix(1.15, 0.8, smooth(0.2, 0.7, u)) });
        if (rand() < 0.10) push(BODY, uu + 0.4 * gap / lu, v + 0.5 / m, DOWN, L * 0.62, L * 0.42, (rand() - 0.5) * 2, region, { bias: -0.004, barb: 0.8, down: 1, stiff: 0.5 });
      }
      u += gap / lu;
    }
    return n;
  };
  const k0 = Math.sqrt(lay(1, true) * 1.16 / Math.max(300, want - 560));
  lay(clamp(k0, 0.62, 1.9), false);
  // ---- wings. Rows nearer the shoulder lie on top; inner feathers lie over outer ones.
  for (const s of [WING_L, WING_L + 1]) {
    const len = skin.length[s], q = sp.size / 0.095;
    for (let r = 0; r < 6; r++) { // lesser and median coverts
      const u = 0.035 + r * 0.042 * q, m = 9 + r * 2;
      for (let i = 0; i < m; i++) { const v = (i + 0.5 + (r & 1) * 0.4 + (rand() - 0.5) * 0.25) / (m + 0.4), L = mix(0.062, 0.098, r / 5) * q; push(s, u + (rand() - 0.5) * 0.01, v, COVERT, L * 1.12, L * 0.27, (rand() - 0.5) * 0.12, sp.pick('lesser', u, v, rand()), { bias: (i & 1) * 0.0007 + rand() * 0.0003, round: 0.45, barb: 0.48, down: r < 2 ? 0.04 : 0.3, stiff: 1.3 }); }
    }
    const row = (n: number, part: 'covert' | 'tertial' | 'secondary' | 'primary', kind: number, f: (e: number) => [number, number, number, number, number], o: object) => {
      for (let i = 0; i < n; i++) { const e = i / (n - 1), [u, v, L, W, d] = f(e); push(s, u, v, kind, L, W, d, sp.pick(part, u, v, rand()), { bias: -0.0006 * i, ...o }); }
    };
    row(11, 'covert', COVERT, (e) => [0.285 * q ** 0.5 + 0.012 * e, mix(0.13, 0.9, e), 0.135 * q, 0.026 * q, mix(0.05, -0.04, e)], { round: 0.55, asym: 0.15, down: 0.2, stiff: 1.7, barb: 0.6 });
    // the bend of the wing: a run of small stiff coverts along the lower edge (the jay's blue panel)
    row(11, 'covert', COVERT, (e) => [0.12 + 0.31 * e, mix(0.70, 0.79, e), mix(0.095, 0.120, e) * q, (sp.id === 'jay' ? 0.034 : 0.0185) * q, 0.05], { round: 0.6, asym: 0.3, down: 0.06, stiff: 2.0, barb: 0.5, bias: 0.003 });
    row(3, 'tertial', FLIGHT, (e) => [0.30 + 0.05 * e, mix(0.2, 0.32, e), 0.26, 0.034, 0.03], { round: 0.7, asym: 0.1, down: 0.12, stiff: 2.4, barb: 0.58 });
    row(9, 'secondary', FLIGHT, (e) => [0.36 + 0.055 * e, mix(0.3, 0.86, e), mix(0.27, 0.235, e), 0.027, mix(0.02, -0.03, e)], { round: 0.6, asym: 0.3, down: 0.08, stiff: 3, barb: 0.5 });
    row(6, 'covert', COVERT, (e) => [0.40 + 0.03 * e, mix(0.6, 0.92, e), 0.1, 0.014, 0], { round: 0.4, asym: 0.35, down: 0.1, stiff: 2.4, barb: 0.52 });
    row(9, 'primary', FLIGHT, (e) => [0.47 + 0.05 * e, mix(0.5, 0.9, e), (mix(0.985, 0.8, e) - (0.47 + 0.05 * e)) * len, 0.0165, 0], { round: 0.2, asym: 0.55, down: 0.05, stiff: 3.6, barb: 0.42 });
  }
  // ---- tail: twelve feathers, the middle pair on top
  for (let i = 0; i < 12; i++) {
    const e = (i - 5.5) / 5.5, a = Math.abs(e);
    push(TAIL, 0.02 + a * 0.05, 0.5 + e * 0.44, RECTRIX, skin.length[TAIL] * (0.93 - (sp.id === 'macaw' ? 0.55 : 0.08) * a), Math.min(0.03, skin.length[TAIL] * 0.075), 0, sp.pick('tail', 0, a, rand()), { bias: 0.004 - a * 0.008 + (e > 0 ? 0.0004 : 0), round: sp.id === 'macaw' ? 0.12 : 0.55, asym: -e * 0.5, down: 0.06, stiff: 3.2, barb: 0.48 });
  }
  // Draw the top layers first: wings, then the body from head to tail. What they hide is then never shaded.
  const rank = (f: number[]) => f[0] + (f[2] === TAIL ? 2 : f[2] === BODY ? 1 : 0) + (f[3] === DOWN ? 0.02 : 0);
  out.sort((a, b) => rank(a) - rank(b));
  const n = out.length, data = new Float32Array(n * FEATHER_FLOATS), kinds = [0, 0, 0, 0, 0];
  out.forEach((f, i) => { data.set(f, i * FEATHER_FLOATS); kinds[f[3]]++; });
  // ---- neighbours: two feathers this one rests on (behind) and two that rest on it (in front)
  const near = new Uint32Array(n * 4), P = out.map((f) => sample(skin.pos, f[2], f[0], f[1]));
  for (let i = 0; i < n; i++) {
    const f = out[i], best = [[9, i], [9, i], [9, i], [9, i]];
    for (let j = 0; j < n; j++) {
      const g = out[j]; if (j === i || g[2] !== f[2]) continue;
      const dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], dz = P[j][2] - P[i][2], d = dx * dx + dy * dy + dz * dz, h = g[0] > f[0] ? 0 : 2;
      if (d < best[h][0]) { best[h + 1] = best[h]; best[h] = [d, j]; } else if (d < best[h + 1][0]) best[h + 1] = [d, j];
    }
    for (let h = 0; h < 4; h++) near[i * 4 + h] = best[h][1];
  }
  return { data, near, count: n, kinds };
}

/** Where a point of a resting feather is. s runs root to tip, x across the vane (-1..1). Same formula as the vertex shader. */
export function restPoint(d: Float32Array, i: number, skin: Skin, s: number, x: number) {
  const o = i * FEATHER_FLOATS, [u0, v0, sf, , L, W, dir, bias, su, sv] = d.subarray(o, o + 10);
  const len = d[o + 17], c = Math.cos(dir), q = Math.sin(dir), dist = s * L;
  const u = u0 + (c * dist - q * x * W) / su, v = v0 + (q * dist + c * x * W) / sv;
  return { surf: sf, u, v, h: PITCH * len * (u - u0) + bias + 0.0012 };
}
void NU; void NV;
