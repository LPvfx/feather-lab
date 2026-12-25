import { F, FRAME_WORDS, type Engine } from '../gpu/frame.ts';
import { FEATHER_FLOATS, growPlumage, type Plumage } from '../bird/plumage.ts';
import { BODY, NU, NV, SURFS, buildSkin, sample, type Skin } from '../bird/shape.ts';
import { solids } from '../bird/solids.ts';
import { SPECIES, type Region } from '../bird/species.ts';
import { Camera, ortho } from './camera.ts';
import { add, clamp, cross, dot, len, mix, mul, norm, smooth, sub, type V3 } from './math.ts';

export interface Hit { surf: number; u: number; v: number; p: V3; n: V3; t: V3; }
export type Tool = 'stroke' | 'groom';
export interface Settings { species: number; wind: number; light: number; tool: Tool; length: number; curl: number; brush: number; }
export const DEFAULTS: Settings = { species: 0, wind: 0.4, light: 0.62, tool: 'stroke', length: 1, curl: 0, brush: 0.5 };
/** One guide stroke: points on the skin, and what it asked for. Enough to replay a groom from a link. */
export interface Guide { s: number; len: number; curl: number; size: number; pts: [number, number][]; }
const STEP = 1 / 120;

export class World {
  cam = new Camera(); s: Settings = { ...DEFAULTS }; shown = { wind: DEFAULTS.wind, light: DEFAULTS.light, soft: 0.1 };
  time = 0; reduced = false; w = 1; h = 1; plumage!: Plumage; skin!: Skin; goals = new Float32Array(0); guides: Guide[] = [];
  engine: Engine | null = null; onGroomed: (() => void) | null = null;
  private u = new Float32Array(FRAME_WORDS); private left = 0; private live = 0; private want = 3300; private seed = 7;
  private P: V3[] = []; private morph: { from: Float32Array[]; to: Float32Array[]; t: number } | null = null; private change = -1; private changeAt = 0;
  private timed: { at: number; i: number; v: number }[] = []; private solidNow: Float32Array = new Float32Array(0); private regions: Float32Array = new Float32Array(320);
  gust = { front: 9, power: 0, dir: [-1, 0, 0] as V3 };
  finger = { on: false, press: 0, p: [9, 9, 9] as V3, v: [0, 0, 0] as V3, to: null as Hit | null, last: null as Hit | null, r: 0.085 };
  private draft: Guide | null = null; private base: Float32Array | null = null; private reached = new Set<number>(); private axes: Float32Array = new Float32Array(0);

  attach(e: Engine, want: number) { this.engine = e; this.want = want; this.live = this.s.species; this.change = -1; this.build(true); this.replay(true); }

