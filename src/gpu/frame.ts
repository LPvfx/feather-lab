export const FRAME_WORDS = 112;
/** Word offsets into `struct Frame` in common.wgsl. */
export const F = { vp: 0, svp: 16, cam: 32, right: 36, up: 40, fwd: 44, res: 48, sun: 52, sunCol: 56, sky: 60, ground: 64, wind: 68, gust: 72, gustDir: 76, touch: 80, touchV: 84, misc: 88, look: 92, skyVp: 96 } as const;
export const SOLID_FLOATS = 12; // position, normal, colour + material, uv
export const POSE_FLOATS = 12;
export const FEATHER_FLOATS = 20;
export interface BirdData { feathers: Float32Array; near: Uint32Array; count: number; }
export interface Engine {
  readonly kind: 'WebGPU' | 'WebGL2'; readonly detail: string; readonly software: boolean; readonly maxFeathers: number;
  gpuMs: number;
  resize(w: number, h: number): void;
  /** New feathers. Growth starts at `grown` (0 bare, 1 full). */
  setBird(b: BirdData, goals: Float32Array, grown: number): void;
  /** Feathers already shaped on the CPU: eight heights and eight rolls each. */
  setQuills?(feathers: Float32Array, poses: Float32Array, count: number): void;
  /** The whole owl's wings, still flat, with the bend that wraps them on. They are the first `n` feathers. */
  setSpine?(d: Float32Array, n: number): void;
  setGoals(g: Float32Array, from: number, to: number): void;
  setSkin(t: Float32Array): void;
  setRegions(r: Float32Array): void;
  setSolid(v: Float32Array): void;
  /** `u` holds the frame; `times` are the clock values of each fixed simulation step to run first. */
  frame(u: Float32Array, times: number[], draw: boolean): void;
  idle(): Promise<unknown>;
  capture(draw: () => void): Promise<ImageData>;
  /** Poses, for tests only. */
  peek(): Promise<Float32Array>;
  destroy(): void; onLost: ((why: string) => void) | null;
}
/** Feather strip: SEG steps along the shaft and an odd number of points across. */
export function strip(seg: number, across = 3) {
  const v: number[] = [], i: number[] = [];
  for (let a = 0; a <= seg; a++) for (let x = 0; x < across; x++) v.push(a / seg, x / (across - 1) * 2 - 1);
  for (let a = 0; a < seg; a++) for (let k = 0; k < across - 1; k++) { const q = a * across + k; i.push(q, q + 1, q + across, q + 1, q + across + 1, q + across); }
  return { v: new Float32Array(v), i: new Uint16Array(i) };
}
export function skinIndex(surfs = [0, 1, 2]) {
  const i: number[] = []; for (const s of surfs) for (let y = 0; y < 48; y++) for (let x = 0; x < 63; x++) { const q = s * 3136 + y * 64 + x; i.push(q, q + 1, q + 64, q + 1, q + 65, q + 64); }
  return new Uint16Array(i);
}
