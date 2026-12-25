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
  skin: number[];                          // the soft under-layer glimpsed between feathers
  lid: number[]; tilt: number;             // eyelid colour; how far the bill dips, in radians
  out?: number;                            // how far the bill stands clear of a flat face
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
  lineX: [[0, 0.402], [0.06, 0.355], [0.12, 0.297], [0.22, 0.21], [0.36, 0.105], [0.6, -0.075], [0.85, -0.265], [1, -0.365]],
  lineY: [[0, 0.335], [0.06, 0.341], [0.12, 0.336], [0.22, 0.268], [0.36, 0.145], [0.6, 0.0], [0.85, -0.125], [1, -0.18]],
  wide: [[0, 0.007], [0.016, 0.022], [0.04, 0.045], [0.075, 0.071], [0.11, 0.083], [0.2, 0.085], [0.3, 0.112], [0.45, 0.152], [0.6, 0.15], [0.78, 0.103], [0.9, 0.055], [1, 0.026]],
  tall: [[0, 0.007], [0.016, 0.024], [0.04, 0.050], [0.075, 0.078], [0.11, 0.090], [0.2, 0.098], [0.3, 0.14], [0.45, 0.182], [0.6, 0.17], [0.78, 0.108], [0.9, 0.055], [1, 0.024]],
  shoulder: 0.33, wingTip: [-0.53, -0.185], wingChord: 0.108, wingRise: 0.02, tailLen: 0.30, tailSpread: 0.055, tailDrop: 0.0, eye: [0.070, 0.192],
};
const scale = (k: [number, number][], f: number | ((u: number) => number)) => k.map(([u, y]) => [u, y * (typeof f === 'number' ? f : f(u))] as [number, number]);

