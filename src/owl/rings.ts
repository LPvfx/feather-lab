import { curve } from '../app/math.ts';
/** The trunk, neck and head as rings along a curved line, tail base to face. Read off a side photograph; estimates. */
//            z     y     tilt  half width, towards the back, towards the front
export const RINGS = [
  [-9.4, 5.3, 36, 1.2, 0.9, 1.0], [-7.4, 6.8, 40, 2.6, 1.9, 2.5], [-4.5, 9.0, 45, 4.3, 3.3, 4.5], [-1.4, 11.8, 52, 5.3, 4.2, 5.5], [0.9, 14.8, 60, 5.6, 4.6, 5.6],
  [2.0, 17.8, 72, 5.4, 4.7, 5.0], [2.4, 20.4, 80, 5.0, 4.6, 4.3], [2.6, 22.7, 62, 4.9, 4.7, 3.6], [3.3, 24.4, 38, 5.1, 4.9, 3.7], [4.7, 25.4, 14, 5.25, 4.95, 4.2], [6.2, 25.6, 4, 5.05, 4.75, 4.5],
];
export const RING_AT = [0, 1, 2, 3, 4, 5].map((k) => curve(RINGS.map((r, i) => [i / (RINGS.length - 1), r[k]] as [number, number])));
