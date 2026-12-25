// Checks the roof-tile rule: wherever two resting feathers cover the same skin, one is above the other everywhere.
import { buildSkin, sample } from '../src/bird/shape.ts';
import { SPECIES } from '../src/bird/species.ts';
import { FEATHER_FLOATS, growPlumage, restPoint, DOWN } from '../src/bird/plumage.ts';
import { readFileSync } from 'node:fs';
const fields = /struct Feather \{([^}]*)\}/.exec(readFileSync('src/shaders/common.wgsl', 'utf8'))![1].split('vec4f').length - 1;
if (fields * 4 !== FEATHER_FLOATS) { console.error(`shader reads ${fields * 4} floats per feather, code writes ${FEATHER_FLOATS}`); process.exit(1); }
for (const sp of SPECIES) {
  const skin = buildSkin(sp.shape), t = performance.now(), p = growPlumage(sp, skin, 3600), ms = performance.now() - t;
  // the skin may bulge, but must never double back on itself
  let folds = 0; for (const v of [0, 0.25, 0.4, 0.5]) for (let u = 0.03; u < 0.9; u += 0.016) { const [a, b, c] = [0, 0.016, 0.032].map((d) => sample(skin.pos, 0, u + d, v)); if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) + (b[2] - a[2]) * (c[2] - b[2]) < 0) folds++; }
  let flips = 0; for (let j = 0; j < 24; j++) for (let i = 2; i < 60; i++) { const a = sample(skin.nrm, 0, i / 63, j / 24), b = sample(skin.nrm, 0, (i + 1) / 63, j / 24); if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0) flips++; }
  if (flips) { console.log(`${sp.id}: skin turns inside out at ${flips} places`); process.exitCode = 1; }
  if (folds) { console.log(`${sp.id}: skin doubles back at ${folds} places`); process.exitCode = 1; }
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