  private build(first: boolean) {
    const sp = SPECIES[this.live], skin = buildSkin(sp.shape); this.skin = skin; this.plumage = growPlumage(sp, skin, this.want, this.seed);
    const n = this.plumage.count, d = this.plumage.data; this.P = []; this.goals = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const o = i * FEATHER_FLOATS, p = sample(skin.pos, d[o + 2], d[o], d[o + 1]); this.P.push([p[0], p[1], p[2]]); this.goals[i * 4] = 1; this.goals[i * 4 + 3] = 1; }
    this.axes = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const o = i * FEATHER_FLOATS, N = sample(skin.nrm, d[o + 2], d[o], d[o + 1]), T = norm(sample(skin.tan, d[o + 2], d[o], d[o + 1]).slice(0, 3) as V3), B = mul(cross([N[0], N[1], N[2]], T), d[o + 2] === 2 ? -1 : 1); this.axes.set([...T, ...B], i * 6); }
    const e = this.engine!; e.setBird({ feathers: d, near: this.plumage.near, count: n }, this.goals, first ? 1 : 0); this.regions = pack(sp.regions); this.regions.set(sp.skin, 300); e.setRegions(this.regions);
    if (first) { e.setSkin(joined(skin)); this.solidNow = solids(sp, skin); e.setSolid(this.solidNow); this.shown.soft = sp.soft; }
  }
  /** Feathers draw in from the tail forward, the body takes its new shape, and new feathers grow. */
  setSpecies(i: number) { this.s.species = i; if (this.change < 0 && i !== this.live) { this.change = 0; this.changeAt = this.time; this.timed.length = 0; for (let k = 0; k < this.plumage.count; k++) this.goals[k * 4 + 3] = 0; this.engine?.setGoals(this.goals, 0, this.plumage.count); } }
  private turnOver() {
    const age = this.time - this.changeAt, e = this.engine!;
    if (this.change === 0 && age > 0.42) {
      const a = [joined(this.skin), this.solidNow]; this.live = this.s.species; const sp = SPECIES[this.live], skin = buildSkin(sp.shape); this.morph = { from: a, to: [joined(skin), solids(sp, skin)], t: 0 }; this.change = 1; this.changeAt = this.time;
    } else if (this.change === 1 && this.morph) {
      const m = this.morph, k = smooth(0, 1, clamp((this.time - this.changeAt) / 0.5, 0, 1)), mixd = m.from.map((f, j) => { const o = new Float32Array(f.length), t = m.to[j]; for (let i = 0; i < f.length; i++) o[i] = f[i] + (t[i] - f[i]) * k; return o; });
      e.setSkin(mixd[0]); this.solidNow = mixd[1]; e.setSolid(mixd[1]);
      if (k >= 1) { this.morph = null; this.change = 2; this.changeAt = this.time; this.build(false); this.replay(true); for (let i = 0; i < this.plumage.count; i++) { const g = this.goals[i * 4 + 3]; this.goals[i * 4 + 3] = 0; const o = i * FEATHER_FLOATS, d = this.plumage.data; this.timed.push({ at: this.time + (1 - Math.min(1, d[o] + (d[o + 2] === BODY ? 0 : 0.2))) * 0.7 + d[o + 10] * 0.15, i, v: g }); } this.timed.sort((x, y) => y.at - x.at); e.setGoals(this.goals, 0, this.plumage.count); }
    } else if (this.change === 2 && this.time - this.changeAt > 0.9) { this.change = -1; if (this.s.species !== this.live) this.setSpecies(this.s.species); }
  }
  get busy() { return this.change >= 0; }

  // ---- finding the skin under a finger
  pick(nx: number, ny: number): Hit | null {
    const o = this.cam.pos, d = this.cam.ray(nx, ny), a = this.skin.pos, ox = o[0], oy = o[1], oz = o[2], dx = d[0], dy = d[1], dz = d[2]; let best = 1e9, hs = 0, hu = 0, hv = 0;
    for (let s = 0; s < SURFS; s++) for (let j = 0; j < NV - 1; j += 2) for (let i = 0; i < NU - 1; i += 3) {
      const A = ((s * NV + j) * NU + i) * 4, B = A + 12, C = A + NU * 8, D = C + 12;
      // most cells are nowhere near the ray
      const mx = a[A] - ox, my = a[A + 1] - oy, mz = a[A + 2] - oz, t0 = mx * dx + my * dy + mz * dz, rx = mx - dx * t0, ry = my - dy * t0, rz = mz - dz * t0; if (rx * rx + ry * ry + rz * rz > 0.02) continue;
      for (let k = 0; k < 2; k++) {
        const P = k ? D : A, Q = k ? C : B, R = k ? B : C, e1x = a[Q] - a[P], e1y = a[Q + 1] - a[P + 1], e1z = a[Q + 2] - a[P + 2], e2x = a[R] - a[P], e2y = a[R + 1] - a[P + 1], e2z = a[R + 2] - a[P + 2];
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det > -1e-12 && det < 1e-12) continue;
        const sx = ox - a[P], sy = oy - a[P + 1], sz = oz - a[P + 2], x = (sx * hx + sy * hy + sz * hz) / det; if (x < 0 || x > 1) continue;
        const cx = sy * e1z - sz * e1y, cy = sz * e1x - sx * e1z, cz = sx * e1y - sy * e1x, y = (dx * cx + dy * cy + dz * cz) / det; if (y < 0 || x + y > 1) continue;
        const t = (e2x * cx + e2y * cy + e2z * cz) / det; if (t > 0.001 && t < best) { best = t; hs = s; hu = (i + 3 * (k ? 1 - x : x)) / (NU - 1); hv = (j + 2 * (k ? 1 - y : y)) / (NV - 1); }
      }
    }
    if (best > 1e8) return null; const n = sample(this.skin.nrm, hs, hu, hv), t = sample(this.skin.tan, hs, hu, hv);
    return { surf: hs, u: hu, v: hv, p: add(o, mul(d, best)), n: norm([n[0], n[1], n[2]]), t: norm([t[0], t[1], t[2]]) };
  }
  private aimAt: [number, number] | null = null;
  /** Where the finger is now. Looked up once per frame, however often the phone reports it. */
  aim(nx: number, ny: number) { this.aimAt = [nx, ny]; }
  touch(nx: number, ny: number) {
    const f = this.finger, h = this.pick(nx, ny); f.r = clamp(this.cam.now.dist * 0.05 * (0.6 + this.s.brush * 0.8), 0.022, 0.11);
    if (h) { if (!f.on || !f.to) { f.p = h.p; f.v = [0, 0, 0]; } f.to = h; f.on = true; } else if (f.on) f.to = null;
    if (this.s.tool === 'groom') this.guide(h);
  }
  release() { if (this.aimAt) { this.touch(...this.aimAt); this.aimAt = null; } this.finger.on = false; if (this.draft) { const g = this.draft; this.draft = null; if (g.pts.length > 1) { if (g.pts.length > 18) g.pts = Array.from({ length: 18 }, (_, i) => g.pts[Math.round(i / 17 * (g.pts.length - 1))]); this.guides.push(g); if (this.guides.length > 40) this.guides.shift(); if (this.base) this.goals.set(this.base); this.base = null; this.apply(g, true); this.engine?.setGoals(this.goals, 0, this.plumage.count); this.onGroomed?.(); } } }
  /** A second finger landed: this was a camera move, not a stroke. */
  cancel() { this.aimAt = null; if (this.draft && this.base) { this.goals.set(this.base); this.engine?.setGoals(this.goals, 0, this.plumage.count); } this.draft = null; this.base = null; this.finger.on = false; this.finger.to = null; }
  blow(dir?: V3) { const v = dir ?? norm(add(mul(this.cam.right, this.cam.right[0] > 0 ? -1 : 1), [0, 0.08, 0])); this.gust = { front: -0.75, power: 1, dir: norm(v) }; }
  blowFrom(nx: number) { this.blow(norm(add(mul(this.cam.right, nx < 0 ? 1 : -1), mul(this.cam.fwd, 0.25)))); }

  // ---- grooming
  private guide(h: Hit | null) {
    if (!h) return; if (!this.draft) { this.base = this.goals.slice(); this.reached.clear(); this.draft = { s: h.surf, len: this.s.length, curl: this.s.curl, size: this.finger.r * 1.25, pts: [] }; }
    const g = this.draft; if (h.surf !== g.s) return; const l = g.pts[g.pts.length - 1]; if (!l) { g.pts.push([h.u, h.v]); return; }
    const p = sample(this.skin.pos, g.s, l[0], l[1]); if (len(sub(h.p, [p[0], p[1], p[2]])) > clamp(this.cam.now.dist * 0.004, 0.003, 0.010) && g.pts.length < 90) { g.pts.push([h.u, h.v]); this.goals.set(this.base!); this.apply(g, false); }
  }
  /** Feathers near a guide turn along it. While drawing, each one also draws in as the finger reaches it and grows straight back out. */
  private apply(g: Guide, now: boolean) {
    const d = this.plumage.data, X = this.axes, pts = g.pts.map(([u, v]) => { const p = sample(this.skin.pos, g.s, u, v); return [p[0], p[1], p[2]] as V3; }), r = g.size, far = r * 1.6, q = this.goals, m = pts.length;
    for (let i = 0; i < this.plumage.count; i++) {
      const o = i * FEATHER_FLOATS; if (d[o + 2] !== g.s) continue; const p = this.P[i]; let best = 1e9, seg = 0;
      for (let k = 0; k < m - 1; k++) { const a = pts[k], b = pts[k + 1], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], t = clamp((px * x + py * y + pz * z) / (x * x + y * y + z * z + 1e-9), 0, 1), e = (px - x * t) ** 2 + (py - y * t) ** 2 + (pz - z * t) ** 2; if (e < best) { best = e; seg = k; } }
      best = Math.sqrt(best); if (best > far) continue; const f = smooth(far, r * 0.45, best); if (f < 0.02) continue;
      const a = pts[Math.max(0, seg - 2)], b = pts[Math.min(m - 1, seg + 3)], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], c = i * 6;
      const ang = clamp(Math.atan2(x * X[c + 3] + y * X[c + 4] + z * X[c + 5], x * X[c] + y * X[c + 1] + z * X[c + 2]), -2.1, 2.1), stiff = d[o + 3] > 2.5 ? 0.22 : 1;
      q[i * 4] = mix(q[i * 4], mix(1, g.len, stiff), f); q[i * 4 + 1] = mix(q[i * 4 + 1], ang * stiff - d[o + 6] * f, f); q[i * 4 + 2] = mix(q[i * 4 + 2], g.curl * 1.5 * stiff, f);
      if (!now && f > 0.25 && !this.reached.has(i)) { this.reached.add(i); this.sprout.push(i); }
    }
    if (!now) { for (const i of this.sprout) { q[i * 4 + 3] = 1 - 0.6; this.timed.push({ at: this.time + 0.06, i, v: 1 }); } if (this.sprout.length) this.timed.sort((x, y) => y.at - x.at); this.sprout.length = 0; this.engine?.setGoals(q, 0, this.plumage.count); }
  }
  private sprout: number[] = [];
  replay(silent = false) { for (const g of this.guides) this.apply(g, true); if (this.guides.length && this.engine) { this.engine.setGoals(this.goals, 0, this.plumage.count); if (silent) this.engine.setBird({ feathers: this.plumage.data, near: this.plumage.near, count: this.plumage.count }, this.goals, this.change === 1 || this.change === 2 ? 0 : 1); } }
  clearGroom() { this.guides = []; for (let i = 0; i < this.plumage.count; i++) { this.goals[i * 4] = 1; this.goals[i * 4 + 1] = 0; this.goals[i * 4 + 2] = 0; } this.engine?.setGoals(this.goals, 0, this.plumage.count); this.onGroomed?.(); }

  resize(w: number, h: number) { this.w = w; this.h = h; this.cam.aspect = w / h; this.engine?.resize(w, h); }

  tick(dt: number, draw = true) {
    const e = this.engine; if (!e) return; const sp = SPECIES[this.live], calm = this.reduced ? 0.35 : 1, ez = 1 - Math.exp(-dt * 4), t0 = this.time;
    this.left = Math.min(this.left + dt, STEP * 8); const times: number[] = []; while (this.left >= STEP) { this.left -= STEP; times.push(t0 + STEP * (times.length + 1)); }
    this.time += dt; this.turnOver(); if (this.aimAt) { this.touch(...this.aimAt); this.aimAt = null; }
    let lo = 1e9, hi = -1; while (this.timed.length && this.timed[this.timed.length - 1].at <= this.time) { const q = this.timed.pop()!; this.goals[q.i * 4 + 3] = q.v; lo = Math.min(lo, q.i); hi = Math.max(hi, q.i + 1); } if (hi > 0) e.setGoals(this.goals, lo, hi);
    const S = this.shown; S.wind += (this.s.wind - S.wind) * ez; S.light += (this.s.light - S.light) * ez; S.soft += (sp.soft - S.soft) * ez;
    // finger: chase the touch point so quick swipes sweep across rather than jump
    const f = this.finger; f.press += ((f.on && f.to && this.s.tool === 'stroke' ? 1 : this.s.tool === 'groom' && f.on ? 0.45 : 0) - f.press) * (1 - Math.exp(-dt * (f.on ? 26 : 9)));
    if (f.to) { const a = 1 - Math.exp(-dt * 30), was = f.p; f.p = f.p.map((x, i) => x + (f.to!.p[i] - x) * a) as V3; const v = mul(sub(f.p, was), 1 / Math.max(dt, 1e-3)), b = 1 - Math.exp(-dt * 22); f.v = f.v.map((x, i) => x + (v[i] * 1.5 - x) * b) as V3; } else f.v = mul(f.v, Math.exp(-dt * 8));
    this.gust.front += dt * (this.reduced ? 0.9 : 1.5); const age = this.gust.front; if (age > 2.4) this.gust.power = 0;
    this.cam.update(dt, this.reduced ? 0 : Math.sin(this.time * 0.23));
    if (!draw && !times.length) return;
    const u = this.u, set = (o: number, x: ArrayLike<number>, w?: number) => { for (let i = 0; i < 3; i++) u[o + i] = x[i]; if (w !== undefined) u[o + 3] = w; }, c = this.cam;
    const l = S.light, sun = norm([mix(0.75, 0.35, l), mix(0.32, 0.95, l), 0.72]), warm = 1 - l;
    u.set(c.vp, F.vp); u.set(ortho([-0.06, 0.02, 0], mul(sun, -1), sp.id === 'macaw' ? 0.95 : 0.66, 2), F.svp);
    set(F.cam, c.pos, this.time); set(F.right, c.right, c.tan); set(F.up, c.up, c.aspect); set(F.fwd, c.fwd, STEP); u[F.res] = this.w; u[F.res + 1] = this.h; u[F.res + 3] = 0;
    set(F.sun, sun, l); set(F.sunCol, [mix(2.5, 2.35, l), mix(1.42, 2.2, l), mix(0.70, 1.95, l)].map((x) => x * mix(0.8, 1.12, l)), 0); set(F.sky, [mix(0.34, 0.60, l), mix(0.40, 0.76, l), mix(0.58, 0.90, l)], 0); set(F.ground, [0.16 + 0.10 * warm, 0.17 + 0.02 * warm, 0.09], 0);
    set(F.wind, norm([-0.86, 0.12, -0.3]), S.wind * calm); set(F.gustDir, this.gust.dir, 0); u[F.gust] = age; u[F.gust + 1] = 0.26; u[F.gust + 2] = this.gust.power * calm * 1.05; 
    set(F.touch, add(f.p, [0, 0, 0]), f.r); set(F.touchV, f.v, f.press);
    u[F.misc + 1] = Math.sin(this.time * 2.1) * (0.8 + 0.2 * Math.sin(this.time * 0.37)); u[F.misc + 2] = S.soft; u[F.look] = 1; u[F.look + 2] = c.now.dist;
    e.frame(u, times, draw);
  }
}
const joined = (s: Skin): Float32Array => { const n = s.pos.length, o = new Float32Array(n * 3); o.set(s.pos); o.set(s.nrm, n); o.set(s.tan, n * 2); return o; };
const pack = (r: Region[]) => { const o = new Float32Array(320); r.forEach((q, i) => o.set([...q.base, q.tipSoft, ...q.mid, q.fringe ?? 0, ...q.tip, q.tipAt, q.bars ?? 0, q.barDark ?? 0, q.vermic ?? 0, q.spot ?? 0, q.film ?? 0, q.gloss ?? 0, 0, 0], i * 20)); return o; };
