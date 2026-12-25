// Shared by WebGPU and WebGL2 (translated to GLSL on load), so every declaration carries its type.
struct Frame {
  vp: mat4x4f, svp: mat4x4f,
  cam: vec4f, right: vec4f, up: vec4f, fwd: vec4f,       // w: time, tan(fov/2), aspect, dt
  res: vec4f,                                            // width, height, shadow size, debug view
  sun: vec4f, sunCol: vec4f, sky: vec4f, ground: vec4f,  // sun.w: light level
  wind: vec4f, gust: vec4f, gustDir: vec4f,              // direction+strength; front, width, power, wake
  touch: vec4f, touchV: vec4f,                           // finger: position+radius, velocity+pressure
  misc: vec4f,                                           // feather count, breath, softness, segments
  look: vec4f,                                           // detail, blend between species, zoom, unused
  skyVp: mat4x4f,                                        // straight down, for how much sky a point sees
}
struct Feather { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f }
struct Pose { a: vec4f, b: vec4f, g: vec4f }             // a: lift, speed, yaw, speed  b: open, bend, speed, growth  g: length, direction, curl, -
struct Skin { p: vec3f, curv: f32, n: vec3f, breathe: f32, t: vec3f, speed: f32 }
struct Vert { p: vec3f, n: vec3f, t: vec3f }
struct Vane { clump: f32, cover: f32, rad: f32, q: f32, phase: f32, detail: f32, shaft: f32, fluff: f32, groove: f32 }

const PI: f32 = 3.14159265;
const PITCH: f32 = 0.085;
const GU: f32 = 64.0;
const GV: f32 = 49.0;

fn h11(x: f32) -> f32 { let a: f32 = fract(x * 0.1031 + 0.137); let b: f32 = a * (a + 33.33); return fract(b * (b + b)); }
fn h21(p: vec2f) -> f32 { let a: vec3f = fract(vec3f(p.x, p.y, p.x) * 0.1031); let d: f32 = dot(a, a.yzx + 33.33); let b: vec3f = a + d; return fract((b.x + b.y) * b.z); }
fn noise1(x: f32) -> f32 { let i: f32 = floor(x); let f: f32 = x - i; return mix(h11(i), h11(i + 1.0), f * f * (3.0 - 2.0 * f)); }
fn noise2(p: vec2f) -> f32 {
  let i: vec2f = floor(p); let f: vec2f = p - i; let u: vec2f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2f(1.0, 0.0)), u.x), mix(h21(i + vec2f(0.0, 1.0)), h21(i + vec2f(1.0, 1.0)), u.x), u.y);
}

// ---- the skin grids
fn skinRow(kind: i32, surf: i32, u: f32, v: f32) -> vec4f {
  let x: f32 = clamp(u, 0.0, 1.0) * (GU - 1.0); let y: f32 = clamp(select(v, fract(v), surf == 0), 0.0, 1.0) * (GV - 1.0);
  let i: f32 = min(floor(x), GU - 2.0); let j: f32 = min(floor(y), GV - 2.0);
  let c: i32 = i32(i); let r: i32 = (kind * 4 + surf) * 49 + i32(j);
  let lo: vec4f = mix(skinAt(c, r), skinAt(c + 1, r), x - i); let hi: vec4f = mix(skinAt(c, r + 1), skinAt(c + 1, r + 1), x - i);
  return mix(lo, hi, y - j);
}
fn skin(surf: i32, u: f32, v: f32) -> Skin {
  let p: vec4f = skinRow(0, surf, u, v); let n: vec4f = skinRow(1, surf, u, v); let t: vec4f = skinRow(2, surf, u, v);
  let N: vec3f = normalize(n.xyz); let T: vec3f = normalize(t.xyz - N * dot(N, t.xyz));
  // breathing swells the body, and the wings ride on it
  let rise: f32 = n.w * F.misc.y * 0.0065;
  let past: f32 = u - clamp(u, 0.0, 1.0);
  return Skin(p.xyz + N * rise + T * past * t.w, p.w, N, n.w, T, t.w);
}

