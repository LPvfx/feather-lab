"""How soon feathers answer a grooming stroke, in 60 fps frames after the finger moves. usage: groom_delay.py [URL]"""
import asyncio, sys
from playwright.async_api import async_playwright
URL = (sys.argv[1:] or ['http://localhost:4173/'])[0]
GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan,WebGPU', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=GPU); g = await b.new_page(viewport={'width': 390, 'height': 700}); await g.goto(URL + '?debug=1&hold=1'); await g.wait_for_function('window.__fl', timeout=60000)
        r = await g.evaluate('''async () => { const {world: w, engine: e} = __fl; w.s.wind = w.shown.wind = 0; w.s.tool = 'groom'; w.s.length = 1.7; for (let i = 0; i < 20; i++) w.tick(1/60, false); const a = await e.peek(), out = []; let half = -1;
          for (let k = 0; k < 40; k++) { if (k < 15) (w.aim ?? w.touch).call(w, 0.12 - k * 0.012, 0.1 - k * 0.02); if (k === 15) w.release(); w.tick(1/60, false); const b = await e.peek(); let n = 0, m = 0; for (let i = 0; i < b.length; i += 12) { const d = Math.abs(b[i + 9] - a[i + 9]) + Math.abs(b[i + 8] - a[i + 8]); if (d > 0.08) n++; m = Math.max(m, d); } out.push(n); }
          return out; }''')
        first = next((i for i, n in enumerate(r) if n), None); print('feathers turned, by frame:', r); print(f'first response: frame {first} = {first * 1000 / 60:.0f} ms; 90% done {next(i for i, n in enumerate(r) if n >= .9 * r[-1]) - 15:+d} frames from lifting the finger'); await b.close()
asyncio.run(main())
