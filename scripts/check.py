"""Uses the owl page as a person would, on any address. Fails if it silently uses the wrong renderer. usage: check.py [URL]"""
import asyncio, base64, sys
import cv2, numpy as np
from playwright.async_api import async_playwright
U = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan,WebGPU', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
SHOT = 'async (dt) => { const im = await __fl.engine.capture(() => __fl.world.tick(dt)); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; c.getContext("2d").putImageData(im, 0, 0); return c.toDataURL("image/png"); }'; bad = 0
def ok(t, m):
    global bad; print('ok   ' if t else 'FAIL ', m, flush=True); bad += not t
async def shot(g, dt=1 / 60): return cv2.imdecode(np.frombuffer(base64.b64decode((await g.evaluate(SHOT, dt)).split(',')[1]), np.uint8), 1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=GPU); c = await b.new_context(viewport={'width': 390, 'height': 700}, has_touch=True, is_mobile=True); errs = []
        async def page(query):
            g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e)[:200])); g.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200])); await g.goto(U + query); return g
        g = await page('?hold=1&pool=1'); await g.wait_for_function('window.__fl', timeout=60000); ok(await g.evaluate('__fl.engine.kind') == 'WebGPU', 'uses WebGPU'); await shot(g)
        await g.evaluate('__fl.ask()'); await g.wait_for_function('__fl.store.has("both16")', timeout=30000); ok(True, 'folded wing solved off the main thread')
        for pose in ['ruffled', 'stretch', 'mantle', 'spread', 'bind', 'perched']: await g.tap(f'[data-pose={pose}]'); ok(await g.get_attribute(f'[data-pose={pose}]', 'aria-pressed') == 'true', f'tap {pose}')
        s = await c.new_cdp_session(g); touch = lambda t, pts: s.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
        a = await g.evaluate('[__fl.go.az, __fl.go.el]'); await touch('touchStart', [(200, 300)]); [await touch('touchMove', [(200 - i * 12, 300 + i * 4)]) for i in range(1, 9)]; await touch('touchEnd', []); z = await g.evaluate('[__fl.go.az, __fl.go.el]'); ok(abs(z[0] - a[0]) > 0.4 and z[1] > a[1], 'one finger turns the view'); ok(abs(await g.evaluate('__fl.now.yaw')) < 1.1, 'the head no longer follows the viewer')
        r = await g.evaluate('''() => { const p = __fl.play; p.jump("perched", 1); p.go("spread"); let worst = 0, was = null, bind = false; for (let i = 0; i < 300; i++) { __fl.world.tick(1 / 30, false); const n = __fl.now, v = [n.R.fold, n.R.wrap, n.R.lift, n.L.fold, n.L.wrap, n.lean, n.yaw]; if (was) v.forEach((x, k) => { worst = Math.max(worst, Math.abs(x - was[k])); }); was = v; if (n.R.wrap < 0.01 && Math.abs(n.R.fold - 0.375) < 0.01 && Math.abs(n.yaw) < 0.01) bind = true; } return [worst, bind, __fl.now.R.lift, p.pose, p.way]; }'''); ok(r[0] < 0.14 and r[1] and r[2] > 0.4 and r[3] == 'spread' and r[4] == 'still', f'perched to spread goes back through bind with no jump (largest step {r[0]:.3f})')
        bx = await g.evaluate('(() => { const r = document.querySelector("#scrub").getBoundingClientRect(); return [r.left, r.right, r.top + r.height / 2]; })()'); await g.tap('[data-pose=perched]'); await touch('touchStart', [(bx[0] + 20, bx[2])]); seen = []
        for i in range(1, 9): await touch('touchMove', [(bx[0] + 20 + (bx[1] - bx[0] - 40) * i / 8, bx[2])]); await g.evaluate('__fl.world.tick(1 / 60, false)'); seen.append(await g.evaluate('__fl.now.R.wrap'))
        await touch('touchEnd', []); ok(all(y >= x - 0.06 for x, y in zip(seen, seen[1:])) and seen[0] < 0.2 and seen[-1] > 0.95, f'dragging the timeline moves the owl from bind into the pose ({" ".join(f"{x:.2f}" for x in seen)})')
        await touch('touchStart', [(150, 300), (240, 300)]); [await touch('touchMove', [(150 - i * 8, 300), (240 + i * 8, 300)]) for i in range(1, 9)]; await touch('touchEnd', []); ok(await g.evaluate('__fl.go.zoom') < 0.6, 'pinch zooms in'); ok(await g.evaluate('scrollY === 0 && visualViewport.scale === 1'), 'the page itself does not scroll or zoom')
        await g.tap('[data-pose=perched]'); await g.set_viewport_size({'width': 700, 'height': 390}); await g.wait_for_timeout(200); im = await shot(g); ok(im.shape[1] > im.shape[0], 'turning the phone redraws to fit'); await g.set_viewport_size({'width': 390, 'height': 700}); await g.wait_for_timeout(200)
        await g.evaluate('__fl.look.on = 0'); fr = [await shot(g) for _ in range(9)]; j = [cv2.absdiff(x, y).max(2) for x, y in zip(fr, fr[1:])]; sw = np.minimum(j[2], j[3]) * (cv2.absdiff(fr[2], fr[4]).max(2) < 8); ok((sw > 40).mean() < 0.002, f'no flicker over nine 60 fps frames ({(sw > 40).mean() * 100:.3f}% of pixels flash)')
        await g.close(); f = await page('?hold=1&webgl2=1'); await f.wait_for_function('window.__fl', timeout=60000); ok(await f.evaluate('__fl.engine.kind') == 'WebGL2', 'WebGL2 fallback starts'); y = await shot(f); w = await page('?hold=1'); await w.wait_for_function('window.__fl', timeout=60000); d = cv2.absdiff(y, await shot(w)).mean(); ok(d < 5, f'fallback picture matches WebGPU (mean difference {d:.1f} of 255)'); await w.close()
        n = await c.new_page(); await n.add_init_script("Object.defineProperty(navigator, 'gpu', { value: undefined })"); await n.goto(U + '?hold=1'); await n.wait_for_function('window.__fl', timeout=60000); ok(await n.evaluate('__fl.engine.kind') == 'WebGL2', 'falls back by itself when WebGPU is missing'); await n.close()
        n = await c.new_page(); await n.add_init_script("Object.defineProperty(navigator, 'gpu', { value: undefined }); HTMLCanvasElement.prototype.getContext = () => null"); await n.goto(U + '?hold=1'); await n.wait_for_selector('#sorry:not([hidden])', timeout=20000); ok(True, 'says so plainly when neither is available')
        ok(not errs, f'no errors {errs[:2]}'); await b.close(); sys.exit(bool(bad))
asyncio.run(main())
