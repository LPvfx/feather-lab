@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var skinT: texture_2d<f32>;
@group(0) @binding(2) var<storage, read> feathers: array<Feather>;
@group(0) @binding(3) var<storage, read> poses: array<Pose>;
@group(0) @binding(4) var<uniform> regions: array<vec4f, 100>;
@group(0) @binding(5) var<storage, read> spine: array<vec4f>;  // the bend that wraps a flat wing onto the owl (4), then five per wing feather: root and angle, heights, rolls
@group(1) @binding(0) var shadowT: texture_depth_2d;
@group(1) @binding(1) var shadowS: sampler_comparison;
fn skinAt(x: i32, y: i32) -> vec4f { return textureLoad(skinT, vec2i(x, y), 0); }

struct FO { @builtin(position) pos: vec4f, @location(0) sx: vec2f, @location(1) p: vec3f, @location(2) n: vec3f, @location(3) t: vec3f, @location(4) size: vec2f, @location(5) st: vec2f, @location(6) @interpolate(flat) id: u32 }
fn featherVert(i: u32, sx: vec2f) -> FO {
  let f = feathers[i]; let q = poses[i]; let v = featherAt(f, q, sx.x, sx.y); var o: FO;
  let g = q.b.w; o.p = v.p; o.n = v.n; o.t = v.t; o.sx = sx; o.id = i; o.st = vec2f(q.b.x, q.a.x);
  o.size = vec2f(f.b.x * q.g.x * (0.12 + 0.88 * g), f.b.y * mix(1.0, q.g.x, 0.5) * (0.25 + 0.75 * g)); return o;
}
@vertex fn featherVS(@location(0) sx: vec2f, @builtin(instance_index) i: u32) -> FO { let f = feathers[i]; var o = featherVert(i, vec2f(sx.x, sx.y * min(1.0, halfWidth(sx.x, f.a.w, f.d.x) + 0.16))); o.pos = F.vp * vec4f(o.p, 1.0); return o; }
// the shadow is cut to the feather's outline by its own triangles, so it needs no fragment work at all
@vertex fn featherShadowVS(@location(0) sx: vec2f, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { let f = feathers[i]; let v = featherAt(f, poses[i], sx.x, sx.y * halfWidth(sx.x, f.a.w, f.d.x) * select(0.86, 0.0, f.a.w < 0.5)); return F.svp * vec4f(v.p, 1.0); }

fn shadow(p: vec3f, n: vec3f) -> f32 {
  let q = F.svp * vec4f(p + n * 0.0016 + F.sun.xyz * 0.0035, 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5; let e = 1.1 / F.res.z; var s = 0.0;
  for (var i = 0; i < 2; i++) { let k = vec2f(f32(i) - 0.5, 0.5 - f32(i)); s += textureSampleCompareLevel(shadowT, shadowS, uv + k * e * 1.3, q.z); }
  return s * 0.5;
}
@fragment fn featherFS(o: FO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let f = feathers[o.id]; let r = u32(f.e.x) * 5u;
  let g1 = vec2f(dpdx(o.sx.x), dpdy(o.sx.x)) * o.size.x; let g2 = vec2f(dpdx(o.sx.y), dpdy(o.sx.y)) * o.size.y;
  let px = max(sqrt(max(dot(g1, g1), dot(g2, g2))), 1e-6);
  let v = vane(o.sx.x, o.sx.y, o.size.x, o.size.y, f, o.st.x, px);
  if (v.cover < 0.04) { discard; }
  let alb = pattern(f, v, o.sx.x, o.sx.y, o.size.x, o.size.y, px, regions[r], regions[r + 1u], regions[r + 2u], regions[r + 3u]);
  let c = shade(o.p, o.n, o.t, f, v, o.sx.x, o.sx.y, alb, regions[r + 4u], shadow(o.p, normalize(o.n)), o.st.y);
  return vec4f(tone(c), v.cover);
}

// ---- dark down on the skin itself, seen only where feathers part
struct SO { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec4f, @location(3) uv: vec2f }
fn skinVert(i: u32) -> SO { let s = i32(i / 3136u); let k = i % 3136u; let u = f32(k % 64u) / 63.0; let v = f32(k / 64u) / 48.0; let S = skin(s, u, select(v, min(v, 0.9999), s == 0)); var o: SO;
  o.n = S.n; o.p = S.p - S.n * select(0.0015, 0.004, s > 0); o.uv = vec2f(u, v); o.c = vec4f(mix(regions[1].xyz * 0.75, regions[75].xyz, select(smoothstep(0.16, 0.30, u), 1.0, s > 0)), 0.0); return o; }
@vertex fn skinVS(@builtin(vertex_index) i: u32) -> SO { var o = skinVert(i); o.pos = F.vp * vec4f(o.p, 1.0); return o; }
@vertex fn skinShadowVS(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { let o = skinVert(i); return F.svp * vec4f(o.p - o.n * 0.004, 1.0); }
@fragment fn skinFS(o: SO) -> @location(0) vec4f { let n = normalize(o.n); let z = noise2(o.uv * vec2f(260.0, 420.0)) * 0.6 + noise2(o.uv * vec2f(90.0, 900.0)) * 0.6;
  let l = clamp(dot(n, F.sun.xyz) * 0.6 + 0.3, 0.0, 1.0) * shadow(o.p, n); return vec4f(tone(o.c.xyz * (0.4 + z) * (F.sunCol.xyz * l + skyLight(n) * 0.95)), 1.0); }

// ---- eye, bill, legs, branch
@vertex fn solidVS(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec4f, @location(3) uv: vec2f) -> SO { var o: SO; o.p = p; o.n = n; o.c = c; o.uv = uv; o.pos = F.vp * vec4f(p, 1.0); return o; }
@vertex fn solidShadowVS(@location(0) p: vec3f) -> @builtin(position) vec4f { return F.svp * vec4f(p, 1.0); }
@fragment fn solidFS(o: SO) -> @location(0) vec4f {
  var n = normalize(o.n); let V = normalize(F.cam.xyz - o.p); var a = o.c.xyz; let m = o.c.w; var gloss = 0.25; var pw = 40.0; var ao = 1.0;
  if (m > 2.5) { // bark with ridges and lichen
    let q = o.uv * vec2f(9.0, 26.0); let r = noise2(q * vec2f(1.0, 0.55)) + 0.5 * noise2(q * 3.1) + 0.25 * noise2(q * 8.0); let e = 0.06; let rx = noise2((q + vec2f(e, 0.0)) * vec2f(1.0, 0.55)) + 0.5 * noise2((q + vec2f(e, 0.0)) * 3.1); let r0 = noise2(q * vec2f(1.0, 0.55)) + 0.5 * noise2(q * 3.1);
    n = normalize(n + normalize(cross(n, vec3f(0.3, 0.05, 1.0))) * (rx - r0) * 3.2); a = a * (0.35 + 0.65 * r); let li = smoothstep(0.62, 0.72, noise2(o.uv * vec2f(5.0, 13.0) + 7.0) + 0.16 * noise2(q * 5.0) - 0.05 + 0.10 * n.y); a = mix(a, vec3f(0.15, 0.19, 0.12) * (0.5 + 0.6 * r), li * 0.75); gloss = 0.03; ao = 0.45 + 0.4 * r;
  } else if (m > 1.5) { gloss = 1.6; pw = 420.0; let d = o.uv.x; let pupil = smoothstep(0.72, 0.76, d); a = mix(a * (0.55 + 0.7 * smoothstep(0.5, 0.74, d)) * smoothstep(0.28, 0.42, d), vec3f(0.002), pupil); }
  else { let ring = noise2(o.uv * vec2f(30.0, 60.0)); a = a * (0.85 + 0.3 * ring); }
  let L = F.sun.xyz; let H = normalize(L + V); let sh = shadow(o.p, n); let nl = clamp(dot(n, L), 0.0, 1.0); let fr = 0.04 + 0.5 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  let c = a * (F.sunCol.xyz * nl * sh + skyLight(n) * ao) + F.sunCol.xyz * pow(max(dot(n, H), 0.0), pw) * gloss * sh * nl + skyLight(reflect(-V, n)) * (fr * min(gloss * 1.5, 1.0) + select(0.0, 0.07, m > 1.5 && m < 2.5) * smoothstep(0.35, 0.75, reflect(-V, n).y));
  let far = smoothstep(1.6, 7.5, length(o.p)) * 0.92; return vec4f(tone(mix(c, (F.ground.xyz + F.sky.xyz) * 0.34, far)), 1.0);
}

// ---- far: a wood out of focus.  near: a few leaves too close to focus on
struct BO { @builtin(position) pos: vec4f, @location(0) d: vec2f, @location(1) @interpolate(flat) k: f32 }
@vertex fn backVS(@builtin(vertex_index) i: u32) -> BO { var o: BO; let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0; o.pos = vec4f(p, 1.0, 1.0); o.d = p; return o; }
@fragment fn backFS(o: BO) -> @location(0) vec4f {
  let d = normalize(F.fwd.xyz + F.right.xyz * o.d.x * F.right.w * F.up.w + F.up.xyz * o.d.y * F.right.w); let az = atan2(d.x, d.z); let el = d.y;
  let m = noise2(vec2f(d.x * 2.6 + 13.0, d.z * 1.7 + el * 2.8 + 9.0)) * 0.6 + noise2(vec2f(d.x * 5.6 + 21.0, d.z * 3.1 + el * 5.0 + 19.0)) * 0.4; let trunk = smoothstep(0.55, 0.85, noise1(d.x * 6.8 + d.z * 2.3 + 24.0 + 0.4 * el));
  var c = mix(vec3f(0.050, 0.070, 0.026), vec3f(0.24, 0.29, 0.13), smoothstep(0.22, 0.78, m + el * 0.35)) * (F.sky.xyz * 0.7 + F.sunCol.xyz * 0.22); c = mix(c, F.sky.xyz * vec3f(0.62, 0.66, 0.60), smoothstep(0.0, 0.75, el + (m - 0.5) * 0.9) * 0.75); c = c * (1.0 - 0.38 * trunk);
  for (var i = 0; i < 9; i++) { let h = f32(i); let a = (h11(h * 3.1 + 2.0) - 0.5) * 6.28; let q = vec2f(az - a - 6.2832 * round((az - a) / 6.2832), el - (h11(h * 7.7) * 0.8 - 0.22)); let r = 0.025 + 0.045 * h11(h * 5.3); let l = length(q) / r; c += F.sunCol.xyz * vec3f(0.80, 0.86, 0.42) * (1.0 - smoothstep(0.72, 1.12, l)) * (0.65 + 0.35 * l) * 0.075 * (0.35 + h11(h * 9.1)); }
  let g = h21(floor(o.pos.xy)) - 0.5; let v = 1.0 - 0.22 * dot(o.d, o.d); return vec4f(tone(c * v) + g / 255.0, 1.0);
}
@vertex fn leafVS(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> BO {
  let q = vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0 - 1.0; let h = f32(k); var o: BO; o.d = q; o.k = h;
  let sway = sin(F.cam.w * (0.7 + 0.2 * h) + h * 2.0) * 0.02 * (0.4 + F.wind.w) + gustAt(vec3f(0.0)) * 0.05; let a = 0.9 + h * 1.3 + sway * 2.0; let c = cos(a); let s = sin(a);
  let at = vec3f(array<f32, 4>(0.42, 0.62, -0.62, -0.80)[k], array<f32, 4>(-0.56, -0.36, 0.52, 0.34)[k], array<f32, 4>(1.35, 1.15, 1.2, 1.4)[k]); let size = vec2f(0.24, 0.085) * (0.9 + 0.2 * h11(h * 3.0)); let e = vec2f(q.x * size.x, q.y * size.y) * 1.5; let w = vec2f(c * e.x - s * e.y, s * e.x + c * e.y);
  o.pos = F.vp * vec4f(at + F.right.xyz * (w.x + sway) + F.up.xyz * w.y, 1.0); return o;
}
@fragment fn leafFS(o: BO) -> @location(0) vec4f { let w = 1.0 - pow(abs(o.d.x), 2.2); let a = smoothstep(1.0, 0.25, length(vec2f(o.d.x, o.d.y / max(w, 0.15)))) * 0.80; let c = tone(mix(vec3f(0.05, 0.09, 0.025), vec3f(0.22, 0.30, 0.07), 0.5 + 0.5 * o.d.y) * (F.sunCol.xyz * 0.45 + F.sky.xyz * 0.4)); return vec4f(c * a, a); }

// ---- owl feathers by type
fn kindRow(i: u32) -> KindRow { let r = i * 5u; return KindRow(regions[r], regions[r + 1u], regions[r + 2u], regions[r + 3u], regions[r + 4u]); }
fn plumeAt(i: u32, at: vec2f, pad: f32) -> FO { let f = feathers[i]; let sx = vec2f(at.x - sin(at.x * 6.28318) * 0.115, at.y); // more triangles where the outline turns, at root and tip
  let k = kindRow(u32(f.e.x)); let side = select(-1.0, 1.0, sx.y > 0.0); let hand = select(1.0, -1.0, f.d.y < 0.0);
  let w = (vaneWidth(k, sx.x, side * hand, f.b.x) + pad * f.b.x) * abs(sx.y); return featherVert(i, vec2f(sx.x, side * w / f.b.y)); }
@vertex fn plumeVS(@location(0) sx: vec2f, @builtin(instance_index) i: u32) -> FO { var o = plumeAt(i, sx, 0.012); o.pos = F.vp * vec4f(o.p, 1.0); return o; }
@vertex fn plumeShadowVS(@location(0) sx: vec2f, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { return F.svp * vec4f(plumeAt(i, vec2f(sx.x, sx.y * 0.93), 0.0).p, 1.0); }
@fragment fn plumeFS(o: FO) -> @location(0) vec4f {
  let f = feathers[o.id]; let k = kindRow(u32(f.e.x)); let L = o.size.x; let xw = o.sx.y * o.size.y; let g1 = vec2f(dpdx(o.sx.x), dpdy(o.sx.x)) * L; let g2 = vec2f(dpdx(xw), dpdy(xw)); let px = max(sqrt(max(dot(g1, g1), dot(g2, g2))), 1e-6);
  let hand = select(1.0, -1.0, f.d.y < 0.0); let side = select(-1.0, 1.0, xw > 0.0) * hand; let ax = abs(xw); let v = plume(k, o.sx.x, ax, side, L, f.d.z, f.d.w, f.c.z, o.st.x, px); if (v.cover < 0.04) { discard; }
  let alb = plumeColour(k, v, o.sx.x, ax, side, L, f.c.z, px); return vec4f(tone(plumeShade(o.p, o.n, o.t, side * hand, f.d.z, v, o.sx.x, alb, shadow(o.p, normalize(o.n)), o.st.y)), v.cover);
}
@fragment fn sheetFS(o: BO) -> @location(0) vec4f { let g = h21(floor(o.pos.xy)) - 0.5; return vec4f(vec3f(0.235, 0.245, 0.25) * (1.0 - 0.16 * dot(o.d, o.d)) + g / 255.0, 1.0); }

// ---- feathers on the rig: height and roll given at eight stations along the shaft (src/owl/resolve.ts)
//   feather a: root x, y, angle, kind   b: length, half width, seed, barb angle   c, d: height   e: sweep, down, lift of the whole, -     pose a, b: roll
fn eight(a: vec4f, b: vec4f, s: f32) -> vec2f { let g = clamp(s, 0.0, 1.0) * 7.0; let i = i32(min(floor(g), 6.0)); let t = g - f32(i); var v = array<f32, 8>(a.x, a.y, a.z, a.w, b.x, b.y, b.z, b.w);
  let p1 = v[i]; let p2 = v[i + 1]; let m1 = select((p2 - v[max(i - 1, 0)]) * 0.5, p2 - p1, i == 0); let m2 = select((v[min(i + 2, 7)] - p1) * 0.5, p2 - p1, i == 6); let t2 = t * t; let t3 = t2 * t;
  return vec2f((2.0 * t3 - 3.0 * t2 + 1.0) * p1 + (t3 - 2.0 * t2 + t) * m1 + (3.0 * t2 - 2.0 * t3) * p2 + (t3 - t2) * m2, ((6.0 * t2 - 6.0 * t) * (p1 - p2) + (3.0 * t2 - 4.0 * t + 1.0) * m1 + (3.0 * t2 - 2.0 * t) * m2) * 7.0); }
fn piece(a: vec4f, b: vec4f, s: f32) -> f32 { let g = clamp(s, 0.0, 1.0) * 7.0; let i = i32(min(floor(g), 6.0)); var v = array<f32, 8>(a.x, a.y, a.z, a.w, b.x, b.y, b.z, b.w); return mix(v[i], v[i + 1], g - f32(i)); } // straight between stations, so what is drawn is what was solved
fn quillAt(i: u32, at: vec2f, pad: f32) -> FO {
  let f = feathers[i]; let q = poses[i]; let k = kindRow(u32(f.a.w)); let s = at.x - sin(at.x * 6.28318) * 0.115; let L = f.b.x; let side = select(-1.0, 1.0, at.y > 0.0); let x = at.y * (vaneWidth(k, s, side, L) + pad * L);
  let a = f.a.z + f.e.x * s; let am = f.a.z + f.e.x * s * 0.5; let T0 = vec3f(-sin(a), -cos(a), 0.0); let B0 = vec3f(cos(a), -sin(a), 0.0); let hs = eight(f.c, f.d, s); let rs = eight(q.a, q.b, s); let h = vec2f(piece(f.c, f.d, s), hs.y); let r = vec2f(piece(q.a, q.b, s), rs.y); var o: FO;
  o.p = vec3f(f.a.x - sin(am) * s * L, f.a.y - cos(am) * s * L, h.x + r.x * x) + B0 * x; o.t = normalize(T0 * L + vec3f(0.0, 0.0, h.y + r.y * x)); let b = normalize(B0 + vec3f(0.0, 0.0, r.x)); o.n = normalize(cross(b, o.t)) ; o.n = o.n * sign(o.n.z + 1e-4);
  o.sx = vec2f(s, x / f.b.y); o.size = vec2f(L, f.b.y); o.st = vec2f(f.e.z, 0.0); o.id = i; return o; }
@vertex fn quillVS(@location(0) sx: vec2f, @builtin(instance_index) i: u32) -> FO { var o = quillAt(i, sx, 0.012); o.pos = F.vp * vec4f(o.p, 1.0); return o; }
@vertex fn quillShadowVS(@location(0) sx: vec2f, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { return F.svp * vec4f(quillAt(i, vec2f(sx.x, sx.y * 0.93), 0.0).p, 1.0); }
@fragment fn quillFS(o: FO) -> @location(0) vec4f {
  let f = feathers[o.id]; let k = kindRow(u32(f.a.w)); let L = o.size.x; let xw = o.sx.y * o.size.y; let g1 = vec2f(dpdx(o.sx.x), dpdy(o.sx.x)) * L; let g2 = vec2f(dpdx(xw), dpdy(xw)); let px = max(sqrt(max(dot(g1, g1), dot(g2, g2))), 1e-6);
  let side = select(-1.0, 1.0, xw > 0.0); let ax = abs(xw); let v = plume(k, o.sx.x, ax, side, L, f.b.w, f.e.y, f.b.z, o.st.x, px); if (v.cover < 0.04) { discard; }
  var alb = plumeColour(k, v, o.sx.x, ax, side, L, f.b.z, px); // seen from below, a barn owl is white: the pigment lies in the upper surface
  if (dot(normalize(o.n), F.cam.xyz - o.p) < 0.0) { let l = dot(alb, vec3f(0.33)); alb = mix(vec3f(0.80, 0.77, 0.72), vec3f(0.42, 0.38, 0.34), (1.0 - smoothstep(0.05, 0.16, l)) * 0.75); }
  if (F.res.w > 0.5) { alb = mix(alb, vec3f(0.75, 0.02, 0.02), f.e.w); }
  return vec4f(tone(plumeShade(o.p, o.n, o.t, side, f.b.w, v, o.sx.x, alb, shadow(o.p, normalize(o.n)), 0.0)), v.cover);
}

// ---- feathers on the whole owl: a cubic through four points, three normals (src/owl/coat.ts)
//   feather a..d: point, then kind, length, half width (negative on the bird's right), seed   e: barb angle, down, highlight, whiteness
//   pose a: normal at the root, cup   b: normal at the tip, pale below   g: normal a third along
const CMU: f32 = 0.0227272727;
/** Wraps the flat wing onto the bird. The same sums as wingSpace in src/owl/coat.ts. */
fn bend(q: vec3f) -> vec3f {
  let O = spine[0]; let T = spine[1]; let E = spine[2]; let N = spine[3]; let f = O.w; let t = -q.y; let roll = f * smoothstep(8.0, 26.0, t); let p = q.x * T.w + E.w + 0.8 * roll; let c = cos(p); let s = sin(p);
  let sink = f * (3.7 * smoothstep(7.0, 25.0, t) + 1.4 * (1.0 - smoothstep(-1.5, 4.0, t)) + 1.5 * (1.0 - smoothstep(-2.2, 1.0, q.x)) * (1.0 - smoothstep(7.0, 15.0, t)));
  return O.xyz + T.xyz * t + E.xyz * ((s / T.w + q.z * s) * mix(1.0, 0.80, f) - 3.4 * roll) + N.xyz * ((c - 1.0) / T.w - sink + q.z * c - 0.0016 * (1.0 - f) * t * t); }
fn coatAt(i: u32, at: vec2f, pad: f32) -> FO {
  let f = feathers[i]; let q = poses[i]; var k = kindRow(u32(f.a.w)); k.e.x = k.e.x * q.g.w; k.e.y = k.e.y * q.g.w; let on = q.b.w > 1.5; let s = select(at.x - sin(at.x * 6.28318) * 0.115, at.x, on); let L = f.b.w; let hand = sign(f.c.w); let side = select(-1.0, 1.0, at.y > 0.0) * hand; var wd = vaneWidth(k, s, side, L); if (on) { wd = max(wd, max(vaneWidth(k, max(s - 0.036, 0.0), side, L), vaneWidth(k, min(s + 0.036, 1.0), side, L))); } let x = at.y * (wd + pad * L); // wing corners sit on the solved stations
  if (q.b.w > 1.5) { // wing: laid out flat exactly as solved, then every corner goes through the same bend, so the order survives
    let z = 4u + i * 5u; let r0 = spine[z]; let ha = spine[z + 1u]; let hb = spine[z + 2u]; let ra = spine[z + 3u]; let rb = spine[z + 4u]; let l = L / CMU; let xc = x * hand / CMU; let T0 = vec3f(-sin(r0.z), -cos(r0.z), 0.0); let B0 = vec3f(cos(r0.z), -sin(r0.z), 0.0); let roll = piece(ra, rb, s);
    let c0 = vec3f(r0.xy, 0.0) + T0 * (s * l) + B0 * xc + vec3f(0.0, 0.0, piece(ha, hb, s) + roll * xc); let slope = (eight(ha, hb, s).y + eight(ra, rb, s).y * xc) / l; var v: FO;
    let p = bend(c0); let tt = normalize(bend(c0 + (T0 + vec3f(0.0, 0.0, slope)) * 0.15) - p); let bb = bend(c0 + (B0 + vec3f(0.0, 0.0, roll)) * 0.15) - p; let mir = vec3f(hand, 1.0, 1.0);
    v.p = p * mir * CMU; v.t = tt * mir; v.n = normalize(cross(tt, bb)) * mir; v.sx = vec2f(s, x / abs(f.c.w)); v.size = vec2f(L, abs(f.c.w)); v.st = vec2f(0.0); v.id = i; return v; }
  let w = vec4f((1.0 - 3.0 * s) * (1.0 - 1.5 * s) * (1.0 - s), 9.0 * s * (1.0 - 1.5 * s) * (1.0 - s), -4.5 * s * (1.0 - 3.0 * s) * (1.0 - s), s * (1.0 - 3.0 * s) * (1.0 - 1.5 * s));
  let d = vec4f(-5.5 + 18.0 * s - 13.5 * s * s, 9.0 - 45.0 * s + 40.5 * s * s, -4.5 + 36.0 * s - 40.5 * s * s, 1.0 - 9.0 * s + 13.5 * s * s);
  let c = f.a.xyz * w.x + f.b.xyz * w.y + f.c.xyz * w.z + f.d.xyz * w.w; let t = normalize(f.a.xyz * d.x + f.b.xyz * d.y + f.c.xyz * d.z + f.d.xyz * d.w);
  let n0 = normalize(q.a.xyz * (1.0 - s) * (1.0 - 3.0 * s) + q.g.xyz * 4.5 * s * (1.0 - s) + q.b.xyz * s * (1.5 * s - 0.5)); let b = normalize(cross(n0, t)); let n = cross(t, b); var o: FO;
  o.p = c + b * x - n * (q.a.w * x * x * 0.5); o.t = t; o.n = normalize(n + b * q.a.w * x); o.sx = vec2f(s, x / abs(f.c.w)); o.size = vec2f(L, abs(f.c.w)); o.st = vec2f(0.0); o.id = i; return o; }
@vertex fn coatVS(@location(0) sx: vec2f, @builtin(instance_index) i: u32) -> FO { var o = coatAt(i, sx, 0.012); o.pos = F.vp * vec4f(o.p, 1.0); return o; }
@vertex fn coatShadowVS(@location(0) sx: vec2f, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { return F.svp * vec4f(coatAt(i, vec2f(sx.x, sx.y * 0.90), 0.0).p, 1.0); }
@fragment fn coatFS(o: FO) -> @location(0) vec4f {
  let f = feathers[o.id]; let q = poses[o.id]; var k = kindRow(u32(f.a.w)); if (q.b.w > 0.5 && f.a.w > 9.5 && f.a.w < 11.5) { k.a = vec4f(mix(k.a.xyz, k.b.xyz, 0.85), k.a.w); k.b.w = 0.02 + 1.35 * max(-f.e.w, 0.0); } k.d.y = k.d.y * (1.0 - max(-f.e.w, 0.0)); let L = o.size.x; let xw = o.sx.y * o.size.y; let g1 = vec2f(dpdx(o.sx.x), dpdy(o.sx.x)) * L; let g2 = vec2f(dpdx(xw), dpdy(xw)); let px = max(sqrt(max(dot(g1, g1), dot(g2, g2))), 1e-6);
  let hand = sign(f.c.w); let side = select(-1.0, 1.0, xw > 0.0) * hand; let ax = abs(xw); var v = plume(k, o.sx.x, ax, side, L, f.e.x, f.e.y, f.d.w, 0.0, px); if (v.cover < 0.04) { discard; }
  v.shaft = v.shaft * (1.0 - min(k.e.w * 1.6, 1.0)) * select(1.0, 0.7 * smoothstep(0.35, 0.65, o.sx.x), f.a.w > 9.5); var alb = plumeColour(k, v, o.sx.x, ax, side, L, f.d.w, px); if (f.a.w < 9.5) { alb = mix(alb, vec3f(dot(alb, vec3f(0.35, 0.5, 0.15))), 0.16); } let l = dot(alb, vec3f(0.33)); alb = mix(alb, vec3f(0.80, 0.775, 0.725) * (1.0 + 0.10 * v.clump), max(f.e.w, 0.0) * smoothstep(0.03, 0.12, l));
  if (q.b.w > 0.5 && dot(normalize(o.n), F.cam.xyz - o.p) < 0.0) { alb = mix(vec3f(0.80, 0.77, 0.72), vec3f(0.42, 0.38, 0.34), (1.0 - smoothstep(0.05, 0.16, l)) * 0.75); }
  if (F.res.w > 0.5) { alb = mix(alb, vec3f(0.75, 0.02, 0.02), f.e.z); }
  return vec4f(tone(plumeShade(o.p, o.n, o.t, side * hand, f.e.x, v, o.sx.x, alb, shadow(o.p, normalize(o.n)), 0.0)), v.cover);
}
// a hedge and a pale sky, far out of focus
@fragment fn duskFS(o: BO) -> @location(0) vec4f {
  let d = normalize(F.fwd.xyz + F.right.xyz * o.d.x * F.right.w * F.up.w + F.up.xyz * o.d.y * F.right.w); let a = noise2(vec2f(d.x * 3.1 + 13.0, d.z * 3.1 + d.y * 2.0 + 9.0)); let b = noise2(vec2f(d.x * 7.3 + 41.0, d.z * 7.3 + d.y * 6.0 + 19.0)); let m = a * 0.65 + b * 0.35;
  let rise = smoothstep(-0.30, 0.34, d.y + (m - 0.5) * 0.45); var c = mix(vec3f(0.085, 0.098, 0.058), vec3f(0.225, 0.245, 0.215), rise); c = mix(c, vec3f(0.205, 0.165, 0.115), smoothstep(0.52, 0.80, noise2(vec2f(d.x * 4.4 + 3.0, d.z * 4.4 + 30.0))) * (1.0 - rise) * 0.7); c = c * (0.84 + 0.36 * b);
  let g = h21(floor(o.pos.xy)) - 0.5; return vec4f(tone(c * (1.0 - 0.18 * dot(o.d, o.d))) + g / 255.0, 1.0); }
