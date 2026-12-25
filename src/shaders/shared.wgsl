// Light, solid materials and the backdrop: shared by every page. Needs `F`, `shadowT` and `shadowS` declared by the page.
// one sheet holds two depth pictures side by side: from the sun on the left, from straight above on the right
fn inMap(uv: vec2f) -> f32 { return step(abs(uv.x - 0.5), 0.5) * step(abs(uv.y - 0.5), 0.5); }
fn tapSun(uv: vec2f, z: f32) -> f32 { return mix(1.0, textureSampleCompareLevel(shadowT, shadowS, vec2f(clamp(uv.x, 0.002, 0.998) * 0.5, uv.y), z), inMap(uv)); }
fn shadowSoft(p: vec3f, n: vec3f, off: f32) -> f32 {
  let q = F.svp * vec4f(p + n * (0.0016 + off) + F.sun.xyz * (0.0035 + off * 0.5), 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5; let e = 2.1 / F.res.z; if (F.look.w > 0.5) { return tapSun(uv, q.z); } var s = tapSun(uv, q.z) * 0.28;
  s += (tapSun(uv + vec2f(0.6, 0.9) * e, q.z) + tapSun(uv + vec2f(-0.9, 0.6) * e, q.z) + tapSun(uv + vec2f(-0.6, -0.9) * e, q.z) + tapSun(uv + vec2f(0.9, -0.6) * e, q.z)) * 0.18; return s; }
fn shadow(p: vec3f, n: vec3f) -> f32 { return shadowSoft(p, n, 0.0); }
/** Share of the sky that reaches a point, from a wide blur of the picture taken from above. */
fn skySeen(p: vec3f, n: vec3f) -> f32 {
  let q = F.skyVp * vec4f(p + n * 0.024 + vec3f(0.0, 0.012, 0.0), 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5; let r = F.look.x; var s = 0.0;
  let taps = select(i32(F.look.z), 8, F.look.z < 1.5); for (var i = 0; i < taps; i++) { let a = f32(i) * 2.399963; let d = sqrt((f32(i) + 0.5) / f32(taps)) * r; let c = uv + vec2f(cos(a), sin(a)) * d; s += mix(1.0, textureSampleCompareLevel(shadowT, shadowS, vec2f(clamp(c.x, 0.002, 0.998) * 0.5 + 0.5, c.y), q.z - 0.004 * d / max(r, 1e-5)), inMap(c)); }
  return mix(0.30, 1.0, s / f32(taps)); }
struct SO { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec4f, @location(3) uv: vec2f }
@fragment fn solidFS(o: SO) -> @location(0) vec4f {
  let fw = fwidth(o.uv); var n = normalize(o.n); let V = normalize(F.cam.xyz - o.p); var a = o.c.xyz; var m = o.c.w; var gloss = 0.25; var pw = 40.0; var ao = 1.0;
  if (m > 7.5) { if (F.look.y < 0.01 || o.uv.x > 0.06 + 0.94 * F.look.y) { discard; } m = 0.0; } // eyelid: drawn as far down as the frame says
  if (m > 6.5) { gloss = 0.0; ao = 1.15; a = a * (0.92 + 0.16 * noise2(o.uv * vec2f(9.0, 60.0)));
  } else if (m > 5.5) { // the face: short dense feathers that read as felt, combed away from each eye
    let x = o.uv.x; let y = o.uv.y; let ex = abs(x) - 2.0; let ey = y - 0.75; let er = length(vec2f(ex, ey)); let ang = atan2(ey, ex);
    let comb = noise2(vec2f(ang * 26.0 + sign(x) * 9.0, er * 1.6)) * 0.6 + noise2(vec2f(ang * 120.0, er * 5.0 + 3.0)) * 0.4;
    var c = vec3f(0.80, 0.775, 0.725) * (0.92 + 0.11 * comb); let rust = exp(-(pow((abs(x) - 1.12) / 0.40, 2.0) + pow((y + 0.45) / 1.2, 2.0)));
    c = mix(c, vec3f(0.42, 0.25, 0.14), rust * 0.90 * (0.7 + 0.6 * comb)); let rid = exp(-pow((abs(x) - 0.66) / 0.36, 2.0)) * smoothstep(-3.5, -2.3, y) * (1.0 - smoothstep(0.6, 2.8, y)); let brow = exp(-(pow((abs(x) - 2.0) / 1.4, 2.0) + pow((y - 1.85) / 0.6, 2.0))); c = c * (1.0 - 0.22 * rid - 0.11 * brow); let wide = 1.0 - smoothstep(0.7, 2.7, er); a = mix(c, c * vec3f(1.0, 0.95, 0.88), wide) * mix(1.0, 0.93, wide) * mix(1.0, 0.50, 1.0 - smoothstep(0.80, 1.20, er)); gloss = 0.0;
  } else if (m > 3.5) { // clay, with the mesh drawn on it
    let w = fw + 1e-5; let g = abs(fract(o.uv + 0.5) - 0.5) / w; let line = (1.0 - smoothstep(0.6, 1.5, min(g.x, g.y))) * select(0.75, 0.0, m > 4.5) * (1.0 - smoothstep(0.25, 0.6, max(w.x, w.y))); a = mix(a, vec3f(0.03), line); gloss = 0.10; pw = 24.0;
  } else if (m > 2.5) { // bark with ridges and lichen
    let top = step(0.6, n.y); let h = o.p.y * 44.0; // weathered oak: long fibres, drying cracks, growth rings on the cut end, moss where rain sits
    let side = vec2f(h * 0.10, o.uv.y); let warp = noise2(vec2f(h * 0.16, o.uv.y * 9.0)) * 0.05; let fibre = noise2(vec2f(side.x * 1.3, (side.y + warp) * 74.0)) * 0.55 + noise2(vec2f(side.x * 4.0, (side.y + warp) * 230.0)) * 0.45;
    let crack = smoothstep(0.70, 0.80, noise2(vec2f(side.x * 0.9 + 3.0, (side.y + warp) * 41.0))); let e = 0.0016; let f2 = noise2(vec2f(side.x * 1.3, (side.y + warp + e) * 74.0)) * 0.55 + noise2(vec2f(side.x * 4.0, (side.y + warp + e) * 230.0)) * 0.45;
    let rr = length(o.p.xz * 44.0 - vec2f(0.0, 0.6)) + 0.35 * noise2(o.p.xz * 30.0); let ring = 0.5 + 0.5 * sin(rr * 9.0); let split = smoothstep(0.72, 0.84, noise2(vec2f(atan2(o.p.x, o.p.z - 0.0136) * 5.0, rr * 0.22 + 7.0)));
    n = normalize(n + normalize(cross(n, vec3f(0.0, 1.0, 0.02))) * (f2 - fibre) * 2.4 * (1.0 - top)); let grain = mix(mix(0.50, 1.22, fibre) * (1.0 - 0.72 * crack), mix(0.80, 1.08, ring) * (1.0 - 0.6 * split), top); a = a * grain;
    let mp = select(vec2f(o.uv.y * 22.0, h * 0.42), o.p.xz * 26.0, top > 0.5); let damp = noise2(mp) * 0.6 + noise2(mp * 3.7 + 5.0) * 0.4; let li = smoothstep(0.52, 0.70, damp + 0.30 * smoothstep(-6.0, 0.3, h) * (1.0 - top) - 0.12 - 0.02 * top); a = mix(a, vec3f(0.115, 0.150, 0.055) * (0.55 + 0.9 * noise2(mp * 11.0)), li * 0.85); gloss = 0.03; ao = 0.95;
  } else if (m > 1.5) { gloss = 1.6; pw = 420.0; let d = o.uv.x; let pupil = smoothstep(0.72, 0.76, d); a = mix(a * (0.55 + 0.7 * smoothstep(0.5, 0.74, d)) * smoothstep(0.28, 0.42, d), vec3f(0.002), pupil); }
  else { let ring = noise2(o.uv * vec2f(30.0, 60.0)); a = a * (0.85 + 0.3 * ring); if (a.x > 0.6) { ao = 1.25; } if (a.x < 0.06) { gloss = 0.02; } }
  let L = F.sun.xyz; let H = normalize(L + V); let sh = mix(1.0, shadowSoft(o.p, n, select(select(0.0, 0.012, m > 5.5), 0.03, m > 6.5)), select(1.0, 0.45, m > 5.5 && m < 6.5)); let felt = m > 5.5 && m < 6.5; let nl = select(clamp(dot(n, L), 0.0, 1.0), clamp((dot(n, L) + 0.55) / 1.55, 0.0, 1.0), felt); let fr = 0.04 + 0.5 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  let c = a * (F.sunCol.xyz * nl * sh + skyLight(n) * ao * skySeen(o.p, n)) + F.sunCol.xyz * pow(max(dot(n, H), 0.0), pw) * gloss * sh * nl + skyLight(reflect(-V, n)) * (fr * min(gloss * 1.5, 1.0) + select(0.0, 0.07, m > 1.5 && m < 2.5) * smoothstep(0.35, 0.75, reflect(-V, n).y));
  let far = smoothstep(1.6, 7.5, length(o.p)) * 0.92; return vec4f(tone(mix(c, (F.ground.xyz + F.sky.xyz) * 0.34, far)), 1.0);
}

struct BO { @builtin(position) pos: vec4f, @location(0) d: vec2f, @location(1) @interpolate(flat) k: f32 }
@vertex fn backVS(@builtin(vertex_index) i: u32) -> BO { var o: BO; let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0; o.pos = vec4f(p, 1.0, 1.0); o.d = p; return o; }
// a hedge and a pale sky, far out of focus
fn duskAt(d: vec3f) -> vec3f {
  let a = noise2(vec2f(d.x * 3.1 + 13.0, d.z * 3.1 + d.y * 2.0 + 9.0)); let b = noise2(vec2f(d.x * 7.3 + 41.0, d.z * 7.3 + d.y * 6.0 + 19.0)); let m = a * 0.65 + b * 0.35;
  let rise = smoothstep(-0.30, 0.34, d.y + (m - 0.5) * 0.45); var c = mix(vec3f(0.085, 0.098, 0.058), vec3f(0.225, 0.245, 0.215), rise); c = mix(c, vec3f(0.205, 0.165, 0.115), smoothstep(0.52, 0.80, noise2(vec2f(d.x * 4.4 + 3.0, d.z * 4.4 + 30.0))) * (1.0 - rise) * 0.7); c = c * (0.84 + 0.36 * b);
  let az = atan2(d.x, d.z); // lights far out of focus
  for (var i = 0; i < 40; i++) { let h = f32(i); let ca = (h + h11(h * 3.1 + 2.0)) * 0.15708 - 3.14159; let q = vec2f(az - ca - 6.28318 * round((az - ca) / 6.28318), d.y - (h11(h * 7.7) * 0.55 - 0.20)); let l = length(q) / (0.045 + 0.06 * h11(h * 5.3)); c += vec3f(0.070, 0.078, 0.060) * (1.0 - smoothstep(0.86, 1.0, l)) * (0.55 + 0.45 * l * l) * (0.25 + 0.75 * h11(h * 9.1)); }
  return c; }
@fragment fn duskFS(o: BO) -> @location(0) vec4f {
  let d = normalize(F.fwd.xyz + F.right.xyz * o.d.x * F.right.w * F.up.w + F.up.xyz * o.d.y * F.right.w);
  let g = h21(floor(o.pos.xy)) - 0.5; return vec4f(tone(duskAt(d) * (1.0 - 0.18 * dot(o.d, o.d))) + g / 255.0, 1.0); }

