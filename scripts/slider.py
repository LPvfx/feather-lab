"""Drags the fold slider with real touch events and checks the wing follows. usage: slider.py [URL]"""
import asyncio, sys
from playwright.async_api import async_playwright
URL = (sys.argv[1:] or ['http://localhost:4173/wing.html'])[0]
GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan,WebGPU', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=GPU); c = await b.new_context(viewport={'width': 390, 'height': 700}, has_touch=True, is_mobile=True); g = await c.new_page()
        await g.goto(URL + '?hold=1'); await g.wait_for_function('window.__fl', timeout=30000); cdp = await c.new_cdp_session(g)
        r = await g.evaluate('(() => { const r = document.querySelector("#fold").getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width, r.height]; })()'); out = []
        state = 'async () => { await __fl.engine.capture(() => __fl.world.tick(1/60)); return [Number(document.querySelector("#fold").value), document.querySelector("#say2").textContent, scrollY, visualViewport.scale]; }'
        t = lambda kind, x=None: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if x is None else [{'x': r[0] + r[2] * x, 'y': r[1]}]})
        await t('touchStart', .06)
        for x in (.2, .35, .5, .65, .8, .94): await t('touchMove', x); await asyncio.sleep(.03); out.append(await g.evaluate(state))
        await t('touchEnd')
        for o in out: print(o)
        ok = out[-1][0] > .85 and all(a[0] < b[0] for a, b in zip(out, out[1:])) and out[-1][2] == 0 and out[-1][3] == 1; print('ok    slider follows the finger' if ok else 'FAIL  slider does not follow the finger'); await b.close(); sys.exit(not ok)
asyncio.run(main())
