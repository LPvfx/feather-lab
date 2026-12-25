import '../style.css';
import { createWebGPU } from '../gpu/webgpu';
import { F, FRAME_WORDS, type Engine } from '../gpu/frame';
import { FEATHER_FLOATS } from '../bird/plumage';
import { NU, NV } from '../bird/shape';
import { Camera, ortho } from '../app/camera';
import { clamp, norm, type V3 } from '../app/math';
import { CM, KINDS, packKinds } from './catalogue';

/** A specimen sheet: one of each feather, at true relative size, lying on a flat card. */
const q = new URLSearchParams(location.search), $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const ROWS = innerWidth < innerHeight ? [['p10', 'p5', 'p1', 's4'], ['s8', 'rc', 'ro', 'alula'], ['gpc', 'gsc', 'scap', 'back'], ['breast', 'ruff', 'disc', 'down']] : [['p10', 'p5', 'p1', 's4', 's8', 'rc', 'ro', 'alula'], ['gpc', 'gsc', 'scap', 'back', 'breast', 'ruff', 'disc', 'down']];
const only = q.get('only'), rows = only ? [[only]] : ROWS;
interface Spot { id: number; x: number; y: number; h: number }
function lay() {
  const spots: Spot[] = []; let y = 0, wide = 0; const plan = rows.map((r) => { const ks = r.map((id) => KINDS.findIndex((k) => k.id === id)), h = Math.max(...ks.map((k) => KINDS[k].len)), w = ks.map((k) => Math.max((KINDS[k].out + KINDS[k].inn) * 1.35, 3.4)), W = w.reduce((a, b) => a + b, 0); wide = Math.max(wide, W); return { ks, h, w, W }; });
  for (const r of plan) { const gap = (wide - r.W) / r.ks.length; let x = -wide / 2; r.ks.forEach((k, i) => { x += gap / 2 + r.w[i] / 2; spots.push({ id: k, x: x + (KINDS[k].inn - KINDS[k].out) * 0.55, y: y - (r.h - KINDS[k].len) * 0.5, h: KINDS[k].len }); x += r.w[i] / 2 + gap / 2; }); y -= r.h + 3; }
  return { spots, w: wide, h: -y - 3 };
}
const sheet = lay(), W = Math.max(sheet.w, sheet.h) * CM * 1.4, mid = -sheet.h / 2;
function data() {
  const pos = new Float32Array(NU * NV * 16), nrm = pos.slice(), tan = pos.slice();
  for (let s = 0; s < 4; s++) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = ((s * NV + j) * NU + i) * 4; pos.set([(j / (NV - 1) - 0.5) * W, (0.5 - i / (NU - 1)) * W, 0, 0], k); nrm.set([0, 0, 1, 0], k); tan.set([0, -1, 0, W], k); }
  const skin = new Float32Array(pos.length * 3); skin.set(pos); skin.set(nrm, pos.length); skin.set(tan, pos.length * 2);
  const f = new Float32Array(sheet.spots.length * FEATHER_FLOATS);
  // quill at the bottom, tip at the top: feathers point along -u, so they are turned half way round
  sheet.spots.forEach((p, i) => { const k = KINDS[p.id], L = k.len * CM; f.set([0.5 - ((p.y - k.len - mid) * CM) / W, 0.5 + (p.x * CM) / W, 1, 3, L, Math.max(k.out, k.inn) * 1.3 * CM, Math.PI, 0, W, W, 0.30 + 0.071 * i % 0.9, 1.6, 0, 1, k.barb, k.down, p.id, 0, 0.5, 0.5], i * FEATHER_FLOATS); });
  return { skin, f };
}
async function start() {
  const c = $('#view') as HTMLCanvasElement, e: Engine = await createWebGPU(c, { max: 64, seg: 34, shadow: 1024, sheet: true }), d = data(), n = sheet.spots.length, goals = new Float32Array(n * 4), near = new Uint32Array(n * 4);
  for (let i = 0; i < n; i++) { goals[i * 4] = 1; goals[i * 4 + 3] = 1; near.fill(i, i * 4, i * 4 + 4); }
  e.setSkin(d.skin); e.setRegions(packKinds()); e.setBird({ feathers: d.f, near, count: n }, goals, 1);
  const cam = new Camera(), u = new Float32Array(FRAME_WORDS); cam.tan = Math.tan(0.24); cam.az = 0; cam.el = 0; cam.at = [0, 0, 0]; let full = 1, time = 0;
  const size = () => { const r = clamp(devicePixelRatio || 1, 1, 2); cam.aspect = innerWidth / innerHeight; e.resize(Math.round(innerWidth * r), Math.round(innerHeight * r)); full = Math.max((sheet.h + 3) * CM / 2 / cam.tan, (sheet.w + 1.5) * CM / 2 / cam.tan / cam.aspect); cam.dist = full; cam.snap(); label(); };
  const labels = $('#labels'), tags = sheet.spots.map((s) => { const t = document.createElement('span'); t.textContent = KINDS[s.id].name; labels.append(t); return t; });
  const label = () => { const k = innerHeight / 2 / (cam.now.dist * cam.tan); sheet.spots.forEach((s, i) => { tags[i].style.transform = `translate(${innerWidth / 2 + (s.x * CM - cam.now.at[0]) * k}px, ${innerHeight / 2 - ((s.y - s.h - mid) * CM - cam.now.at[1]) * k + 6}px) translateX(-50%)`; }); };
  const frame = (dt: number, draw = true) => {
    time += dt; const E = 1 - Math.exp(-dt * 12), N = cam.now; if (dt) { N.dist *= Math.pow(cam.dist / N.dist, E); N.at = N.at.map((x, i) => x + (cam.at[i] - x) * E) as V3; }
    cam.pos = [N.at[0], N.at[1], N.dist]; cam.fwd = [0, 0, -1]; cam.right = [1, 0, 0]; cam.up = [0, 1, 0]; const t = cam.tan, a = cam.aspect, nr = N.dist * 0.3, fr = N.dist * 1.5 + 1, z = fr / (fr - nr); u.set([1 / t / a, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -z, -1, -N.at[0] / t / a, -N.at[1] / t, z * N.dist - nr * z, N.dist], F.vp);
    const sun = norm([-0.55, 0.62, 0.72]); u.set(ortho([0, 0, 0], [-sun[0], -sun[1], -sun[2]], W * 0.75, 3), F.svp); u.set([...cam.pos, time], F.cam); u.set([1, 0, 0, t], F.right); u.set([0, 1, 0, a], F.up); u.set([0, 0, -1, 1 / 120], F.fwd); u.set([c.width, c.height, 0, 0], F.res); u.set([...sun, 0.7], F.sun); u.set([0.92, 0.91, 0.89, 0], F.sunCol); u.set([0.29, 0.315, 0.345, 0], F.sky); u.set([0.19, 0.185, 0.18, 0], F.ground); u.set([0, 0, 1, 0], F.gustDir); u.set([9, 9, 9, 0.1], F.touch); u[F.misc + 3] = 24; u[F.gust + 1] = 0.3;
    e.frame(u, [time], draw); label();
  };
  // drag to move, pinch or wheel to zoom
  const pts = new Map<number, [number, number]>(); const unit = () => 2 * cam.dist * cam.tan / innerHeight;
  const zoom = (k: number, x: number, y: number) => { const w = unit(), px = cam.at[0] + (x - innerWidth / 2) * w, py = cam.at[1] - (y - innerHeight / 2) * w; cam.dist = clamp(cam.dist * k, 0.02, full); const w2 = unit(); cam.at = [clamp(px - (x - innerWidth / 2) * w2, -W / 2, W / 2), clamp(py + (y - innerHeight / 2) * w2, -W / 2, W / 2), 0]; if (cam.dist >= full * 0.999) cam.at = [0, 0, 0]; };
  c.onpointerdown = (ev) => { try { c.setPointerCapture(ev.pointerId); } catch { /* synthetic */ } pts.set(ev.pointerId, [ev.clientX, ev.clientY]); };
  c.onpointermove = (ev) => { const p = pts.get(ev.pointerId); if (!p) return; const o = [...pts.entries()].find(([k]) => k !== ev.pointerId)?.[1], w = unit() / pts.size; cam.at = [cam.at[0] - (ev.clientX - p[0]) * w, cam.at[1] + (ev.clientY - p[1]) * w, 0]; if (o) { const a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(ev.clientX - o[0], ev.clientY - o[1]); if (a > 10 && b > 10) zoom(a / b, (ev.clientX + o[0]) / 2, (ev.clientY + o[1]) / 2); } p[0] = ev.clientX; p[1] = ev.clientY; };
  c.onpointerup = c.onpointercancel = (ev) => { pts.delete(ev.pointerId); }; c.onwheel = (ev) => { ev.preventDefault(); zoom(Math.exp(clamp(ev.deltaY, -60, 60) * 0.004), ev.clientX, ev.clientY); };
  for (const t of ['gesturestart', 'touchmove']) document.addEventListener(t, (ev) => ev.preventDefault(), { passive: false });
  addEventListener('resize', size); size(); document.body.classList.add('ready');
  if (q.has('hold')) { (window as unknown as { __fl: object }).__fl = { engine: e, cam, world: { tick: frame, cam, time: 0 } }; return; }
  let last = 0; const loop = (t: number) => { requestAnimationFrame(loop); if (document.hidden) { last = 0; return; } frame(last ? Math.min((t - last) / 1000, 0.05) : 0.016); last = t; }; requestAnimationFrame(loop);
}
start().catch((e) => { $('#sorry').hidden = false; $('#why').textContent = String(e.message ?? e); });
