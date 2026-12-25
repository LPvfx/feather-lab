import type { World, Guide } from './world';
import { SPECIES } from '../bird/species.ts';
import { clamp } from './math.ts';
/** Everything needed to see the same bird: species, settings, camera, then each guide stroke in a few bytes. */
export function makeLink(w: World): string {
  const c = w.cam, b: number[] = [1, w.s.species], u8 = (x: number, a: number, z: number) => b.push(Math.round(clamp((x - a) / (z - a), 0, 1) * 255)), u16 = (x: number, a: number, z: number) => { const v = Math.round(clamp((x - a) / (z - a), 0, 1) * 65535); b.push(v >> 8, v & 255); };
  u8(w.s.wind, 0, 1); u8(w.s.light, 0, 1); u8(w.s.length, 0.4, 2); u8(w.s.curl, -1, 1); u8(w.s.brush, 0, 1); b.push(w.s.tool === 'groom' ? 1 : 0);
  u16(((c.az % 6.2832) + 6.2832) % 6.2832, 0, 6.2832); u16(c.el, -1, 1.5); u16(Math.log(c.dist), -4, 2); for (const x of c.at) u16(x, -2, 2);
  b.push(w.guides.length); for (const g of w.guides) { b.push(g.s); u8(g.len, 0.4, 2); u8(g.curl, -1, 1); u8(g.size, 0, 0.2); b.push(g.pts.length); for (const [u, v] of g.pts) { u8(u, 0, 1); u8(v, 0, 1); } }
  return location.origin + location.pathname + '#' + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function readLink(hash: string, w: World): boolean {
  try {
    const s = atob(hash.replace(/^#/, '').replace(/-/g, '+').replace(/_/g, '/')); if (s.length < 21 || s.charCodeAt(0) !== 1) return false; let i = 1;
    const by = () => { if (i >= s.length) throw new Error('short'); return s.charCodeAt(i++); }, u8 = (a: number, z: number) => a + by() / 255 * (z - a), u16 = (a: number, z: number) => a + (by() * 256 + by()) / 65535 * (z - a);
    const sp = clamp(by(), 0, SPECIES.length - 1), wind = u8(0, 1), light = u8(0, 1), length = u8(0.4, 2), curl = u8(-1, 1), brush = u8(0, 1), tool = by() ? 'groom' as const : 'stroke' as const;
    const az = u16(0, 6.2832), el = u16(-1, 1.5), dist = Math.exp(u16(-4, 2)), at: [number, number, number] = [u16(-2, 2), u16(-2, 2), u16(-2, 2)], guides: Guide[] = [], n = Math.min(by(), 40);
    for (let k = 0; k < n; k++) { const g: Guide = { s: clamp(by(), 0, 3), len: u8(0.4, 2), curl: u8(-1, 1), size: u8(0, 0.2), pts: [] }, m = by(); for (let j = 0; j < m; j++) g.pts.push([u8(0, 1), u8(0, 1)]); if (m > 1) guides.push(g); }
    w.s = { species: sp, wind, light, length, curl, brush, tool }; w.shown.wind = wind; w.shown.light = light; w.guides = guides; Object.assign(w.cam, { az, el: clamp(el, -0.6, 1.25), dist: clamp(dist, 0.045, 3.4), at }); w.cam.snap(); return true;
  } catch { return false; }
}
