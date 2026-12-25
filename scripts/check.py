"""Touch, panel, rotation, share link, fallback message and flicker, against any address.  usage: check.py [URL]"""
import asyncio, base64, sys, json
import cv2, numpy as np
from playwright.async_api import async_playwright
URL = (sys.argv[1:] or ['http://localhost:4173/'])[0]
GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan,WebGPU', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
GRAB = '''async (dt) => { const {world, engine} = __fl; const im = await engine.capture(() => world.tick(dt)); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').putImageData(im, 0, 0); return c.toDataURL('image/png').split(',')[1]; }'''
img = lambda s: cv2.imdecode(np.frombuffer(base64.b64decode(s), 'u1'), 1).astype('f4'); bad = []
def ok(name, good, note=''): print(('ok    ' if good else 'FAIL  ') + name, note, flush=True); good or bad.append(name)
STEP = 'async (n) => { for (let i = 0; i < n; i++) { __fl.world.tick(1/60, false); if (i % 10 === 9) await __fl.engine.idle(); } await __fl.engine.idle(); }'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=GPU)
        async def page(q, w=390, h=844, **k):
            c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, **k); g = await c.new_page(); g.errs = []; g.on('pageerror', lambda e: g.errs.append(str(e)[:300])); g.on('console', lambda m: m.type == 'error' and g.errs.append(m.text[:300]))
            await g.goto(URL + q); await g.wait_for_function('window.__fl || document.body.classList.contains("failed")', timeout=60000); return g
        for R, extra in [('WebGPU', ''), ('WebGL2', '&renderer=webgl2')]:
            g = await page('?debug=1&hold=1' + extra); kind = await g.evaluate('__fl ? __fl.engine.kind : "none"'); ok(f'{R}: renderer', kind == R, kind); await g.evaluate(STEP, 30)
            cdp = await g.context.new_cdp_session(g); pts = lambda *a: [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(a)]
            async def touch(t, *a): await cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': pts(*a)})
            peek = 'async () => { const p = await __fl.engine.peek(); let m = 0, bad = 0, open = 0, s = 0; for (let i = 0; i < p.length; i += 12) { if (!Number.isFinite(p[i])) bad++; m = Math.max(m, p[i]); open = Math.max(open, p[i+4]); s += Math.abs(p[i]); } return {m, bad, open, mean: s / (p.length / 12)}; }'
            rest = await g.evaluate(peek); await touch('touchStart', (185, 470))
            for k in range(8): await touch('touchMove', (185 + k * 5, 470 - k * 13)); await g.evaluate(STEP, 2)
            up = await g.evaluate(peek); await touch('touchEnd'); await g.evaluate(STEP, 150); down = await g.evaluate(peek)
            ok(f'{R}: one finger lifts feathers, they settle', up['m'] > rest['m'] + .2 and down['m'] < up['m'] * .5 and not (up['bad'] or down['bad']), f"lift {rest['m']:.2f} > {up['m']:.2f} > {down['m']:.2f}")
            a0 = await g.evaluate('({...__fl.world.cam, sc: scrollY, vs: visualViewport.scale})'); await touch('touchStart', (150, 420)); await touch('touchStart', (150, 420), (240, 420))
            for k in range(8): await touch('touchMove', (150 - k * 6 + k * 3, 420 + k * 2), (240 + k * 6 + k * 3, 420 + k * 2))
            await touch('touchEnd'); a1 = await g.evaluate('({...__fl.world.cam, sc: scrollY, vs: visualViewport.scale, on: __fl.world.finger.on})')
            ok(f'{R}: two fingers orbit and zoom, page stays put', a1['dist'] < a0['dist'] * .8 and abs(a1['az'] - a0['az']) > .02 and a1['sc'] == 0 and a1['vs'] == 1 and not a1['on'], f"zoom {a0['dist']:.2f} > {a1['dist']:.2f}, turn {a1['az'] - a0['az']:.2f}")
            await g.evaluate('__fl.world.cam.home(); __fl.world.cam.snap(); __fl.world.setSpecies(3)'); seq = []
            for k in range(40): await g.evaluate(STEP, 6); seq.append(await g.evaluate('__fl.world.busy'))
            q = await g.evaluate('async () => { const p = await __fl.engine.peek(); let m = 9; for (let i = 0; i < p.length; i += 12) m = Math.min(m, p[i + 7]); return [__fl.world.s.species, m]; }'); ok(f'{R}: species change completes', q[0] == 3 and not seq[-1] and q[1] > .98, f'least grown {q[1]:.2f}')
            # flicker: how much each pixel wobbles between neighbouring 60 fps frames, beyond steady motion
            F = [img(await g.evaluate(GRAB, 1 / 60)) for _ in range(9)]; d2 = np.stack([np.abs(F[i - 1] - 2 * F[i] + F[i + 1]).max(2) for i in range(1, 8)]); d1 = np.stack([np.abs(F[i] - F[i - 1]).max(2) for i in range(1, 9)])
            ok(f'{R}: flicker', (np.median(d2, 0) > 24).mean() < .004, f'wobble mean {d2.mean():.2f}/255, change mean {d1.mean():.2f}/255, pixels flickering {(np.median(d2, 0) > 24).mean() * 100:.3f}%')
            await g.set_viewport_size({'width': 844, 'height': 390}); await g.wait_for_timeout(500); s = await g.evaluate('[__fl.world.w, __fl.world.h, document.querySelector("#view").clientWidth]'); im = img(await g.evaluate(GRAB, 1 / 60)); ok(f'{R}: rotation', s[0] > s[1] and s[2] == 844 and im.std() > 15, str(s)); ok(f'{R}: no errors', not g.errs, ' '.join(g.errs)[:300]); await g.context.close()
        g = await page('?debug=1&hold=1'); await g.click('#open'); await g.click('#species button:nth-child(2)'); await g.click('[data-tool=groom]'); await g.evaluate(STEP, 200)
        box = await g.evaluate('(() => { const r = document.querySelector("#panel").getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, document.querySelector("#panel").scrollHeight - document.querySelector("#panel").clientHeight]; })()'); ok('panel fits the phone screen', box[0] >= 0 and box[1] >= 0 and box[2] <= 390 and box[3] <= 844 and box[4] <= 0, str([round(x) for x in box])); await g.screenshot(path='shots/panel.png', timeout=8000) if False else None
        await g.evaluate('''() => { const w = __fl.world; w.s.wind = .8; w.s.length = 1.6; w.s.curl = .5; w.touch(0.1, 0.12); for (let i = 1; i < 12; i++) w.touch(0.1 - i * 0.02, 0.12 - i * 0.025); w.release(); w.cam.az = 1.1; w.cam.el = .3; w.cam.dist = 1.4; }'''); await g.evaluate(STEP, 260)
        link = await g.evaluate('''async () => { let u = ''; Object.defineProperty(navigator, 'share', { value: async (o) => { u = o.url; }, configurable: true }); document.querySelector('#share').click(); await new Promise(r => setTimeout(r, 100)); return u; }'''); A = await g.evaluate('({s: __fl.world.s, c: [__fl.world.cam.az, __fl.world.cam.el, __fl.world.cam.dist], g: __fl.world.guides.length, q: [...__fl.world.goals].reduce((a, x) => a + Math.abs(x), 0)})')
        h = await page('?debug=1&hold=1' + link[link.index('#'):] if '#' in link else ''); B = await h.evaluate('({s: __fl.world.s, c: [__fl.world.cam.az, __fl.world.cam.el, __fl.world.cam.dist], g: __fl.world.guides.length, q: [...__fl.world.goals].reduce((a, x) => a + Math.abs(x), 0)})')
        same = A['g'] == B['g'] == 1 and all(abs(x - y) < .01 for x, y in zip(A['c'], B['c'])) and all(A['s'][k] == B['s'][k] if isinstance(A['s'][k], str) else abs(A['s'][k] - B['s'][k]) < .01 for k in A['s']); ok('share link restores species, groom, settings and camera', same and abs(A['q'] - B['q']) < A['q'] * .01, f'{len(link)} characters, groom sum {A["q"]:.0f} and {B["q"]:.0f}')
        await g.context.close(); await h.context.close(); g = await page('?renderer=none'); ok('clear message when nothing works', await g.evaluate('!document.querySelector("#sorry").hidden && document.querySelector("#sorry").innerText.length > 40')); await g.context.close()
        g = await page('?debug=1&hold=1'); n = await g.evaluate('async () => { const e = __fl.engine; const p = new Promise((r) => { const t = setInterval(() => { if (__fl.engine !== e) { clearInterval(t); r(true); } }, 100); setTimeout(() => r(false), 9000); }); e.onLost("test"); return p; }'); ok('recovers when the GPU is lost', n); await g.context.close(); await b.close()
    print('FAILED: ' + ', '.join(bad) if bad else 'all passed'); sys.exit(bool(bad))
asyncio.run(main())
