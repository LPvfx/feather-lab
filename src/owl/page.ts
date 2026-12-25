import '../style.css';
import { createOwlGPU, type OwlEngine } from '../gpu/owl';
import { createOwlGL } from '../gpu/owlgl';
import { F, FRAME_WORDS, type Engine } from '../gpu/frame';
import { ortho, project } from '../app/camera';
import { Governor } from '../app/governor';
import { add, clamp, cross, mix, mul, norm, smooth, type V3 } from '../app/math';
import { ALL_KINDS, CM, packKinds } from './catalogue';
import { buildOwl, type Owl } from './build';
import { rigOf, type Joints } from './rigmath';
import { LIGHT } from './light';
import { Player, POSES, length } from './moves';
import type { View } from './props';

const q = new URLSearchParams(location.search), D = Math.PI / 180, $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
/** Where to stand for each pose, in degrees round and up. Upright screens stand further round, so open wings fit. */
const VIEW: Record<string, [number, number]> = { bind: [-38, 16], perched: [-112, 4], ruffled: [-62, 5], stretch: [-78, 8], mantle: [-35, 26], spread: [-30, 7] }, TALL: Record<string, number> = { bind: -58, spread: -24, mantle: -40 }, NECK = { dual: 0, linear: 1, volume: 2 } as const;
async function start() {
  let c = $<HTMLCanvasElement>('#view'); const phone = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, hold = q.has('hold');
  const [layers, volume] = await Promise.all(['/layers.bin', '/volume.bin'].map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error(f + ' did not load'); return r.arrayBuffer(); })));
  const assets = { layers: new Float32Array(layers), volume: new Uint8Array(volume), kinds: packKinds(ALL_KINDS) }, owls = new Map<View, Owl>(), owlOf = (v: View) => { let o = owls.get(v); if (!o) { o = buildOwl(v); owls.set(v, o); } return o; };
  const t0 = performance.now(), owl = owlOf('feathers'), built = performance.now() - t0, u = new Float32Array(FRAME_WORDS), rig = new Float32Array(96), tan = Math.tan(0.20), gov = new Governor();
  let neck = (q.get('skin') as keyof typeof NECK) in NECK ? q.get('skin') as keyof typeof NECK : 'volume', pose = POSES.includes(q.get('pose') ?? '') ? q.get('pose')! : 'perched', layerView = (['feathers', 'groom', 'skin'].includes(q.get('view') ?? '') ? q.get('view') : 'feathers') as View;
  let e = undefined as unknown as OwlEngine; const boot = async () => { const o = { seg: 8, shadow: phone ? 1024 : 2048 };
    // a canvas that has held one kind of context cannot hold another, so each attempt gets a fresh one
    const fresh = () => { const k = c.cloneNode() as HTMLCanvasElement; c.replaceWith(k); c = k; touch(); }; if (e) { e.destroy(); fresh(); }
    if (q.has('webgl2')) e = createOwlGL(c, owl, assets, o); else try { e = await createOwlGPU(c, owl, assets, o); } catch (why) { console.info('WebGPU:', String(why)); fresh(); e = createOwlGL(c, owl, assets, o); }
    if (layerView !== 'feathers') e.setSolids(owlOf(layerView).solids, false); e.onLost = () => { setTimeout(() => { boot().then(size).catch(fail); }, 300); }; };

  const pts = new Map<number, [number, number]>(), unit = () => 2 * dist * tan / innerHeight; let tap = 0, travelled = 0, dist = 2, sliding = false; const open = $('#open'), lab = $('#lab');
  const play = new Player(); let now: Joints = play.state(); if (hold || q.has('t') || calm) play.jump(pose, Number(q.get('t') ?? 1)); const force = ['yaw', 'pitch', 'roll', 'lean', 'sink', 'tail', 'ruffle', 'lid'] as const, given = force.filter((k) => q.has(k)); // address options, for tests
  const look = { blink: 3, lid: 0, tour: -1, yaw: 0 }, flex = [0, 1].map(() => ({ x: 0, v: 0, a: 0 })), view = (n: string) => [(innerHeight > innerWidth ? TALL[n] : undefined) ?? VIEW[n][0], VIEW[n][1]];
  const go = { az: Number(q.get('az') ?? view(pose)[0]) * D, el: Number(q.get('el') ?? view(pose)[1]) * D, zoom: Number(q.get('zoom') ?? 1), pan: [0, 0] as [number, number] }, cam = { ...go, pan: [0, 0] as [number, number], wide: 0, high: 14.4, back: 0, far: 0 }; let time = 0, aspect = 1, first = true, js = 0;
  const size = () => { if (!e) return; const r = clamp(devicePixelRatio || 1, 1, 2) * gov.scale; aspect = innerWidth / innerHeight; e.resize(Math.max(2, Math.round(innerWidth * r)), Math.max(2, Math.round(innerHeight * r))); }; addEventListener('resize', size); await boot(); size();
  const dbg = $('#debug'); dbg.hidden = !q.has('debug'); const tell = () => { if (!dbg.hidden) dbg.textContent = `${gov.fps.toFixed(0)} fps  ${gov.ms.toFixed(1)} ms\n${owl.count} feathers\n${e.kind} ${e.detail}\n${c.width}x${c.height} at ${Math.round(gov.scale * 100)}%, ${gov.note}\npage code ${js.toFixed(2)} ms a frame`; };
  const frame = (dt: number, draw = true) => {
    const began = performance.now(); time += dt; if (!sliding) play.step(dt); now = play.state(); for (const k of given) now[k] = Number(q.get(k)) * (k === 'yaw' || k === 'pitch' || k === 'roll' ? D : 1);
    // the test turn, for comparing neck methods
    if (look.tour >= 0) { look.tour += dt; const w = look.tour, want = w < 1.5 ? 118 * D : w < 3.2 ? -118 * D : now.yaw; look.yaw += (want - look.yaw) * (1 - Math.exp(-dt * 6)); now.yaw = look.yaw; if (w > 4.6) look.tour = -1; } else look.yaw = now.yaw;
    if (!hold && !calm) { look.blink -= dt; if (look.blink < 0) look.blink = 3.5 + Math.random() * 5; look.lid = smooth(0.34, 0.20, look.blink) * smooth(0, 0.12, look.blink); } const lid = Math.max(look.lid, now.lid);
    // feathers trail behind a moving wing and spring back when it stops
    [now.L, now.R].forEach((w, i) => { const f = flex[i], a = w.roll - 0.6 * w.fold, rate = first || dt <= 0 ? 0 : (a - f.a) / dt; f.a = a; const goal = calm || hold ? 0 : clamp(-rate * 0.0011, -0.0030, 0.0030); for (let k = 0; k < 4; k++) { f.v += ((goal - f.x) * 420 - f.v * 22) * dt / 4; f.x += f.v * dt / 4; } if (goal === 0 && Math.abs(f.x) < 2e-5 && Math.abs(f.v) < 2e-4) { f.x = 0; f.v = 0; } w.flex = f.x; });
    const breath = calm || (hold && !q.has('breath')) ? 0 : Math.sin(time * 1.7); rigOf(now, breath, NECK[neck], rig);
    // camera: the picture holds the bird, whatever the shape of the screen
    const s = hold || first ? 1 : 1 - Math.exp(-dt * (pts.size ? 9 : 3)); cam.az += (go.az - cam.az) * s; cam.el += (go.el - cam.el) * s; cam.zoom += (go.zoom - cam.zoom) * s; cam.pan = [cam.pan[0] + (go.pan[0] - cam.pan[0]) * s, cam.pan[1] + (go.pan[1] - cam.pan[1]) * s];
    const reach = (w: Joints['L']) => (1 - w.wrap) * (1 - 0.72 * w.fold) * Math.max(0.25, Math.cos(clamp(w.roll, -1.5, 1.5))), out = Math.max(reach(now.L), reach(now.R)), spanA = Math.abs(Math.cos(go.az)), need = mix(27, 30 + 70 * out * (0.42 + 0.58 * spanA), clamp(out * 2.2, 0, 1)), ce0 = hold || first ? 1 : 1 - Math.exp(-dt * (need > cam.wide ? 4 : 1.5)); cam.wide += (need - cam.wide) * ce0;
    const high = 14.6 - 0.55 * now.sink + 2.0 * now.lean; cam.high += (high - cam.high) * ce0; cam.back += (1 - out - cam.back) * ce0; cam.far += (now.travel - cam.far) * (hold || first ? 1 : 1 - Math.exp(-dt * 7));
    const bar = 118 / innerHeight, fit = Math.max(cam.wide * CM / 2 / tan / aspect, 37 * CM / 2 / tan / (1 - bar)) * 1.10, d = fit * cam.zoom, ce = Math.cos(cam.el), dir: V3 = [Math.sin(cam.az) * ce, Math.sin(cam.el), Math.cos(cam.az) * ce], fwd = mul(dir, -1), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd), away = smooth(0.35, 1, cam.zoom);
    const mid = add([0, cam.high * CM, (-3.6 * cam.back + cam.far) * CM], add(mul(right, cam.pan[0]), mul(up, cam.pan[1] - d * tan * bar * away))), pos = add(mid, mul(dir, d)); u.set(project(pos, right, up, fwd, tan, aspect, Math.max(0.02, d * 0.12), d + 6), F.vp);
    const half = mix(0.50, 1.12, clamp(out * 2.2, 0, 1)), sun = norm(LIGHT.sun), lit = mul([0, 14 - now.sink, -3 + now.travel], CM); u.set(ortho(lit, mul(sun, -1), half, 2.4), F.svp); u.set(ortho(lit, [0, -1, 0], half, 2.4), F.skyVp); u.set([2.3 * CM / half / 2, lid, phone ? 3 : 8, phone ? 1 : 0], F.look); // the sky is blurred over about two centimetres
    u.set([...pos, time], F.cam); u.set([...right, tan], F.right); u.set([...up, aspect], F.up); u.set([...fwd, 1 / 120], F.fwd); u.set([c.width, c.height, 0, 0], F.res); u.set([...sun, 0.7], F.sun); u.set(LIGHT.sunCol, F.sunCol); u.set(LIGHT.sky, F.sky); u.set(LIGHT.ground, F.ground);
    e.frame(u, rig, draw); first = false; dist = d; js += (performance.now() - began - js) * 0.05; tell();
  };

  const home = () => { const [x, y] = view(pose); go.az = x * D + Math.round((go.az - x * D) / 6.28319) * 6.28319; go.el = y * D; };
  const mark = () => { for (const [a, v] of [['pose', pose], ['skin', neck], ['view', layerView]] as const) document.querySelectorAll<HTMLElement>(`[data-${a}]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[a] === v))); };
  document.querySelectorAll<HTMLElement>('[data-pose]').forEach((b) => { b.onclick = () => { pose = b.dataset.pose!; play.go(pose); go.zoom = 1; go.pan = [0, 0]; home(); mark(); }; });
  document.querySelectorAll<HTMLElement>('[data-skin]').forEach((b) => { b.onclick = () => { neck = b.dataset.skin as keyof typeof NECK; mark(); }; });
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => { b.onclick = () => { layerView = b.dataset.view as View; e.setSolids(owlOf(layerView).solids, layerView === 'feathers'); mark(); }; }); $('#turn').onclick = () => { look.tour = 0; }; open.onclick = () => { const on = lab.classList.toggle('open'); open.setAttribute('aria-expanded', String(on)); }; mark();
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

  Object.assign(window, { __fl: { get engine() { return e; }, owl, built, play, get now() { return now; }, go, cam, look, gov, get js() { return js; }, world: { tick: frame, time: 0 } } }); if (hold) { document.body.classList.add('ready'); return; }
  setTimeout(() => { if (play.pose === 'bind' && play.way === 'still' && !q.has('t')) play.go(pose); }, 900); let prev = 0; const loop = (t: number) => { requestAnimationFrame(loop); if (document.hidden) { prev = 0; gov.rest(); return; } const ms = prev ? t - prev : 16; prev = t; frame(Math.min(ms / 1000, 0.05)); if (!sliding) scrub.value = String(play.way === 'over' ? 1 : play.t / length(play.pose)); if (gov.sample(ms, e as unknown as Engine)) size(); document.body.classList.add('ready'); }; requestAnimationFrame(loop);
}
const fail = (e: Error) => { document.body.classList.add('failed'); $('#sorry').hidden = false; $('#why').textContent = String(e.message ?? e); }; start().catch(fail);
