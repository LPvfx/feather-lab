"""Leaves the owl running in its own loop on the WebGL2 path, changing pose, view and layer every ten seconds.
Headless Chrome cannot present WebGPU, so that path is stepped by check.py instead. usage: soak.py [URL] [minutes]"""
import asyncio, sys, time
from playwright.async_api import async_playwright
U, MIN = (sys.argv[1:] + ['http://localhost:4173/', '10'][len(sys.argv) - 1:])[:2]; MIN = float(MIN)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info']); g = await b.new_page(viewport={'width': 260, 'height': 420}); errs = []
        g.on('pageerror', lambda e: errs.append(str(e)[:200])); g.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200])); await g.goto(U + '?webgl2=1&debug=1'); await g.wait_for_function('window.__fl && document.body.classList.contains("ready")', timeout=60000); assert await g.evaluate('__fl.engine.kind') == 'WebGL2'
        await g.evaluate('() => { window.__n = 0; const f = () => { __n++; requestAnimationFrame(f); }; f(); }'); t0 = time.time(); heap = []; n = int(MIN * 6); poses = ['spread', 'ruffled', 'mantle', 'perched', 'bind', 'stretch']; views = ['feathers', 'groom', 'skin']
        for k in range(n):
            await g.evaluate('([p, m, k]) => { document.querySelector(`[data-pose=${p}]`).click(); if (k % 3 === 0) document.querySelector(`[data-view=${m}]`).click(); if (k % 4 === 1) document.querySelector("#turn").click(); __fl.go.az += 1.3; }', [poses[k % 6], views[(k // 3) % 3], k]); await asyncio.sleep(max(0, t0 + (k + 1) * 10 - time.time()))
            s = await g.evaluate('() => { gc(); const n = __fl.now; let bad = 0; for (const x of [n.L.fold, n.L.roll, n.L.wrap, n.L.flex, n.R.fold, n.R.roll, n.R.wrap, n.R.flex, n.lean, n.sink, n.yaw, n.tail, __fl.js]) if (!Number.isFinite(x)) bad++; return [performance.memory.usedJSHeapSize / 1e6, bad, __n]; }'); heap.append(s[0]); assert not s[1], 'not finite'
            if k % 12 == 11: print(f'{(k + 1) / 6:.0f} min  heap {s[0]:.1f} MB  frames {s[2]}', flush=True)
        print(('ok    ' if not errs and heap[-1] < heap[min(5, n - 1)] * 1.4 + 6 else 'FAIL  ') + f'{(time.time() - t0) / 60:.1f} minutes, heap {heap[0]:.1f} to {heap[-1]:.1f} MB, errors {len(errs)} {errs[:2]}'); await b.close()
asyncio.run(main())
