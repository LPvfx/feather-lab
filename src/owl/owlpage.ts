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
import { face, still, under, volumes, type View } from './props';
import { Player, POSES, at, length, type State } from './motion';
import { K, resolve, type Method, type Stack } from './resolve';
import { wing } from './wing';

const q = new URLSearchParams(location.search), D = Math.PI / 180, STEPS = 16, $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
/** Where to stand for each pose, in degrees round and up. Upright screens stand further round, so open wings fit. */
const VIEW: Record<string, [number, number]> = { bind: [-30, 13], perched: [-76, 5], ruffled: [-40, 5], stretch: [-74, 7], mantle: [-48, 11], spread: [-30, 7] }, TALL: Record<string, number> = { bind: -24, spread: -22, mantle: -52 };
async function start() {
  let c = $<HTMLCanvasElement>('#view'); const phone = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, hold = q.has('hold');
  const body = new Body(), coat = new Coat(body), base = still(), u = new Float32Array(FRAME_WORDS), tan = Math.tan(0.20), gov = new Governor(); let skinning = (q.get('skin') as Skinning) || 'volume', method = (q.get('method') as Method) || 'both', pose = POSES.includes(q.get('pose') ?? '') ? q.get('pose')! : 'perched', red = q.has('red');
  let e = undefined as unknown as Engine; const boot = async () => { const o = { max: MAX, seg: phone ? 10 : 14, shadow: phone ? 1536 : 2048, sheet: true, coat: true };
    // a canvas that has held one kind of context cannot hold another, so each attempt gets a fresh one
    const fresh = () => { const k = c.cloneNode() as HTMLCanvasElement; c.replaceWith(k); c = k; touch(); }; if (e) { e.destroy(); fresh(); }
    if (q.has('webgl2')) e = createCoatGL(c, o); else try { e = await createWebGPU(c, o); } catch (why) { console.info('WebGPU:', String(why)); fresh(); e = createCoatGL(c, o); } e.setSkin(new Float32Array(64 * 588 * 4)); e.setRegions(packKinds(ALL_KINDS)); e.onLost = () => { setTimeout(() => { boot().then(() => { size(); solid = null; settle = 1; }).catch(fail); }, 300); }; };

  // wing layers, solved at 17 folds in a worker; the quick method stands in until the slower one is ready
  type Layers = { h: Float32Array; r: Float32Array; hit?: Uint8Array }; const store = new Map<string, Layers>(), asked = new Set<string>(), solve = (m: Method, i: number): Layers => { const S = resolve(i / STEPS, m, false).S; const o = { h: S.h, r: S.r }; store.set(m + i, o); return o; };
  const pool = hold && !q.has('pool') ? [] : [0, 1].slice(0, Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1))).map(() => { const w = new Worker(new URL('./solver.ts', import.meta.url), { type: 'module' }); const o = { w, busy: false }; w.onmessage = (ev) => { o.busy = false; store.set(ev.data.key, ev.data); settle = 1; }; return o; });
  const ask = () => { const w = pool.find((p) => !p.busy); if (!w) return; const near = STEPS, here = Math.round(clamp(now.R.fold, 0, 1) * STEPS), list = [here, near, ...Array.from({ length: STEPS + 1 }, (_, i) => i).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))]; for (const i of list) { const k = method + i; if (!asked.has(k)) { asked.add(k); w.busy = true; w.w.postMessage({ method, i, steps: STEPS }); return; } } };
  const get = (i: number) => store.get(method + i) ?? (hold && !pool.length ? solve(method, i) : store.get('layers' + i) ?? solve('layers', i)); let settle = 1, solid: Float32Array | null = null, skinNow: Float32Array | null = null, layerView = (q.get('view') as View) || 'feathers';

  const pts = new Map<number, [number, number]>(), unit = () => 2 * dist * tan / innerHeight; let tap = 0, travelled = 0, dist = 2, sliding = false; const open = $('#open'), lab = $('#lab');
  const play = new Player(); let now: State = at('bind', 0); if (hold || q.has('t')) play.jump(pose, Number(q.get('t') ?? 1)); const force = ['yaw', 'pitch', 'roll', 'lean', 'sink', 'tail', 'ruffle', 'lid'] as const, given = force.filter((k) => q.has(k)); // address options, for tests
  const look = { blink: 3, lid: 0, tour: -1, yaw: 0 }, flex = [0, 1].map(() => ({ x: 0, v: 0, a: 0 })), view = (n: string) => [(innerHeight > innerWidth ? TALL[n] : undefined) ?? VIEW[n][0], VIEW[n][1]];
  const go = { az: Number(q.get('az') ?? view(pose)[0]) * D, el: Number(q.get('el') ?? view(pose)[1]) * D, zoom: Number(q.get('zoom') ?? 1), pan: [0, 0] as [number, number] }, cam = { ...go, pan: [0, 0] as [number, number], wide: 0, high: 14.4, back: 0 }; let time = 0, aspect = 1, first = true, tick = 0, wasLid = -1, stamp = '';
  const size = () => { if (!e) return; const r = clamp(devicePixelRatio || 1, 1, 2) * gov.scale; aspect = innerWidth / innerHeight; e.resize(Math.max(2, Math.round(innerWidth * r)), Math.max(2, Math.round(innerHeight * r))); }; addEventListener('resize', size); await boot(); size();
  const q0 = wing(0).sort((a, b) => a.z - b.z), n = q0.length, seed = resolve(0, 'none', false).S.seed, sides = [0, 1].map(() => ({ h: new Float32Array(n * K), r: new Float32Array(n * K), stack: { q: q0, n, seed } as unknown as Stack, fold: -1 }));
  /** Reads a wing's solved layers at its present fold, blending between the two nearest. */
  const layer = (s: (typeof sides)[0], fold: number, k: number) => { const g = clamp(fold, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(g)), t = g - i, A = get(i), B = get(i + 1); for (let j = 0; j < n * K; j++) { s.h[j] += (A.h[j] + (B.h[j] - A.h[j]) * t - s.h[j]) * k; s.r[j] += (A.r[j] + (B.r[j] - A.r[j]) * t - s.r[j]) * k; } if (s.fold !== fold) { s.stack.q = wing(clamp(fold, 0, 1)).sort((a, b) => a.z - b.z); s.fold = fold; } };
  const say = $('#say2'), dbg = $('#debug'); let last = ''; dbg.hidden = !q.has('debug');
  const tell = () => { const m = (measured as Record<string, number[][]>)[method][Math.round(clamp(now.R.fold, 0, 1) * STEPS)], t = `${m[3].toLocaleString('en-GB')} of ${m[0].toLocaleString('en-GB')} overlapping wing pairs cross. Neck holds ${Math.round(body.neck * 100)}% of its volume, turned ${Math.round(Math.abs(now.yaw) / D)}\u00b0.`; if (t !== last && $('#lab').classList.contains('open')) say.textContent = last = t; if (!dbg.hidden) dbg.textContent = `${gov.fps.toFixed(0)} fps  ${gov.ms.toFixed(1)} ms\n${coat.count} feathers\n${e.kind} ${e.detail}\n${c.width}x${c.height} at ${Math.round(gov.scale * 100)}%, ${gov.note}`; };
  const frame = (dt: number, draw = true) => {
    time += dt; if (!sliding) play.step(dt); now = play.state(); for (const k of given) now[k] = Number(q.get(k)) * (k === 'yaw' || k === 'pitch' || k === 'roll' ? D : 1);
    // the test turn, for comparing neck methods
    if (look.tour >= 0) { look.tour += dt; const w = look.tour, want = w < 1.5 ? 118 * D : w < 3.2 ? -118 * D : now.yaw; look.yaw += (want - look.yaw) * (1 - Math.exp(-dt * 6)); now.yaw = look.yaw; if (w > 4.6) look.tour = -1; } else look.yaw = now.yaw;
    now.pitch -= now.lean * 0.92; // the head stays level while the trunk tips under it
    if (!hold) { look.blink -= dt; if (look.blink < 0) look.blink = 3.5 + Math.random() * 5; look.lid = smooth(0.34, 0.20, look.blink) * smooth(0, 0.12, look.blink); } const lid = Math.max(look.lid, now.lid);
    // feathers trail behind a moving wing and spring back when it stops
    [now.L, now.R].forEach((w, i) => { const f = flex[i], a = w.lift - 1.35 * w.wrap, rate = first || dt <= 0 ? 0 : (a - f.a) / dt; f.a = a; const goal = calm ? 0 : clamp(-rate * 0.0011, -0.0030, 0.0030); for (let k = 0; k < 4; k++) { f.v += ((goal - f.x) * 420 - f.v * 22) * dt / 4; f.x += f.v * dt / 4; } if (goal === 0 && Math.abs(f.x) < 2e-5 && Math.abs(f.v) < 2e-4) { f.x = 0; f.v = 0; } w.flex = f.x; });
    const key = JSON.stringify([now, method, skinning, red, layerView]), moved = key !== stamp || first || settle > 0.002, k = first || hold || settle <= 0.002 ? 1 : 1 - Math.exp(-dt * 8); stamp = key; const fresh = moved || hold || (tick++ & 1) === 0; // at rest only breathing changes, and half the frames are plenty for that
    if (moved) { layer(sides[0], now.L.fold, k); layer(sides[1], now.R.fold, k); } settle = settle > 0.99 && !first ? 0.98 : settle * (1 - k);
    const breath = calm || (hold && !q.has('breath')) ? 0 : Math.sin(time * 1.7), hot = [now.L, now.R].map((w) => red ? store.get(method + Math.round(clamp(w.fold, 0, 1) * STEPS))?.hit : undefined) as [Uint8Array | undefined, Uint8Array | undefined];
    if (fresh) body.pose({ arms: [1 - now.L.wrap, 1 - now.R.wrap], yaw: now.yaw, pitch: now.pitch, roll: now.roll, breath, lean: now.lean, sink: now.sink, skin: skinning });
    const rig = { wing: [now.L, now.R] as [typeof now.L, typeof now.R], tail: now.tail, ruffle: now.ruffle, tailLift: now.tailLift }; if (fresh) coat.build(rig, [sides[0].stack, sides[1].stack], [sides[0].h, sides[1].h], [sides[0].r, sides[1].r], { wing: moved, skin: true, head: moved, rest: moved }, hot); if (moved) e.setSpine!(coat.spine, layerView === 'feathers' ? n * 2 : 0);
    if (fresh) e.setQuills!(coat.f, coat.g, layerView === 'feathers' ? coat.count : 0); if (!solid || moved || lid !== wasLid) { if (!skinNow || moved) skinNow = layerView === 'volumes' ? volumes(body, rig) : under(body, rig, layerView); const a = layerView === 'volumes' ? new Float32Array(0) : face(body, lid), L = skinNow.length; if (!solid || solid.length !== L + base.length + a.length) solid = new Float32Array(L + base.length + a.length); solid.set(skinNow); solid.set(base, L); solid.set(a, L + base.length); e.setSolid(solid); wasLid = lid; }
    // camera: the picture holds the pose, whatever the shape of the screen
    const s = hold || first ? 1 : 1 - Math.exp(-dt * (pts.size ? 9 : 3)); cam.az += (go.az - cam.az) * s; cam.el += (go.el - cam.el) * s; cam.zoom += (go.zoom - cam.zoom) * s; cam.pan = [cam.pan[0] + (go.pan[0] - cam.pan[0]) * s, cam.pan[1] + (go.pan[1] - cam.pan[1]) * s];
    const out = Math.max(1 - now.L.wrap * 0.98, 1 - now.R.wrap * 0.98), bare = 1 - Math.max(now.L.fold, now.R.fold) * 0.35, spanA = Math.abs(Math.cos(go.az)), need = mix(26, 30 + 66 * bare * Math.cos(Math.min(now.L.lift, now.R.lift, 0)) * (0.42 + 0.58 * spanA), clamp(out * 1.15, 0, 1)), ce0 = hold || first ? 1 : 1 - Math.exp(-dt * (need > cam.wide ? 4 : 1.5)); cam.wide += (need - cam.wide) * ce0; const aside = 1 - Math.max(0, 1 - Math.min(now.L.wrap, now.R.wrap)); cam.back += (aside - cam.back) * ce0;
    const bar = 118 / innerHeight, fit = Math.max(cam.wide * CM / 2 / tan / aspect, 36 * CM / 2 / tan / (1 - bar)) * 1.10, d = fit * cam.zoom, ce = Math.cos(cam.el), dir: V3 = [Math.sin(cam.az) * ce, Math.sin(cam.el), Math.cos(cam.az) * ce], fwd = mul(dir, -1), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd), away = smooth(0.35, 1, cam.zoom);
    const mid = add([0, 14.6 * CM, -4.2 * CM * cam.back], add(mul(right, cam.pan[0]), mul(up, cam.pan[1] - d * tan * bar * away))), pos = add(mid, mul(dir, d)); u.set(project(pos, right, up, fwd, tan, aspect, Math.max(0.02, d * 0.12), d + 6), F.vp);
    const half = mix(1.12, 0.50, smooth(0.1, 0.95, Math.min(now.L.wrap, now.R.wrap))), sun = norm([-0.46, 0.78, 0.50]); u.set(ortho(mul([0, 14, -3], CM), mul(sun, -1), half, 2.2), F.svp); u.set(ortho(mul([0, 14, -3], CM), [0, -1, 0], half, 2.2), F.skyVp); u.set([2.3 * CM / half / 2, 0, 0, 0], F.look); // the sky is blurred over about two centimetres
    u.set([...pos, time], F.cam); u.set([...right, tan], F.right); u.set([...up, aspect], F.up); u.set([...fwd, 1 / 120], F.fwd); u.set([c.width, c.height, 0, red ? 1 : 0], F.res); u.set([...sun, 0.7], F.sun); u.set([1.08, 1.01, 0.90, 0], F.sunCol); u.set([0.47, 0.51, 0.56, 0], F.sky); u.set([0.150, 0.150, 0.105, 0], F.ground); u.set([0, 0, 1, 0], F.gustDir); u.set([9, 9, 9, 0.1], F.touch); u[F.gust + 1] = 0.3;
    e.frame(u, [], draw); first = false; dist = d; tell();
  };

  const home = () => { const [x, y] = view(pose); go.az = x * D + Math.round((go.az - x * D) / 6.28319) * 6.28319; go.el = y * D; };
  const mark = () => { for (const [a, v] of [['pose', pose], ['method', method], ['skin', skinning], ['view', layerView]] as const) document.querySelectorAll<HTMLElement>(`[data-${a}]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[a] === v))); $('#red').setAttribute('aria-pressed', String(red)); };
  document.querySelectorAll<HTMLElement>('[data-pose]').forEach((b) => { b.onclick = () => { pose = b.dataset.pose!; play.go(pose); go.zoom = 1; go.pan = [0, 0]; home(); mark(); }; });
  document.querySelectorAll<HTMLElement>('[data-method]').forEach((b) => { b.onclick = () => { method = b.dataset.method as Method; settle = 1; mark(); }; }); document.querySelectorAll<HTMLElement>('[data-skin]').forEach((b) => { b.onclick = () => { skinning = b.dataset.skin as Skinning; mark(); }; });
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => { b.onclick = () => { layerView = b.dataset.view as View; mark(); }; }); $('#red').onclick = () => { red = !red; settle = 1; mark(); }; $('#turn').onclick = () => { look.tour = 0; }; open.onclick = () => { const on = lab.classList.toggle('open'); open.setAttribute('aria-expanded', String(on)); last = ''; }; mark();
  // the timeline: drag it to take the bird from bind to the pose by hand
  const bar = $('#bar'), scrub = $<HTMLInputElement>('#scrub'); let finger = -1; const slide = (x: number) => { const r = scrub.getBoundingClientRect(), v = clamp((x - r.left - 14) / (r.width - 28), 0, 1); scrub.value = String(v); play.scrub(v); };
  bar.onpointerdown = (ev) => { ev.preventDefault(); finger = ev.pointerId; sliding = true; try { bar.setPointerCapture(ev.pointerId); } catch { /* synthetic */ } slide(ev.clientX); }; bar.onpointermove = (ev) => { if (ev.pointerId === finger) slide(ev.clientX); }; bar.onpointerup = bar.onpointercancel = () => { finger = -1; sliding = false; }; scrub.oninput = () => { play.scrub(Number(scrub.value)); };
  // one finger turns the view, two zoom and move, a double tap starts again
  function touch() { c.onpointerdown = (ev) => { if (lab.classList.contains('open') && phone) { lab.classList.remove('open'); open.setAttribute('aria-expanded', 'false'); } try { c.setPointerCapture(ev.pointerId); } catch { /* synthetic */ } pts.set(ev.pointerId, [ev.clientX, ev.clientY]); travelled = 0; };
  c.onpointermove = (ev) => { const p = pts.get(ev.pointerId); if (!p) return; const dx = ev.clientX - p[0], dy = ev.clientY - p[1], o = [...pts.entries()].find(([k]) => k !== ev.pointerId)?.[1]; travelled += Math.abs(dx) + Math.abs(dy);
    if (o) { const a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(ev.clientX - o[0], ev.clientY - o[1]); if (a > 10 && b > 10) zoom(a / b, (ev.clientX + o[0]) / 2, (ev.clientY + o[1]) / 2); go.pan = [go.pan[0] - dx * unit() / 2, go.pan[1] + dy * unit() / 2]; } else { go.az -= dx * 0.0075; go.el = clamp(go.el + dy * 0.005, -0.35, 1.2); } p[0] = ev.clientX; p[1] = ev.clientY; };
  c.onpointerup = c.onpointercancel = (ev) => { pts.delete(ev.pointerId); if (travelled < 8 && !pts.size) { if (ev.timeStamp - tap < 320) { go.zoom = 1; go.pan = [0, 0]; home(); tap = 0; } else tap = ev.timeStamp; } };
  c.onwheel = (ev) => { ev.preventDefault(); zoom(Math.exp(clamp(ev.deltaY, -60, 60) * 0.004), ev.clientX, ev.clientY); }; } touch();
  function zoom(k: number, x: number, y: number) { const z = clamp(go.zoom * k, 0.10, 1.25), w = 2 * dist / Math.max(cam.zoom, 0.05) * tan / innerHeight * (go.zoom - z); go.pan = z >= 0.999 ? [0, 0] : [clamp(go.pan[0] + (x - innerWidth / 2) * w, -1.1, 1.1), clamp(go.pan[1] - (y - innerHeight / 2) * w, -0.6, 0.6)]; go.zoom = z; }
  for (const t of ['gesturestart', 'touchmove']) document.addEventListener(t, (ev) => { if (!(ev.target as HTMLElement).closest?.('#lab, #dock')) ev.preventDefault(); }, { passive: false });
  addEventListener('keydown', (ev) => { const k = ev.key; if (k === 'ArrowLeft') go.az += 0.2; else if (k === 'ArrowRight') go.az -= 0.2; else if (k === 'ArrowUp') go.el = clamp(go.el + 0.12, -0.35, 1.2); else if (k === 'ArrowDown') go.el = clamp(go.el - 0.12, -0.35, 1.2); else if (k === '+' || k === '=') zoom(0.85, innerWidth / 2, innerHeight / 2); else if (k === '-') zoom(1.18, innerWidth / 2, innerHeight / 2); else return; ev.preventDefault(); });

  Object.assign(window, { __fl: { get engine() { return e; }, coat, body, play, get now() { return now; }, go, cam, look, store, gov, ask, world: { tick: frame, time: 0 } } }); if (hold) { document.body.classList.add('ready'); return; }
  setTimeout(() => { if (play.pose === 'bind' && play.way === 'still' && !q.has('t')) play.go(pose); }, calm ? 0 : 900); let prev = 0; const loop = (t: number) => { requestAnimationFrame(loop); if (document.hidden) { prev = 0; gov.rest(); return; } const ms = prev ? t - prev : 16; prev = t; frame(Math.min(ms / 1000, 0.05)); ask(); if (!sliding) scrub.value = String(play.way === 'over' ? 1 : play.t / length(play.pose)); if (gov.sample(ms, e)) size(); document.body.classList.add('ready'); }; requestAnimationFrame(loop);
}
const fail = (e: Error) => { document.body.classList.add('failed'); $('#sorry').hidden = false; $('#why').textContent = String(e.message ?? e); }; start().catch(fail);
