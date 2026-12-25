import { curve, mix } from '../app/math.ts';
import type { WingRig } from './coat.ts';
/**
 * How the owl gets from the bind pose into each pose. Every joint has its own keys, because a bird does not move all at once.
 * Folding: the wings lift a little, elbow and wrist close while the wing is still held out, the shoulder brings it down to the
 * flank, then a shuffle seats it. Opening runs the other way: shoulder first, then elbow and wrist, primaries last.
 * Every move starts from the bind pose, which sits in the middle of the range so that neither folding nor spreading is a long way.
 * Angles are radians, lengths centimetres, times seconds. The timing is set by eye, not measured from footage.
 */
export interface State { L: WingRig; R: WingRig; lean: number; sink: number; yaw: number; pitch: number; roll: number; tail: number; tailLift: number; ruffle: number; lid: number }
type Keys = [number, number][]; type Side = Partial<Record<'fold' | 'wrap' | 'lift' | 'sweep' | 'arch', Keys>>;
interface Clip { len: number; L: Side; R?: Side; body: Partial<Record<'lean' | 'sink' | 'yaw' | 'pitch' | 'roll' | 'tail' | 'tailLift' | 'ruffle' | 'lid', Keys>> }
/**
 * The bind pose: relaxed and in the middle of every joint's range. Wings out and about 25 degrees down, elbow and wrist softly bent
 * (three eighths folded, which is one of the folds the feather layers are solved at), trunk and head level, tail loosely closed.
 */
const F0 = 0.375, L0 = -0.45, A0 = 0.3, WING = { fold: F0, wrap: 0, lift: L0, sweep: 0, arch: A0 }, REST = { lean: 0, sink: 0, yaw: 0, pitch: 0, roll: 0, tail: 0.18, tailLift: 0, ruffle: 0, lid: 0 };
/** Folding away: elbow and wrist close while the wing is still held off the body, then the shoulder lays it on the flank and a shuffle seats it. */
const close = (o = 0): Side => ({
  fold: [[o + 0.10, F0], [o + 0.50, 0.66], [o + 0.95, 0.97], [o + 1.25, 1]], wrap: [[o + 0.32, 0], [o + 0.82, 0.42], [o + 1.32, 0.97], [o + 1.52, 1], [o + 1.74, 0.95], [o + 2.02, 1]],
  lift: [[0, L0], [o + 0.35, L0 + 0.24], [o + 0.9, -0.2], [o + 1.3, 0]], sweep: [[0, 0], [o + 0.5, 0.10], [o + 1.2, 0]], arch: [[0, A0], [o + 0.5, 0.7], [o + 1.3, 0]] });
