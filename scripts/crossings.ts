// Folds the wing with each method and counts pairs of feathers that pass through each other.
import { resolve, type Method } from '../src/owl/resolve.ts';
console.log('method    fold  overlapping  crossing        deepest   stack volume  moved from natural   time');
for (const m of ['none', 'layers', 'pushout', 'contact', 'both'] as Method[]) for (const f of [0, 0.25, 0.5, 0.75, 1]) { const R = resolve(f, m).R!; console.log(`${m.padEnd(9)} ${f.toFixed(2)}  ${String(R.pairs).padStart(6)}   ${String(R.crossing).padStart(6)} (${(R.crossing / R.pairs * 100).toFixed(1).padStart(4)}%)  ${R.depth.toFixed(2).padStart(6)} cm  ${R.thick.toFixed(0).padStart(6)} cm3   ${R.bend.toFixed(2).padStart(6)} cm        ${R.ms.toFixed(0).padStart(5)} ms`); }
