import { cross, mix, norm, rng, type V3 } from '../app/math.ts';
import { ALL_KINDS, CM } from './catalogue.ts';
import { field, legAt, LEG_R, outward, settle } from './anatomy.ts';
import { FACE, HEAD, discR, type Body } from './body.ts';
import { K, type Stack } from './resolve.ts';
import { wing } from './wing.ts';
/**
 * Every feather on the owl, each a cubic through four points with three normals along it.
 * One rule keeps them apart everywhere: layers are sorted out in a flat or shell space, then that whole space is bent onto the bird.
 * A smooth bend cannot make two separate sheets cross, so the order survives any pose (the shells are after Weber and Gornowicz 2009).
 */
export const FF = 20, PF = 12, MAX = 5400;
/** One wing. `fold` closes elbow and wrist. `wrap` swings the whole wing from straight out to lying on the flank. `lift` raises it, `sweep` brings it forward, `arch` droops it along its length, `flex` bends the feathers back as it moves. */
export interface WingRig { fold: number; wrap: number; lift: number; sweep: number; arch: number; flex: number }
export interface Rig { wing: [WingRig, WingRig]; tail: number; ruffle: number; tailLift: number }
interface Skin { kind: number; len: number; seed: number; tint: number; u: Float32Array; v: Float32Array; pitch: number; base: number; hw: number }
interface Disc { kind: number; len: number; seed: number; tint: number; x: number; y: number; dx: number; dy: number; rank: number; hw: number }
interface Leg { kind: number; len: number; seed: number; tint: number; hw: number; p: V3[]; n: V3[] }
/** Rooted on the trunk with its tip riding on the wing, so it follows both. `to` is where on the flat wing the tip lies, open and folded. */
interface Bridge { kind: number; len: number; seed: number; tint: number; hw: number; u: number; v: number; open: V3; shut: V3; under: boolean; pull: number }
const kindOf = (id: string) => ALL_KINDS.findIndex((k) => k.id === id), sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, D = Math.PI / 180;
const EDGE = kindOf('edge'), wide = (k: number) => Math.max(ALL_KINDS[k].out, ALL_KINDS[k].inn) * 1.3;
/** Surface of the facial disc: a shallow dish round each eye, a ridge between them running down to the bill. x, y in cm from its middle. */
export function dish(x: number, y: number) {
  const r = Math.hypot(x, y), R = discR(Math.atan2(x, y)), q = Math.min(1, r / R), eye = Math.exp(-(((Math.abs(x) - 2.0) / 1.5) ** 2 + ((y - 0.9) / 1.5) ** 2)), run = sm(-3.6, -1.4, y) * (1 - 0.8 * sm(1.6, 4.3, y)), w = mix(0.55, 0.95, 1 - sm(-2, 2.5, y));
  return 0.70 * (1 - q * q) - 0.80 * eye + 1.30 * run * Math.exp(-((x / w) ** 2)) + 0.10 * sm(0.88, 1, q);
}
export const EYE = { x: 2.05, y: 0.85, r: 0.74 };
export const LEGS = { ankle: [2.35, 1.0, 0.05] as V3 };
/** The frame and curvature of the bend that wraps a flat wing onto the bird: folded, it follows the flank; open, it lies almost flat. */
export function wingBend(r: WingRig, place = (v: V3, _dir?: boolean): V3 => v): number[] {
  const f = r.wrap, sl = (a: V3, b: V3): V3 => norm([mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]), cl = Math.cos(r.lift), li = Math.sin(r.lift), cs = Math.cos(r.sweep), ss = Math.sin(r.sweep);
  // straight out: N is up, the feathers point back. Lift turns that about the body's long axis, sweep about the vertical
  const N = sl([-li, cl, 0.02], [0.985, 0.16, -0.05]), back = sl([ss * cl, ss * li, -cs], [0.03, -0.69, -0.725]), dn = back[0] * N[0] + back[1] * N[1] + back[2] * N[2], T = norm([back[0] - N[0] * dn, back[1] - N[1] * dn, back[2] - N[2] * dn]), E = cross([-T[0], -T[1], -T[2]], N); // E runs across the wing towards the spine
  const O = place([mix(4.2, 6.35, f), mix(18.1, 18.2, f), mix(0.5, 2.9, f)]); return [...O, f, ...place(T, true), mix(0.0015 + 0.03 * r.arch, 1 / 6.7, f * f * f), ...place(E, true), mix(0, 0.10, f), ...place(N, true), r.flex];
}
/** The bend itself, as `bend` in render.wgsl does it. Used by the tests. */
export function bend(B: number[], x: number, y: number, z: number): V3 {
  const f = B[3], t = -y, roll = f * sm(8, 26, t), p = x * B[7] + B[11] + 0.8 * roll, c = Math.cos(p), s = Math.sin(p), sink = f * (3.7 * sm(7, 25, t) + 1.4 * (1 - sm(-1.5, 4, t)) + 1.5 * (1 - sm(-2.2, 1, x)) * (1 - sm(7, 15, t))), e = (s / B[7] + z * s) * mix(1, 0.8, f) - 3.4 * roll, n = (c - 1) / B[7] - sink + z * c + (1 - f) * (B[15] * (x * x + t * t) - 0.0006 * t * t);
  return [B[0] + B[4] * t + B[8] * e + B[12] * n, B[1] + B[5] * t + B[9] * e + B[13] * n, B[2] + B[6] * t + B[10] * e + B[14] * n];
}
const cell = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }, blot = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(cell(i, j), cell(i + 1, j), a), mix(cell(i, j + 1), cell(i + 1, j + 1), a), b); };
export class Coat {
  skin: Skin[] = []; disc: Disc[] = []; legs: Leg[] = []; count = 0; f = new Float32Array(MAX * FF); g = new Float32Array(MAX * PF); spine = new Float32Array(800 * 20 + 32); tally: Record<string, number> = {};
  private body: Body; constructor(body: Body) { this.body = body; this.sowSkin(); this.sowDisc(); this.sowRuff(); this.sowLegs(); this.sowBridges(); }
  /** Rows from the tail to the face, denser where feathers are smaller, each row stepped sideways from the last. */
  private sowSkin() {
    const R = rng(7), B = this.body, crown = kindOf('crown'), back = kindOf('back'), scap = kindOf('scap'), breast = kindOf('breast'), ruff = kindOf('ruff'); let row = 0;
    for (let u = 0.02; u < 0.996; row++) {
      const L = (v: number) => { const front = 0.5 - 0.5 * Math.cos(v * 6.2832), h = sm(mix(0.50, 0.42, front), mix(0.74, 0.58, front), u); return mix(mix(5.6, 5.0, front) * mix(0.8, 1, sm(0, 0.2, u)), mix(3.0, 1.55, sm(0.60, 0.97, u)), h); };
      const gap = L(0.3) * mix(0.165, 0.33, sm(0.48, 0.8, u)), ring = B.scale(u, 0.25, 'perV'), n = Math.max(8, Math.round(ring / (L(0.3) * mix(0.205, 0.32, sm(0.5, 0.75, u))))), rowU = mix(B.scale(u, 0.3, 'perU'), B.scale(u, 0, 'perU'), sm(0.55, 0.70, u));
      for (let i = 0; i < n; i++) {
        const v = (i + (row & 1) * 0.5 + (R() - 0.5) * 0.5) / n, uu = u + (R() - 0.5) * gap * 0.75 / B.scale(u, v, 'perU'), front = 0.5 - 0.5 * Math.cos(v * 6.2832), len = L(v) * (0.88 + 0.24 * R()), head = sm(0.52, 0.66, uu + 0.02 * (R() - 0.5)); if (uu < 0.01 || uu > 0.999 || R() > mix(1.35, 1.15, sm(0.5, 0.7, u)) * B.scale(u, v, 'perU') / rowU) continue;
        const kind = R() < head || uu > 0.52 + 0.03 * R() ? crown : front > mix(0.22, 0.30, sm(0.44, 0.52, uu)) + 0.1 * (R() - 0.5) ? breast : uu > 0.34 ? scap : back; if (kind !== crown && kind !== breast && R() < 0.06) continue;
        // white below, buff at the sides of the neck and under the chin, gold above
        const tint = kind === breast ? 1 - 0.55 * sm(0.42, 0.56, uu) * (0.7 + 0.5 * R()) : kind === crown ? mix(sm(0.45, 0.72, front) * (1 - 0.65 * sm(0.52, 0.64, uu)), 0.45 * sm(0.80, 1, front), sm(0.62, 0.72, uu)) * (0.75 + 0.35 * R()) : -sm(0.40, 0.68, blot(uu * 13 + 2.1, v * 8.5)) * (0.75 + 0.25 * R());
        const U = new Float32Array(4), V = new Float32Array(4); let cu = uu, cv = v; const over = Math.exp(-(((uu - 0.20) / 0.09) ** 2 + ((Math.min(v - Math.floor(v), 1 - v + Math.floor(v)) - 0.40) / 0.085) ** 2)), sway = (R() - 0.5) * 0.14 + (v % 1 < 0.5 ? 0 : 0) + over * 0.0; for (let k = 0; k < 4; k++) { U[k] = cu; V[k] = cv; for (let m = 0; m < 6; m++) { cu -= len / 18 * Math.cos(sway) / Math.max(1.5, B.scale(cu, cv, 'perU')); cv += len / 18 * Math.sin(sway) / Math.max(1.5, B.scale(cu, cv, 'perV')); } }
        this.skin.push({ kind, len, seed: R(), tint: Math.min(1, tint), u: U, v: V, pitch: kind === breast ? 0.10 : mix(0.13, 0.13, head), base: 0.05, hw: wide(kind) });
      }
      u += gap / rowU;
    }
    this.skin.sort((a, b) => b.u[0] - a.u[0]);
  }
  /** The face: fine open feathers that stream away from the eyes and down the ridge. */
  private sowDisc() {
    const R = rng(11), kind = kindOf('disc'), pts: [number, number][] = []; for (let tries = 0; tries < 30000 && pts.length < 900; tries++) { const x = (R() - 0.5) * 10.4, y = (R() - 0.5) * 9.8, r = Math.hypot(x, y) / discR(Math.atan2(x, y)); if (r > 0.97) continue; const e = Math.hypot(Math.abs(x) - EYE.x, y - EYE.y); if (e < 0.64) continue; if (Math.abs(x) < 0.25 && y < -2.25 && y > -3.1) continue; if (pts.some((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 < 0.052)) continue; pts.push([x, y]); }
    for (const [x, y] of pts) {
      const s = Math.sign(x) || 1, ex = Math.abs(x) - EYE.x, ey = y - EYE.y, el = Math.hypot(ex, ey), ridge = Math.exp(-((x / 1.0) ** 2)) * sm(-3.2, -1.6, y), r = Math.hypot(x, y) / discR(Math.atan2(x, y)); if (r < 0.62 && !(Math.abs(x) < 0.9 && y < -0.5 && y > -3.3)) continue; // the middle of the face is drawn as felt on the mesh itself
      let dx = ex / el, dy = ey / el; const mid = 1 - sm(0.7, 1.75, Math.abs(x)); dx = mix(dx, 0.05 + 0.22 * Math.abs(x), mid); dy = mix(dy, -1, mid); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; let len = mix(1.2, 2.3, sm(0.8, 3.0, el)) * (0.85 + 0.3 * R()) * (1 - 0.25 * ridge); const over = (l: number) => Math.hypot(x + dx * s * l, y + dy * l) - 0.955 * discR(Math.atan2(x + dx * s * l, y + dy * l)); while (len > 0.5 && over(len) > 0) len -= 0.05;
      // rusty wash in front of each eye, running towards the bill
      const rust = Math.exp(-(((Math.abs(x) - 1.25) / 0.40) ** 2 + ((y + 0.05) / 0.85) ** 2)); this.disc.push({ kind, len, seed: R(), tint: Math.max(0, 1 - 1.15 * rust * (0.7 + 0.6 * R())), x, y, dx: dx * s, dy, rank: el + 2.0 * ridge * 0, hw: wide(kind) });
    }
    this.disc.sort((a, b) => a.rank - b.rank);
  }
  /** The ruff: a tight wall of small stiff feathers round the disc, tan with a brown tip, curling back over the edge of the head. */
  ruff: { a: number; len: number; seed: number; r: number; hw: number; tint: number }[] = [];
  private sowRuff() { const R = rng(3), kind = kindOf('ruff'); for (let r = 0; r < 2; r++) for (let i = 0; i < 150; i++) this.ruff.push({ a: (i + r / 2 + 0.4 * (R() - 0.5)) / 150 * 6.2832, len: 0.62 + 0.14 * R(), seed: R(), r, hw: wide(kind), tint: 0 }); }
  /** Leg feathers sit on the joined surface of belly and thigh, so they start on the belly itself and there is no seam to hide. */
  private sowLegs() { const R = rng(5), kind = kindOf('leg'), rows = 22; for (const side of [1, -1]) for (let r = 0; r < rows; r++) { const t0 = mix(-0.02, 0.95, r / (rows - 1)), n = Math.round(mix(26, 11, Math.pow(r / rows, 0.7))); for (let i = 0; i < n; i++) {
    const a = (i + 0.5 * (r & 1) + 0.6 * (R() - 0.5)) / n * 6.2832, t1 = t0 + 0.04 * (R() - 0.5), len = mix(3.3, 1.0, sm(0.1, 0.9, t0)) * (0.8 + 0.4 * R()), p: V3[] = [], nn: V3[] = [], twist = 0.25 * (R() - 0.5), shag = (0.8 + 0.7 * R()) * (1 + 0.7 * sm(0.2, 1, -Math.cos(a)) * sm(0.35, 0.7, t0)); // longer fringe behind the shank
    for (let k = 0; k < 4; k++) { const t = Math.min(1.10, t1 + k / 3 * len / 7.6), c = legAt(Math.max(0, Math.min(1, t)), side), an = a + twist * k / 3, d: V3 = [Math.sin(an), 0, Math.cos(an)], rr = LEG_R(Math.max(0, Math.min(1, t))); if (t > 1) c[1] -= (t - 1) * 7.6; let q: V3 = [c[0] + d[0] * rr, c[1], c[2] + d[2] * rr]; if (c[1] > 1.6) q = settle(q, 5); const m = c[1] > 1.6 ? outward(q, 1.1) : d, h = mix(-0.10, 0.05, sm(0.05, 0.40, t)) + 0.11 * shag * k / 3 * len * mix(0.35, 1, sm(0.2, 0.5, t0)); p.push([q[0] + m[0] * h, q[1] + m[1] * h, q[2] + m[2] * h]); nn.push(m); }
    this.legs.push({ kind, len, seed: R(), tint: 1, hw: wide(kind), p, n: nn }); } } }
  bridges: Bridge[] = [];
  private sowBridges() { const R = rng(23), scap = kindOf('scap'), back = kindOf('back'), breast = kindOf('breast'), crown = kindOf('crown'), j = (k: number) => k * (R() - 0.5);
    // over the shoulder: from the back out onto the upper wing
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const f = (i + 0.5 * (r & 1) + j(0.3)) / 9; this.bridges.push({ kind: r < 2 ? scap : back, len: mix(6.6, 4.6, r / 3) * (0.9 + 0.2 * R()), seed: R(), tint: 0, hw: 0, u: mix(0.58, 0.34, f), v: mix(0.055, 0.155, r / 3) + j(0.01), open: [mix(0.8, -2.4, r / 3) + j(0.4), mix(-1.5, -9.5, f), 1.5], shut: [mix(9.6, 7.6, r / 3) + j(0.4), mix(-3, -13, f), 1.7], under: false, pull: mix(0.45, 0.8, r / 3) }); }
    // the front of the shoulder, small and close, from the neck's side to the leading edge
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const f = (i + 0.5 * (r & 1) + j(0.3)) / 9; this.bridges.push({ kind: crown, len: mix(3.0, 2.3, f) * (0.9 + 0.2 * R()), seed: R(), tint: 0.12 * R() + 0.35 * f, hw: 0, u: mix(0.60, 0.50, f) + j(0.01), v: mix(0.17, 0.31, f) + 0.012 * r, open: [mix(0.4, -2.2, r / 3) + j(0.3), mix(-0.6, 0.9, f), mix(1.1, -0.1, f)], shut: [mix(2.2, 0.2, r / 3), mix(1.0, -1.6, f), 0.9], under: true, pull: 0.55 }); }
    // the armpit: long white feathers that lie under the open wing and vanish when it shuts
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const f = (i + 0.5 * (r & 1) + j(0.3)) / 9; this.bridges.push({ kind: breast, len: mix(5.4, 4.0, r / 3) * (0.9 + 0.2 * R()), seed: R(), tint: 1, hw: 0, u: mix(0.545, 0.42, f), v: mix(0.29, 0.215, r / 3) + j(0.01), open: [mix(-1.6, -5.2, r / 3) + j(0.4), mix(-0.6, -7.5, f), -0.45], shut: [2, -8, -0.8], under: true, pull: mix(0.80, 0.97, r / 3) }); }
    for (const b of this.bridges) b.hw = wide(b.kind); }

  private greys = new Map<string, number>(); private grey(id: string) { if (!this.greys.size) for (const w of wing(1)) { const a = w.angle * D, x = w.x - Math.sin(a) * w.len * 0.8, y = w.y - Math.cos(a) * w.len * 0.8; this.greys.set(w.id, sm(0.36, 0.60, blot(x * 0.42 + 3.3, y * 0.30 + 1.7) * 0.8 + 0.2 * cell(x, y))); } return this.greys.get(id) ?? 0; }
  private put(kind: number, len: number, hw: number, seed: number, down: number, tint: number, cup: number, below: number) {
    const o = this.count * FF, q = this.count * PF, f = this.f, g = this.g, k = ALL_KINDS[kind]; this.count++; f[o + 3] = kind; f[o + 7] = len * CM; f[o + 11] = hw * CM; f[o + 15] = seed; f[o + 16] = k.barb; f[o + 17] = down; f[o + 18] = 0; f[o + 19] = tint; g[q + 3] = cup / CM; g[q + 11] = kind >= 13 || kind === 12 ? Math.pow(len / k.len, 0.75) : 1; g[q + 7] = below; return o;
  }
  /** Works out all feathers for one pose. Points go in as centimetres and leave as world units. */
  /** How many feathers of each kind, for the page to show and the tests to check. */
  census() { const o: Record<string, number> = {}; for (let i = 0; i < this.count; i++) { const k = ALL_KINDS[this.f[i * FF + 3]].id; o[k] = (o[k] ?? 0) + 1; } return o; }
  build(rig: Rig, stacks: [Stack, Stack], hs: [Float32Array, Float32Array], rs: [Float32Array, Float32Array], part = { wing: true, skin: true, head: true, rest: true }, hot?: [Uint8Array | undefined, Uint8Array | undefined]) {
    this.count = 0; const { f, g, body } = this, S = new Float32Array(6), puff = 1 + 1.9 * rig.ruffle;
    const point = (o: number, k: number, x: number, y: number, z: number) => { f[o + k * 4] = x * CM; f[o + k * 4 + 1] = y * CM; f[o + k * 4 + 2] = z * CM; }, normal = (q: number, k: number, n: V3) => { g[q + k * 4] = n[0]; g[q + k * 4 + 1] = n[1]; g[q + k * 4 + 2] = n[2]; };
    // wings first: they hide most of the body from most sides
    if (!part.wing) this.count = stacks[0].n * 2; else for (const side of [1, -1]) { const sd = side > 0 ? 0 : 1, stack = stacks[sd], h = hs[sd], roll = rs[sd], wr = rig.wing[sd]; this.spine.set(wingBend(wr, (v, d) => body.place(v, d)), sd * 16); for (let i = stack.n - 1; i >= 0; i--) {
      const w = stack.q[i], kd = w.kind === 14 ? EDGE : w.kind, o = this.put(kd, w.len, wide(kd) * side, stack.seed[i], ALL_KINDS[kd].down * (w.row > 1 ? 0.30 : 1), w.row <= 1 ? (w.i >= 10 ? -0.95 : -0.95 * wr.fold * sm(2, 6, w.i)) : (w.kind === 10 || w.kind === 11 || w.kind === 14) ? -this.grey(w.id) * (w.kind === 14 ? 0.8 : 1) : 0, 0, 2);
      const z = 32 + (this.count - 1) * 20, sp = this.spine; sp[z] = w.x; sp[z + 1] = w.y; sp[z + 2] = w.angle * D; for (let k = 0; k < K; k++) { sp[z + 4 + k] = h[i * K + k]; sp[z + 12 + k] = roll[i * K + k]; } f[o + 18] = hot?.[sd]?.[i] ? 0.85 : 0;
    } }
    // body shell: height above the skin grows with distance from the root, so nearer the head always lies on top
    if (!part.skin) this.count += this.skin.length; else for (const s of this.skin) { const o = this.put(s.kind, s.len, s.hw, s.seed, ALL_KINDS[s.kind].down * (1 - sm(0.86, 0.96, s.u[0])), s.tint, s.kind >= 16 || s.kind === 13 ? 0.10 : 0.085, 0), q = (this.count - 1) * PF; let keep = 1; for (let pass = 0; pass < 3; pass++) { let L = 0;
        for (let k = 0; k < 4; k++) { const g = k * keep, i = Math.min(2, Math.floor(g)), t = g - i, x = k / 3 * s.len; body.sample(s.u[i] + (s.u[i + 1] - s.u[i]) * t, s.v[i] + (s.v[i + 1] - s.v[i]) * t, s.base + s.pitch * puff * x * (1 - 0.10 * x / s.len), S, 0, 0.35 + 0.65 * k / 3); point(o, k, S[0], S[1], S[2]); if (k !== 2) normal(q, k === 0 ? 0 : k === 1 ? 2 : 1, [S[3], S[4], S[5]]); if (k) L += Math.hypot(f[o + k * 4] - f[o + k * 4 - 4], f[o + k * 4 + 1] - f[o + k * 4 - 3], f[o + k * 4 + 2] - f[o + k * 4 - 2]); }
        const over = L / (s.len * CM); if (over < 1.15) break; keep /= over; } // skin stretches as the neck turns, feathers do not: stop short along the skin instead
    }
    const toWorld = (x: number, y: number, z: number): V3 => body.onHead([HEAD[0] + x * FACE, HEAD[1] + y * FACE, HEAD[2] + z * FACE]);
    if (!part.head) this.count += this.disc.length + this.ruff.length; else { for (const s of this.disc) { const o = this.put(s.kind, s.len * FACE, s.hw * FACE, s.seed, 0.05, s.tint, 0, 0), q = (this.count - 1) * PF; for (let k = 0; k < 4; k++) { const t = k / 3 * s.len, x = s.x + s.dx * t, y = s.y + s.dy * t, z = dish(x, y) + 0.04 + 0.07 * t * (1 + 1.5 * rig.ruffle), e = 0.15, n = norm([-(dish(x + e, y) - dish(x - e, y)) / (2 * e), -(dish(x, y + e) - dish(x, y - e)) / (2 * e), 1]), p = toWorld(x, y, z); point(o, k, ...p); if (k !== 2) normal(q, k === 0 ? 0 : k === 1 ? 2 : 1, body.onHead(n, true)); } }
    for (const s of this.ruff) { const kd = kindOf('ruff'), o = this.put(kd, s.len, s.hw, s.seed, 0.05, s.tint, 0, 0), q = (this.count - 1) * PF, R0 = discR(s.a), sx = Math.sin(s.a), cy = Math.cos(s.a); for (let k = 0; k < 4; k++) { const t = k / 3, r = R0 * (1.045 - 0.065 * t) + 0.05 * s.r * (1 - t), z = -0.30 + 0.62 * Math.sin(t * 1.5708) + 0.03 * s.r, p = toWorld(sx * r, cy * r, z), an = 0.9 - 0.5 * t, n = body.onHead(norm([sx * Math.sin(an), cy * Math.sin(an), Math.cos(an)]), true); point(o, k, ...p); if (k !== 2) normal(q, k === 0 ? 0 : k === 1 ? 2 : 1, n); } }
    }
    if (!part.rest) { this.count += 12 + this.legs.length + this.bridges.length * 2; return; }
    // tail: twelve feathers stacked from the middle pair down
    const rc = kindOf('rc'), ro = kindOf('ro'); for (let i = 0; i < 6; i++) for (const side of [1, -1]) { const kd = i < 2 ? rc : ro, len = mix(12.4, 11.4, i / 5), o = this.put(kd, len, wide(kd) * -side, 0.13 + i * 0.13 + (side > 0 ? 0.05 : 0), 0.07, i < 2 ? 0 : 0.12 * i, 0.03, 1), q = (this.count - 1) * PF, a = side * (i + 0.5) / 5.5 * mix(5, 48, rig.tail) * D, dn = 41 * D + rig.tailLift, z0 = -(i * 2 + (side > 0 ? 0 : 1)) * 0.05;
      for (let k = 0; k < 4; k++) { const t = k / 3 * len, fw = Math.cos(a) * t, X = side * (0.25 + 0.10 * i) + Math.sin(a) * t, sag = z0 * (1 + 0.6 * t / len) - 0.004 * t * t - 0.012 * X * X * (1 - rig.tail), c = Math.cos(dn), s = Math.sin(dn); point(o, k, ...body.place([X, 6.6 - s * fw + c * sag, -7.4 - c * fw - s * sag])); if (k !== 2) normal(q, k === 0 ? 0 : k === 1 ? 2 : 1, body.place(norm([0.03 * X, c, -s]), true)); } }
    for (const l of this.legs) { const o = this.put(l.kind, l.len, l.hw, l.seed, 0.3, 1, 0.25, 0), q = (this.count - 1) * PF; for (let k = 0; k < 4; k++) { const r = l.p[0], w = 1 + rig.ruffle * 0.05 * k; point(o, k, ...body.carry([l.p[k][0] + (l.p[k][0] - r[0]) * (w - 1), l.p[k][1], l.p[k][2] + (l.p[k][2] - r[2]) * (w - 1)])); if (k !== 2) normal(q, k === 0 ? 0 : k === 1 ? 2 : 1, body.place(l.n[k], true)); } }
    for (const side of [1, -1]) { const wr = rig.wing[side > 0 ? 0 : 1], B = wingBend(wr, (v, d) => body.place(v, d)), mir = (p: V3): V3 => [p[0] * side, p[1], p[2]]; for (const b of this.bridges) {
      const gone = b.under ? 1 - sm(0.30, 0.70, wr.wrap) : 1, len = b.len * mix(0.12, 1, gone), o = this.put(b.kind, len, b.hw * side, b.seed, ALL_KINDS[b.kind].down * 0.3, b.tint, 0.06, 0), q = (this.count - 1) * PF, v = side > 0 ? b.v : 1 - b.v, to: V3 = [mix(b.open[0], b.shut[0], wr.fold), mix(b.open[1], b.shut[1], wr.fold), mix(b.open[2], b.shut[2], wr.fold)], T = mir(bend(B, ...to)), Tx = mir(bend(B, to[0] + 0.5, to[1], to[2])), Ty = mir(bend(B, to[0], to[1] - 0.5, to[2])), wn = norm(cross([Ty[0] - T[0], Ty[1] - T[1], Ty[2] - T[2]], [Tx[0] - T[0], Tx[1] - T[1], Tx[2] - T[2]])), up = side * (b.open[2] < -0.3 ? -1 : 1);
      body.sample(b.u, v, 0.10, S, 0, 0.5); const p0: V3 = [S[0], S[1], S[2]], n0: V3 = [S[3], S[4], S[5]]; body.sample(b.u - len / Math.max(6, body.scale(b.u, v, 'perU')), v, 0.75, S, 0, 1); const along: V3 = [S[0], S[1], S[2]], end = [0, 1, 2].map((c) => mix(along[c], T[c], b.pull)) as V3, d = Math.hypot(end[0] - p0[0], end[1] - p0[1], end[2] - p0[2]) || 1, f1 = len / d;
      const tip = [0, 1, 2].map((c) => p0[c] + (end[c] - p0[c]) * f1) as V3, nT = norm([0, 1, 2].map((c) => mix(n0[c], wn[c] * up, b.pull)) as V3); for (let k = 0; k < 4; k++) { const t = k / 3, rise = 0.16 * len * t * (1 - t) * 1.6; const nk = norm([0, 1, 2].map((c) => mix(n0[c], nT[c], t)) as V3); point(o, k, p0[0] + (tip[0] - p0[0]) * t + nk[0] * rise, p0[1] + (tip[1] - p0[1]) * t + nk[1] * rise, p0[2] + (tip[2] - p0[2]) * t + nk[2] * rise); if (k !== 2) normal(q, k === 0 ? 0 : k === 1 ? 2 : 1, nk); } } }
  }
}
