// Writes public/layers.bin (wing layer heights and rolls for the default method at 17 folds) and public/volume.bin (distance to the skin).
import { writeFileSync } from 'node:fs';
import { Body, NU, NV } from '../src/owl/body.ts'; import { LEG_R, legAt, outward, settle } from '../src/owl/anatomy.ts'; import { K, resolve } from '../src/owl/resolve.ts'; import { VOL } from '../src/owl/volume.ts';
const n = resolve(0, 'none', false).S.n, L = new Float32Array(n * 17 * 16);
for (let k = 0; k < 17; k++) { const S = resolve(k / 16, 'both', false).S; for (let j = 0; j < n; j++) for (let c = 0; c < K; c++) { L[(j * 17 + k) * 16 + c] = S.h[j * K + c]; L[(j * 17 + k) * 16 + 8 + c] = S.r[j * K + c]; } }
writeFileSync(new URL('../public/layers.bin', import.meta.url), new Uint8Array(L.buffer)); console.log('layers', n, 'feathers x 17 folds,', L.byteLength, 'bytes');
// skin points with their outward normals: trunk and head, caps over the two open ends, and the legs
const body = new Body(), P: number[] = [], G = NV + 1, add = (p: number[], q: number[]) => P.push(p[0], p[1], p[2], q[0], q[1], q[2]);
for (let i = 0; i <= NU; i++) for (let j = 0; j < NV; j++) { const k = (i * G + j) * 3; add([...body.bind.subarray(k, k + 3)], [...body.n.subarray(k, k + 3)]); }
const mid = (i: number) => { const c = [0, 0, 0]; for (let j = 0; j < NV; j++) for (let a = 0; a < 3; a++) c[a] += body.bind[(i * G + j) * 3 + a] / NV; return c; };
for (const [i, o] of [[0, 2], [NU, NU - 2]]) { const c = mid(i), d = mid(o), m = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], l = Math.hypot(...m), nn = m.map((x) => x / l); add(c, nn); for (let j = 0; j < NV; j += 2) for (const t of [0.33, 0.66]) { const k = (i * G + j) * 3; add([0, 1, 2].map((a) => c[a] + (body.bind[k + a] - c[a]) * t), nn); } }
for (const side of [1, -1]) for (let i = 0; i <= 22; i++) for (let j = 0; j < 14; j++) { const t = 0.05 + 0.95 * i / 22, c = legAt(t, side), a = j / 14 * 6.2832, r = LEG_R(t); let q = [c[0] + Math.sin(a) * r, c[1], c[2] + Math.cos(a) * r] as [number, number, number]; if (t < 0.92) q = settle(q, 4); add(q, t < 0.92 ? outward(q, 0.8) : [Math.sin(a), 0, Math.cos(a)]); }
const [nx, ny, nz] = VOL.n, D = new Float32Array(nx * ny * nz), m = P.length / 6;
for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const px = VOL.min[0] + (x + 0.5) / nx * VOL.size[0], py = VOL.min[1] + (y + 0.5) / ny * VOL.size[1], pz = VOL.min[2] + (z + 0.5) / nz * VOL.size[2]; let best = 1e9, at = 0;
  for (let i = 0; i < m; i++) { const dx = px - P[i * 6], dy = py - P[i * 6 + 1], dz = pz - P[i * 6 + 2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; at = i; } }
  const o = at * 6, dot = (px - P[o]) * P[o + 3] + (py - P[o + 1]) * P[o + 4] + (pz - P[o + 2]) * P[o + 5], far = Math.sqrt(best); D[(z * ny + y) * nx + x] = far < 1.5 ? dot : Math.sign(dot || 1) * Math.max(Math.abs(dot), far * 0.85); }
const B = new Float32Array(D.length); for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let s = 0, w = 0; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b, Z = z + c; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; const k = a || b || c ? 1 : 3; s += D[(Z * ny + Y) * nx + X] * k; w += k; } B[(z * ny + y) * nx + x] = s / w; }
const out = new Uint8Array(D.length); let inside = 0; for (let i = 0; i < D.length; i++) { out[i] = Math.max(0, Math.min(255, Math.round((B[i] - VOL.dmin) / VOL.dspan * 255))); if (B[i] < 0) inside++; }
writeFileSync(new URL('../public/volume.bin', import.meta.url), out); console.log('volume', VOL.n.join('x'), out.length, 'bytes,', (inside * VOL.size[0] * VOL.size[1] * VOL.size[2] / D.length).toFixed(0), 'cm3 inside');