const settle = { sink: [[0, 0], [0.40, 0.5], [1.1, 0.10], [1.6, 0.42], [2.2, 0]] as Keys, lean: [[0, 0], [0.45, 0.09], [1.2, -0.03], [1.9, 0]] as Keys };
const CLIPS: Record<string, Clip> = {
  bind: { len: 0.01, L: {}, body: {} },
  perched: { len: 3.1, L: close(0), R: close(0.06), body: { ...settle, tail: [[0, 0.18], [0.6, 0.40], [1.4, 0.22], [1.8, 0]], tailLift: [[0.2, 0], [0.7, -0.10], [1.5, 0.05], [2.0, 0]], ruffle: [[1.15, 0], [1.6, 0.34], [2.4, 0]], yaw: [[2.1, 0], [2.75, -0.98]], roll: [[2.1, 0], [2.8, 0.05]], lid: [[2.15, 0], [2.27, 1], [2.37, 1], [2.55, 0]] } },
  ruffled: { len: 3.8, L: { ...close(0), fold: [[0.10, F0], [0.50, 0.66], [0.95, 0.97], [1.25, 1], [2.1, 1], [2.6, 0.93]], wrap: [[0.32, 0], [0.82, 0.42], [1.32, 0.97], [1.52, 1], [2.1, 1], [2.55, 0.955]] }, R: { ...close(0.06), fold: [[0.16, F0], [0.56, 0.66], [1.01, 0.97], [1.31, 1], [2.1, 1], [2.6, 0.93]], wrap: [[0.38, 0], [0.88, 0.42], [1.38, 0.97], [1.58, 1], [2.1, 1], [2.55, 0.955]] },
    body: { sink: [[0, 0], [0.40, 0.5], [1.1, 0.10], [1.6, 0.3], [2.6, 0.75]], lean: settle.lean, tail: [[0, 0.18], [0.6, 0.40], [1.4, 0.2], [2.0, 0.05], [2.6, 0.34]], tailLift: [[2.0, 0], [2.6, 0.10]], ruffle: [[1.7, 0], [2.45, 1.12], [3.0, 1]], yaw: [[2.3, 0], [2.9, -0.62]], roll: [[2.3, 0], [3.0, 0.14]], pitch: [[2.0, 0], [2.7, 0.06]], lid: [[2.1, 0], [2.5, 0.85], [3.0, 0.42]] } },
  // one wing comes off the flank, drops, and reaches down and back beside the leg while the tail fans to that side
  stretch: { len: 4.4, L: close(0), R: { fold: [[0.10, F0], [0.50, 0.66], [0.95, 0.97], [1.25, 1], [2.5, 0.92], [3.5, 0.20], [4.0, 0.14]], wrap: [[0.32, 0], [0.82, 0.42], [1.32, 0.97], [1.52, 1], [2.0, 1], [2.75, 0.10], [3.0, 0]], lift: [[0, L0], [0.35, L0 + 0.24], [0.9, -0.2], [1.3, 0], [2.0, -0.2], [2.9, -0.95], [3.8, -1.12]], sweep: [[0, 0], [0.5, 0.10], [1.2, 0], [2.2, 0], [3.6, -0.42]], arch: [[0, A0], [0.5, 0.7], [1.3, 0], [2.6, 0], [3.6, 0.5]] },
    body: { sink: [[0, 0], [0.40, 0.5], [1.1, 0.10], [1.9, 0], [3.4, 0.5]], lean: [[0, 0], [0.45, 0.09], [1.2, -0.03], [1.9, 0], [3.4, 0.24]], tail: [[0, 0.18], [0.6, 0.40], [1.5, 0], [2.4, 0], [3.5, 0.75]], tailLift: [[2.2, 0], [3.4, 0.06]], ruffle: [[1.15, 0], [1.6, 0.3], [2.3, 0]], yaw: [[2.2, 0], [3.2, -0.5]], lid: [[2.3, 0], [2.9, 0.55], [4.0, 0.35]] } },
  // wings half open, held forward and down like a tent, body low
  mantle: { len: 2.6, L: { fold: [[0.10, F0], [1.05, 0.56], [1.7, 0.50]], wrap: [[0.25, 0], [1.3, 0.16]], lift: [[0, L0], [0.35, L0 + 0.16], [1.4, -0.70], [1.9, -0.64]], sweep: [[0.2, 0], [1.3, 0.34]], arch: [[0, A0], [1.2, 0.9]] }, R: { fold: [[0.15, F0], [1.10, 0.56], [1.75, 0.50]], wrap: [[0.30, 0], [1.35, 0.16]], lift: [[0, L0], [0.38, L0 + 0.16], [1.45, -0.70], [1.95, -0.64]], sweep: [[0.25, 0], [1.35, 0.34]], arch: [[0, A0], [1.25, 0.9]] },
    body: { sink: [[0, 0], [0.9, 1.0], [1.6, 0.7]], lean: [[0, 0], [1.1, 0.40], [1.8, 0.34]], tail: [[0.2, 0.18], [1.3, 0.95], [1.9, 0.88]], ruffle: [[0.5, 0], [1.5, 0.45]], pitch: [[0.6, 0], [1.6, 0.16]], yaw: [[1.5, 0], [2.1, -0.34]], lid: [[1.5, 0], [1.62, 1], [1.72, 1], [1.9, 0]] } },
  // a dip, then both wings sweep up and out to full stretch
  spread: { len: 2.3, L: { fold: [[0.05, F0], [0.45, 0.46], [1.30, 0]], lift: [[0, L0], [0.45, L0 - 0.10], [1.25, 0.60], [1.8, 0.50]], sweep: [[0.2, 0], [1.3, 0.18]], arch: [[0, A0], [0.5, 0.9], [1.4, 0.35]] }, R: { fold: [[0.05, F0], [0.45, 0.46], [1.32, 0]], lift: [[0, L0], [0.45, L0 - 0.10], [1.27, 0.60], [1.82, 0.50]], sweep: [[0.2, 0], [1.3, 0.18]], arch: [[0, A0], [0.5, 0.9], [1.4, 0.35]] },
    body: { sink: [[0, 0], [0.5, 1.1], [1.2, -0.3], [1.8, 0]], lean: [[0, 0], [0.55, 0.30], [1.4, 0.10]], tail: [[0.1, 0.18], [1.2, 1.05], [1.7, 0.95]], tailLift: [[0.1, 0], [0.6, -0.12], [1.4, 0.16]] } },
};
export const POSES = Object.keys(CLIPS);
const made = new Map<string, { len: number; f: Record<string, (t: number) => number> }>();
function clip(name: string) {
  let m = made.get(name); if (!m) { const c = CLIPS[name], f: Record<string, (t: number) => number> = {}, add = (pre: string, o: object) => { for (const [k, v] of Object.entries(o)) f[pre + k] = curve(v as Keys); }; add('L', c.L); add('R', c.R ?? c.L); add('', c.body); made.set(name, m = { len: c.len, f }); } return m;
}
export const length = (name: string) => clip(name).len;
/** The whole bird at time t of the move from bind into a pose. */
export function at(name: string, t: number): State {
  const { f } = clip(name), g = (k: string, r: number) => f[k] ? f[k](t) : r, wing = (s: string): WingRig => ({ fold: g(s + 'fold', WING.fold), wrap: g(s + 'wrap', WING.wrap), lift: g(s + 'lift', WING.lift), sweep: g(s + 'sweep', WING.sweep), arch: g(s + 'arch', WING.arch), flex: 0 });
  const o = { L: wing('L'), R: wing('R') } as State; for (const k of ['lean', 'sink', 'yaw', 'pitch', 'roll', 'tail', 'tailLift', 'ruffle', 'lid'] as const) o[k] = g(k, REST[k]); return o;
}
export function blend(a: State, b: State, t: number): State {
  const w = (p: WingRig, q: WingRig): WingRig => { const o = { ...p }; for (const k of Object.keys(p) as (keyof WingRig)[]) o[k] = mix(p[k], q[k], t); return o; }, o = { L: w(a.L, b.L), R: w(a.R, b.R) } as State; for (const k of ['lean', 'sink', 'yaw', 'pitch', 'roll', 'tail', 'tailLift', 'ruffle', 'lid'] as const) o[k] = mix(a[k], b[k], t); return o;
}
export const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (10 - 15 * x + 6 * x * x); }; // least jerk
/** Plays, rewinds and blends clips. Poses with folded wings pass straight from one to the other; the rest go by way of bind. */
export class Player {
  pose = 'bind'; t = 0; next: string | null = null; way: 'play' | 'back' | 'over' | 'still' = 'still'; private from: State | null = null; private over = 0;
  state(): State { return this.way === 'over' && this.from ? blend(this.from, at(this.pose, length(this.pose)), ease(this.over / 0.95)) : at(this.pose, this.t); }
  go(name: string) {
    if (name === this.pose && this.way !== 'back') { if (this.t >= length(name) - 1e-3) { this.t = 0; } this.way = 'play'; return; }
    const shut = (s: State) => s.L.fold > 0.9 && s.R.fold > 0.9 && s.R.wrap > 0.9, a = this.state(), b = at(name, length(name));
    if (shut(a) && shut(b)) { this.from = a; this.over = 0; this.pose = name; this.t = length(name); this.way = 'over'; this.next = null; return; }
    if (this.way === 'over') { this.way = 'still'; } if (this.t < 0.02 || this.pose === 'bind') { this.pose = name; this.t = 0; this.way = 'play'; this.next = null; } else { this.next = name; this.way = 'back'; }
  }
  scrub(x: number) { if (this.next) { this.pose = this.next; this.next = null; } this.t = x * length(this.pose); this.way = 'still'; this.next = null; }
  jump(name: string, x = 1) { this.pose = name; this.t = x * length(name); this.way = 'still'; this.next = null; }
  step(dt: number) {
    if (this.way === 'play') { this.t += dt; if (this.t >= length(this.pose)) { this.t = length(this.pose); this.way = 'still'; } }
    else if (this.way === 'back') { this.t -= dt * 1.55; if (this.t <= 0) { this.t = 0; if (this.next) { this.pose = this.next; this.next = null; this.way = 'play'; } else this.way = 'still'; } }
    else if (this.way === 'over') { this.over += dt; if (this.over >= 0.95) this.way = 'still'; }
  }
}
