"""Ten minutes on a live address.
 webgl2: the page's own loop, in real time.  webgpu: ten simulated minutes, stepped, because headless Chrome cannot present WebGPU.
usage: soak.py webgl2|webgpu [URL] [minutes]"""
import asyncio, base64, sys, time
import cv2, numpy as np
from playwright.async_api import async_playwright
KIND, URL, MIN = (sys.argv[1:] + ['webgpu', 'http://localhost:4173/', '10'][len(sys.argv) - 1:])[:3]; MIN = float(MIN)
GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan,WebGPU', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info']
STATE = '''async () => { globalThis.gc?.(); const p = await __fl.engine.peek(); let bad = 0, m = 0; for (let i = 0; i < p.length; i += 12) { if (!Number.isFinite(p[i] + p[i+2] + p[i+4])) bad++; m = Math.max(m, Math.abs(p[i])); } return {bad, m, heap: performance.memory.usedJSHeapSize / 1e6, t: __fl.world.time, sp: __fl.world.s.species}; }'''
ACT = '''(k) => { const w = __fl.world; if (k % 5 === 0) w.setSpecies((w.s.species + 1) % 4); if (k % 5 === 2) w.blow(); if (k % 5 === 3) { w.s.tool = 'groom'; for (let i = 0; i < 9; i++) w.touch(0.05 - i * 0.02, 0.1 - i * 0.03); w.release(); w.s.tool = 'stroke'; } if (k % 5 === 4) for (let i = 0; i < 9; i++) w.touch(-0.05 + i * 0.02, -0.15 + i * 0.03); if (k % 5 === 0) w.release(); }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=GPU); g = await b.new_page(viewport={'width': 300, 'height': 420}); errs = []
        g.on('pageerror', lambda e: errs.append(str(e)[:200])); g.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
        await g.goto(URL + '?debug=1' + ('&renderer=webgl2' if KIND == 'webgl2' else '&hold=1')); await g.wait_for_function('window.__fl', timeout=60000); kind = await g.evaluate('__fl.engine.kind'); assert kind.lower() == KIND, kind
        first = None; t0 = time.time(); rows = []; n = int(MIN * 6)
        for k in range(n):
            await g.evaluate(ACT, k)
            if KIND == 'webgl2': await asyncio.sleep(max(0, t0 + (k + 1) * 10 - time.time()))
            else: await g.evaluate('async () => { for (let i = 0; i < 150; i++) { __fl.world.tick(4/60 , false); if (i % 10 === 9) await __fl.engine.idle(); } }')
            s = await g.evaluate(STATE); first = first or s; rows.append(s)
            if k % 12 == 11: print(f"{(k + 1) / 6:.0f} min  heap {s['heap']:.1f} MB  largest lift {s['m']:.2f}  not finite {s['bad']}  species {s['sp']}", flush=True)
        ok = not errs and not any(r['bad'] for r in rows) and rows[-1]['heap'] < rows[5]['heap'] * 1.4 + 6
        print(('ok    ' if ok else 'FAIL  ') + f"{kind}: {rows[-1]['t'] / 60:.1f} minutes of bird time in {(time.time() - t0) / 60:.1f} real minutes, heap {rows[5]['heap']:.1f} to {rows[-1]['heap']:.1f} MB, errors {len(errs)} {errs[:2]}"); await b.close(); sys.exit(not ok)
asyncio.run(main())
