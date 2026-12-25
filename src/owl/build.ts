import { CM, ALL_KINDS } from './catalogue.ts';
import { Body, NU, NV, PIVOT, headShare } from './body.ts';
import { Coat, FF, PF } from './coat.ts';
import { arm, face, still, under, type View } from './props.ts';
import { HEAD_BIND } from './rigmath.ts';
import { wingFixed } from './wing.ts';
/**
 * Everything on the owl, made once. Nothing here runs again while it moves: the vertex shader poses these numbers (docs/design.md).
 * Feathers come out wings first. Solids are triangles of 14 numbers: position, normal, colour and material, two texture numbers, neck weight, mode.
 */
export const SOLID = 14, MODE = { trunk: 0, head: 1, leg: 2, tail: 3, wing: 4, fixed: 9 };
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, hash = (x: number) => { const v = Math.sin(x * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
/** The neck as it is in the bind pose: weight w of the head's bind pitch about the pivot. Points in world units when k = CM, directions when k = 0. */
function toBind(a: Float32Array, o: number, w: number, k: number) { const t = HEAD_BIND * w, c = Math.cos(t), s = Math.sin(t), y = a[o + 1] - PIVOT[1] * k, z = a[o + 2] - PIVOT[2] * k; a[o + 1] = y * c - z * s + PIVOT[1] * k; a[o + 2] = y * s + z * c + PIVOT[2] * k; }
export interface Owl { feathers: Float32Array; poses: Float32Array; count: number; wings: number; perWing: number; solids: Float32Array; census: Record<string, number> }
export function buildOwl(view: View = 'feathers'): Owl {
  const body = new Body(); body.pose({ yaw: 0, pitch: 0, roll: 0, breath: 0, lean: 0, skin: 'dual' }); const coat = new Coat(body), W = { fold: 0, wrap: 0, lift: 0, sweep: 0, arch: 0, flex: 0 }, none = { n: 0 } as never, z = new Float32Array(0);
  coat.build({ wing: [W, W], tail: 0, ruffle: 0, tailLift: 0 }, [none, none], [z, z], [z, z]);
  const nSkin = coat.skin.length, nHead = coat.disc.length + coat.ruff.length, nBody = nSkin + nHead + 12 + coat.legs.length, fixed = wingFixed().feathers, n = fixed.length, count = n * 2 + nBody, f = new Float32Array(count * FF), g = new Float32Array(count * PF), census: Record<string, number> = {};
  const EDGE = ALL_KINDS.findIndex((k) => k.id === 'edge'), wide = (k: number) => Math.max(ALL_KINDS[k].out, ALL_KINDS[k].inn) * 1.3, grey = (id: string) => (coat as unknown as { grey(id: string): number }).grey(id);
  // wings: fixed weights on the joints, top layer first so hidden pixels are skipped early
  [1, -1].forEach((side, w) => { for (let t = 0; t < n; t++) { const j = n - 1 - t, F = fixed[j], kd = F.kind === 14 ? EDGE : F.kind, K = ALL_KINDS[kd], o = (w * n + t) * FF, q = (w * n + t) * PF; let id = 0; for (const c of F.id) id = id * 31 + c.charCodeAt(0);
    const tint = F.row <= 1 ? (F.i >= 10 ? -0.95 : -0.6 * sm(2, 6, F.i)) : (F.kind === 10 || F.kind === 11 || F.kind === 14) ? -grey(F.id) * (F.kind === 14 ? 0.8 : 1) : 0;
    f.set([F.w[0], F.w[1], F.w[2], kd, F.off0[0], F.off0[1], F.off1[0], F.len[0], F.off1[1], F.ang[0], wide(kd) * side, F.len[1], F.ang[1], F.ang[2], j, hash(id % 9973), K.barb, K.down * (F.row > 1 ? 0.3 : 1), 0, tint], o); g[q + 7] = MODE.wing; g[q + 11] = 1; census[K.id] = (census[K.id] ?? 0) + 1; } });
  // the rest: four points and three normals each, bound to trunk, head, legs or tail
  // outermost first: a feather rooted nearer the head lies over the ones below it, so drawing those first lets hidden pixels be skipped
  const order = Array.from({ length: nBody }, (_, i) => i).sort((a, b) => (a < nSkin && b < nSkin ? coat.skin[b].u[0] - coat.skin[a].u[0] : a - b));
  for (let at = 0; at < nBody; at++) { const i = order[at], o = (n * 2 + at) * FF, q = (n * 2 + at) * PF; f.set(coat.f.subarray(i * FF, i * FF + FF), o); g.set(coat.g.subarray(i * PF, i * PF + PF), q); let mode = MODE.leg, w = 0;
    if (i < nSkin) { mode = MODE.trunk; w = headShare(coat.skin[i].u[0]); } else if (i < nSkin + nHead) { mode = MODE.head; w = 1; } else if (i < nSkin + nHead + 12) { const k = i - nSkin - nHead; mode = MODE.tail; w = -(k & 1 ? -1 : 1) * ((k >> 1) + 0.5) / 5.5; }
    if (mode < 2 && w > 0) { for (let k = 0; k < 4; k++) toBind(f, o + k * 4, w, CM); for (let k = 0; k < 3; k++) toBind(g, q + k * 4, w, 0); }
    f[o + 18] = w; g[q + 7] = mode; const id = ALL_KINDS[f[o + 3]].id; census[id] = (census[id] ?? 0) + 1; }
  // solids: skin, face, eyes, bill, feet and the post
  const parts: [Float32Array, (v: Float32Array, k: number) => [number, number]][] = [
    [under(body, { wing: [W, W], tail: 0, ruffle: 0, tailLift: 0 }, view).subarray(0, (NU * NV * 6 + 2 * (18 - (view === 'feathers' ? 8 : 5)) * 16 * 6) * 12), (v, k) => k < NU * NV * 6 ? [headShare(view === 'feathers' ? v[10] : v[10] / NU), MODE.trunk] : [0, MODE.leg]],
    [face(body, 1, 8), () => [1, MODE.head]], [still(), (v) => [0, v[9] > 2.5 && v[9] < 3.5 ? MODE.fixed : MODE.leg]], [arm(), () => [1, MODE.wing]], [arm(), () => [-1, MODE.wing]]];
  const total = parts.reduce((s, p) => s + p[0].length / 12, 0), solids = new Float32Array(total * SOLID); let at = 0;
  for (const [a, pick] of parts) for (let k = 0; k < a.length / 12; k++) { const v = a.subarray(k * 12, k * 12 + 12), [w, mode] = pick(v, k), o = at++ * SOLID; solids.set(v, o); solids[o + 12] = w; solids[o + 13] = mode; if (mode < 2 && w > 0) { toBind(solids, o, w, CM); toBind(solids, o + 3, w, 0); } }
  return { feathers: f, poses: g, count, wings: n * 2, perWing: n, solids, census };
}
