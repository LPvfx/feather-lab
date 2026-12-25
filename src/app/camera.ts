import { add, clamp, cross, mix, mul, norm, sub, type V3 } from './math.ts';
export const HOME = { az: 0.62, el: 0.13, dist: 2.35, at: [-0.05, 0.02, 0] as V3 };
export class Camera {
  az = HOME.az; el = HOME.el; dist = HOME.dist; at: V3 = [...HOME.at]; // where it is going
  now = { az: HOME.az, el: HOME.el, dist: HOME.dist, at: [...HOME.at] as V3 };
  aspect = 1; private lean = -1; tan = Math.tan(0.24); pos: V3 = [0, 0, 1]; right: V3 = [1, 0, 0]; up: V3 = [0, 1, 0]; fwd: V3 = [0, 0, -1]; vp = new Float32Array(16);
  /** A phone held upright sees less across, so stand further back. */
  fit() { return this.aspect < 0.95 ? Math.pow(0.95 / this.aspect, 0.68) : 1; }
  orbit(dx: number, dy: number) { const k = clamp(this.dist / 1.4, 0.35, 1); this.az -= dx * 3.4 * k; this.el = clamp(this.el + dy * 2.4 * k, -0.6, 1.25); }
  zoom(k: number, toward?: V3) { const d = clamp(this.dist * k, 0.045, 3.4); if (toward && k < 1) { const t = 1 - d / this.dist; this.at = this.at.map((x, i) => mix(x, toward[i], clamp(t * 1.4, 0, 1))) as V3; } else if (k > 1) { const t = clamp((d / this.dist - 1) * 1.2, 0, 1); this.at = this.at.map((x, i) => mix(x, HOME.at[i], t)) as V3; } this.dist = d; }
  home() { Object.assign(this, { az: HOME.az + Math.round((this.az - HOME.az) / (2 * Math.PI)) * 2 * Math.PI, el: HOME.el, dist: HOME.dist, at: [...HOME.at] }); }
  snap() { this.now = { az: this.az, el: this.el, dist: this.dist, at: [...this.at] }; }
  update(dt: number, sway: number) {
    const e = 1 - Math.exp(-dt * 9), n = this.now; n.az += (this.az - n.az) * e; n.el += (this.el - n.el) * e; n.dist *= Math.pow(this.dist / n.dist, e); n.at = n.at.map((x, i) => x + (this.at[i] - x) * e) as V3;
    const far = clamp((n.dist - 0.4) / 1.2, 0, 1), want = clamp((0.95 - this.aspect) * 0.8, 0, 0.4); this.lean = this.lean < 0 ? want : this.lean + (want - this.lean) * e; // upright screens see the bird more from the front
    const az = n.az + this.lean * far + sway * 0.025, D = n.dist * mix(1, this.fit(), clamp((n.dist - 0.4) / 1.2, 0, 1)), c = Math.cos(n.el);
    this.pos = add(n.at, mul([Math.sin(az) * c, Math.sin(n.el), Math.cos(az) * c], D)); this.fwd = norm(sub(n.at, this.pos)); this.right = norm(cross(this.fwd, [0, 1, 0])); this.up = cross(this.right, this.fwd);
    this.vp = project(this.pos, this.right, this.up, this.fwd, this.tan, this.aspect, Math.max(D * 0.12, 0.006), D + 6);
  }
  ray(x: number, y: number): V3 { return norm(add(this.fwd, add(mul(this.right, x * this.tan * this.aspect), mul(this.up, y * this.tan)))); }
}
const dt3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function project(p: V3, r: V3, u: V3, f: V3, t: number, asp: number, n: number, far: number) {
  const a = 1 / (t * asp), b = 1 / t, k = far / (far - n);
  return new Float32Array([r[0] * a, u[0] * b, f[0] * k, f[0], r[1] * a, u[1] * b, f[1] * k, f[1], r[2] * a, u[2] * b, f[2] * k, f[2], -dt3(r, p) * a, -dt3(u, p) * b, -dt3(f, p) * k - n * k, -dt3(f, p)]);
}
export function ortho(c: V3, f: V3, half: number, depth: number) {
  const r = norm(cross(f, [0, 1, 0.01])), u = cross(r, f), a = 1 / half, k = 1 / (2 * depth);
  return new Float32Array([r[0] * a, u[0] * a, f[0] * k, 0, r[1] * a, u[1] * a, f[1] * k, 0, r[2] * a, u[2] * a, f[2] * k, 0, -dt3(r, c) * a, -dt3(u, c) * a, -dt3(f, c) * k + 0.5, 1]);
}
