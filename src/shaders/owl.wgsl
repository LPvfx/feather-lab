// The whole owl, posed in the vertex shader. The page puts common.wgsl, plume.wgsl and the volume constants before this, and rig.wgsl and shared.wgsl after.
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> feathers: array<Feather>;
@group(0) @binding(2) var<storage, read> poses: array<Pose>;
@group(0) @binding(3) var<uniform> regions: array<vec4f, 100>;
@group(0) @binding(4) var<uniform> rig: array<vec4f, 24>;
@group(0) @binding(5) var layerT: texture_2d<f32>;
@group(0) @binding(6) var volT: texture_3d<f32>;
@group(0) @binding(7) var volS: sampler;
@group(1) @binding(0) var shadowT: texture_depth_2d;
@group(1) @binding(1) var shadowS: sampler_comparison;
@group(2) @binding(0) var skyT: texture_2d<f32>;
@group(2) @binding(1) var skyS: sampler;
fn skinAt(x: i32, y: i32) -> vec4f { return vec4f(0.0); }
fn rigAt(i: i32) -> vec4f { return rig[i]; }
fn layerAt(x: i32, y: i32) -> vec4f { return textureLoad(layerT, vec2i(x, y), 0); }
fn volumeAt(p: vec3f) -> f32 { return textureSampleLevel(volT, volS, (p - VMIN) / VSIZE, 0.0).r * VSPAN + VDMIN; }
fn kindRow(i: u32) -> KindRow { let r = i * 5u; return KindRow(regions[r], regions[r + 1u], regions[r + 2u], regions[r + 3u], regions[r + 4u]); }

struct FO { @builtin(position) pos: vec4f, @location(0) sx: vec2f, @location(1) p: vec3f, @location(2) n: vec3f, @location(3) t: vec3f, @location(4) size: vec2f, @location(5) @interpolate(flat) id: u32 }
fn owlAt(i: u32, at: vec2f, pad: f32) -> FO {
  let f = feathers[i]; let q = poses[i]; var k = kindRow(u32(f.a.w)); k.e.x = k.e.x * q.g.w; k.e.y = k.e.y * q.g.w; let wingy = q.b.w > 3.5;
  let hand = sign(select(f.c.w, f.c.z, wingy)); let fold = clamp(rig[select(8, 14, hand < 0.0)].z, 0.0, 1.0); let L = select(f.b.w, (f.b.w + fold * f.c.w) * CMU, wingy);
  let s = select(at.x - sin(at.x * 6.28318) * 0.115, at.x, wingy); let side = select(-1.0, 1.0, at.y > 0.0) * hand;
  var wd = vaneWidth(k, s, side, L); if (wingy) { wd = max(wd, max(vaneWidth(k, max(s - 0.036, 0.0), side, L), vaneWidth(k, min(s + 0.036, 1.0), side, L))); }
  let x = at.y * (wd + pad * L); var P: Pt; if (wingy) { P = wingPt(f, s, x * hand / CMU, hand); } else { P = bodyPt(f, q, s, x / CMU); }
  var o: FO; o.p = P.p * CMU; o.n = P.n; o.t = P.t; o.sx = vec2f(s, x); o.size = vec2f(L, hand); o.id = i; return o; }