// ---- where a point of a feather is. s: root to tip, x: across the vane.
// Each feather lies on its own lofted surface, height = PITCH * (distance from its root). Two such surfaces never
// meet, so resting feathers cannot cross (after Weber and Gornowicz 2009). Movement scales and tilts that loft.
fn featherAt(f: Feather, q: Pose, s: f32, x: f32) -> Vert {
  let grow: f32 = q.b.w; let L: f32 = f.b.x * q.g.x * (0.12 + 0.88 * grow); let W: f32 = f.b.y * mix(1.0, q.g.x, 0.5) * (0.25 + 0.75 * grow);
  let bendIn: f32 = q.g.z * s * 0.5 + q.a.z * (0.25 + 0.75 * s) * 0.5;
  let ang: f32 = f.b.z + q.g.y + bendIn; let c: f32 = cos(ang); let k: f32 = sin(ang);
  let dist: f32 = s * L; let across: f32 = x * W;
  let u: f32 = f.a.x + c * dist / f.c.x; let v: f32 = f.a.y + k * dist / f.c.y;
  let S: Skin = skin(i32(f.a.z), u, v);
  let B0: vec3f = cross(S.n, S.t) * select(1.0, -1.0, f.a.z > 1.5 && f.a.z < 2.5);
  let end: f32 = ang + bendIn; let ce: f32 = cos(end); let ke: f32 = sin(end);
  let T: vec3f = S.t * ce + B0 * ke; let B: vec3f = B0 * ce - S.t * ke;
  let along: f32 = max((u - f.a.x) * f.c.x - k * across, 0.0);
  let tile: f32 = PITCH * f.e.y / f.c.x * along;
  let lift: f32 = q.a.x; let sl: f32 = sin(lift);
  // the shaft tips up from its root and curls over towards the tip
  let up: f32 = dist * (sl * (1.0 - 0.32 * s) + q.b.y * s * 0.5);
  let back: f32 = dist * (1.0 - cos(lift)) * 0.7;
  let cup: f32 = across * across * (0.5 * clamp(S.curv, -1.0, 16.0) - q.b.x * 1.5 / max(W, 0.004) * 0.12);
  let slope: f32 = PITCH * f.e.y / f.c.x * c + sl * (1.0 - 0.64 * s) + q.b.y * s;
  let P: vec3f = S.p + S.n * (tile + up + f.b.w + 0.0012 - cup) + B * across - T * back;
  let tl: vec3f = normalize(T + S.n * slope); let bl: vec3f = normalize(B - S.n * (2.0 * cup / max(abs(across), 0.0001) * sign(x)));
  let nn: vec3f = cross(tl, bl); return Vert(P, normalize(nn * sign(dot(nn, S.n) + 0.0001)), tl);
}

