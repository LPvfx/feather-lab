import '../style.css';
import { createWebGPU } from '../gpu/webgpu';
import { F, FRAME_WORDS } from '../gpu/frame';
import { FEATHER_FLOATS } from '../bird/plumage';
import { ortho, project } from '../app/camera';
import { add, clamp, cross, mix, mul, norm, type V3 } from '../app/math';
import { CM, WING_KINDS as KINDS, packKinds } from './catalogue';
import { K, report, resolve, type Method, type Stack } from './resolve';
import { bounds, measure, wing } from './wing';
import measured from './measured.json';

/** A barn owl's left wing: fold it, turn it, and compare ways of keeping its feathers from passing through each other. */
const q = new URLSearchParams(location.search), $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!, STEPS = 16, D2R = Math.PI / 180;
let method: Method = (q.get('method') as Method) || 'both', fold = clamp(Number(q.get('fold')) || 0, 0, 1), goal = fold, red = q.has('red'), redNow = 0;
const store = new Map<string, Stack>(), hits = new Map<string, Uint8Array>();
/** Solved poses are kept at 17 folds and blended between. The quick method stands in until the slower one is ready. */
const at = (m: Method, i: number) => { const k = m + i; let s = store.get(k); if (!s) store.set(k, s = resolve(i / STEPS, m, false).S); return s; };
const ready = (m: Method, i: number) => store.get(m + i) ?? (m === 'both' || m === 'contact' ? at('layers', i) : at(m, i));
const n = at('layers', 0).n, feathers = new Float32Array(n * FEATHER_FLOATS), poses = new Float32Array(n * 12), blend = new Float32Array(n * K * 2); let first = true;
function shape(ease: number) {
  const g = fold * STEPS, i = Math.min(STEPS - 1, Math.floor(g)), t = g - i, A = ready(method, i), B = ready(method, i + 1), w = wing(fold).sort((a, b) => a.z - b.z), hot = red ? hits.get(method + Math.round(g)) : undefined;
  // a change of method eases across instead of jumping
  for (let j = 0; j < n * K; j++) { const h = mix(A.h[j], B.h[j], t), r = mix(A.r[j], B.r[j], t); if (first) { blend[j] = h; blend[n * K + j] = r; } else { blend[j] += (h - blend[j]) * ease; blend[n * K + j] += (r - blend[n * K + j]) * ease; } }
  first = false;
  for (let f = 0; f < n; f++) { const p = w[n - 1 - f], src = n - 1 - f, k = KINDS[p.kind], o = f * FEATHER_FLOATS, j = src * K; // top layers first
    feathers.set([p.x * CM, p.y * CM, p.angle * D2R, p.kind, p.len * CM, Math.max(k.out, k.inn) * 1.3 * CM, A.seed[src], k.barb], o); for (let c = 0; c < 8; c++) feathers[o + 8 + c] = blend[j + c] * CM; feathers.set([0, k.down, 0, hot?.[src] ? 0.85 : 0], o + 16);
    for (let c = 0; c < 8; c++) poses[f * 12 + c] = blend[n * K + j + c]; }
}
async function start() {
  const c = $<HTMLCanvasElement>('#view'), phone = matchMedia('(pointer: coarse)').matches, e = await createWebGPU(c, { max: 512, seg: phone ? 18 : 26, shadow: phone ? 1024 : 2048, sheet: true, quills: true });
  e.setSkin(new Float32Array(64 * 588 * 4)); e.setRegions(packKinds(KINDS)); const u = new Float32Array(FRAME_WORDS), tan = Math.tan(0.22);
  const go = { az: -0.10, el: -0.42, zoom: 1, pan: [0, 0] as [number, number] }, now = { az: go.az, el: go.el, zoom: 1, pan: [0, 0] as [number, number], x: 0, y: 0, d: 0 }; let time = 0, aspect = 1, last = '', scale = 1, slow = 0, fps = 0;
  const size = () => { const r = clamp(devicePixelRatio || 1, 1, 2) * scale; aspect = innerWidth / innerHeight; e.resize(Math.round(innerWidth * r), Math.round(innerHeight * r)); };
  const say = $('#say2'), slide = $<HTMLInputElement>('#fold'), tell = () => { const m = measure(fold), r = (measured as Record<string, number[][]>)[method][Math.round(fold * STEPS)]; const t = `${r[1].toLocaleString('en-GB')} of ${r[0].toLocaleString('en-GB')} overlapping pairs cross. Stack volume ${r[2]} cm\u00b3. Wrist ${m.wrist.toFixed(0)}\u00b0.` + (q.has('debug') ? ` ${fps.toFixed(0)} fps, ${n} feathers, ${e.kind}` : ''); if (t !== last) say.textContent = last = t; };
  const mark = () => { document.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === method))); $('#red').setAttribute('aria-pressed', String(red)); };
  document.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => { b.onclick = () => { method = b.dataset.m as Method; mark(); }; }); $('#red').onclick = () => { red = !red; mark(); }; mark(); slide.value = String(fold);
  const frame = (dt: number, draw = true) => {
    time += dt; const E = 1 - Math.exp(-dt * 10), hold = q.has('hold') || !now.d; fold = hold ? goal : fold + (goal - fold) * (1 - Math.exp(-dt * 7)); shape(hold ? 1 : 1 - Math.exp(-dt * 9)); redNow = red ? 1 : 0; e.setQuills!(feathers, poses, n);
    const b = bounds(fold), low = 0.20 + 90 / innerHeight, fit = Math.max(b.w * CM / 2 / tan / aspect * 1.04, b.h * CM / 2 / tan / (1 - low) * 1.02, 0.55), k = hold ? 1 : E; now.az += (go.az - now.az) * k; now.el += (go.el - now.el) * k; now.zoom += (go.zoom - now.zoom) * k; now.pan = [now.pan[0] + (go.pan[0] - now.pan[0]) * k, now.pan[1] + (go.pan[1] - now.pan[1]) * k]; now.x += (b.x * CM - now.x) * k; now.y += (b.y * CM - now.y) * k; now.d += (fit - now.d) * k;
    const d = now.d * now.zoom, ce = Math.cos(now.el), dir: V3 = [Math.sin(now.az) * ce, Math.sin(now.el), Math.cos(now.az) * ce], fwd = mul(dir, -1), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd), target = add([now.x, now.y, 0], add(mul(right, now.pan[0]), mul(up, now.pan[1] - (now.zoom > 0.6 ? d * tan * low * 0.75 : 0)))), pos = add(target, mul(dir, d));
    u.set(project(pos, right, up, fwd, tan, aspect, Math.max(d * 0.15, 0.01), d + 3), F.vp); const sun = norm([-0.50, 0.42, 0.62]); u.set(ortho([now.x, now.y, 0], mul(sun, -1), Math.max(b.w, b.h) * CM * 0.62, 2), F.svp);
    u.set([...pos, time], F.cam); u.set([...right, tan], F.right); u.set([...up, aspect], F.up); u.set([...fwd, 1 / 120], F.fwd); u.set([c.width, c.height, 0, redNow], F.res); u.set([...sun, 0.7], F.sun); u.set([1.42, 1.32, 1.18, 0], F.sunCol); u.set([0.34, 0.38, 0.44, 0], F.sky); u.set([0.15, 0.145, 0.14, 0], F.ground); u.set([0, 0, 1, 0], F.gustDir); u.set([9, 9, 9, 0.1], F.touch); u[F.gust + 1] = 0.3;
    e.frame(u, [], draw); tell();
  };
  // one finger turns, two fingers zoom and move
  const pts = new Map<number, [number, number]>(), unit = () => 2 * now.d * now.zoom * tan / innerHeight;
  c.onpointerdown = (ev) => { try { c.setPointerCapture(ev.pointerId); } catch { /* synthetic */ } pts.set(ev.pointerId, [ev.clientX, ev.clientY]); };
  c.onpointermove = (ev) => { const p = pts.get(ev.pointerId); if (!p) return; const dx = ev.clientX - p[0], dy = ev.clientY - p[1], o = [...pts.entries()].find(([k]) => k !== ev.pointerId)?.[1];
    if (o) { const a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(ev.clientX - o[0], ev.clientY - o[1]); if (a > 10 && b > 10) zoom(a / b, (ev.clientX + o[0]) / 2, (ev.clientY + o[1]) / 2); go.pan = [go.pan[0] - dx * unit() / 2, go.pan[1] + dy * unit() / 2]; } else { go.az = clamp(go.az - dx * 0.006, -1.25, 1.25); go.el = clamp(go.el + dy * 0.006, -1.25, 1.0); } p[0] = ev.clientX; p[1] = ev.clientY; };
  c.onpointerup = c.onpointercancel = (ev) => { pts.delete(ev.pointerId); };
  function zoom(k: number, x: number, y: number) { const z = clamp(go.zoom * k, 0.05, 1), w = 2 * now.d * tan / innerHeight * (go.zoom - z); go.pan = z >= 0.999 ? [0, 0] : [go.pan[0] + (x - innerWidth / 2) * w, go.pan[1] - (y - innerHeight / 2) * w]; go.zoom = z; }
  c.onwheel = (ev) => { ev.preventDefault(); zoom(Math.exp(clamp(ev.deltaY, -60, 60) * 0.004), ev.clientX, ev.clientY); };
  for (const t of ['gesturestart', 'touchmove']) document.addEventListener(t, (ev) => { if (!(ev.target as HTMLElement).closest?.('#ctl')) ev.preventDefault(); }, { passive: false });
  // follow the finger anywhere along the slider, not only when it lands exactly on the knob
  const bar = $('#bar'); let sliding = -1; const slideTo = (x: number) => { const r = slide.getBoundingClientRect(); goal = clamp((x - r.left - 14) / (r.width - 28), 0, 1); slide.value = String(goal); }; slide.oninput = () => { goal = Number(slide.value); };
  bar.onpointerdown = (ev) => { ev.preventDefault(); sliding = ev.pointerId; try { bar.setPointerCapture(ev.pointerId); } catch { /* synthetic */ } slideTo(ev.clientX); }; bar.onpointermove = (ev) => { if (ev.pointerId === sliding) slideTo(ev.clientX); }; bar.onpointerup = bar.onpointercancel = () => { sliding = -1; };
  addEventListener('resize', size); size(); document.body.classList.add('ready');
  /** One slow job at a time between frames: solve the poses nearest to the current fold first. */
  const work = () => { const i0 = Math.round(goal * STEPS); if (red && !hits.has(method + i0) && store.has(method + i0)) { const s = store.get(method + i0)!; hits.set(method + i0, report(s).hit); return true; } for (let r = 0; r <= STEPS; r++) for (const i of [i0 - r, i0 + r]) if (i >= 0 && i <= STEPS && !store.has(method + i)) { at(method, i); return true; } return false; };
  if (q.has('hold')) { while (work()); (window as unknown as { __fl: object }).__fl = { engine: e, world: { tick: (dt: number, dr?: boolean) => { while (work()); frame(dt, dr); }, time: 0 }, set: (m: Method) => { method = m; mark(); } }; return; }
  let prev = 0, acc = 0, cnt = 0, idle = 0; const loop = (t: number) => { requestAnimationFrame(loop); if (document.hidden) { prev = 0; return; } const ms = prev ? t - prev : 16; prev = t; frame(Math.min(ms / 1000, 0.05));
    acc += ms; cnt++; if (acc > 900) { fps = cnt * 1000 / acc; slow = fps < 50 && !idle ? slow + 1 : 0; if (slow >= 2 && scale > 0.55) { scale *= 0.88; slow = 0; size(); } acc = cnt = 0; idle = 0; }
    if (sliding < 0 && !pts.size && work()) idle = 1; }; requestAnimationFrame(loop);
}
start().catch((e) => { $('#sorry').hidden = false; $('#why').textContent = String(e.message ?? e); });