@vertex fn owlVS(@location(0) at: vec2f, @builtin(instance_index) i: u32) -> FO { var o = owlAt(i, at, 0.012); o.pos = F.vp * vec4f(o.p, 1.0); return o; }
@vertex fn owlShadowVS(@location(0) at: vec2f, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { return F.svp * vec4f(owlAt(i, vec2f(at.x, at.y * 0.90), 0.0).p, 1.0); }
@fragment fn owlFS(o: FO) -> @location(0) vec4f {
  let f = feathers[o.id]; let q = poses[o.id]; var k = kindRow(u32(f.a.w)); let cov = (f.a.w > 9.5 && f.a.w < 11.5) || abs(f.a.w - 16.0) < 0.5;
  if (cov) { k.a = vec4f(mix(k.a.xyz, k.b.xyz, 0.85), k.a.w); k.b.w = 0.02 + 1.35 * max(-f.e.w, 0.0); }
  k.d.y = k.d.y * (1.0 - max(-f.e.w, 0.0)); k.e.x = k.e.x * q.g.w; k.e.y = k.e.y * q.g.w; let L = o.size.x; let xw = o.sx.y; let g1 = vec2f(dpdx(o.sx.x), dpdy(o.sx.x)) * L; let g2 = vec2f(dpdx(xw), dpdy(xw)); let px = max(sqrt(max(dot(g1, g1), dot(g2, g2))), 1e-6);
  let hand = o.size.y; let side = select(-1.0, 1.0, xw > 0.0) * hand; let ax = abs(xw); let soft = max(clamp(k.e.w * 1.7, 0.0, 1.0) * (1.0 - 0.45 * step(13.5, f.a.w) * step(f.a.w, 14.5)), select(0.0, 0.62, cov));
  var v = plume(k, o.sx.x, ax, side, L, f.e.x, f.e.y, f.d.w, 0.0, px); if (v.cover < 0.04) { discard; }
  v.shaft = v.shaft * (1.0 - min(k.e.w * 1.6, 1.0)) * select(1.0, 0.7 * smoothstep(0.35, 0.65, o.sx.x), f.a.w > 9.5);
  var alb = plumeColour(k, v, o.sx.x, ax, side, L, f.d.w, px); if (f.a.w < 9.5) { alb = mix(alb, vec3f(dot(alb, vec3f(0.35, 0.5, 0.15))), 0.16); }
  let l = dot(alb, vec3f(0.33)); alb = mix(alb, vec3f(0.80, 0.775, 0.725) * (1.0 + 0.10 * v.clump), max(f.e.w, 0.0) * smoothstep(0.03, 0.12, l));
  if (q.b.w > 2.5 && dot(normalize(o.n), F.cam.xyz - o.p) < 0.0) { alb = mix(vec3f(0.80, 0.77, 0.72), vec3f(0.42, 0.38, 0.34), (1.0 - smoothstep(0.05, 0.16, l)) * 0.75); }
  return vec4f(tone(plumeShade(o.p, o.n, o.t, side * hand, f.e.x, v, o.sx.x, alb, shadowSoft(o.p, normalize(o.n), 0.011 * soft), skySeen(o.p, normalize(o.n)), soft)), v.cover);
}
fn solidAt(p: vec3f, n: vec3f, sk: vec2f) -> Pt { var q: Pt; if (sk.y > 3.5 && sk.y < 4.5) { q = wingSolid(p / CMU, sk.x); } else { q = poseBody(Pt(p / CMU, n, n), sk.x, sk.y); } q.p = q.p * CMU; return q; }
@vertex fn owlSolidVS(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec4f, @location(3) uv: vec2f, @location(4) sk: vec2f) -> SO { let q = solidAt(p, n, sk); var o: SO; o.p = q.p; o.n = q.n; o.c = c; o.uv = uv; o.pos = F.vp * vec4f(q.p, 1.0); return o; }
@vertex fn owlSolidShadowVS(@location(0) p: vec3f, @location(1) n: vec3f, @location(4) sk: vec2f) -> @builtin(position) vec4f { return F.svp * vec4f(solidAt(p, n, sk).p, 1.0); }

// The backdrop is the same in every frame for a given direction, so it is painted once into a picture of all directions and looked up after that.
@fragment fn skyBakeFS(o: BO) -> @location(0) vec4f { let az = o.d.x * 3.14159265; let y = o.d.y; let r = sqrt(max(1.0 - y * y, 0.0)); return vec4f(tone(duskAt(vec3f(sin(az) * r, y, cos(az) * r))), 1.0); }
@fragment fn skyFS(o: BO) -> @location(0) vec4f {
  let d = normalize(F.fwd.xyz + F.right.xyz * o.d.x * F.right.w * F.up.w + F.up.xyz * o.d.y * F.right.w); let c = textureSampleLevel(skyT, skyS, vec2f(atan2(d.x, d.z) / 6.2831853 + 0.5, 0.5 - d.y * 0.5), 0.0).rgb;
  let g = h21(floor(o.pos.xy)) - 0.5; return vec4f(c * (1.0 - 0.10 * dot(o.d, o.d)) + g / 255.0, 1.0); }
