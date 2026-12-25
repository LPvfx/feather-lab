import '../style.css';
import { createCoatGL } from '../gpu/coatgl';
import { createWebGPU } from '../gpu/webgpu';
import { F, FRAME_WORDS, type Engine } from '../gpu/frame';
import { ortho, project } from '../app/camera';
import { Governor } from '../app/governor';
import { add, clamp, cross, mix, mul, norm, smooth, type V3 } from '../app/math';
import { ALL_KINDS, CM, packKinds } from './catalogue';
import { Body, type Skinning } from './body';
import { Coat, MAX } from './coat';
import measured from './measured.json';
import { face, still, under } from './props';
import { K, resolve, type Method, type Stack } from './resolve';
import { wing } from './wing';

const q = new URLSearchParams(location.search), D = Math.PI / 180, STEPS = 16, $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
interface Look { fold: number; open: number; tail: number; ruffle: number; tailLift: number; frame: number; high: number }
const VIEW: Record<string, [number, number]> = { perched: [-68, 4], ruffled: [-52, 4], mantle: [-58, 9], spread: [-148, 26], bind: [-180, 32] };
/** Poses. `frame` is how many centimetres of bird the picture should hold, `high` where its middle is. */
const LOOKS: Record<string, Look> = {
  perched: { fold: 1, open: 0, tail: 0, ruffle: 0, tailLift: 0, frame: 25, high: 14.4 },
  ruffled: { fold: 0.93, open: 0, tail: 0.35, ruffle: 1, tailLift: 0.10, frame: 28, high: 14.6 },
  mantle: { fold: 0.55, open: 0.7, tail: 0.9, ruffle: 0.45, tailLift: 0.05, frame: 62, high: 14.5 },
  spread: { fold: 0, open: 0.35, tail: 1, ruffle: 0, tailLift: 0.15, frame: 88, high: 15 },
  bind: { fold: 0, open: -0.64, tail: 0.4, ruffle: 0, tailLift: 0, frame: 88, high: 15 },
};
async function start() {
  let c = $<HTMLCanvasElement>('#view'); const phone = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, hold = q.has('hold');
  const body = new Body(), coat = new Coat(body), base = still(), u = new Float32Array(FRAME_WORDS), tan = Math.tan(0.20), gov = new Governor(); let skinning = (q.get('skin') as Skinning) || 'volume', method = (q.get('method') as Method) || 'both', pose = q.get('pose') && LOOKS[q.get('pose')!] ? q.get('pose')! : 'perched', red = q.has('red');
  let e = undefined as unknown as Engine; const boot = async () => { const o = { max: MAX, seg: phone ? 10 : 14, shadow: phone ? 1536 : 2048, sheet: true, coat: true };
    // a canvas that has held one kind of context cannot hold another, so each attempt gets a fresh one
    const fresh = () => { const k = c.cloneNode() as HTMLCanvasElement; c.replaceWith(k); c = k; touch(); }; if (e) { e.destroy(); fresh(); }
    if (q.has('webgl2')) e = createCoatGL(c, o); else try { e = await createWebGPU(c, o); } catch (why) { console.info('WebGPU:', String(why)); fresh(); e = createCoatGL(c, o); } e.setSkin(new Float32Array(64 * 588 * 4)); e.setRegions(packKinds(ALL_KINDS)); e.onLost = () => { setTimeout(() => { boot().then(() => { size(); solid = null; settle = 1; }).catch(fail); }, 300); }; };

  // wing layers, solved at 17 folds in a worker; the quick method stands in until the slower one is ready
  type Layers = { h: Float32Array; r: Float32Array; hit?: Uint8Array }; const store = new Map<string, Layers>(), asked = new Set<string>(), solve = (m: Method, i: number): Layers => { const S = resolve(i / STEPS, m, false).S; const o = { h: S.h, r: S.r }; store.set(m + i, o); return o; };
  const pool = hold && !q.has('pool') ? [] : [0, 1].slice(0, Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1))).map(() => { const w = new Worker(new URL('./solver.ts', import.meta.url), { type: 'module' }); const o = { w, busy: false }; w.onmessage = (ev) => { o.busy = false; store.set(ev.data.key, ev.data); settle = 1; }; return o; });
  const ask = () => { const w = pool.find((p) => !p.busy); if (!w) return; const near = Math.round(clamp(LOOKS[pose].fold, 0, 1) * STEPS), here = Math.round(clamp(now.fold, 0, 1) * STEPS), list = [here, near, ...Array.from({ length: STEPS + 1 }, (_, i) => i).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))]; for (const i of list) { const k = method + i; if (!asked.has(k)) { asked.add(k); w.busy = true; w.w.postMessage({ method, i, steps: STEPS }); return; } } };
  const get = (i: number) => store.get(method + i) ?? (hold && !pool.length ? solve(method, i) : store.get('layers' + i) ?? solve('layers', i)); let settle = 1, solid: Float32Array | null = null;

  const pts = new Map<number, [number, number]>(), unit = () => 2 * dist * tan / innerHeight; let tap = 0, travelled = 0, dist = 2; const open = $('#open'), lab = $('#lab');
  const now: Look = { ...LOOKS[pose] }; for (const k of Object.keys(now) as (keyof Look)[]) if (q.has(k)) now[k] = Number(q.get(k)); const aim: Look = { ...now };
  const head = { yaw: Number(q.get('yaw') ?? 0) * D, pitch: Number(q.get('pitch') ?? 0) * D, roll: 0 }, want = { ...head }, look = { on: q.has('yaw') ? 0 : 1, turn: 0, tilt: 0, next: 5, blink: 3, lid: 0, tour: -1 };
  const go = { az: Number(q.get('az') ?? VIEW[pose][0]) * D, el: Number(q.get('el') ?? VIEW[pose][1]) * D, zoom: Number(q.get('zoom') ?? 1), pan: [0, 0] as [number, number] }, cam = { ...go, pan: [0, 0] as [number, number] }; let time = 0, aspect = 1, first = true, wasFold = -1, wasLid = -1, wasHead = 9, moving = 1;
  const size = () => { if (!e) return; const r = clamp(devicePixelRatio || 1, 1, 2) * gov.scale; aspect = innerWidth / innerHeight; e.resize(Math.max(2, Math.round(innerWidth * r)), Math.max(2, Math.round(innerHeight * r))); }; addEventListener('resize', size); await boot(); size();
  const q0 = wing(0).sort((a, b) => a.z - b.z), n = q0.length, h = new Float32Array(n * K), r = new Float32Array(n * K), stack = { q: q0, n, seed: resolve(0, 'none', false).S.seed } as unknown as Stack;
  /** Owls hold their gaze: the head turns to keep watching the viewer, up to about 140 degrees either way. */
  const gaze = (dt: number) => {
    if (look.tour >= 0) { look.tour += dt; const t = look.tour; want.yaw = (t < 1.6 ? 118 : t < 3.4 ? -118 : 0) * D; want.pitch = 0; want.roll = 0; if (t > 4.6) look.tour = -1; }
    else if (look.on) { const a = Math.atan2(Math.sin(go.az), Math.cos(go.az)), keep = Math.abs(a) > 140 * D && Math.sign(a) !== Math.sign(want.yaw || a) ? Math.sign(want.yaw) * 140 * D : clamp(a, -140 * D, 140 * D); want.yaw = keep + look.turn; want.pitch = clamp(-go.el * 0.55, -0.35, 0.30); want.roll = look.tilt;
      if (!calm && !hold) { look.next -= dt; if (look.next < 0) { const away = Math.random() < 0.5; look.turn = away ? (Math.random() - 0.5) * 0.9 : 0; look.tilt = away && Math.random() < 0.5 ? (Math.random() - 0.5) * 0.5 : 0; look.next = away ? 1.6 + Math.random() * 1.8 : 4 + Math.random() * 6; } } }
    if (!hold) { look.blink -= dt; if (look.blink < 0) look.blink = 3.5 + Math.random() * 5; look.lid = smooth(0.34, 0.20, look.blink) * smooth(0, 0.12, look.blink); }
    const s = hold ? 1 : 1 - Math.exp(-dt * 6.5); let d = 0; for (const k of ['yaw', 'pitch', 'roll'] as const) { const x = (want[k] - head[k]) * s; head[k] += x; d += Math.abs(x); } return d;
  };
  const say = $('#say2'), dbg = $('#debug'); let last = ''; dbg.hidden = !q.has('debug');
  const tell = () => { const m = (measured as Record<string, number[][]>)[method][Math.round(clamp(now.fold, 0, 1) * STEPS)], t = `${m[3].toLocaleString('en-GB')} of ${m[0].toLocaleString('en-GB')} overlapping wing pairs cross. Neck holds ${Math.round(body.neck * 100)}% of its volume, turned ${Math.round(Math.abs(head.yaw) / D)}\u00b0.`; if (t !== last && $('#lab').classList.contains('open')) say.textContent = last = t; if (!dbg.hidden) dbg.textContent = `${gov.fps.toFixed(0)} fps  ${gov.ms.toFixed(1)} ms\n${coat.count} feathers\n${e.kind} ${e.detail}\n${c.width}x${c.height} at ${Math.round(gov.scale * 100)}%, ${gov.note}`; };
  const frame = (dt: number, draw = true) => {
    time += dt; const E = hold ? 1 : 1 - Math.exp(-dt * 3.6); let still0 = 0; for (const k of Object.keys(now) as (keyof Look)[]) { const x = (aim[k] - now[k]) * E; now[k] += x; still0 += Math.abs(x) / (k === 'frame' ? 40 : k === 'high' ? 20 : 1); }
    const turned = gaze(dt), g = clamp(now.fold, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(g)), t = g - i; moving = still0;
    const wings = still0 > 2e-5 || settle > 0.002 || first; if (wings) { const A = get(i), B = get(i + 1), k = first || hold ? 1 : 1 - Math.exp(-dt * 8); settle = settle > 0.99 && !first ? 0.98 : settle * (1 - k); for (let j = 0; j < n * K; j++) { h[j] += (mix(A.h[j], B.h[j], t) - h[j]) * k; r[j] += (mix(A.r[j], B.r[j], t) - r[j]) * k; } if (wasFold !== now.fold) { stack.q = wing(clamp(now.fold, 0, 1)).sort((a, b) => a.z - b.z); wasFold = now.fold; } }
    const breath = calm ? 0 : Math.sin(time * 1.7), hot = red ? store.get(method + Math.round(g))?.hit : undefined; body.pose({ yaw: head.yaw, pitch: head.pitch, roll: head.roll, breath, lean: 0, skin: skinning }); const headMoves = turned > 1e-5 || first || still0 > 2e-5 || wasHead !== head.yaw;
    coat.build(now, stack, h, r, 0, { wing: wings || red, skin: true, head: headMoves, rest: still0 > 2e-5 || first }, hot); e.setQuills!(coat.f, coat.g, coat.count); if (wings || red) e.setSpine!(coat.spine, n * 2);
    if (!solid || headMoves || look.lid !== wasLid) { const a = face(body.head, look.lid), b = !solid || headMoves ? under(body) : null, L = 48 * 64 * 6 * 12; if (!solid || solid.length !== a.length + L + base.length) { const s = new Float32Array(a.length + L + base.length); s.set(b ?? under(body)); s.set(base, L); solid = s; } else if (b) solid.set(b); solid.set(a, L + base.length); e.setSolid(solid); wasLid = look.lid; wasHead = head.yaw; }
    // camera: the picture holds the pose, whatever the shape of the screen
    const s = hold ? 1 : 1 - Math.exp(-dt * 9); cam.az += (go.az - cam.az) * s; cam.el += (go.el - cam.el) * s; cam.zoom += (go.zoom - cam.zoom) * s; cam.pan = [cam.pan[0] + (go.pan[0] - cam.pan[0]) * s, cam.pan[1] + (go.pan[1] - cam.pan[1]) * s];
    const bar = 74 / innerHeight, fit = Math.max(now.frame * CM / 2 / tan / aspect, 36 * CM / 2 / tan / (1 - bar)) * 1.10, d = fit * cam.zoom, ce = Math.cos(cam.el), dir: V3 = [Math.sin(cam.az) * ce, Math.sin(cam.el), Math.cos(cam.az) * ce], fwd = mul(dir, -1), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd), away = smooth(0.35, 1, cam.zoom);
    const mid = add([0, now.high * CM, -4.2 * CM * now.fold], add(mul(right, cam.pan[0]), mul(up, cam.pan[1] - d * tan * bar * away))), pos = add(mid, mul(dir, d)); u.set(project(pos, right, up, fwd, tan, aspect, Math.max(0.02, d * 0.12), d + 6), F.vp);
    const sun = norm(add(add(mul(right, 0.45), [0, 0.95, 0]), mul(dir, 0.55))); u.set(ortho(mul([0, 14, -3], CM), mul(sun, -1), mix(1.15, 0.50, smooth(0.2, 1, now.fold)), 2.2), F.svp);
    u.set([...pos, time], F.cam); u.set([...right, tan], F.right); u.set([...up, aspect], F.up); u.set([...fwd, 1 / 120], F.fwd); u.set([c.width, c.height, 0, red ? 1 : 0], F.res); u.set([...sun, 0.7], F.sun); u.set([1.10, 1.06, 0.98, 0], F.sunCol); u.set([0.40, 0.43, 0.46, 0], F.sky); u.set([0.17, 0.175, 0.13, 0], F.ground); u.set([0, 0, 1, 0], F.gustDir); u.set([9, 9, 9, 0.1], F.touch); u[F.gust + 1] = 0.3;
    e.frame(u, [], draw); first = false; dist = d; tell();
  };

  const home = () => { const [x, y] = VIEW[pose]; go.az = x * D + Math.round((go.az - x * D) / 6.28319) * 6.28319; go.el = y * D; };
  const mark = () => { for (const [a, v] of [['pose', pose], ['method', method], ['skin', skinning]] as const) document.querySelectorAll<HTMLElement>(`[data-${a}]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[a] === v))); $('#red').setAttribute('aria-pressed', String(red)); };
  document.querySelectorAll<HTMLElement>('[data-pose]').forEach((b) => { b.onclick = () => { pose = b.dataset.pose!; Object.assign(aim, LOOKS[pose]); go.zoom = 1; go.pan = [0, 0]; home(); mark(); }; });
  document.querySelectorAll<HTMLElement>('[data-method]').forEach((b) => { b.onclick = () => { method = b.dataset.method as Method; settle = 1; mark(); }; }); document.querySelectorAll<HTMLElement>('[data-skin]').forEach((b) => { b.onclick = () => { skinning = b.dataset.skin as Skinning; wasHead = 9; mark(); }; });
  $('#red').onclick = () => { red = !red; settle = 1; mark(); }; $('#turn').onclick = () => { look.tour = 0; }; open.onclick = () => { const on = lab.classList.toggle('open'); open.setAttribute('aria-expanded', String(on)); last = ''; }; mark();
  // one finger turns the view, two zoom and move, a double tap starts again
  function touch() { c.onpointerdown = (ev) => { if (lab.classList.contains('open') && phone) { lab.classList.remove('open'); open.setAttribute('aria-expanded', 'false'); } try { c.setPointerCapture(ev.pointerId); } catch { /* synthetic */ } pts.set(ev.pointerId, [ev.clientX, ev.clientY]); travelled = 0; };
  c.onpointermove = (ev) => { const p = pts.get(ev.pointerId); if (!p) return; const dx = ev.clientX - p[0], dy = ev.clientY - p[1], o = [...pts.entries()].find(([k]) => k !== ev.pointerId)?.[1]; travelled += Math.abs(dx) + Math.abs(dy);
    if (o) { const a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(ev.clientX - o[0], ev.clientY - o[1]); if (a > 10 && b > 10) zoom(a / b, (ev.clientX + o[0]) / 2, (ev.clientY + o[1]) / 2); go.pan = [go.pan[0] - dx * unit() / 2, go.pan[1] + dy * unit() / 2]; } else { go.az -= dx * 0.0075; go.el = clamp(go.el + dy * 0.005, -0.35, 1.2); } p[0] = ev.clientX; p[1] = ev.clientY; };
  c.onpointerup = c.onpointercancel = (ev) => { pts.delete(ev.pointerId); if (travelled < 8 && !pts.size) { if (ev.timeStamp - tap < 320) { go.zoom = 1; go.pan = [0, 0]; home(); tap = 0; } else tap = ev.timeStamp; } };
  c.onwheel = (ev) => { ev.preventDefault(); zoom(Math.exp(clamp(ev.deltaY, -60, 60) * 0.004), ev.clientX, ev.clientY); }; } touch();
  function zoom(k: number, x: number, y: number) { const z = clamp(go.zoom * k, 0.10, 1.25), w = 2 * dist / Math.max(cam.zoom, 0.05) * tan / innerHeight * (go.zoom - z); go.pan = z >= 0.999 ? [0, 0] : [clamp(go.pan[0] + (x - innerWidth / 2) * w, -1.1, 1.1), clamp(go.pan[1] - (y - innerHeight / 2) * w, -0.6, 0.6)]; go.zoom = z; }
  for (const t of ['gesturestart', 'touchmove']) document.addEventListener(t, (ev) => { if (!(ev.target as HTMLElement).closest?.('#lab')) ev.preventDefault(); }, { passive: false });
  addEventListener('keydown', (ev) => { const k = ev.key; if (k === 'ArrowLeft') go.az += 0.2; else if (k === 'ArrowRight') go.az -= 0.2; else if (k === 'ArrowUp') go.el = clamp(go.el + 0.12, -0.35, 1.2); else if (k === 'ArrowDown') go.el = clamp(go.el - 0.12, -0.35, 1.2); else if (k === '+' || k === '=') zoom(0.85, innerWidth / 2, innerHeight / 2); else if (k === '-') zoom(1.18, innerWidth / 2, innerHeight / 2); else return; ev.preventDefault(); });

  Object.assign(window, { __fl: { get engine() { return e; }, coat, body, now, head, go, cam, look, store, gov, get moving() { return moving; }, ask, world: { tick: frame, time: 0 } } }); if (hold) { document.body.classList.add('ready'); return; }
  let prev = 0; const loop = (t: number) => { requestAnimationFrame(loop); if (document.hidden) { prev = 0; gov.rest(); return; } const ms = prev ? t - prev : 16; prev = t; frame(Math.min(ms / 1000, 0.05)); ask(); if (gov.sample(ms, e)) size(); document.body.classList.add('ready'); }; requestAnimationFrame(loop);
}
const fail = (e: Error) => { document.body.classList.add('failed'); $('#sorry').hidden = false; $('#why').textContent = String(e.message ?? e); }; start().catch(fail);
