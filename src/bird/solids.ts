import { add, clamp, cross, len, mix, mul, norm, sub, type V3 } from '../app/math.ts';
import type { Skin } from './shape.ts';
import type { Species } from './species.ts';

/** Eye, bill, legs and branch as triangles. Every species gives the same vertex count, so one can melt into another. */
export function solids(sp: Species, skin: Skin): Float32Array {
  const o: number[] = [], V = (p: V3, n: V3, c: number[], m: number, u: number, v: number) => o.push(...p, ...n, c[0], c[1], c[2], m, u, v);
  const sweep = (na: number, nb: number, f: (a: number, b: number) => V3, col: (a: number, b: number) => number[], m: number, uv: (a: number, b: number, n: V3) => [number, number], out?: (a: number) => V3) => {
    const nrm = (a: number, b: number): V3 => { const e = 0.004, p = f(a, b), da = sub(f(Math.min(1, a + e), b), f(Math.max(0, a - e), b)), db = sub(f(a, b + e), f(a, b - e)); let n = norm(cross(da, db)); if (out) { const q = sub(p, out(a)); if (n[0] * q[0] + n[1] * q[1] + n[2] * q[2] < 0) n = mul(n, -1); if (len(n) < 0.5) n = norm(q); } return n; };
    const put = (i: number, j: number) => { const a = i / na, b = j / nb, n = nrm(a, b); V(f(a, b), n, col(a, b), m, ...uv(a, b, n)); };
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { put(i, j); put(i + 1, j); put(i, j + 1); put(i + 1, j); put(i + 1, j + 1); put(i, j + 1); }
  };
  const TAU = Math.PI * 2, h = skin.head;
  // eyes: v of the uv carries nothing, u carries how squarely a point faces out, which places iris and pupil
  for (const s of [1, -1]) {
    const n: V3 = [h.eyeN[0], h.eyeN[1], h.eyeN[2] * s], c: V3 = add([h.eye[0], h.eye[1], h.eye[2] * s], mul(n, -sp.eyeR * 0.52)), a = norm(cross(n, [0, 1, 0])), b = cross(a, n);
    sweep(10, 20, (u, v) => { const t = u * Math.PI * 0.62, k = v * TAU; return add(c, mul(add(mul(n, Math.cos(t)), add(mul(a, Math.sin(t) * Math.cos(k)), mul(b, Math.sin(t) * Math.sin(k)))), sp.eyeR)); }, () => sp.eye, 2, (_u, _v, m) => [m[0] * n[0] + m[1] * n[1] + m[2] * n[2], 0], () => c);
    // eyelid: a soft ring that seats the eye in the feathers
    const rim = (v: number) => add(c, add(mul(n, sp.eyeR * 0.50), mul(add(mul(a, Math.cos(v * TAU)), mul(b, Math.sin(v * TAU) * 0.94)), sp.eyeR * 0.93)));
    sweep(24, 8, (u, v) => { const o2 = norm(sub(rim(u), add(c, mul(n, sp.eyeR * 0.50)))), t = v * TAU; return add(rim(u), mul(add(mul(o2, Math.cos(t)), mul(n, Math.sin(t))), sp.eyeR * 0.15)); }, () => sp.lid, 1, (u, v) => [u, v], rim);
  }
  // bill: two halves, curved by the species' hook
  const d: V3 = [Math.cos(sp.tilt), -Math.sin(sp.tilt), 0], up: V3 = [-d[1], d[0], 0];
  for (const k of [1, -1]) {
    const L = sp.billLen * (k > 0 ? 1 : 0.9 - 0.32 * sp.billHook), H = sp.billDeep * (k > 0 ? 1 : 0.62 + 0.25 * sp.billHook), W = sp.billDeep * 0.62;
    const mid = (a: number): V3 => add(add(add(h.bill, [sp.out ?? 0, (sp.out ?? 0) * 0.5, 0]), mul(d, a * L - 0.022)), mul(up, (k > 0 ? -sp.billHook * L * 0.78 * a * a : -sp.billHook * L * 0.42 * a * a * 0.8) - 0.004));
    sweep(14, 12, (a, b) => { const r = Math.pow(1 - Math.pow(a, 1.35 + sp.billHook), 0.72), t = b * TAU, c = Math.cos(t), s = Math.sin(t); return add(mid(a), add(mul(up, k * Math.max(c * k * (k > 0 ? 1 : -1) * k, -0.12) * H * r), [0, 0, s * W * r])); },
      (a) => sp.bill.map((x) => x * mix(1, k < 0 && sp.billHook > 0.95 ? 0.07 : 0.8, k < 0 ? 1 : a)), 1, (a, b) => [a, b], mid);
  }
  // legs and toes gripping the branch
  const br = branch(0), R = 0.034;
  for (const s of [1, -1]) {
    const foot: V3 = [br[0] + 0.012 * s * 0.4, br[1], s * 0.052], top: V3 = [-0.035, -0.12, s * 0.05], ank: V3 = [foot[0] - 0.006, foot[1] + R + 0.012, foot[2]];
    const tube = (P: (a: number) => V3, r: (a: number) => number, n = 8) => sweep(n, 7, (a, b) => { const p = P(a), t = norm(sub(P(Math.min(1, a + 0.02)), P(Math.max(0, a - 0.02)))), q = norm(cross(t, Math.abs(t[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), w = cross(t, q), k = b * TAU; return add(p, mul(add(mul(q, Math.cos(k)), mul(w, Math.sin(k))), r(a))); }, (a) => sp.leg.map((x) => x * mix(0.8, 1.05, a)), 1, (a, b) => [a * 3, b], P);
    tube((a) => [mix(top[0], ank[0], a), mix(top[1], ank[1], a), mix(top[2], ank[2], a)], (a) => 0.0085 + 0.003 * a * a, 6);
    for (const [dz, dirn, reach] of [[-0.3, 1, 2.35], [0.02, 1, 2.6], [0.34, 1, 2.35], [0, -1, 2.0]]) tube((a) => { const t = (a * reach - 0.12) * dirn, rr = R + 0.006; return [foot[0] + Math.sin(t) * rr, foot[1] + Math.cos(t) * rr, foot[2] + dz * 0.055 * Math.min(1, a * 1.6)]; }, (a) => 0.0082 * (1 - 0.72 * a * a * a) * (1 + 0.12 * Math.sin(a * 19)), 12);
  }
  sweep(110, 18, (a, b) => { const z = zAt(a), c = branch(z), t = b * TAU, r = R * (1 + 0.10 * Math.sin(z * 9 + 1) + 0.06 * Math.sin(z * 23) + 0.05 * Math.sin(t * 3 + z * 7)); return [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, z]; }, () => [0.11, 0.082, 0.06], 3, (a, b) => [b, a], (a) => branch(zAt(a)));
  return new Float32Array(o);
}
const zAt = (a: number) => mix(-7, 1.3, Math.pow(a, 0.62));
/** The branch runs from close to the viewer to far behind the bird. */
export const branch = (z: number): V3 => [-0.03 + z * 0.16 + 0.02 * Math.sin(z * 2.2), -0.262 + (z > 0 ? -0.022 * z * z : 0.055 * Math.pow(-z, 1.35)) + 0.012 * Math.sin(z * 4), z];
void clamp;
