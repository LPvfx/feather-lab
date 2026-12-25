import { curve, mix, norm, type V3 } from '../app/math.ts';
import { RING_AT } from './rings.ts';
/**
 * The bird's volumes in the bind pose, as one smooth distance field in centimetres. Nothing here is drawn on the owl. It answers
 * two questions for the other layers: where is the surface once trunk and legs run together, and which way does it face.
 * Trunk and legs are joined with a rounded minimum, so thigh and belly are one surface with no crease between them.
 */
const D = Math.PI / 180, N = 72, R = Array.from({ length: N + 1 }, (_, i) => { const [z, y, tilt, a, b, f] = RING_AT.map((k) => k(i / N)); return { z, y, c: Math.cos(tilt * D), s: Math.sin(tilt * D), a, b, f }; });
/** Down the middle of the leg from inside the belly to the ankle, and how thick it is there with its feathers' skin. */
export const LEG_X = curve([[0, 2.0], [0.5, 2.25], [1, 2.35]]), LEG_Y = curve([[0, 8.0], [0.35, 5.6], [0.7, 3.0], [1, 1.0]]), LEG_Z = curve([[0, -1.9], [0.35, -1.35], [0.7, -0.65], [1, 0.05]]), LEG_R = curve([[0, 2.7], [0.25, 2.25], [0.5, 1.45], [0.75, 0.88], [1, 0.62]]);
export const legAt = (t: number, side: number): V3 => [side * LEG_X(t), LEG_Y(t), LEG_Z(t)];
const smin = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };
function trunk(x: number, y: number, z: number) {
  let best = 1e9, last = 0; for (let i = 0; i <= N; i++) { const r = R[i], along = (z - r.z) * r.c + (y - r.y) * r.s; if (i && (along <= 0) !== (last <= 0)) { const q = R[i - 1], t = last / (last - along), cy = mix(q.y, r.y, t), cz = mix(q.z, r.z, t), c = mix(q.c, r.c, t), s = mix(q.s, r.s, t), up = (y - cy) * c - (z - cz) * s, l = Math.hypot(x, up) || 1e-6, C = up / l, S = x / l, a = mix(q.a, r.a, t), b = mix(mix(q.b, r.b, t), mix(q.f, r.f, t), (1 - C) / 2); best = Math.min(best, (l - 1 / Math.sqrt((S / a) ** 2 + (C / b) ** 2)) * 0.92); } last = along; }
  if (best > 1e8) { const r = R[0]; best = Math.hypot(x, y - r.y, z - r.z) - 1; } return best;
}
function leg(x: number, y: number, z: number, side: number) { let best = 1e9; for (let i = 0; i <= 24; i++) { const t = i / 24, dx = x - side * LEG_X(t), dy = y - LEG_Y(t), dz = z - LEG_Z(t); best = Math.min(best, Math.hypot(dx, dy, dz * (t < 0.6 ? 0.88 : 1)) - LEG_R(t)); } return best; }
/** Signed distance to the joined surface: negative inside. */
export const field = (p: V3) => { const t = trunk(p[0], p[1], p[2]); return p[1] > 12 ? t : smin(t, Math.min(leg(p[0], p[1], p[2], 1), leg(p[0], p[1], p[2], -1)), 3.2); };
export const outward = (p: V3, e = 0.5): V3 => norm([0, 1, 2].map((k) => { const a = [...p] as V3, b = [...p] as V3; a[k] += e; b[k] -= e; return field(a) - field(b); }) as V3);
/** Moves a point onto the joined surface. */
export function settle(p: V3, steps = 6): V3 { let q = p; for (let i = 0; i < steps; i++) { const f = field(q); if (Math.abs(f) < 0.01) break; const n = outward(q, 0.3); q = [q[0] - n[0] * f, q[1] - n[1] * f, q[2] - n[2] * f]; } return q; }
