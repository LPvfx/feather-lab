"""Steps the page by hand and saves frames read back from the GPU. Fails if the wrong renderer is running.
usage: shoot.py OUT [--query '&species=owl'] [--size WxH] [--at 0.5,1,2] [--js 'code using world']"""
import argparse, asyncio, base64, os, time
from playwright.async_api import async_playwright
ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--query', default=''); ap.add_argument('--size', default='900x900'); ap.add_argument('--at', default='0.6'); ap.add_argument('--js', default=''); ap.add_argument('--each', default='')
ap.add_argument('--url', default='http://localhost:4173/'); ap.add_argument('--fps', type=int, default=60); a = ap.parse_args()
GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan,WebGPU', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    w, h = map(int, a.size.split('x')); os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=GPU); pg = await b.new_page(viewport={'width': w, 'height': h})
        pg.on('console', lambda m: print('  [page]', m.type, m.text[:900])); pg.on('pageerror', lambda e: print('  [error]', str(e)[:900]))
        await pg.goto(f'{a.url}?debug=1&hold=1{a.query}'); await pg.wait_for_function('window.__fl || document.body.classList.contains("failed")', timeout=90000)
        kind = await pg.evaluate('window.__fl ? __fl.engine.kind : document.querySelector("#why").textContent'); assert kind == ('WebGL2' if 'webgl2' in a.query else 'WebGPU'), kind
        if a.js: await pg.evaluate('(c) => new Function("world", c)(__fl.world)', a.js)
        t = 0.0
        for k, x in enumerate(a.at.split(',')):
            x = float(x); n = max(0, round((x - t) * a.fps)); t = x; t0 = time.time()
            url = await pg.evaluate('''async ([n, dt, each]) => { const {world, engine} = __fl; const f = each ? new Function('world', 't', each) : null; for (let i = 0; i < n; i++) { if (f) f(world, world.time); world.tick(dt, false); if (i % 10 === 9) await engine.idle(); }
              const im = await engine.capture(() => world.tick(0)); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').putImageData(im, 0, 0); return c.toDataURL('image/png'); }''', [n, 1 / a.fps, a.each])
            fn = a.out if ',' not in a.at else a.out.replace('.png', f'-{k}.png'); open(fn, 'wb').write(base64.b64decode(url.split(',')[1])); print(fn, f'{time.time() - t0:.1f}s')
        await b.close()
asyncio.run(main())