// ---- forces and movement
fn gustAt(p: vec3f) -> f32 { // a front that crosses the body, steep in front with a long wake
  let d: f32 = F.gust.x - dot(p, F.gustDir.xyz);
  return F.gust.z * smoothstep(-F.gust.y * 0.35, 0.0, d) * exp(-max(d, 0.0) / F.gust.y);
}
fn stepPose(f: Feather, q0: Pose, goal: vec4f, under: vec2f, over: vec2f, sideYaw: vec2f) -> Pose {
  var q: Pose = q0; let dt: f32 = F.fwd.w; let t: f32 = F.cam.w; let seed: f32 = f.c.z;
  let S: Skin = skin(i32(f.a.z), f.a.x + f.b.x * 0.55 / f.c.x, f.a.y); let p: vec3f = S.p;
  let B: vec3f = cross(S.n, S.t) * select(1.0, -1.0, f.a.z > 1.5 && f.a.z < 2.5);
  let light: f32 = 1.0 / f.c.w; let body: f32 = select(1.0, 0.5, f.a.w > 2.5);
  // breeze: slow swells moving with the wind, plus a flutter that differs from feather to feather
  let w: f32 = F.wind.w; let along: f32 = dot(p, F.wind.xyz);
  let swell: f32 = noise2(vec2f(along * 5.0 - t * 1.5, dot(p, vec3f(1.7, 3.1, 2.3)) * 1.6)) - 0.35;
  let flut: f32 = sin(t * (13.0 + 9.0 * seed) + seed * 40.0 - along * 24.0);
  let g: f32 = gustAt(p); let gl: f32 = g * (0.72 + 0.56 * h11(seed * 91.0));
  let against: f32 = 0.55 - 0.45 * dot(F.gustDir.xyz, S.t);
  var liftTo: f32 = (max(swell, 0.0) * 0.3 * w + flut * 0.03 * w * max(swell + 0.2, 0.0)) * light * body + gl * light * body * (0.35 + against) * (1.0 + 0.22 * flut);
  var yawTo: f32 = dot(F.wind.xyz, B) * w * swell * 0.25 * light + gl * dot(F.gustDir.xyz, B) * 0.8 * light + gl * 0.12 * flut;
  // finger
  let d: vec3f = p - F.touch.xyz; let r: f32 = F.touch.w; let near: f32 = exp(-dot(d, d) / (r * r)); let ring: f32 = exp(-pow(length(d) / r - 1.25, 2.0) * 5.0);
  let press: f32 = F.touchV.w; let vT: f32 = dot(F.touchV.xyz, S.t); let vB: f32 = dot(F.touchV.xyz, B);
  let hold: f32 = near * press; let rub: f32 = clamp(-vT * 0.75, 0.0, 1.0); let smoothing: f32 = clamp(vT * 0.8, 0.0, 1.0);
  liftTo = liftTo + hold * (rub * 0.95 + min(abs(vB), 1.2) * 0.3 - 0.05) * mix(light, 1.0, 0.5) + ring * press * 0.09;
  yawTo = yawTo + hold * clamp(vB * 0.85, -0.95, 0.95) * mix(light, 1.0, 0.4);
  // feathers rest on each other: one cannot sink below those beneath it, and drags those above along
  let floorL: f32 = max(under.x, under.y) * 0.86; let mates: f32 = (under.x + under.y + over.x + over.y) * 0.25;
  let k: f32 = 420.0 * mix(f.c.w, 1.0, 0.4) * mix(0.75, 1.3, h11(seed * 17.0)); let c: f32 = 2.0 * 0.34 * sqrt(k);
  let acc: f32 = k * (liftTo - q.a.x) + 260.0 * (mates - q.a.x) + 900.0 * max(floorL - q.a.x, 0.0) - c * q.a.y;
  q.a.y = q.a.y + acc * dt; q.a.x = clamp(q.a.x + q.a.y * dt, -0.03, 1.25);
  if (q.a.x <= -0.03 && q.a.y < 0.0) { q.a.y = -0.2 * q.a.y; }
  let ky: f32 = k * 0.7; let ya: f32 = ky * (yawTo - q.a.z) + 170.0 * ((sideYaw.x + sideYaw.y) * 0.5 - q.a.z) - 2.0 * 0.38 * sqrt(ky) * q.a.w;
  q.a.w = q.a.w + ya * dt; q.a.z = clamp(q.a.z + q.a.w * dt, -1.1, 1.1);
  // the tip lags behind the shaft
  let kb: f32 = 520.0; let ba: f32 = kb * (-q.a.y * 0.035 * light - q.b.y) - 2.0 * 0.3 * sqrt(kb) * q.b.z;
  q.b.z = q.b.z + ba * dt; q.b.y = clamp(q.b.y + q.b.z * dt, -0.8, 0.8);
  // barbs unzip when pushed against the lie, zip slowly by themselves and quickly when stroked the right way
  let tear: f32 = hold * (rub * 5.0 + min(abs(vB), 1.0) * 1.6) + abs(q.a.y) * 0.045 + g * 0.5;
  q.b.x = clamp(q.b.x + (tear * (1.0 - q.b.x) - q.b.x * (0.22 + hold * smoothing * 9.0)) * dt, 0.0, 1.0);
  // groom values and growth glide to where they were set
  let e: f32 = 1.0 - exp(-dt * 16.0); q.g.x = mix(q.g.x, goal.x, e); q.g.y = mix(q.g.y, goal.y, e); q.g.z = mix(q.g.z, goal.z, e);
  q.b.w = q.b.w + clamp(goal.w - q.b.w, -dt * 9.0, dt * 2.6);
  return q;
}

