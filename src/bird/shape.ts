import { add, clamp, cross, curve, mix, mul, norm, smooth, sub, type V3 } from '../app/math.ts';

/**
 * The skin the feathers grow from: body, two folded wings and the tail, each a grid addressed by
 * u (head to tail) and v (across). Feathers lie on surfaces lofted from these grids.
 * World units are bird body lengths. x points to the bill, y up, z to the bird's left.
 */
export const NU = 64, NV = 49, SURFS = 4;
export const BODY = 0, WING_L = 1, WING_R = 2, TAIL = 3;

export interface Shape {
  /** keys are [u, value]; line is the centreline in the side view, wide and tall are half-sizes */
  lineX: [number, number][]; lineY: [number, number][]; wide: [number, number][]; tall: [number, number][];
  shoulder: number; wingTip: [number, number]; wingChord: number; wingRise: number;
  tailLen: number; tailSpread: number; tailDrop: number;
  eye: [number, number]; heart?: number; // where the eye sits (u, v); how far an owl's face dips between the eyes
}

export interface Skin {
  pos: Float32Array;  // xyz, sideways curvature
  nrm: Float32Array;  // xyz, breathing amount
  tan: Float32Array;  // xyz (direction of u), speed |dS/du|
  length: number[];   // nominal length of each surface along u
  side: Float32Array; // speed |dS/dv|
  head: { eye: V3; eyeN: V3; bill: V3; dir: V3; r: number };
}

