import type { World } from './world';
/** One finger strokes or grooms. Two fingers, the right button or the wheel move the camera. A double tap blows. */
export function bindInput(el: HTMLElement, world: World, onFirst: () => void) {
  type P = { x: number; y: number }; const pts = new Map<number, P>(); let orbit = -1, two: { x: number; y: number; d: number } | null = null, hold = false, tap = { t: 0, x: 0, y: 0 }, down = { t: 0, x: 0, y: 0 };
  const nx = (x: number) => (x / innerWidth) * 2 - 1, ny = (y: number) => 1 - (y / innerHeight) * 2, unit = () => Math.min(innerWidth, innerHeight);
  const pair = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  let aim: [number, number, number] | undefined;
  el.addEventListener('pointerdown', (e) => {
    onFirst(); try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (e.pointerType === 'mouse' && e.button !== 0) { orbit = e.pointerId; return; }
    if (pts.size === 1) { if (world.pick(nx(e.clientX), ny(e.clientY)) || e.pointerType !== 'mouse') world.touch(nx(e.clientX), ny(e.clientY)); else orbit = e.pointerId; }
    else if (pts.size === 2) { world.cancel(); two = pair(); hold = true; aim = world.pick(nx(two.x), ny(two.y))?.p; }
  });
  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (e.pointerId === orbit) { world.cam.orbit(dx / unit(), dy / unit()); return; }
    if (two && pts.size >= 2) { const q = pair(); world.cam.orbit((q.x - two.x) / unit(), (q.y - two.y) / unit()); if (two.d > 10 && q.d > 10) world.cam.zoom(two.d / q.d, aim); two = q; } else if (!hold) world.touch(nx(e.clientX), ny(e.clientY));
  });
  const end = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && !hold && e.timeStamp - down.t < 260 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12) { if (e.timeStamp - tap.t < 340 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 40) { world.blowFrom(nx(e.clientX)); tap.t = 0; } else tap = { t: e.timeStamp, x: e.clientX, y: e.clientY }; }
    if (e.pointerId === orbit) { orbit = -1; return; } if (pts.size < 2) two = null; if (pts.size === 0) { hold = false; world.release(); }
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, end);
  addEventListener('blur', () => { pts.clear(); two = null; hold = false; orbit = -1; world.release(); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); onFirst(); world.cam.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.01 : 0.0018)), world.pick(nx(e.clientX), ny(e.clientY))?.p); }, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest?.('input, .panel')) e.preventDefault(); }, { passive: false });
}
