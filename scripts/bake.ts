// Writes the measured crossings and stack volume for every method at 17 folds, for the wing page to quote.
import { writeFileSync } from 'node:fs';
import { resolve, type Method } from '../src/owl/resolve.ts';
const o: Record<string, number[][]> = {}; for (const m of ['none', 'layers', 'pushout', 'contact', 'both'] as Method[]) o[m] = Array.from({ length: 17 }, (_, i) => { const r = resolve(i / 16, m).R!; return [r.pairs, r.crossing, Math.round(r.thick)]; });
writeFileSync(new URL('../src/owl/measured.json', import.meta.url), JSON.stringify(o));
for (const [k, v] of Object.entries(o)) console.log(k.padEnd(8), 'crossings', v.map((x) => x[1]).join(' '), '| volume', v[0][2], 'to', v[16][2]);
