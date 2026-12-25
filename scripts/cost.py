"""Relative cost of drawing, in software. Not a frame rate: only useful to compare one version with another.
usage: cost.py [URL]"""
import asyncio, sys
from playwright.async_api import async_playwright
URL = (sys.argv[1:] or ['http://localhost:4173/'])[0]
GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan,WebGPU', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=GPU); c = await b.new_context(viewport={'width': 390, 'height': 700}, device_scale_factor=2, is_mobile=True, has_touch=True); g = await c.new_page(); await g.goto(URL + '?debug=1&hold=1'); await g.wait_for_function('window.__fl', timeout=60000)
        for name, js in [('whole bird', 'c.home()'), ('half zoom', 'c.dist=.8;c.at=[.02,.02,.08]'), ('close up', 'c.dist=.3;c.at=[.03,.02,.14]')]:
            r = await g.evaluate('''async (j) => { const {world, engine} = __fl; new Function('c', j)(world.cam); world.cam.snap(); await engine.capture(() => world.tick(1/60)); const t = performance.now(); for (let i = 0; i < 4; i++) await engine.capture(() => world.tick(1/60)); return [(performance.now() - t) / 4, world.plumage.count]; }''', js); print(f'{name:11s} {r[0]:7.0f} ms   {r[1]} feathers', flush=True)
        t = await g.evaluate('() => { const w = __fl.world, t = performance.now(); for (let i = 0; i < 200; i++) w.pick(Math.sin(i) * .4, Math.cos(i) * .4); return (performance.now() - t) / 200; }'); print(f'finding the finger {t:.2f} ms each'); await b.close()
asyncio.run(main())