// ---- the vane: outline, barbs, splits, down
fn halfWidth(s: f32, kind: f32, round: f32) -> f32 {
  if (kind > 2.5) { return 0.95 * smoothstep(-0.02, 0.10, s) * pow(max(1.0 - pow(s, mix(5.0, 14.0, round)), 0.0), 0.6) * (0.86 + 0.14 * s); }
  if (kind > 1.5) { return 0.95 * smoothstep(-0.04, 0.32, s) * pow(max(1.0 - pow(s, mix(2.4, 4.4, round)), 0.0), mix(0.80, 0.58, round)); }
  return 0.95 * smoothstep(-0.04, 0.40, s) * pow(max(1.0 - pow(s, mix(2.0, 3.0, round)), 0.0), mix(1.0, 0.78, round));
}
/** How freely the outer barbs hang apart: body feathers have loose, hair-fine margins, flight feathers are zipped to the edge. */
fn looseness(kind: f32) -> f32 { return select(select(1.0, 0.55, kind > 1.5), 0.06, kind > 2.5); }
fn vane(s: f32, x: f32, L: f32, W: f32, f: Feather, open: f32, px: f32) -> Vane {
  let seed: f32 = f.c.z; let kind: f32 = f.a.w; let side: f32 = select(-1.0, 1.0, x > 0.0); let remex: f32 = select(0.0, 1.0, kind > 2.5); let loose: f32 = min(looseness(kind) * (0.85 + 0.35 * F.misc.z) + 0.30 * F.misc.z * remex, 1.0);
  let tanA: f32 = tan(f.d.z * (1.0 - 0.45 * s)); let ax: f32 = abs(x) * W;
  let w: f32 = halfWidth(s, kind, f.d.x) * (1.0 + f.d.y * side * 0.75) / (1.0 + abs(f.d.y) * 0.75);
  let rad: f32 = abs(x) / max(w, 0.0001);
  if (rad > 1.05 && ax > 0.0004) { return Vane(0.0, 0.0, rad, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0); }
  // barb coordinate: where along the shaft the barb through this point began. Barbs sweep towards the tip.
  let q: f32 = s - (ax / tanA) / L * (1.0 - 0.18 * min(rad, 1.0));
  // barbs cling together in tufts, which is what the eye picks up from further away
  let cx: f32 = q * mix(17.0, 34.0, remex) + seed * 90.0; let clump: f32 = noise2(vec2f(cx, side * 4.0 + rad * 1.1)) - 0.5;
  let N: f32 = mix(clamp(L * 900.0, 30.0, 84.0), 170.0, remex); let phase: f32 = q * N + clump * loose * 1.2;
  let fw: f32 = px * N / L * (1.0 + 1.0 / tanA) * 0.6; let detail: f32 = 1.0 - smoothstep(0.30, 0.95, fw);
  let id: f32 = floor(phase); let hs: f32 = h21(vec2f(id + side * 311.0, seed * 713.0)); let gv: f32 = (phase - id - 0.5) * 2.0;
  let reachB: f32 = 1.0 - loose * (0.42 * hs * hs * mix(0.5, 1.0, detail) + 0.30 * max(clump + 0.18, 0.0)); var cover: f32 = smoothstep(-0.6 * px, 0.6 * px, (reachB - rad) * w * W);
  // towards the margin the barbs part, leaving fine gaps
  let gap0: f32 = smoothstep(0.25, 1.0, max(rad, (s - 0.62) * 2.2)) * 0.68 * loose; let aa: f32 = clamp(fw * 1.6, 0.18, 1.0);
  let hair: f32 = 1.0 - smoothstep(1.0 - gap0 - aa * 0.5, 1.0 - gap0 + aa * 0.5, abs(gv)); cover = cover * mix(1.0, mix(1.0 - 0.55 * gap0, hair, detail), step(0.02, gap0));
  // splits: the vane parts between two barbs and the gap widens to the edge
  let M: f32 = mix(5.0, 13.0, remex); let cell: f32 = q * M + seed * 7.0; let ci: f32 = floor(cell); let hc: f32 = h21(vec2f(ci + side * 57.0, seed * 331.0));
  let give: f32 = smoothstep(1.0 - hc, 1.15 - hc, open * 1.05 + 0.10);
  if (give > 0.01) { let at: f32 = 0.25 + 0.5 * h11(hc * 77.0); let gap: f32 = give * smoothstep(0.55 - 0.5 * give, 1.05, rad) * (0.05 + 0.30 * open); let gd: f32 = (abs(cell - ci - at) - gap) * L / M; cover = cover * mix(1.0, smoothstep(-0.5 * px, 0.8 * px, gd), smoothstep(0.0, 0.015, gap)); }
  // loose down near the root: separate wandering barbs with fine barbules
  let downy: f32 = select(1.0 - smoothstep(f.d.w - 0.14, f.d.w + 0.05, s + rad * 0.10 * (1.0 - remex)), 1.0, kind < 0.5);
  if (downy > 0.01) {
    let n2: f32 = N * 0.32; let warp: f32 = (noise2(vec2f(q * 13.0 + seed * 9.0, rad * 3.5 + side * 5.0)) - 0.5) * 2.4 * rad; let dp: f32 = fract(q * n2 + warp) - 0.5;
    let dw: f32 = px * n2 / L * 1.4; let strand: f32 = 1.0 - smoothstep(0.15, 0.15 + max(dw, 0.12), abs(dp));
    let fluffy: f32 = mix(0.62, clamp(strand + 0.22 * (1.0 - rad * 0.5), 0.0, 1.0), 1.0 - smoothstep(0.4, 1.3, dw)); cover = cover * mix(1.0, fluffy * (1.0 - 0.75 * smoothstep(0.55, 1.05, rad)), downy);
  }
  // the shaft tapers to nothing at the tip, and is barely visible on body feathers
  let sw: f32 = mix(0.024, 0.052, remex) * W * (1.04 - s) + 0.00016; let shaft: f32 = (1.0 - smoothstep(sw - 0.5 * px, sw + 0.7 * px, ax)) * smoothstep(3.0, 0.9, px / sw) * (1.0 - smoothstep(0.80, 0.94, s)) * mix(0.45, 1.0, remex);
  return Vane(clump, cover, rad, q, phase, detail, shaft, downy, gv);
}

