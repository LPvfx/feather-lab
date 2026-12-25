import './style.css';
import type { Engine } from './gpu/frame';
import { createWebGPU } from './gpu/webgpu';
import { createWebGL2 } from './gpu/webgl2';
import { World } from './app/world';
import { Governor } from './app/governor';
import { bindInput } from './app/input';
import { SPECIES } from './bird/species';
import { clamp, len } from './app/math';
import { bindPanel } from './app/panel';
import { Sound } from './app/sound';
import { readLink } from './app/share';

const q = new URLSearchParams(location.search), debug = q.has('debug'), hold = debug && q.has('hold'), force = q.get('renderer');
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const world = new World(); { const i = SPECIES.findIndex((s) => s.id === q.get('species')); if (i >= 0) world.s.species = i; } if (location.hash.length > 1) readLink(location.hash, world);
const sound = new Sound(), panel = bindPanel(world, sound); world.onGroomed = panel.sync;
let gov = new Governor(), engine: Engine | null = null, running = false, raf = 0, last = 0, losses = 0, lastLoss = 0;
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;

function canvas() { const c = document.createElement('canvas'); c.id = 'view'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'A bird on a branch. Its feathers move when stroked.'); $('#view').replaceWith(c); return c; }
function size() { const d = clamp(devicePixelRatio || 1, 1, phone ? 2.5 : 2) * gov.scale, w = innerWidth * d, h = innerHeight * d, k = Math.min(1, Math.sqrt((phone ? 2.6e6 : 4e6) / (w * h))); world.resize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); }
async function pick(): Promise<Engine> {
  const why: string[] = [];
  if (force !== 'webgl2' && force !== 'none' && losses < 3) try { return await createWebGPU(canvas(), { max: 6000, seg: phone ? 9 : 12, shadow: phone ? 1536 : 2048 }); } catch (e) { why.push('WebGPU: ' + (e as Error).message); }
  if (force !== 'none') try { return createWebGL2(canvas(), { max: 2560, seg: 8, shadow: 1024 }); } catch (e) { why.push('WebGL2: ' + (e as Error).message); }
  throw new Error(why.join('. ') || 'No renderer');
}
async function start() {
  stop(); const e = await pick(); engine = e; gov = new Governor();
  e.onLost = (r) => { console.warn('GPU lost:', r); const now = performance.now(); losses = now - lastLoss < 60000 ? losses + 1 : 1; lastLoss = now; stop(); setTimeout(() => start().catch(fail), 400 * losses); };
  world.attach(e, Number(q.get('feathers')) || (e.kind === 'WebGL2' ? 1900 : phone ? 3000 : 3800)); size(); bindInput($('#view'), world, panel.close); document.body.classList.add('ready');
  if (debug) (window as unknown as { __fl: object }).__fl = { world, engine: e, gov }; if (!hold) go();
}
function fail(e: unknown) { console.error(e); stop(); document.body.classList.add('failed'); $('#sorry').hidden = false; $('#why').textContent = String((e as Error)?.message ?? e); }
function go() { if (running || !engine || document.hidden || hold) return; running = true; last = 0; gov.rest(); raf = requestAnimationFrame(loop); }
function stop() { running = false; cancelAnimationFrame(raf); }
let uiAt = 0; const dbg = $('#debug'); dbg.hidden = !debug;
function loop(now: number) {
  if (!running || !engine) return; raf = requestAnimationFrame(loop); if (!last) last = now - 16; const ms = now - last; last = now;
  if (gov.sample(ms, engine)) size(); world.tick(Math.min(ms, 66) / 1000);
  if (sound.on) { const g = world.gust.power * Math.exp(-Math.pow((world.gust.front - 0.1) / 0.55, 2)); sound.update(world.shown.wind, g, world.finger.press * len(world.finger.v) * 0.7); }
  if (debug && now - uiAt > 250) { uiAt = now; dbg.textContent = [`${gov.fps ? gov.fps.toFixed(0) : '--'} fps  ${gov.ms.toFixed(1)} ms`, `${world.plumage.count.toLocaleString('en-GB')} feathers`, `${engine.kind}${engine.software ? ' (software)' : ''}  ${engine.detail}`, `GPU ${engine.gpuMs ? engine.gpuMs.toFixed(1) + ' ms' : 'not timed'}  ${gov.note}`, `${world.w} x ${world.h}`].join('\n'); }
}
let rs = 0; const resized = () => { cancelAnimationFrame(rs); rs = requestAnimationFrame(() => { if (engine) { size(); gov.rest(); } }); };
addEventListener('resize', resized); screen.orientation?.addEventListener?.('change', () => { resized(); setTimeout(resized, 350); });
document.addEventListener('visibilitychange', () => { sound.hidden(document.hidden); if (document.hidden) stop(); else go(); }); addEventListener('hashchange', () => location.reload()); addEventListener('pageshow', () => go());
const calm = matchMedia('(prefers-reduced-motion: reduce)'), setCalm = () => { world.reduced = calm.matches; }; calm.addEventListener('change', setCalm); setCalm();
start().catch(fail);
