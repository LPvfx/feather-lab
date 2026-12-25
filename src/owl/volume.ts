/** The baked distance volume of the standing anatomy, in trunk space (cm). One byte per cell; `DMIN + byte / 255 * DSPAN` is the signed distance to the skin. */
export const VOL = { n: [38, 54, 44] as [number, number, number], min: [-11, -1, -14] as [number, number, number], size: [22, 32, 26] as [number, number, number], dmin: -2.5, dspan: 10.2 };