// ---- colour
fn film(nm: f32, c: f32) -> vec3f { // light reflected by a keratin film (n = 1.55), sampled at three wavelengths
  let ct: f32 = sqrt(1.0 - (1.0 - c * c) / 2.4025); let path: f32 = 2.0 * 1.55 * nm * ct;
  let a: vec3f = vec3f(sin(PI * path / 610.0), sin(PI * path / 545.0), sin(PI * path / 455.0)); let r: vec3f = a * a; return mix(vec3f(dot(r, vec3f(0.3333))), r, 0.72);
}
fn pattern(f: Feather, v: Vane, s: f32, x: f32, L: f32, W: f32, px: f32, r0: vec4f, r1: vec4f, r2: vec4f, r3: vec4f) -> vec3f {
  let seed: f32 = f.c.z; let across: f32 = mix(s, v.q, 0.35); let fine: f32 = 1.0 - smoothstep(0.15, 0.6, px / (0.045 * L));
  let start: f32 = f.d.w; var c: vec3f = mix(r0.xyz, r1.xyz, smoothstep(start - 0.12, start + 0.12, s));
  let bars: f32 = r3.x; let bphase: f32 = across * bars + seed * 0.3 + 0.1 * noise1(x * 4.0 + seed * 20.0);
  let bar: f32 = smoothstep(0.5, 0.72, abs(fract(bphase) - 0.5) * 2.0) * step(0.5, bars) * smoothstep(start, start + 0.1, s); c = c * mix(1.0, 0.10, bar * r3.y);
  let edge: f32 = smoothstep(0.80, 0.97, v.rad + 0.1 * noise1(v.phase * 0.35)) * r1.w; let tip: f32 = smoothstep(r2.w - r0.w, r2.w + r0.w, across + 0.03 * (noise1(x * 5.0 + seed * 50.0) - 0.5) + 0.05 * abs(x));
  // pale tips are teardrops lying along the shaft, narrow where they start
  let k: f32 = clamp((s - r2.w + 0.07) / (1.07 - r2.w), 0.0, 1.0); let dropW: f32 = 0.80 * k * smoothstep(0.16, 0.75, seed); let drop: f32 = (1.0 - smoothstep(dropW * 0.6, dropW + 0.12, v.rad)) * smoothstep(0.0, 0.25, k);
  let tipM: f32 = max(select(tip, drop, r3.w > 0.05), edge * smoothstep(start, start + 0.25, s));
  c = mix(c, r2.xyz, tipM);
  if (r3.z < 0.01) { return c; }
  let wave: f32 = sin((across * 26.0 + noise2(vec2f(x * 3.0 + seed * 30.0, s * 9.0)) * 4.2) * 2.4); let verm: f32 = smoothstep(0.05, 0.6, wave) * r3.z * smoothstep(start, start + 0.2, s); c = c * (1.0 - 0.5 * mix(0.4, verm, fine * step(0.01, r3.z)) * step(0.01, r3.z));
  return c;
}

