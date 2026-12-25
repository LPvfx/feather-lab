import '../style.css';
import { createOwlGPU, type OwlEngine } from '../gpu/owl';
import { F, FRAME_WORDS } from '../gpu/frame';
import { ortho, project } from '../app/camera';
import { add, cross, mul, norm, type V3 } from '../app/math';
import { ALL_KINDS, CM, packKinds } from './catalogue';
import { buildOwl } from './build';
import { GLIDE, rigOf, type Joints, type WingJ } from './rigmath';
import { at, between, length } from './moves';
import { LIGHT } from './light';

const q = new URLSearchParams(location.search), D = Math.PI / 180, num = (k: string, d: number) => q.has(k) ? Number(q.get(k)) : d;
const FOLD: WingJ = { fold: 1, roll: -1.43, sweep: 0, twist: 0, wrap: 1, flex: 0 }, PERCH: Joints = { L: { ...FOLD }, R: { ...FOLD }, lean: 0, sink: 0, air: 0, swing: 0, yaw: -0.98, pitch: 0, roll: 0, tail: 0, tailLift: 0, ruffle: 0, lid: 0, travel: 0 };
const lerp = (a: Joints, b: Joints, t: number): Joints => { const w = (x: WingJ, y: WingJ) => Object.fromEntries(Object.keys(x).map((k) => [k, x[k as keyof WingJ] + (y[k as keyof WingJ] - x[k as keyof WingJ]) * t])) as unknown as WingJ, o = { L: w(a.L, b.L), R: w(a.R, b.R) } as Joints; for (const k of ['lean', 'sink', 'air', 'swing', 'yaw', 'pitch', 'roll', 'tail', 'tailLift', 'ruffle', 'lid', 'travel'] as const) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
async function start() {
  const c = document.querySelector<HTMLCanvasElement>('#view')!, [layers, volume] = await Promise.all(['/layers.bin', '/volume.bin'].map((u) => fetch(u).then((r) => r.arrayBuffer())));
  const t0 = performance.now(), owl = buildOwl(), built = performance.now() - t0, e: OwlEngine = await createOwlGPU(c, owl, { layers: new Float32Array(layers), volume: new Uint8Array(volume), kinds: packKinds(ALL_KINDS) }, { seg: 8, shadow: 1536 });
  const u = new Float32Array(FRAME_WORDS), tan = Math.tan(0.20); let time = 0, aspect = 1; const size = () => { const r = Math.min(devicePixelRatio || 1, 2); aspect = innerWidth / innerHeight; e.resize(Math.round(innerWidth * r), Math.round(innerHeight * r)); }; addEventListener('resize', size); size();
  const frame = (dt: number, draw = true) => {
    time += dt; const j = q.has('from') ? between(at(q.get('from')!, length(q.get('from')!)), at(q.get('clip')!, length(q.get('clip')!)), num('bt', 0.5)) : q.has('clip') ? at(q.get('clip')!, num('ct', 0)) : lerp(GLIDE, PERCH, num('t', 1)); for (const k of ['lean', 'sink', 'air', 'swing', 'yaw', 'pitch', 'tail', 'tailLift', 'ruffle', 'travel'] as const) j[k] = num(k, j[k]); for (const w of [j.L, j.R]) for (const k of ['fold', 'roll', 'sweep', 'twist', 'wrap'] as const) w[k] = num(k, w[k]);
    const az = num('az', -70) * D, el = num('el', 6) * D, d = num('d', 110) * CM, ce = Math.cos(el), dir: V3 = [Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce], fwd = mul(dir, -1), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd), mid = mul([num('x', 0), num('y', 14.5) - num('fy', 0) * j.sink, num('z', -3) + num('follow', 0) * j.travel], CM), pos = add(mid, mul(dir, d));
    u.set(project(pos, right, up, fwd, tan, aspect, d * 0.12, d + 6), F.vp); const half = num('half', 0.55), sun = norm(LIGHT.sun), mid2 = mul([0, 14 - j.sink, -3 + j.travel], CM); u.set(ortho(mid2, mul(sun, -1), half, 2.4), F.svp); u.set(ortho(mid2, [0, -1, 0], half, 2.4), F.skyVp); u.set([2.3 * CM / half / 2, 0, 8, 0], F.look);
    u.set([...pos, time], F.cam); u.set([...right, tan], F.right); u.set([...up, aspect], F.up); u.set([...fwd, 1 / 120], F.fwd); u.set([c.width, c.height, 0, 0], F.res); u.set([...sun, 0.7], F.sun); u.set(LIGHT.sunCol, F.sunCol); u.set(LIGHT.sky, F.sky); u.set(LIGHT.ground, F.ground);
    e.frame(u, rigOf(j, 0, num('method', 0)), draw);
  };
  Object.assign(window, { __fl: { engine: e, owl, built, world: { tick: frame, time: 0 } } }); document.body.classList.add('ready'); if (q.has('hold')) return; let prev = 0; const loop = (t: number) => { requestAnimationFrame(loop); frame(prev ? Math.min((t - prev) / 1000, 0.05) : 0.016); prev = t; }; requestAnimationFrame(loop);
}
start().catch((e) => { document.body.classList.add('failed'); const s = document.querySelector<HTMLElement>('#sorry')!; s.hidden = false; document.querySelector('#why')!.textContent = String(e.message ?? e); console.error(String(e.message ?? e)); });
