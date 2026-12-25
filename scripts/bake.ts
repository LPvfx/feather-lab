// Writes the crossings and stack volume for every method at 17 folds, for the pages to quote:
// overlapping pairs, crossings on the flat wing, volume in cubic cm, crossings as drawn on the owl.
import { writeFileSync } from 'node:fs';
import { drawn } from './drawn.ts';
import { resolve, type Method } from '../src/owl/resolve.ts';
const o: Record<string, number[][]> = {}; for (const m of ['none', 'layers', 'pushout', 'contact', 'both'] as Method[]) o[m] = Array.from({ length: 17 }, (_, i) => { const { S, R } = resolve(i / 16, m); return [R!.pairs, R!.crossing, Math.round(R!.thick), drawn(S, i / 16).crossing]; });
writeFileSync(new URL('../src/owl/measured.json', import.meta.url), JSON.stringify(o));
for (const [k, v] of Object.entries(o)) console.log(k.padEnd(8), 'flat', v.map((x) => x[1]).join(' '), '| on the owl', v.map((x) => x[3]).join(' '), '| volume', v[0][2], 'to', v[16][2]);
