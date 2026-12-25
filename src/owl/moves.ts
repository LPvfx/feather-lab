import { curve } from '../app/math.ts';
import { GLIDE, type Joints, type WingJ } from './rigmath.ts';
/**
 * How the owl gets from the bind pose, a glide, into each pose: it flares, lands on the post, then does what the pose asks.
 * Every joint has its own keys, because a bird does not move all at once. Angles are radians, lengths centimetres, times seconds.
 * The timing is set by eye against the order of events in a landing, not measured from footage.
 */
type Keys = [number, number][]; type WK = Partial<Record<'fold' | 'roll' | 'sweep' | 'twist' | 'wrap', Keys>>; type BK = Partial<Record<'lean' | 'sink' | 'air' | 'swing' | 'yaw' | 'pitch' | 'roll' | 'tail' | 'tailLift' | 'ruffle' | 'lid', Keys>>;
interface Clip { len: number; L: WK; R: WK; body: BK }
const G = GLIDE.L, late = (k: Keys, d: number): Keys => k.map(([t, v]) => [t > 1.4 ? t + d : t, v]), both = (w: WK, d = 0.06): [WK, WK] => [w, Object.fromEntries(Object.entries(w).map(([k, v]) => [k, late(v as Keys, d)])) as WK];
/** The flare: wings come up and forward with the leading edge raised, braking, then one down-beat as the feet take the post. */
const flare: Required<Omit<WK, 'wrap'>> = { fold: [[0, G.fold], [0.5, 0.10], [0.95, 0.20], [1.3, 0.28]], roll: [[0, G.roll], [0.45, 0.22], [0.78, 0.58], [1.0, 0.30], [1.22, -0.04], [1.45, 0.10]], sweep: [[0, G.sweep], [0.8, 0.22], [1.3, 0.10]], twist: [[0, 0], [0.6, 0.40], [1.1, 0.28], [1.45, 0.06]] };
/** The trunk pitches up out of the glide, the legs swing forward, the feet plant, the knees give and recover. */
const land: BK = { lean: [[0, GLIDE.lean], [0.35, 0.74], [0.9, 0.16], [1.12, 0.03], [1.45, 0.10], [2.1, 0.24]], sink: [[0, GLIDE.sink], [0.5, -7.4], [0.95, -1.4], [1.1, 0.9], [1.42, 0.2], [1.9, 0.4], [2.5, 0]], air: [[0.74, 1], [1.12, 0]], swing: [[0, GLIDE.swing], [0.45, 0.9], [0.9, -0.22], [1.08, 0]],
  tail: [[0, GLIDE.tail], [0.7, 1], [1.3, 0.8], [2.0, 0.15], [2.5, 0]], tailLift: [[0, 0], [0.7, -0.35], [1.2, -0.1], [1.8, 0.04], [2.6, -0.2]] };
