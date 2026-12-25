// Checks the roof-tile rule: wherever two resting feathers cover the same skin, one is above the other everywhere.
import { buildSkin } from '../src/bird/shape.ts';
import { SPECIES } from '../src/bird/species.ts';
import { FEATHER_FLOATS, growPlumage, restPoint, DOWN } from '../src/bird/plumage.ts';
import { readFileSync } from 'node:fs';
const fields = /struct Feather \{([^}]*)\}/.exec(readFileSync('src/shaders/common.wgsl', 'utf8'))![1].split('vec4f').length - 1;
if (fields * 4 !== FEATHER_FLOATS) { console.error(`shader reads ${fields * 4} floats per feather, code writes ${FEATHER_FLOATS}`); process.exit(1); }
for (const sp of SPECIES) {
  const skin = buildSkin(sp.shape), t = performance.now(), p = growPlumage(sp, skin, 3600), ms = performance.now() - t;
  const cells = new Map<string, [number, number][]>();
  for (let i = 0; i < p.count; i++) {
    if (p.data[i * FEATHER_FLOATS + 3] === DOWN) continue;
    for (let a = 1; a <= 12; a++) for (let b = -3; b <= 3; b++) {
      const q = restPoint(p.data, i, skin, a / 12, b / 3 * 0.9); if (q.u > 1) continue;
      const k = `${q.surf}:${Math.round(q.u * 260)}:${Math.round((q.surf ? q.v : q.v - Math.floor(q.v)) * 160)}`;
      (cells.get(k) ?? cells.set(k, []).get(k)!).push([i, q.h - 0.085 * p.data[i * FEATHER_FLOATS + 17] * q.u]);
    }
  }
  const sign = new Map<string, number>(); let pairs = 0, bad = 0, layers = 0, tight = 0;
  for (const c of cells.values()) {
    const ids = new Map(c); layers += ids.size; const l = [...ids];
    for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
      const [i, j] = l[a][0] < l[b][0] ? [l[a], l[b]] : [l[b], l[a]], d = i[1] - j[1], k = `${i[0]}-${j[0]}`, s = Math.sign(d);
      if (Math.abs(d) < 2e-5) tight++;
      if (!sign.has(k)) { sign.set(k, s); pairs++; } else if (sign.get(k) !== s) { bad++; }
    }
  }
  const bad2 = [...p.data].filter((x) => !Number.isFinite(x)).length + [...skin.pos, ...skin.nrm, ...skin.tan].filter((x) => !Number.isFinite(x)).length;
  console.log(`${sp.id.padEnd(9)} ${p.count} feathers (down ${p.kinds[0]}, contour ${p.kinds[1]}, covert ${p.kinds[2]}, flight ${p.kinds[3]}, tail ${p.kinds[4]})  ${ms.toFixed(0)} ms  overlap ${(layers / cells.size).toFixed(1)}  pairs ${pairs}  crossings ${bad}  nearly level ${tight}  not finite ${bad2}`);
  if (bad || bad2) process.exitCode = 1;
}
