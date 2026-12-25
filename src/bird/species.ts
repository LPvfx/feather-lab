import type { Shape } from './shape.ts';

/** How one kind of feather is coloured. Colours are linear RGB and run base -> middle -> tip along the feather. */
export interface Region {
  base: number[]; mid: number[]; tip: number[];
  /** where the middle colour gives way to the tip colour (0..1 along the feather) */
  tipAt: number; tipSoft: number;
  bars?: number; barDark?: number;        // cross bars: count along the feather, strength
  vermic?: number;                        // fine wavy pencilling
  spot?: number;                          // pale or dark drop near the tip
  fringe?: number;                        // edge takes the tip colour
  shaft?: number;                         // dark shaft streak
  film?: number; gloss?: number;          // iridescent keratin film thickness in nm, and how strong
}
export interface Species {
  id: string; name: string; note: string; shape: Shape;
  size: number;                           // body feather length in body lengths
  soft: number;                           // 0 crisp vanes .. 1 owl-soft edges
  eye: number[]; eyeR: number; bill: number[]; billLen: number; billDeep: number; billHook: number; leg: number[];
  regions: Region[];
  /** t is 0 along the back and 1 under the belly; r is random per feather */
  pick(part: 'body' | 'lesser' | 'covert' | 'tertial' | 'secondary' | 'primary' | 'tail', u: number, t: number, r: number): number;
}
const hex = (h: string) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const R = (base: string, mid: string, tip: string, tipAt = 0.8, tipSoft = 0.1, more: Partial<Region> = {}): Region => ({ base: hex(base), mid: hex(mid), tip: hex(tip), tipAt, tipSoft, ...more });

const perch: Shape = {
  lineX: [[0, 0.405], [0.06, 0.365], [0.12, 0.30], [0.22, 0.205], [0.36, 0.105], [0.6, -0.075], [0.85, -0.265], [1, -0.365]],
  lineY: [[0, 0.335], [0.06, 0.352], [0.12, 0.345], [0.22, 0.27], [0.36, 0.145], [0.6, 0.0], [0.85, -0.125], [1, -0.18]],
  wide: [[0, 0.004], [0.016, 0.029], [0.04, 0.056], [0.1, 0.083], [0.2, 0.085], [0.3, 0.112], [0.45, 0.152], [0.6, 0.15], [0.78, 0.103], [0.9, 0.055], [1, 0.026]],
  tall: [[0, 0.004], [0.016, 0.031], [0.04, 0.060], [0.1, 0.09], [0.2, 0.098], [0.3, 0.14], [0.45, 0.182], [0.6, 0.17], [0.78, 0.108], [0.9, 0.055], [1, 0.024]],
  shoulder: 0.33, wingTip: [-0.47, -0.17], wingChord: 0.115, wingRise: 0.02, tailLen: 0.30, tailSpread: 0.055, tailDrop: 0.0, eye: [0.082, 0.17],
};
const scale = (k: [number, number][], f: number | ((u: number) => number)) => k.map(([u, y]) => [u, y * (typeof f === 'number' ? f : f(u))] as [number, number]);

