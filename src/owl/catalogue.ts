/**
 * Every kind of feather on a barn owl, in centimetres.
 * "measured" values are from Bachmann et al. 2007, Frontiers in Zoology 4:23 (Tyto alba pratincola). The rest are estimates
 * chosen to sit between them and to match photographs, and are marked as such.
 */
export const CM = 1 / 44; // world units per centimetre
export interface Kind {
  id: string; name: string; len: number;
  out: number; inn: number;       // mean width of the outer (leading) and inner (trailing) vane
  peak: number;                   // where along the feather the inner vane is widest
  tip: number;                    // 0 pointed .. 1 square
  fringe: number;                 // free barb ends at the inner margin, cm
  barb: number; perCm: number;    // barb angle (radians) and density
  down: number;                   // share of the feather that is loose down
  bars: number; pepper: number; dot: number; // cross bars, grey pencilling, tip spot (1 dark with white centre, 0.4 small dark fleck)
  white: number;                  // how far white spreads over the inner vane from the base
  tone: 'gold' | 'white' | 'ruff' | 'tail' | 'edge' | 'crown';
  loose?: number;                 // barbs that do not hook together, 0..1
  basis: string;
}
const K = (id: string, name: string, len: number, out: number, inn: number, o: Partial<Kind>): Kind => ({ id, name, len, out, inn, peak: 0.6, tip: 0.5, fringe: 0.35, barb: 0.62, perCm: 28.5, down: 0.08, bars: 0, pepper: 0.5, dot: 0, white: 0, tone: 'gold', basis: 'estimated', ...o });
export const KINDS: Kind[] = [
  K('p10', 'Primary 10', 24.5, 0.47, 2.37, { peak: 0.7, tip: 0.42, fringe: 0.345, barb: 0.50, perCm: 33.3, bars: 5, pepper: 0.7, white: 1, down: 0, basis: 'length, vane areas, peak, fringe and barb density measured' }),
  K('p5', 'Primary 5', 22, 0.85, 2.7, { peak: 0.68, tip: 0.60, fringe: 0.30, barb: 0.52, bars: 5, pepper: 0.8, white: 1, down: 0, basis: 'barb density measured, sizes estimated' }),
  K('p1', 'Primary 1', 16.6, 1.10, 2.75, { peak: 0.66, tip: 0.92, fringe: 0.168, barb: 0.55, bars: 4, pepper: 0.95, white: 1, down: 0, basis: 'asymmetry and fringe measured; bars, white and tip from a photographed primary 2, 15.8 cm long' }),
  K('s4', 'Secondary 4', 16, 1.2, 2.75, { peak: 0.6, tip: 0.85, fringe: 0.25, barb: 0.58, bars: 4, pepper: 0.78, white: 1, down: 0, basis: 'barb density measured, sizes estimated' }),
  K('s8', 'Secondary 8', 15.5, 1.15, 2.8, { peak: 0.6, tip: 0.88, fringe: 0.25, barb: 0.60, bars: 4, pepper: 0.78, white: 0.95, down: 0, basis: 'asymmetry measured, length estimated' }),
  K('alula', 'Alula', 8.5, 0.5, 1.3, { peak: 0.55, tip: 0.35, fringe: 0.2, barb: 0.5, bars: 2, pepper: 0.6, white: 0.3 }),
  K('gpc', 'Primary covert', 8.5, 0.8, 1.25, { peak: 0.5, tip: 0.5, fringe: 0.38, barb: 0.55, bars: 1.4, pepper: 0.7, white: 0.35, down: 0.16, basis: 'fringe measured, sizes estimated' }),
  K('gsc', 'Greater covert', 8.5, 1.35, 1.6, { peak: 0.45, tip: 0.62, fringe: 0.5, barb: 0.6, bars: 1.2, pepper: 0.8, dot: 1, white: 0.25, down: 0.22, basis: 'relative width and fringe measured, length estimated' }),
  K('rc', 'Tail, centre', 12.5, 1.75, 1.75, { peak: 0.55, tip: 0.72, fringe: 0.3, barb: 0.55, bars: 4, pepper: 0.55, dot: 0.5, white: 0.1, tone: 'tail', down: 0.07 }),
  K('ro', 'Tail, outer', 12, 0.95, 2.1, { peak: 0.6, tip: 0.55, fringe: 0.3, barb: 0.52, bars: 4, pepper: 0.2, white: 0.85, tone: 'tail', down: 0.07 }),
  K('scap', 'Scapular', 7, 1.2, 1.25, { peak: 0.42, tip: 0.5, fringe: 0.6, barb: 0.55, pepper: 1.25, dot: 1, down: 0.42 }),
  K('back', 'Back', 5, 0.9, 0.9, { peak: 0.42, tip: 0.45, fringe: 0.55, barb: 0.5, pepper: 0.9, dot: 1, down: 0.5 }),
  K('breast', 'Breast', 5, 1.0, 1.0, { peak: 0.45, tip: 0.35, fringe: 1.0, barb: 0.40, perCm: 20, pepper: 0, dot: 0.4, down: 0.5, tone: 'white', loose: 0.6 }),
  K('ruff', 'Ruff', 1.5, 0.20, 0.20, { peak: 0.6, tip: 0.6, fringe: 0.06, barb: 0.42, perCm: 46, pepper: 0, down: 0.15, tone: 'ruff' }),
  K('disc', 'Facial disc', 1.8, 0.30, 0.30, { peak: 0.5, tip: 0.3, fringe: 0.5, barb: 0.26, perCm: 34, pepper: 0, down: 0.05, tone: 'edge' }),
  K('down', 'Down', 2.6, 0.95, 0.95, { peak: 0.5, tip: 0.6, fringe: 0.9, barb: 0.8, perCm: 12, pepper: 0, down: 1, tone: 'white' }),
];
/** Small coverts of the front edge. On the wing these take the facial disc's slot, since the shader table holds sixteen. */
export const EDGE: Kind = K('edge', 'Marginal covert', 2.4, 0.46, 0.46, { peak: 0.45, tip: 0.35, fringe: 0.4, barb: 0.38, pepper: 0.45, dot: 0.4, down: 0.0, tone: 'edge', loose: 0.12 });
/** Head and nape: small, soft, pale gold with a fine dark fleck. Legs: short white bristly feathers down to the toes. */
const CROWN: Kind = K('crown', 'Crown and nape', 2.4, 0.52, 0.52, { peak: 0.5, tip: 0.5, fringe: 0.42, barb: 0.42, pepper: 0.25, dot: 0.4, down: 0.05, tone: 'crown', loose: 0.42 });
const LEG: Kind = K('leg', 'Leg', 1.7, 0.30, 0.30, { peak: 0.5, tip: 0.3, fringe: 0.4, barb: 0.40, perCm: 20, pepper: 0, down: 0.3, tone: 'white', loose: 0.7 });
/** Every kind on the whole owl. */
export const ALL_KINDS = [...KINDS, EDGE, CROWN, LEG];
export const WING_KINDS = KINDS.map((k) => (k.id === 'disc' ? EDGE : k));
export const kind = (id: string) => WING_KINDS.findIndex((k) => k.id === id);
const lin = (h: string) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const TONES = { gold: ['#ddd2c0', '#b57c40', '#97774f'], white: ['#c9c3ba', '#e2dbcf', '#e8e2d8'], ruff: ['#d9c9b0', '#b8884e', '#4a2c16'], crown: ['#cba36c', '#c9995c', '#c39a68'], edge: ['#b98a55', '#b98a55', '#9c8260'], tail: ['#e0d8ca', '#b48a58', '#a08664'] } as const;
/** Packed for `kinds` in plume.wgsl: five vec4s each. */
export function packKinds(kinds = KINDS): Float32Array {
  const o = new Float32Array(20 * 20);
  kinds.forEach((k, i) => { const [a, b, c] = TONES[k.tone].map(lin); o.set([...a, k.fringe * CM, ...b, k.pepper, ...c, k.dot, k.bars, k.white, k.peak, k.tip, k.out * CM, k.inn * CM, k.perCm / CM, k.loose ?? (k.id === 'disc' ? 1 : 0)], i * 20); });
  return o;
}