export function buildSkin(sh: Shape): Skin {
  const lx = curve(sh.lineX), ly = curve(sh.lineY), wd = curve(sh.wide), tl = curve(sh.tall);
  const c = (u: number): V3 => [lx(u), ly(u), 0];
  const dir = (u: number) => norm(sub(c(Math.min(1, u + 0.012)), c(Math.max(0, u - 0.012))));
  // The head is held level and the neck turns gradually, so the skin never folds under the chin.
  const up = (u: number): V3 => { const d = dir(u), k = smooth(0.02, 0.50, u), q: V3 = d[0] < 0 ? [d[1], -d[0], 0] : [-d[1], d[0], 0]; return norm([q[0] * k, mix(1, q[1], k), 0]); };
  const body = (u: number, v: number): V3 => {
    const a = v * Math.PI * 2, o = up(u), t = tl(u), w = wd(u);
    // slightly egg-shaped section: fuller below than above
    const s = Math.sin(a), k = Math.cos(a), belly = k < 0 ? 1.06 : 0.96;
    const dip = 1 - (sh.heart ?? 0) * Math.exp(-Math.pow(a > Math.PI ? a - 2 * Math.PI : a, 2) * 5) * smooth(0.14, 0.05, u);
    return add(add(c(u), mul(o, k * t * belly * dip)), [0, 0, s * w * (1 - 0.1 * k)]);
  };
  // Half width of the body beside a point of the side view, for laying the wing on the flank.
  const flank = (x: number, y: number) => {
    let best = 9, z = 0;
    for (let i = 20; i <= 100; i++) {
      const u = i / 100, p = c(u), o = up(u), dx = x - p[0], dy = y - p[1], q = dx * o[0] + dy * o[1], al = Math.abs(dx * -o[1] + dy * o[0]);
      if (al < best) { best = al; const e = q / tl(u); z = Math.abs(e) < 1 ? wd(u) * Math.sqrt(1 - e * e) : 0; }
    }
    return z * smooth(0.12, 0.0, best);
  };
  const A = add(c(sh.shoulder), mul(up(sh.shoulder), tl(sh.shoulder) * 0.12)), T: V3 = [sh.wingTip[0], sh.wingTip[1], 0];
  const ax = norm(sub(T, A)), down: V3 = ax[0] < 0 ? [-ax[1], ax[0], 0] : [ax[1], -ax[0], 0];
  const chord = curve([[0, 0.35], [0.1, 0.72], [0.28, 1], [0.5, 0.86], [0.75, 0.46], [1, 0.12]]);
  const wing = (sg: number) => (u: number, v: number): V3 => {
    const e = (v - 0.5) * 2, h = chord(u) * sh.wingChord;
    const p = add(add(A, mul(sub(T, A), u)), mul(down, e * h + sh.wingRise * Math.sin(u * Math.PI) * -0.4));
    let z = 0, n = 0;
    for (const [i, j] of [[0, 0], [0.035, 0], [-0.035, 0], [0, 0.035], [0, -0.035]]) { z += flank(p[0] + i, p[1] + j); n++; }
    const bulge = (1 - e * e * 0.9) * smooth(0, 0.22, u) * mix(1, 0.45, u);
    // the front and upper edges start beneath the body feathers, so the wing slides out from under the shoulder
    const tuck = Math.max(smooth(0.20, 0.02, u), smooth(0.24, 0.02, v) * smooth(0.75, 0.45, u), 0.7 * smooth(0.86, 1, v) * smooth(0.5, 0.25, u));
    return [p[0], p[1], sg * (Math.max(z / n, mix(0.05, 0.022, u)) * 0.985 + 0.008 + 0.030 * bulge - 0.024 * tuck)];
  };
  const R = c(0.965), td = norm([dir(0.93)[0], dir(0.93)[1] - sh.tailDrop, 0]), tn: V3 = td[0] < 0 ? [td[1], -td[0], 0] : [-td[1], td[0], 0];
  const tail = (u: number, v: number): V3 => {
    const e = (v - 0.5) * 2, w = mix(0.035, sh.tailSpread, Math.pow(u, 0.8));
    return add(add(R, mul(td, (u * 1.12 - 0.12) * sh.tailLen)), add(mul(tn, -e * e * w * 0.35 + 0.012), [0, 0, e * w]));
  };
  const fns = [body, wing(1), wing(-1), tail], n = NU * NV * SURFS;
  const pos = new Float32Array(n * 4), nrm = new Float32Array(n * 4), tan = new Float32Array(n * 4), side = new Float32Array(n), length: number[] = [];
  const bodySign = (() => { const h = 0.01, du = sub(body(0.6 + h, 0), body(0.6 - h, 0)), dv = sub(body(0.6, h), body(0.6, -h)), q = cross(dv, du), o = up(0.6); return q[0] * o[0] + q[1] * o[1] > 0 ? -1 : 1; })();
  fns.forEach((f, s) => {
    let total = 0;
    const ev = (u: number, v: number) => f(clamp(u, 0, 1), s === BODY ? v - Math.floor(v) : clamp(v, 0, 1));
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const u = i / (NU - 1), v = j / (NV - 1), k = ((s * NV + j) * NU + i), h = 0.008;
      const p = ev(u, v), u0 = Math.max(0, u - h), u1 = Math.min(1, u + h);
      const v0 = s === BODY ? v - h : Math.max(0, v - h), v1 = s === BODY ? v + h : Math.min(1, v + h);
      const du = mul(sub(ev(u1, v), ev(u0, v)), 1 / (u1 - u0)), dv = mul(sub(ev(u, v1), ev(u, v0)), 1 / (v1 - v0));
      let N = norm(cross(dv, du));
      // Which way is out? The body and wings are each wound one way throughout, so that never has to be guessed point by point.
      const ref: V3 = s === TAIL ? tn : [0, 0, s === WING_L ? 1 : -1];
      if (s === BODY) N = mul(N, -bodySign); else if (N[0] * ref[0] + N[1] * ref[1] + N[2] * ref[2] < 0) N = mul(N, -1);
      if (!(Math.hypot(...N) > 0.5)) N = s === BODY ? norm(add([0.9, 0, 0], sub(p, c(u)))) : norm(ref);
      const sp = Math.hypot(...du) || 1e-3, sv = Math.max(Math.hypot(...dv), 1e-3);
      const cu = -2 * (() => { const q = add(sub(ev(u, v1), p), sub(ev(u, v0), p)); return (q[0] * N[0] + q[1] * N[1] + q[2] * N[2]) / 2; })() / Math.max((sv * (v1 - v0) / 2) ** 2, 1e-7);
      const breathe = s === BODY ? smooth(0.3, 0.5, u) * smooth(0.95, 0.7, u) * (0.55 - 0.45 * Math.cos(v * Math.PI * 2)) : s === TAIL ? 0 : 0.45 * (1 - u);
      pos.set([...p, clamp(cu, -2, 26)], k * 4); nrm.set([...N, breathe], k * 4); tan.set([...mul(du, 1 / sp), sp], k * 4); side[k] = sv;
      total += sp;
    }
    length.push(total / (NU * NV));
  });
  const [eu, ev2] = sh.eye, eye = body(eu, ev2);
  const k = (Math.round(ev2 * (NV - 1)) * NU + Math.round(eu * (NU - 1))) * 4;
  return { pos, nrm, tan, side, length, head: { eye, eyeN: [nrm[k], nrm[k + 1], nrm[k + 2]], bill: c(0.0), dir: [1, 0, 0], r: wd(0.12) } };
}

/** Reads a grid at (u, v) with the same bilinear filter the shaders use. */
export function sample(a: Float32Array, s: number, u: number, v: number, comps = 4): number[] {
  if (s === BODY) v -= Math.floor(v);
  const x = clamp(u, 0, 1) * (NU - 1), y = clamp(v, 0, 1) * (NV - 1), i = Math.min(NU - 2, Math.floor(x)), j = Math.min(NV - 2, Math.floor(y)), fx = x - i, fy = y - j;
  const at = (ii: number, jj: number, c: number) => a[((s * NV + jj) * NU + ii) * comps + c], o: number[] = [];
  for (let c = 0; c < comps; c++) o.push(mix(mix(at(i, j, c), at(i + 1, j, c), fx), mix(at(i, j + 1, c), at(i + 1, j + 1, c), fx), fy));
  return o;
}
