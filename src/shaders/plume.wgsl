// Barn owl feathers by type. `kinds` holds the catalogue (src/owl/catalogue.ts), five vec4s each, lengths in world units:
// 0 base colour, fringe length   1 middle colour, pencilling   2 tip colour, spot   3 bars, white, peak, tip shape   4 outer width, inner width, barbs per unit, open barbs
struct Plume { cover: f32, rad: f32, across: f32, phase: f32, detail: f32, shaft: f32, fluff: f32, groove: f32, clump: f32, hair: f32, width: f32 }
struct KindRow { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f }

/** Width of one vane at s. Outer vanes keep an even width, inner vanes swell to a peak, as measured. */
fn vaneWidth(k: KindRow, s: f32, side: f32) -> f32 {
  let tip: f32 = pow(max(1.0 - pow(clamp(s, 0.0, 1.0), mix(4.5, 13.0, k.d.w)), 0.0), mix(0.85, 0.5, k.d.w)); let root: f32 = smoothstep(0.02, 0.085, s) * mix(0.72, 1.0, smoothstep(0.03, 0.24, s));
  let swell: f32 = mix(0.66, 1.22, exp(-pow((s - k.d.z) / 0.36, 2.0)));
  let even: f32 = select(1.06, swell, abs(k.e.x - k.e.y) < 0.12 * k.e.y); return select(k.e.y * swell, k.e.x * even, side < 0.0) * tip * root;
}
fn plume(k: KindRow, s: f32, ax: f32, side: f32, L: f32, barb: f32, downy0: f32, seed: f32, open: f32, px: f32) -> Plume {
  let w: f32 = max(vaneWidth(k, s, side), 1e-5); let rad: f32 = ax / w; let sw0: f32 = 0.0016 * sqrt(L * 4.0) * (1.03 - s) + 0.00012;
  if (rad > 1.04 && ax > sw0 + px) { return Plume(0.0, rad, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, w); }
  // barbs leave the shaft at their measured angle and curve towards the tip
  let A: f32 = barb * mix(1.0, 0.62, s) * select(1.0, 0.82, side < 0.0); let q: f32 = s - ax / tan(A) / L * (1.0 - 0.22 * min(rad, 1.0));
  let clump: f32 = noise2(vec2f(q * L * 40.0 + seed * 71.0, side * 5.0 + rad * 0.8)) - 0.5;
  let phase: f32 = q * L * k.e.z + clump * 0.8; let fw: f32 = px * k.e.z * (1.0 + 1.0 / tan(A)) * 0.6; let detail: f32 = 1.0 - smoothstep(0.30, 0.95, fw);
  let id: f32 = floor(phase); let hair: f32 = h21(vec2f(id + side * 311.0, seed * 713.0)); let gv: f32 = (phase - id - 0.5) * 2.0;
  // the fringe: hooks stop short of the margin, so the last few millimetres of each barb hang free
  let free: f32 = clamp(k.a.w * select(1.0, 0.45, side < 0.0) / w, 0.02, 0.9); let into: f32 = clamp((rad - (1.0 - free)) / free, 0.0, 1.0);
  let reach: f32 = 1.0 - free * (0.62 * hair * hair * mix(0.55, 1.0, detail) + 0.55 * max(clump, 0.0)); var cover: f32 = smoothstep(-0.6 * px, 0.6 * px, (reach - rad) * w);
  let part: f32 = max(into * 0.72, k.e.w * smoothstep(0.02, 0.35, rad) * 0.62); let aa: f32 = clamp(fw * 1.6, 0.16, 1.0);
  let comb: f32 = 1.0 - smoothstep(1.0 - part - aa * 0.5, 1.0 - part + aa * 0.5, abs(gv)); cover = cover * mix(1.0 - 0.45 * part, comb, detail);
  // splits between barbs, a few at rest and more when ruffled
  let M: f32 = 1.5 + L * 24.0; let cell: f32 = q * M + seed * 7.0; let ci: f32 = floor(cell); let hc: f32 = h21(vec2f(ci + side * 57.0, seed * 331.0)); let give: f32 = smoothstep(1.0 - hc, 1.12 - hc, open * 1.05 + 0.07);
  if (give > 0.01) { let gap: f32 = give * smoothstep(0.5 - 0.45 * give, 1.05, rad) * (0.045 + 0.30 * open); cover = cover * mix(1.0, smoothstep(-0.5 * px, 0.8 * px, (abs(cell - ci - 0.25 - 0.5 * h11(hc * 77.0)) - gap) * L / M), smoothstep(0.0, 0.012, gap)); }
  // down at the base
  let downy: f32 = select(1.0 - smoothstep(downy0 * 0.62, downy0 * 1.08 + 0.01, s + rad * 0.06), 1.0, downy0 > 0.95);
  if (downy > 0.01) { // loose barbs: each wanders on its own, trailing a haze of fine barbules
    let lane: f32 = q * L * 560.0 + 1.6 * (noise2(vec2f(q * L * 210.0 + seed * 9.0, rad * 2.6 + side * 5.0)) - 0.5) * (0.4 + 2.2 * rad) + 0.7 * (noise2(vec2f(q * L * 700.0, rad * 9.0 + side * 3.0)) - 0.5) * rad; let li: f32 = floor(lane); let lh: f32 = h21(vec2f(li + side * 17.0, seed * 97.0));
    let dp: f32 = abs(lane - li - 0.3 - 0.4 * lh); let dw: f32 = px * 560.0 * 1.5; let core: f32 = 1.0 - smoothstep(0.05, 0.12 + max(dw, 0.10), dp); let haze: f32 = (1.0 - smoothstep(0.0, 0.5, dp)) * (0.35 + 0.45 * noise2(vec2f(lane * 5.0, rad * 60.0)));
    let near1: f32 = 1.0 - smoothstep(0.5, 1.4, dw); let wisp: f32 = mix(0.70, clamp(core + haze + 0.10, 0.0, 1.0), near1) * (1.0 - smoothstep(0.45 + 0.5 * lh, 0.70 + 0.5 * lh, rad)); cover = mix(cover, wisp, downy); }
  let quill: f32 = sw0 * mix(1.7, 1.0, smoothstep(0.0, 0.12, s)); let shaft: f32 = (1.0 - smoothstep(quill - 0.5 * px, quill + 0.7 * px, ax)) * smoothstep(3.0, 0.9, px / quill) * (1.0 - smoothstep(0.93, 0.99, s)); cover = max(cover, shaft);
  return Plume(cover, rad, q, phase, detail, shaft, downy, gv, clump, hair, w);
}
fn plumeColour(k: KindRow, v: Plume, s: f32, ax: f32, side: f32, L: f32, seed: f32, px: f32) -> vec3f {
  let inner: f32 = smoothstep(-0.2, 0.2, side); let along: f32 = mix(s, v.across, 0.30); let cmx: f32 = ax / 0.0227; let cms: f32 = along * L / 0.0227;
  // gold deepens towards the tip and the outer vane; white floods the inner vane from the base
  var c: vec3f = mix(k.a.xyz, k.b.xyz, smoothstep(0.05, 0.34, s + (1.0 - inner) * 0.08)); c = mix(c, k.c.xyz, smoothstep(0.62, 1.0, s) * 0.8);
  let flood: f32 = k.d.y * inner * smoothstep(1.02 - 0.35 * k.d.y, 0.25, s) * smoothstep(0.02, 0.42, v.rad + 0.10 * v.clump); c = mix(c, vec3f(0.80, 0.75, 0.66), flood);
  // dark bars: smoky, broken along the barbs, fading on the white
  if (k.d.x > 0.5) { let b0: f32 = (along - 0.10) * (k.d.x + 0.35); let b: f32 = (along - 0.10) * (k.d.x + 0.35) + (seed - 0.5) * 0.12 + 0.16 * v.clump + 0.22 * (noise2(vec2f(cmx * 1.1 + seed * 40.0, side * 3.0 + floor(b0) * 2.7)) - 0.5); let t: f32 = abs(fract(b) - 0.62); let m: f32 = (1.0 - smoothstep(0.10, 0.21, t)) * smoothstep(0.16, 0.26, along); c = mix(c, vec3f(0.115, 0.082, 0.058), m * (0.86 - 0.40 * flood) * (0.80 + 0.35 * noise2(vec2f(cmx * 5.0 + seed * 9.0, cms * 7.0)) + 0.5 * v.clump)); }
  // grey pencilling: fine broken specks on a pale ground, densest near the tip
  if (k.b.w > 0.01) { let fine: f32 = 1.0 - smoothstep(0.006, 0.022, px / 0.0227); let n: f32 = noise2(vec2f(cmx * 15.0 + seed * 90.0, cms * 19.0)) * 0.55 + noise2(vec2f(cmx * 37.0 + 7.0, cms * 44.0 + seed * 50.0)) * 0.45;
    let zone: f32 = k.b.w * smoothstep(0.42, 0.88, s + 0.16 * (noise2(vec2f(cms * 1.3 + seed * 20.0, cmx * 1.6)) - 0.5) - 0.10 * (1.0 - k.b.w)) * (1.0 - 0.7 * flood); let speck: f32 = mix(0.5, smoothstep(0.42, 0.62, n), fine); c = mix(c, mix(vec3f(0.36, 0.33, 0.30), vec3f(0.115, 0.104, 0.098), speck), zone * 0.74); }
  // the spot near the tip: a dark drop with a white heart on the upperparts, a plain fleck below
  if (k.c.w > 0.01) { let big: f32 = step(0.7, k.c.w); let d: vec2f = vec2f((s - 0.86) * L / 0.0227 / mix(0.13, 0.42, big), cmx / mix(0.10, 0.20, big)) / mix(1.0, clamp(L * 7.0, 0.5, 1.0) * (0.55 + 0.55 * h11(seed * 19.0)), big); let r: f32 = length(d) + 0.35 * v.clump; let on: f32 = step(mix(0.55, 0.48, big), h11(seed * 53.0)); let dark: f32 = (1.0 - smoothstep(0.85, 1.25, r)) * on; c = mix(c, vec3f(0.050, 0.040, 0.034), dark * mix(0.85, 0.94, big)); c = mix(c, vec3f(0.84, 0.81, 0.76), (1.0 - smoothstep(0.42, 0.66, length(d * vec2f(0.9, 1.0) + vec2f(-0.25, 0.0)))) * on * big); }
  c = mix(c, mix(k.a.xyz, vec3f(0.62, 0.59, 0.55), 0.5), v.fluff * 0.85); return c;
}
/** Owl vanes are velvety: soft, matt, lit through. Pale keratin also passes light on, which fills its own shadows. */
fn plumeShade(p: vec3f, n0: vec3f, t0: vec3f, side: f32, barb: f32, v: Plume, s: f32, alb: vec3f, sh: f32, lift: f32) -> vec3f {
  let V: vec3f = normalize(F.cam.xyz - p); let face: f32 = select(-1.0, 1.0, dot(n0, V) > 0.0); let N0: vec3f = normalize(n0) * face; let T: vec3f = normalize(t0); let B: vec3f = normalize(cross(N0, T)) * face; let L: vec3f = F.sun.xyz;
  let A: f32 = barb * mix(1.0, 0.62, s); let Tb: vec3f = normalize(T * cos(A) + B * side * sin(A)); let up: vec3f = cross(Tb, N0); let wild: f32 = (v.hair - 0.5) * v.detail;
  let N: vec3f = normalize(N0 + up * (v.groove * 0.34 * v.detail + wild * 0.22 + v.clump * 0.34) + B * side * min(v.rad, 1.0) * 0.20); let H: vec3f = normalize(L + V); let nl: f32 = dot(N, L);
  let a: vec3f = alb * (1.0 + wild * 0.16 + v.clump * 0.20); let wrap: f32 = clamp((nl + 0.35) / 1.35, 0.0, 1.0); let thin: f32 = clamp(-nl * 0.6 + 0.10, 0.0, 1.0);
  let ao: f32 = mix(1.0, 0.86, v.groove * v.groove * v.detail); let sky: vec3f = skyLight(N) * ao;
  var c: vec3f = a * (F.sunCol.xyz * (wrap * sh + thin * 0.55 * (0.45 + 0.55 * sh)) + sky) + a * a * (F.sunCol.xyz * 0.20 * (0.35 + 0.65 * sh) + sky * 0.35);
  let th: f32 = dot(Tb, H); let nv: f32 = max(dot(N, V), 0.0); c = c + F.sunCol.xyz * pow(max(1.0 - th * th, 0.0), 14.0) * clamp(nl, 0.0, 1.0) * sh * 0.020 * (0.4 + v.hair) + sky * pow(1.0 - nv, 3.0) * 0.10; // velvet rim
  c = mix(c, (mix(a, vec3f(0.55, 0.42, 0.28), 0.55) * 0.8) * (F.sunCol.xyz * clamp(nl, 0.0, 1.0) * sh + sky) + F.sunCol.xyz * pow(max(dot(N0, H), 0.0), 60.0) * sh * 0.12, v.shaft * 0.9); return c;
}