const add = (a: Keys, ...b: Keys) => [...a, ...b];
/** Folding away: elbow and wrist close, the shoulder rolls the wing down onto the flank, and a shuffle seats it. */
const shut: WK = { fold: add(flare.fold, [1.8, 0.86], [2.1, 1]), roll: add(flare.roll, [1.85, -0.8], [2.2, -1.38], [2.45, -1.30], [2.75, -1.36]), sweep: add(flare.sweep, [1.9, 0.0], [2.4, 0.03]), twist: add(flare.twist, [1.9, 0]), wrap: [[1.75, 0], [2.25, 1]] };
const [sl, sr] = both(shut);
const CLIPS: Record<string, Clip> = {
  bind: { len: 0.01, L: {}, R: {}, body: {} },
  perched: { len: 3.5, L: sl, R: sr, body: { ...land, ruffle: [[2.15, 0], [2.55, 0.35], [3.2, 0]], yaw: [[2.7, 0], [3.3, -1.85]], roll: [[2.7, 0], [3.4, 0.05]], lid: [[2.75, 0], [2.87, 1], [2.97, 1], [3.15, 0]] } },
  ruffled: { len: 4.2, L: { ...sl, fold: add(sl.fold!, [3.0, 1], [3.5, 0.94]), roll: add(sl.roll!, [3.0, -1.36], [3.5, -1.26]), wrap: add(sl.wrap!, [3.0, 1], [3.45, 0.96]) }, R: { ...sr, fold: add(sr.fold!, [3.0, 1], [3.5, 0.94]), roll: add(sr.roll!, [3.0, -1.36], [3.5, -1.26]), wrap: add(sr.wrap!, [3.0, 1], [3.45, 0.96]) },
    body: { ...land, sink: add(land.sink!, [3.0, 0], [3.6, 0.75]), tail: add(land.tail!, [3.0, 0], [3.6, 0.34]), ruffle: [[2.9, 0], [3.5, 1.1], [4.0, 1]], yaw: [[2.7, 0], [3.3, -0.62]], roll: [[2.9, 0], [3.6, 0.14]], lid: [[3.0, 0], [3.4, 0.85], [4.0, 0.42]] } },
  // one wing comes off the flank, drops, and reaches down and back beside the leg while the tail fans to that side
  stretch: { len: 4.8, L: sl, R: { fold: add(sr.fold!, [3.2, 0.92], [4.1, 0.42], [4.6, 0.34]), roll: add(sr.roll!, [3.1, -1.36], [3.8, -1.22], [4.5, -1.12]), sweep: add(sr.sweep!, [3.2, 0.03], [4.3, -0.72]), twist: sr.twist, wrap: add(sr.wrap!, [3.0, 1], [3.6, 0]) },
    body: { ...land, lean: add(land.lean!, [3.0, 0.24], [4.2, 0.30]), sink: add(land.sink!, [3.0, 0], [4.2, 0.5]), tail: add(land.tail!, [3.3, 0], [4.3, 0.75]), yaw: [[3.0, 0], [3.9, -0.5]], lid: [[3.2, 0], [3.8, 0.55], [4.6, 0.35]] } },
  // wings half open, held forward and down like a tent, body low
  mantle: { len: 3.1, ...(() => { const [L, R] = both({ fold: add(flare.fold, [2.2, 0.38]), roll: add(flare.roll, [2.0, -0.3], [2.5, -0.5]), sweep: add(flare.sweep, [2.2, 0.2]), twist: add(flare.twist, [2.0, 0], [2.6, -0.3]) }); return { L, R }; })(),
    body: { ...land, lean: [[0, GLIDE.lean], [0.35, 0.74], [0.9, 0.16], [1.12, 0.03], [1.45, 0.10], [2.4, 0.34]], sink: [[0, GLIDE.sink], [0.5, -7.4], [0.95, -1.4], [1.1, 0.9], [1.42, 0.2], [2.4, 0.7]], tail: [[0, GLIDE.tail], [0.7, 1], [1.3, 0.8], [2.4, 0.9]], tailLift: [[0, 0], [0.7, -0.35], [1.2, -0.1], [2.2, 0]], ruffle: [[1.6, 0], [2.4, 0.45]], pitch: [[1.8, 0], [2.6, 0.16]], yaw: [[2.4, 0], [3.0, -0.34]] } },
  // on the post with both wings out and raised
  spread: { len: 2.6, ...(() => { const [L, R] = both({ fold: add(flare.fold, [2.0, 0.03]), roll: add(flare.roll, [1.9, 0.30], [2.4, 0.22]), sweep: add(flare.sweep, [2.0, 0.12]), twist: add(flare.twist, [2.0, 0.10]) }, 0.03); return { L, R }; })(),
    body: { ...land, lean: [[0, GLIDE.lean], [0.35, 0.74], [0.9, 0.16], [1.12, 0.03], [1.45, 0.10], [2.2, 0.08]], tail: [[0, GLIDE.tail], [0.7, 1], [1.3, 0.8], [2.2, 0.95]], tailLift: [[0, 0], [0.7, -0.35], [1.2, -0.1], [2.2, 0.1]] } },
};
export const POSES = Object.keys(CLIPS);
const made = new Map<string, Record<string, (t: number) => number>>();
function clip(name: string) { let f = made.get(name); if (!f) { f = {}; const c = CLIPS[name], put = (pre: string, o: object) => { for (const [k, v] of Object.entries(o)) f![pre + k] = curve(v as Keys); }; put('L', c.L); put('R', c.R); put('', c.body); made.set(name, f); } return f; }
export const length = (name: string) => CLIPS[name].len;
/** The whole bird at time t of the move from bind into a pose. */
export function at(name: string, t: number): Joints {
  const f = clip(name), g = (k: string, r: number) => f[k] ? f[k](t) : r, wing = (s: 'L' | 'R'): WingJ => ({ fold: g(s + 'fold', GLIDE[s].fold), roll: g(s + 'roll', GLIDE[s].roll), sweep: g(s + 'sweep', GLIDE[s].sweep), twist: g(s + 'twist', GLIDE[s].twist), wrap: g(s + 'wrap', 0), flex: 0 });
  const o = { L: wing('L'), R: wing('R') } as Joints; for (const k of ['lean', 'sink', 'air', 'swing', 'yaw', 'pitch', 'roll', 'tail', 'tailLift', 'ruffle', 'lid'] as const) o[k] = g(k, GLIDE[k]); return o;
}
export function blend(a: Joints, b: Joints, t: number): Joints {
  const w = (p: WingJ, q: WingJ): WingJ => { const o = { ...p }; for (const k of Object.keys(p) as (keyof WingJ)[]) o[k] = p[k] + (q[k] - p[k]) * t; return o; }, o = { L: w(a.L, b.L), R: w(a.R, b.R) } as Joints; for (const k of ['lean', 'sink', 'air', 'swing', 'yaw', 'pitch', 'roll', 'tail', 'tailLift', 'ruffle', 'lid'] as const) o[k] = a[k] + (b[k] - a[k]) * t; return o;
}
export const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (10 - 15 * x + 6 * x * x); }; // least jerk
/** Plays, rewinds and blends. From one standing pose to another it moves straight across; to and from bind it plays the landing. */
export class Player {
  pose = 'bind'; t = 0; next: string | null = null; way: 'play' | 'back' | 'over' | 'still' = 'still'; private from: Joints | null = null; private over = 0; private span = 1.1;
  state(): Joints { return this.way === 'over' && this.from ? blend(this.from, at(this.pose, length(this.pose)), ease(this.over / this.span)) : at(this.pose, this.t); }
  go(name: string) {
    if (name === this.pose && this.way !== 'back') { if (this.way === 'still' && this.t >= length(name) - 1e-3 && name !== 'bind') this.t = 0; this.way = name === 'bind' ? 'still' : this.way === 'over' ? 'over' : 'play'; return; }
    const a = this.state(), b = at(name, length(name));
    if (a.air < 0.01 && b.air < 0.01) { this.from = a; this.over = 0; this.span = 0.9 + 0.5 * Math.max(Math.abs(a.L.fold - b.L.fold), Math.abs(a.R.fold - b.R.fold)); this.pose = name; this.t = length(name); this.way = 'over'; this.next = null; return; }
    if (this.way === 'over') { this.way = 'still'; } if (this.t < 0.02 || this.pose === 'bind') { this.pose = name; this.t = 0; this.way = name === 'bind' ? 'still' : 'play'; this.next = null; } else { this.next = name; this.way = 'back'; }
  }
  scrub(x: number) { if (this.next) { this.pose = this.next; this.next = null; } this.t = x * length(this.pose); this.way = 'still'; }
  jump(name: string, x = 1) { this.pose = name; this.t = x * length(name); this.way = 'still'; this.next = null; }
  step(dt: number) {
    if (this.way === 'play') { this.t += dt; if (this.t >= length(this.pose)) { this.t = length(this.pose); this.way = 'still'; } }
    else if (this.way === 'back') { this.t -= dt * 1.5; if (this.t <= 0) { this.t = 0; if (this.next && this.next !== 'bind') { this.pose = this.next; this.next = null; this.way = 'play'; } else { this.pose = this.next ?? this.pose; this.next = null; this.way = 'still'; } } }
    else if (this.way === 'over') { this.over += dt; if (this.over >= this.span) this.way = 'still'; }
  }
}