export const SPECIES: Species[] = [
  {
    id: 'starling', name: 'Starling', note: 'Iridescent gloss with pale tips', shape: perch, size: 0.088, soft: 0.1,
    eye: hex('#1a0f0a'), eyeR: 0.0125, bill: hex('#3a3228'), billLen: 0.125, billDeep: 0.021, billHook: 0.0, leg: hex('#7d4a3a'),
    regions: [
      R('#3c3a3e', '#0b0a0e', '#cdb489', 0.93, 0.03, { film: 545, gloss: 1.0, spot: 0.55 }),   // 0 head: violet to green
      R('#45434a', '#0a0a0d', '#c9a877', 0.90, 0.03, { film: 610, gloss: 1.0, spot: 0.8 }),    // 1 back: green
      R('#4a4850', '#0b0a0f', '#e8dfcf', 0.90, 0.035, { film: 470, gloss: 1.0, spot: 0.9 }),   // 2 breast: purple-blue
      R('#55535a', '#141318', '#efe8da', 0.86, 0.04, { film: 500, gloss: 0.6, spot: 1.0 }),    // 3 belly
      R('#3a3638', '#17130f', '#a9793f', 0.94, 0.03, { film: 590, gloss: 0.55, fringe: 0.8 }), // 4 coverts
      R('#3a3535', '#1d1815', '#9c6e3a', 0.97, 0.02, { film: 560, gloss: 0.32, fringe: 0.7 }), // 5 flight
      R('#393434', '#1c1816', '#a2794a', 0.97, 0.02, { film: 560, gloss: 0.32, fringe: 0.5 }), // 6 tail
    ],
    pick: (p, u, t, r) => p === 'tail' ? 6 : p === 'secondary' || p === 'primary' || p === 'tertial' ? 5 : p !== 'body' ? 4 : u < 0.2 + r * 0.03 ? 0 : t < 0.45 + r * 0.1 ? 1 : u < 0.55 + r * 0.1 ? 2 : 3,
  },
  {
    id: 'owl', name: 'Barn owl', note: 'Soft fringes, gold and grey pencilling', size: 0.105, soft: 0.9,
    shape: { ...perch,
      lineX: [[0, 0.282], [0.06, 0.262], [0.12, 0.20], [0.22, 0.13], [0.36, 0.085], [0.6, -0.05], [0.85, -0.2], [1, -0.285]],
      lineY: [[0, 0.383], [0.06, 0.390], [0.12, 0.383], [0.22, 0.29], [0.36, 0.165], [0.6, -0.02], [0.85, -0.185], [1, -0.26]],
      wide: [[0, 0.004], [0.016, 0.052], [0.032, 0.086], [0.06, 0.122], [0.1, 0.138], [0.2, 0.122], [0.3, 0.128], [0.45, 0.15], [0.6, 0.145], [0.78, 0.1], [0.9, 0.055], [1, 0.026]],
      tall: [[0, 0.004], [0.016, 0.054], [0.032, 0.09], [0.06, 0.128], [0.1, 0.14], [0.2, 0.128], [0.3, 0.142], [0.45, 0.17], [0.6, 0.162], [0.78, 0.104], [0.9, 0.053], [1, 0.024]],
      wingTip: [-0.44, -0.36], wingChord: 0.125, tailLen: 0.2, eye: [0.031, 0.185], heart: 0.16 },
    eye: hex('#0c0806'), eyeR: 0.0175, bill: hex('#d9c3a8'), billLen: 0.055, billDeep: 0.017, billHook: 0.9, leg: hex('#b9a48c'),
    regions: [
      R('#a79f94', '#ddd3c4', '#e6ddd0', 0.7, 0.2, {}),                                        // 0 face
      R('#c9bca8', '#bd8440', '#85807b', 0.74, 0.12, { vermic: 0.75, spot: 0.9 }),             // 1 crown and back
      R('#8f8a84', '#d8cebd', '#e2dacb', 0.7, 0.2, {}),                                        // 2 underside
      R('#cbbda6', '#b67d3b', '#85807b', 0.78, 0.1, { vermic: 0.8, spot: 0.7 }),               // 3 coverts
      R('#e2d4bc', '#bd8a4a', '#968c80', 0.88, 0.08, { bars: 4.5, barDark: 0.6, vermic: 0.45 }), // 4 flight
      R('#e8dcc8', '#dcb072', '#b5a690', 0.9, 0.08, { bars: 4, barDark: 0.55, vermic: 0.4 }),  // 5 tail
      R('#b98a50', '#a8682c', '#6b3d1c', 0.75, 0.15, {}),                                      // 6 rim of the facial disc
    ],
    pick: (p, u, t, r) => p === 'tail' ? 5 : p === 'secondary' || p === 'primary' || p === 'tertial' ? 4 : p !== 'body' ? 3 : u < 0.062 ? 0 : u < 0.086 ? 6 : t < 0.42 + r * 0.16 + 0.1 * (u > 0.3 ? 1 : 0) ? 1 : 2,
  },
  {
    id: 'jay', name: 'Jay', note: 'Pink-brown body, blue barred coverts', size: 0.1, soft: 0.45,
    shape: { ...perch, tall: scale(perch.tall, (u) => (u < 0.25 ? 1.12 : 1)), wide: scale(perch.wide, (u) => (u < 0.25 ? 1.1 : 1)), tailLen: 0.42, tailSpread: 0.065, wingTip: [-0.45, -0.19] },
    eye: hex('#6d8fb0'), eyeR: 0.0135, bill: hex('#26221f'), billLen: 0.095, billDeep: 0.027, billHook: 0.15, leg: hex('#9a7a62'),
    regions: [
      R('#8d8583', '#d9cfc9', '#2a2422', 0.72, 0.1, { shaft: 0.9 }),                           // 0 crown, streaked
      R('#6f6765', '#8f6b5e', '#a07a6b', 0.7, 0.2, {}),                                        // 1 back
      R('#7a7270', '#a37a6a', '#b78f80', 0.7, 0.2, {}),                                        // 2 breast
      R('#a8a2a0', '#d8d3ce', '#e2deda', 0.6, 0.2, {}),                                        // 3 rump and vent
      R('#1c1b1f', '#4f93d6', '#a9d2f2', 0.9, 0.1, { bars: 9, barDark: 1.0 }),                 // 4 blue coverts
      R('#3a3634', '#131214', '#2a282b', 0.9, 0.1, {}),                                        // 5 black flight
      R('#e9e5e0', '#d9d5d0', '#19181a', 0.62, 0.05, {}),                                      // 6 white-panelled secondaries
      R('#3a3535', '#141214', '#1b191b', 0.9, 0.1, { bars: 7, barDark: 0.25 }),                // 7 tail
      R('#2a2625', '#171415', '#171415', 0.8, 0.1, {}),                                        // 8 moustache
      R('#6a5c57', '#8b5f4b', '#9b6c56', 0.7, 0.2, {}),                                        // 9 shoulder
    ],
    pick: (p, u, t, r) => p === 'tail' ? 7 : p === 'primary' ? 5 : p === 'secondary' ? 6 : p === 'tertial' ? 5 : p === 'covert' ? (t > 0.28 ? 4 : 5) : p === 'lesser' ? 9
      : u > 0.045 && u < 0.15 && t > 0.5 + r * 0.03 && t < 0.72 ? 8 : u < 0.13 && t < 0.4 ? 0 : u > 0.8 ? 3 : u < 0.2 && t > 0.72 ? 3 : t < 0.5 ? 1 : 2,
  },
  {
    id: 'macaw', name: 'Scarlet macaw', note: 'Smooth, saturated, very long tail', size: 0.11, soft: 0.05,
    shape: { ...perch,
      lineX: [[0, 0.33], [0.06, 0.315], [0.12, 0.255], [0.22, 0.175], [0.36, 0.095], [0.6, -0.055], [0.85, -0.2], [1, -0.285]],
      lineY: [[0, 0.385], [0.06, 0.405], [0.12, 0.395], [0.22, 0.30], [0.36, 0.16], [0.6, -0.02], [0.85, -0.18], [1, -0.255]],
      wide: scale(perch.wide, (u) => (u < 0.03 ? 1.7 : u < 0.22 ? 1.16 : 0.9)), tall: scale(perch.tall, (u) => (u < 0.03 ? 1.9 : u < 0.22 ? 1.22 : 0.9)),
      wingTip: [-0.44, -0.40], wingChord: 0.12, tailLen: 0.78, tailSpread: 0.05 },
    eye: hex('#d9cf8a'), eyeR: 0.0125, bill: hex('#e9dcc6'), billLen: 0.125, billDeep: 0.055, billHook: 1.0, leg: hex('#4a4442'),
    regions: [
      R('#8f8a88', '#a80d0a', '#cc2a12', 0.7, 0.2, {}),                                        // 0 red body
      R('#b9b1a8', '#dcd3c8', '#e0d8ce', 0.7, 0.2, {}),                                        // 1 bare face
      R('#8a3a18', '#d99a10', '#2f7a38', 0.88, 0.05, { fringe: 0.1 }),                         // 2 yellow coverts, green tips
      R('#24303a', '#10439c', '#1a58b4', 0.8, 0.2, { film: 455, gloss: 0.12 }),                // 3 blue flight
      R('#8f2a1a', '#a51210', '#1f4c9c', 0.86, 0.1, {}),                                       // 4 red tail, blue tip
      R('#7a7f88', '#4f9ad8', '#6db4e8', 0.7, 0.2, {}),                                        // 5 pale blue rump
    ],
    pick: (p, u, t, r) => p === 'tail' ? 4 : p === 'primary' || p === 'secondary' || p === 'tertial' ? 3 : p === 'covert' ? 2 : p === 'lesser' ? (u > 0.24 + r * 0.04 ? 2 : 0) : u > 0.8 ? 5 : u < 0.085 && t > 0.3 && t < 0.85 ? 1 : 0,
  },
];