export const SPECIES: Species[] = [
  {
    id: 'starling', skin: hex('#141316'), name: 'Starling', note: 'Iridescent gloss with pale tips', shape: perch, size: 0.088, soft: 0.1,
    lid: hex('#17131a'), tilt: 0.05, eye: hex('#3a2214'), eyeR: 0.0152, bill: hex('#c9962a'), billLen: 0.125, billDeep: 0.021, billHook: 0.0, leg: hex('#9a5744'),
    regions: [
      R('#2a282c', '#0a090c', '#b9a27c', 0.84, 0.03, { film: 545, gloss: 1.0, spot: 0.55 }),   // 0 head: violet
      R('#2e2c31', '#09090b', '#a98a5c', 0.83, 0.03, { film: 610, gloss: 1.0, spot: 0.8 }),    // 1 back: green
      R('#2e2c32', '#0a090c', '#d9d0c0', 0.83, 0.03, { film: 395, gloss: 1.0, spot: 0.9 }),    // 2 breast: blue-green to purple
      R('#333136', '#0c0b0e', '#e2dac8', 0.80, 0.03, { film: 405, gloss: 0.5, spot: 1.0 }),    // 3 belly
      R('#2c292a', '#110f0e', '#8a6236', 0.95, 0.025, { film: 590, gloss: 0.6, fringe: 0.45 }), // 4 coverts
      R('#2c2827', '#191614', '#8a6034', 0.97, 0.02, { film: 560, gloss: 0.3, fringe: 0.55 }), // 5 flight
      R('#2c2827', '#191614', '#8e6a40', 0.97, 0.02, { film: 560, gloss: 0.3, fringe: 0.4 }),  // 6 tail
    ],
    pick: (p, u, t, r) => p === 'tail' ? 6 : p === 'secondary' || p === 'primary' || p === 'tertial' ? 5 : p === 'lesser' && u < 0.12 + r * 0.09 ? 1 : p !== 'body' ? 4 : u < 0.2 + r * 0.03 ? 0 : t < 0.45 + r * 0.1 ? 1 : u < 0.55 + r * 0.1 ? 2 : 3,
  },
  {
    id: 'owl', skin: hex('#a89f92'), name: 'Barn owl', note: 'Soft fringes, gold and grey pencilling', size: 0.105, soft: 0.9,
    shape: { ...perch,
      lineX: [[0, 0.282], [0.06, 0.262], [0.12, 0.20], [0.22, 0.13], [0.36, 0.085], [0.6, -0.05], [0.85, -0.2], [1, -0.285]],
      lineY: [[0, 0.383], [0.06, 0.390], [0.12, 0.383], [0.22, 0.29], [0.36, 0.165], [0.6, -0.02], [0.85, -0.185], [1, -0.26]],
      wide: [[0, 0.004], [0.016, 0.052], [0.032, 0.086], [0.06, 0.122], [0.1, 0.138], [0.2, 0.136], [0.3, 0.138], [0.45, 0.15], [0.6, 0.145], [0.78, 0.1], [0.9, 0.055], [1, 0.026]],
      tall: [[0, 0.004], [0.016, 0.054], [0.032, 0.09], [0.06, 0.128], [0.1, 0.142], [0.2, 0.156], [0.3, 0.162], [0.45, 0.172], [0.6, 0.162], [0.78, 0.104], [0.9, 0.053], [1, 0.024]],
      wingTip: [-0.44, -0.36], wingChord: 0.125, tailLen: 0.2, eye: [0.034, 0.195], heart: 0.16 },
    lid: hex('#8a6f5c'), tilt: 1.12, out: 0.020, eye: hex('#1c120c'), eyeR: 0.0195, bill: hex('#d9c3a8'), billLen: 0.060, billDeep: 0.0155, billHook: 0.4, leg: hex('#b9a48c'),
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
    id: 'jay', skin: hex('#6b5a52'), name: 'Jay', note: 'Pink-brown body, blue barred coverts', size: 0.1, soft: 0.45,
    shape: { ...perch, tall: scale(perch.tall, (u) => (u < 0.25 ? 1.12 : 1)), wide: scale(perch.wide, (u) => (u < 0.25 ? 1.1 : 1)), tailLen: 0.42, tailSpread: 0.065, wingTip: [-0.47, -0.185], wingChord: 0.105 },
    lid: hex('#3a302c'), tilt: 0.08, eye: hex('#7fa3c4'), eyeR: 0.0165, bill: hex('#26221f'), billLen: 0.088, billDeep: 0.025, billHook: 0.15, leg: hex('#9a7a62'),
    regions: [
      R('#8d8583', '#d9cfc9', '#2a2422', 0.72, 0.1, { shaft: 0.9 }),                           // 0 crown, streaked
      R('#5a5250', '#6c5850', '#755f57', 0.7, 0.2, {}),                                        // 1 back
      R('#5f5755', '#735d55', '#7f685f', 0.7, 0.2, {}),                                        // 2 breast
      R('#a8a2a0', '#d8d3ce', '#e2deda', 0.6, 0.2, {}),                                        // 3 rump and vent
      R('#1c1b1f', '#4f93d6', '#a9d2f2', 0.9, 0.1, { bars: 9, barDark: 1.0 }),                 // 4 blue coverts
      R('#3a3634', '#131214', '#2a282b', 0.9, 0.1, {}),                                        // 5 black flight
      R('#e9e5e0', '#d9d5d0', '#19181a', 0.62, 0.05, {}),                                      // 6 white-panelled secondaries
      R('#3a3535', '#141214', '#1b191b', 0.9, 0.1, { bars: 7, barDark: 0.25 }),                // 7 tail
      R('#2a2625', '#171415', '#171415', 0.8, 0.1, {}),                                        // 8 moustache
      R('#574d49', '#6e574d', '#775f55', 0.7, 0.2, {}),                                        // 9 shoulder
    ],
    pick: (p, u, t, r) => p === 'tail' ? 7 : p === 'primary' ? 5 : p === 'secondary' ? 6 : p === 'tertial' ? 5 : p === 'covert' ? (t > 0.68 ? 4 : t > 0.5 ? 6 : 5) : p === 'lesser' ? (u > 0.2 ? 9 : 1)
      : u > 0.02 && u < 0.115 && t > 0.56 + r * 0.03 && t < 0.70 ? 8 : u < 0.12 && t < 0.26 + r * 0.06 ? 0 : u > 0.8 ? 3 : u < 0.19 && t > 0.70 ? 3 : t < 0.5 ? 1 : 2,
  },
  {
    id: 'macaw', skin: hex('#7d1410'), name: 'Scarlet macaw', note: 'Smooth, saturated, very long tail', size: 0.11, soft: 0.05,
    shape: { ...perch,
      lineX: [[0, 0.345], [0.06, 0.308], [0.12, 0.252], [0.22, 0.175], [0.36, 0.095], [0.6, -0.055], [0.85, -0.2], [1, -0.285]],
      lineY: [[0, 0.392], [0.06, 0.400], [0.12, 0.388], [0.22, 0.298], [0.36, 0.16], [0.6, -0.02], [0.85, -0.18], [1, -0.255]],
      wide: scale(perch.wide, (u) => (u < 0.03 ? 2.0 : u < 0.05 ? 1.45 : u < 0.22 ? 1.16 : 0.9)), tall: scale(perch.tall, (u) => (u < 0.03 ? 2.2 : u < 0.05 ? 1.55 : u < 0.22 ? 1.2 : 0.9)),
      eye: [0.074, 0.190],
      wingTip: [-0.44, -0.40], wingChord: 0.12, tailLen: 0.78, tailSpread: 0.05 },
    lid: hex('#cfc4b6'), tilt: 0.12, eye: hex('#d8c878'), eyeR: 0.0158, bill: hex('#e9dcc6'), billLen: 0.105, billDeep: 0.050, billHook: 1.0, leg: hex('#4a4442'),
    regions: [
      R('#8f8a88', '#a80d0a', '#cc2a12', 0.7, 0.2, {}),                                        // 0 red body
      R('#b9b1a8', '#dcd3c8', '#e0d8ce', 0.7, 0.2, {}),                                        // 1 bare face
      R('#8a3a18', '#d99a10', '#2f7a38', 0.88, 0.05, { fringe: 0.1 }),                         // 2 yellow coverts, green tips
      R('#24303a', '#10439c', '#1a58b4', 0.8, 0.2, { film: 455, gloss: 0.12 }),                // 3 blue flight
      R('#8f2a1a', '#a51210', '#1f4c9c', 0.86, 0.1, {}),                                       // 4 red tail, blue tip
      R('#7a7f88', '#4f9ad8', '#6db4e8', 0.7, 0.2, {}),                                        // 5 pale blue rump
    ],
    pick: (p, u, t, r) => p === 'tail' ? 4 : p === 'primary' || p === 'secondary' || p === 'tertial' ? 3 : p === 'covert' ? (u < 0.27 && t > 0.6 ? 0 : 2) : p === 'lesser' ? (u > 0.24 + r * 0.04 ? 2 : 0) : u > 0.8 ? 5 : u < 0.088 && t > 0.27 && t < 0.80 ? 1 : 0,
  },
];