fn tone(c: vec3f) -> vec3f { let x: vec3f = c * 0.92; let y: vec3f = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return pow(clamp(y, vec3f(0.0), vec3f(1.0)), vec3f(0.4545)); }
fn skyLight(d: vec3f) -> vec3f { return mix(F.ground.xyz, F.sky.xyz, smoothstep(-0.7, 0.8, d.y)); }
/** Light on a vane: barbs scatter like fibres (after Marschner, and Padron-Griffe's surface model), barbules add the coloured film. */
fn shade(p: vec3f, n0: vec3f, t0: vec3f, f: Feather, v: Vane, s: f32, x: f32, alb: vec3f, r4: vec4f, sh: f32, lift: f32) -> vec3f {
  let V: vec3f = normalize(F.cam.xyz - p); let face: f32 = select(-1.0, 1.0, dot(n0, V) > 0.0); let N0: vec3f = normalize(n0) * face; let T: vec3f = normalize(t0); let L: vec3f = F.sun.xyz;
  let B: vec3f = normalize(cross(N0, T)) * face * select(1.0, -1.0, f.a.z > 1.5 && f.a.z < 2.5); let side: f32 = select(-1.0, 1.0, x > 0.0); let A: f32 = f.d.z * (1.0 - 0.45 * s);
  let Tb: vec3f = normalize(T * cos(A) + B * side * sin(A)); let up: vec3f = cross(Tb, N0);
  let loose: f32 = looseness(f.a.w); let hb: f32 = h21(vec2f(floor(v.phase) + side * 311.0, f.c.z * 713.0)); let wild: f32 = (hb - 0.5) * v.detail;
  let N: vec3f = normalize(N0 + up * (v.groove * 0.40 * v.detail + wild * 0.30 + v.clump * 0.42) + B * x * mix(0.26, 0.10, loose) + T * 0.04 * wild);
  let H: vec3f = normalize(L + V); let nl: f32 = dot(N, L); let wrap: f32 = clamp((nl + 0.22) / 1.22, 0.0, 1.0); let thin: f32 = clamp(-nl * 0.55, 0.0, 1.0);
  // feathers above hide the base of this one; lifting them lets light in
  let cover: f32 = mix(mix(mix(0.30, 0.55, loose), 1.0, smoothstep(0.18, 0.80, s)), 1.0, smoothstep(0.0, 0.8, lift) * 0.6);
  let ao: f32 = cover * mix(1.0, 0.80, v.groove * v.groove * v.detail);
  let hue: f32 = 1.0 + (f.e.z - 0.5) * mix(0.20, 0.13, loose); let a: vec3f = alb * hue * (1.0 + wild * 0.28 + v.clump * mix(0.36, 0.40, loose));
  var c: vec3f = a * (F.sunCol.xyz * (wrap * sh + thin * 0.5 * (0.4 + 0.6 * sh)) + skyLight(N) * ao);
  let th: f32 = dot(Tb, H); let fib: f32 = pow(max(1.0 - th * th, 0.0), 36.0) * clamp(nl + 0.15, 0.0, 1.0);
  let nv: f32 = max(dot(N, V), 0.0); let rim: f32 = pow(1.0 - nv, 4.0);
  c = c + F.sunCol.xyz * fib * sh * mix(0.055, 0.022, F.misc.z) * (0.35 + a * 1.6) * mix(1.0, 0.25 + 1.6 * hb * hb, v.detail) * (1.0 - 0.7 * v.fluff) + skyLight(reflect(-V, N)) * rim * 0.07 * ao;
  if (r4.x > 1.0) {
    let nm: f32 = r4.x * (1.0 + (f.e.w - 0.5) * 0.10 + wild * 0.10 + (s - 0.7) * 0.10);
    let m: f32 = r4.y * (1.0 - v.fluff) * smoothstep(0.30, 0.55, s) * (1.0 - smoothstep(0.03, 0.16, max(max(alb.x, alb.y), alb.z))) * mix(1.0, 0.4 + 1.2 * hb, v.detail) * (1.0 + 1.2 * v.clump);
    let nh: f32 = max(dot(N, H), 0.0); let lobe: f32 = pow(nh, 26.0) * 0.85 + pow(nh, 5.0) * 0.16;
    c = c + film(nm, max(dot(V, H), 0.0)) * F.sunCol.xyz * lobe * clamp(nl * 3.0, 0.0, 1.0) * sh * m * 0.13 + film(nm, nv) * skyLight(reflect(-V, N)) * m * 0.075 * ao * (0.35 + 0.65 * nv);
  }
  let sf: f32 = v.shaft * (0.4 + 0.6 * smoothstep(0.1, 0.5, s)); c = mix(c, (a * 0.75 + 0.05) * (F.sunCol.xyz * clamp(nl, 0.0, 1.0) * sh + skyLight(N) * ao) * 1.15, sf * 0.8);
  return c;
}
