import '../style.css';
import { createWebGPU } from '../gpu/webgpu';
import { F, FRAME_WORDS, type Engine } from '../gpu/frame';
import { FEATHER_FLOATS } from '../bird/plumage';
import { NU, NV } from '../bird/shape';
import { Camera, ortho } from '../app/camera';
import { clamp, norm, type V3 } from '../app/math';
import { CM, WING_KINDS as KINDS, packKinds } from './catalogue';
import { bounds, measure, wing } from './wing';

/** The left wing on a flat card, folding from one control. */
const q = new URLSearchParams(location.search), $ = (s: string) => document.querySelector<HTMLElement>(s)!, SPAN = 46, sheet = { w: 45, h: 41 }, W = 84 * CM, C = [-19, -9.5];
let fold = clamp(Number(q.get('fold')) || 0, 0, 1), goal = fold;
function skinCard() {
  const pos = new Float32Array(NU * NV * 16), nrm = pos.slice(), tan = pos.slice();
  for (let s = 0; s < 4; s++) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = ((s * NV + j) * NU + i) * 4; pos.set([(j / (NV - 1) - 0.5) * W, (0.5 - i / (NU - 1)) * W, 0, 0], k); nrm.set([0, 0, 1, 0], k); tan.set([0, -1, 0, W], k); }
  const o = new Float32Array(pos.length * 3); o.set(pos); o.set(nrm, pos.length); o.set(tan, pos.length * 2); return o;
}
function feathers() {
  const w = wing(fold).sort((a, b) => b.z - a.z), f = new Float32Array(w.length * FEATHER_FLOATS), D = Math.PI / 180;
  w.forEach((p, i) => { const k = KINDS[p.kind], h = Math.sin(p.kind * 12.9 + p.i * 78.2 + p.row * 37.7) * 43758.5; f.set([0.5 - ((p.y - C[1]) * CM) / W, 0.5 + ((p.x - C[0]) * CM) / W, 1, 3, p.len * CM, Math.max(k.out, k.inn) * 1.3 * CM, -p.angle * D, p.z, W, W, h - Math.floor(h), 1.6, 0, 1, k.barb, k.down, p.kind, 0, 0.5, 0.5], i * FEATHER_FLOATS); });
  return f;
}
void SPAN;
async function start() {
  const c = $('#view') as HTMLCanvasElement, e: Engine = await createWebGPU(c, { max: 512, seg: 26, shadow: 1024, sheet: true }), f0 = feathers(), n = f0.length / FEATHER_FLOATS, goals = new Float32Array(n * 4), near = new Uint32Array(n * 4);
  for (let i = 0; i < n; i++) { goals[i * 4] = 1; goals[i * 4 + 3] = 1; near.fill(i, i * 4, i * 4 + 4); }
  e.setSkin(skinCard()); e.setRegions(packKinds(KINDS)); e.setBird({ feathers: f0, near, count: n }, goals, 1);
  const cam = new Camera(), u = new Float32Array(FRAME_WORDS); cam.tan = Math.tan(0.24); cam.az = 0; cam.el = 0; cam.at = [0, 0, 0]; let full = 1, time = 0, home: V3 = [0, 0, 0];
  const size = () => { const r = clamp(devicePixelRatio || 1, 1, 2); cam.aspect = innerWidth / innerHeight; e.resize(Math.round(innerWidth * r), Math.round(innerHeight * r)); cam.dist = full = 99; reframe(); cam.snap(); };
  const say = $('#say2'), slide = $('#fold') as HTMLInputElement; slide.value = String(fold); slide.oninput = () => { goal = Number(slide.value); };
  // keep the wing framed as it folds, unless the viewer has zoomed in
  const reframe = () => { const b = bounds(fold), was = full, free = cam.dist < was * 0.98; sheet.w = Math.max(b.w, 24); sheet.h = b.h; full = Math.max(b.h * CM / 2 / cam.tan / 0.86, sheet.w * CM / 2 / cam.tan / cam.aspect); home = [(b.x - C[0]) * CM, (b.y - C[1]) * CM - full * cam.tan * 0.06, 0]; if (!free) { cam.dist = full; cam.at = [...home]; if (q.has('hold')) cam.snap(); } };
  const label = () => { const m = measure(fold); say.textContent = `wrist ${m.wrist.toFixed(0)}\u00b0, reach ${m.reach.toFixed(0)} cm, area ${m.area.toFixed(0)} cm\u00b2`; }; let shown = -1;
  const frame = (dt: number, draw = true) => {
    time += dt; const E = 1 - Math.exp(-dt * 12), N = cam.now; if (dt) { N.dist *= Math.pow(cam.dist / N.dist, E); N.at = N.at.map((x, i) => x + (cam.at[i] - x) * E) as V3; }
    cam.pos = [N.at[0], N.at[1], N.dist]; cam.fwd = [0, 0, -1]; cam.right = [1, 0, 0]; cam.up = [0, 1, 0]; const t = cam.tan, a = cam.aspect, nr = N.dist * 0.3, fr = N.dist * 1.5 + 1, z = fr / (fr - nr); u.set([1 / t / a, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -z, -1, -N.at[0] / t / a, -N.at[1] / t, z * N.dist - nr * z, N.dist], F.vp);
    const sun = norm([-0.55, 0.62, 0.72]); u.set(ortho([0, 0, 0], [-sun[0], -sun[1], -sun[2]], W * 0.75, 3), F.svp); u.set([...cam.pos, time], F.cam); u.set([1, 0, 0, t], F.right); u.set([0, 1, 0, a], F.up); u.set([0, 0, -1, 1 / 120], F.fwd); u.set([c.width, c.height, 0, 0], F.res); u.set([...sun, 0.7], F.sun); u.set([1.18, 1.12, 1.04, 0], F.sunCol); u.set([0.36, 0.39, 0.43, 0], F.sky); u.set([0.19, 0.185, 0.18, 0], F.ground); u.set([0, 0, 1, 0], F.gustDir); u.set([9, 9, 9, 0.1], F.touch); u[F.misc + 3] = 24; u[F.gust + 1] = 0.3;
    if (q.has('hold')) fold = goal; else fold += (goal - fold) * (1 - Math.exp(-dt * 7)); if (Math.abs(fold - shown) > 1e-4) { shown = fold; e.setBird({ feathers: feathers(), near, count: n }, goals, 1); label(); reframe(); }
    e.frame(u, [time], draw);
  };
  // drag to move, pinch or wheel to zoom
  const pts = new Map<number, [number, number]>(); const unit = () => 2 * cam.dist * cam.tan / innerHeight;
  const zoom = (k: number, x: number, y: number) => { const w = unit(), px = cam.at[0] + (x - innerWidth / 2) * w, py = cam.at[1] - (y - innerHeight / 2) * w; cam.dist = clamp(cam.dist * k, 0.02, full); const w2 = unit(); cam.at = [clamp(px - (x - innerWidth / 2) * w2, -W / 2, W / 2), clamp(py + (y - innerHeight / 2) * w2, -W / 2, W / 2), 0]; if (cam.dist >= full * 0.999) cam.at = [...home]; };
  c.onpointerdown = (ev) => { try { c.setPointerCapture(ev.pointerId); } catch { /* synthetic */ } pts.set(ev.pointerId, [ev.clientX, ev.clientY]); };
  c.onpointermove = (ev) => { const p = pts.get(ev.pointerId); if (!p) return; const o = [...pts.entries()].find(([k]) => k !== ev.pointerId)?.[1], w = unit() / pts.size; cam.at = [cam.at[0] - (ev.clientX - p[0]) * w, cam.at[1] + (ev.clientY - p[1]) * w, 0]; if (o) { const a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(ev.clientX - o[0], ev.clientY - o[1]); if (a > 10 && b > 10) zoom(a / b, (ev.clientX + o[0]) / 2, (ev.clientY + o[1]) / 2); } p[0] = ev.clientX; p[1] = ev.clientY; };
  c.onpointerup = c.onpointercancel = (ev) => { pts.delete(ev.pointerId); }; c.onwheel = (ev) => { ev.preventDefault(); zoom(Math.exp(clamp(ev.deltaY, -60, 60) * 0.004), ev.clientX, ev.clientY); };
  for (const t of ['gesturestart', 'touchmove']) document.addEventListener(t, (ev) => { if (!(ev.target as HTMLElement).closest?.('#ctl')) ev.preventDefault(); }, { passive: false });
  // follow the finger anywhere along the control, not only when it lands exactly on the knob
  const ctl = $('#ctl'); let sliding = -1; const slideTo = (x: number) => { const r = slide.getBoundingClientRect(); goal = clamp((x - r.left - 14) / (r.width - 28), 0, 1); slide.value = String(goal); };
  ctl.onpointerdown = (ev) => { ev.preventDefault(); sliding = ev.pointerId; try { ctl.setPointerCapture(ev.pointerId); } catch { /* synthetic */ } slideTo(ev.clientX); };
  ctl.onpointermove = (ev) => { if (ev.pointerId === sliding) slideTo(ev.clientX); }; ctl.onpointerup = ctl.onpointercancel = () => { sliding = -1; };
  addEventListener('resize', size); size(); document.body.classList.add('ready');
  if (q.has('hold')) { (window as unknown as { __fl: object }).__fl = { engine: e, cam, world: { tick: frame, cam, time: 0, set: (x: number) => { goal = x; } } }; return; }
  let last = 0; const loop = (t: number) => { requestAnimationFrame(loop); if (document.hidden) { last = 0; return; } frame(last ? Math.min((t - last) / 1000, 0.05) : 0.016); last = t; }; requestAnimationFrame(loop);
}
start().catch((e) => { $('#sorry').hidden = false; $('#why').textContent = String(e.message ?? e); });
