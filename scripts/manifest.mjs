// Prints the asset manifest for a direct Workers upload; `upload` sends the files using a short-lived upload token on stdin.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.jpg': 'image/jpeg' };
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk('dist').map((f) => { const b = readFileSync(f); return { path: '/' + relative('dist', f), b, type: TYPES[extname(f)] ?? 'application/octet-stream', hash: createHash('sha256').update(b.toString('base64') + extname(f)).digest('hex').slice(0, 32) }; }).filter((f) => f.path !== '/_headers');
if (process.argv[2] !== 'upload') {
  console.log(JSON.stringify(Object.fromEntries(files.map((f) => [f.path, { hash: f.hash, size: f.b.length }]))));
} else {
  const { jwt, account, buckets } = JSON.parse(readFileSync(0, 'utf8'));
  let done = jwt;
  for (const bucket of buckets) {
    const form = new FormData();
    for (const h of bucket) { const f = files.find((x) => x.hash === h); form.append(h, new Blob([f.b.toString('base64')], { type: f.type }), h); }
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/assets/upload?base64=true`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: form });
    const j = await r.json();
    if (!r.ok) { console.error(r.status, JSON.stringify(j)); process.exit(1); }
    if (j.result?.jwt) done = j.result.jwt;
  }
  console.log(done);
}
