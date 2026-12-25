// Barn owl feathers by type. `kinds` holds the catalogue (src/owl/catalogue.ts), five vec4s each, lengths in world units:
// 0 base colour, fringe length   1 middle colour, pencilling   2 tip colour, spot   3 bars, white, peak, tip shape   4 outer width, inner width, barbs per unit, open barbs
struct Plume { cover: f32, rad: f32, across: f32, phase: f32, detail: f32, shaft: f32, fluff: f32, groove: f32, clump: f32, hair: f32, width: f32 }
struct KindRow { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f }

/** The bare quill before the vane starts: a sixth of a flight feather, very little on a small covert. */
fn bare(L: f32) -> f32 { return mix(0.035, 0.165, smoothstep(0.17, 0.34, L)); }
/** Width of one vane at s. Outer vanes keep an even width, inner vanes swell to a peak, as measured. */
fn vaneWidth(k: KindRow, s: f32, side: f32, L: f32) -> f32 {
  let b: f32 = bare(L); let tip: f32 = pow(max(1.0 - pow(clamp(s, 0.0, 1.0), mix(5.0, 17.0, k.d.w)), 0.0), mix(0.80, 0.46, k.d.w)); let root: f32 = smoothstep(b * 0.75, b + 0.09, s) * mix(0.74, 1.0, smoothstep(b, b + 0.22, s));
  let swell: f32 = mix(0.66, 1.22, exp(-pow((s - k.d.z) / 0.36, 2.0)));
  let even: f32 = select(1.06, swell, abs(k.e.x - k.e.y) < 0.12 * k.e.y); return select(k.e.y * swell, k.e.x * even, side < 0.0) * tip * root;
}
fn plume(k: KindRow, s: f32, ax: f32, side: f32, L: f32, barb: f32, downy0: f32, seed: f32, open: f32, px: f32) -> Plume {
  let w: f32 = max(vaneWidth(k, s, side, L), 1e-5); let rad: f32 = ax / w; let sw0: f32 = 0.0017 * sqrt(L * 4.0) * (1.02 - s) * mix(1.35, 1.0, smoothstep(0.1, 0.4, s)) + 0.00012;
  if (rad > 1.04 && ax > sw0 + px) { return Plume(0.0, rad, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, w); }
  // barbs leave the shaft at their measured angle and curve towards the tip
  let A: f32 = barb * mix(1.0, 0.62, s) * select(1.0, 0.82, side < 0.0); let q: f32 = s - ax / tan(A) / L * (1.0 - 0.22 * min(rad, 1.0));
  let clump: f32 = noise2(vec2f(q * L * 40.0 + seed * 71.0, side * 5.0 + rad * 0.8)) - 0.5;
  let phase: f32 = q * L * k.e.z + clump * 0.8; let fw: f32 = px * k.e.z * (1.0 + 1.0 / tan(A)) * 0.6; let detail: f32 = 1.0 - smoothstep(0.30, 0.95, fw);
  let id: f32 = floor(phase); let hair: f32 = h21(vec2f(id + side * 311.0, seed * 713.0)); let gv: f32 = (phase - id - 0.5) * 2.0;
  // the fringe: hooks stop short of the margin, so the last few millimetres of each barb hang free
  let base: f32 = 1.0 - smoothstep(bare(L) + 0.10, bare(L) + 0.24, s); let free: f32 = clamp(k.a.w * select(1.0, 0.45, side < 0.0) / w + base * smoothstep(0.2, 0.3, L) * 0.55, 0.02, 0.9); let into: f32 = clamp((rad - (1.0 - free)) / free, 0.0, 1.0);
  let reach: f32 = 1.0 - free * (0.62 * hair * hair * mix(0.55, 1.0, detail) + 0.55 * max(clump, 0.0)); var cover: f32 = smoothstep(-0.6 * px, 0.6 * px, (reach - rad) * w);
  if (k.e.w > 0.2) { let ragged: f32 = mix(0.5, hair, detail); cover = cover * (1.0 - min(k.e.w * 1.5, 1.0) * smoothstep(0.46 + 0.42 * ragged, 0.80 + 0.30 * ragged, s + 0.10 * rad)) * smoothstep(0.02, 0.20, s + 0.10 * hair); }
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
  let inner: f32 = smoothstep(-0.2, 0.2, side); let cmx: f32 = ax / 0.0227; let cms: f32 = s * L / 0.0227; let flight: f32 = step(1.9, k.d.x); let b0: f32 = bare(L); let drift: f32 = noise2(vec2f(cmx * 2.3 + seed * 61.0, cms * 1.9)) - 0.5; let jag: f32 = (v.hair - 0.5) * mix(0.35, 1.0, v.detail) + 0.9 * (noise2(vec2f(v.across * L / 0.0227 * 9.0 + seed * 33.0, side * 4.0 + cmx * 0.7)) - 0.5);
  let white: vec3f = vec3f(0.80, 0.765, 0.70);
  var c: vec3f = mix(k.a.xyz, k.b.xyz, smoothstep(b0 + 0.02, b0 + 0.24, s)); c = mix(c, k.c.xyz, smoothstep(0.62, 1.0, s) * mix(0.75, 0.35, flight));
  c = mix(c, c * vec3f(1.16, 1.24, 1.42), smoothstep(0.1, 0.9, v.rad) * mix(0.45, 1.0, inner) * flight) * (1.0 + 0.30 * v.clump + 0.16 * drift);
  // white floods the inner vane from the base and margin; gold keeps to the shaft, then widens near the tip
  let line: f32 = mix(0.06, 1.20, smoothstep(0.42, 0.98, s + (1.0 - k.d.y) * 0.35)); let flood: f32 = k.d.y * inner * smoothstep(line - 0.30, line + 0.40, v.rad + 0.24 * v.clump + 0.22 * jag + 0.30 * drift) + (1.0 - smoothstep(b0 + 0.07, b0 + 0.22, s + 0.05 * v.clump)) * flight * 0.9; c = mix(c, white, clamp(flood, 0.0, 1.0));
  // grey pencilling: fine broken specks on a pale ground
  let fine: f32 = 1.0 - smoothstep(0.02, 0.055, px / 0.0227); let n: f32 = noise2(vec2f(cmx * 15.0 + seed * 90.0, cms * 17.0)) * 0.5 + noise2(vec2f(cmx * 34.0 + 7.0, cms * 38.0 + seed * 50.0)) * 0.5; let bf: f32 = mix(1.0, 2.1, flight); let blotch: f32 = smoothstep(0.40, 0.62, noise2(vec2f(cmx * 3.4 * bf + seed * 37.0, cms * 3.0 * bf + seed * 11.0)) * 0.6 + noise2(vec2f(cmx * 7.5 * bf + 3.0, cms * 7.0 * bf + seed * 23.0)) * 0.4); let speck: f32 = mix(mix(mix(0.22, 0.36, flight), mix(0.72, 0.60, flight), blotch), smoothstep(mix(0.50, 0.42, flight), mix(0.68, 0.62, flight), n * 0.86 + blotch * 0.14), fine);
  let grey: vec3f = mix(vec3f(0.31, 0.27, 0.215), mix(vec3f(0.045, 0.040, 0.038), vec3f(0.105, 0.092, 0.084), flight), speck) * mix(vec3f(1.22, 1.18, 1.12), vec3f(1.0), flight);
  // bars run straight across. On the outer vane they are peppered; on the inner they are solid brown wedges that stop short, sooner towards the base
  if (k.d.x > 0.5) { let at: f32 = (1.0 - s) * (k.d.x + 0.6) - 0.10 - (seed - 0.5) * 0.10 + 0.045 * (cmx - 1.0) * inner * mix(-0.6, 0.6, h11(seed * 7.0)); let ci: f32 = floor(at); let wob: f32 = 0.10 * (noise2(vec2f(cmx * 1.6 + seed * 40.0 + ci * 9.1, side * 3.0)) - 0.5) + 0.05 * jag;
    let far: f32 = mix(0.22, 1.05, smoothstep(0.30, 0.88, s)); let run: f32 = mix(1.0, 1.0 - smoothstep(far * 0.55, far, v.rad + 0.10 * v.clump), inner); let halfBar: f32 = mix(0.060, 0.115 * (0.30 + 0.70 * run), inner) * (0.85 + 0.5 * h11(ci * 3.7 + seed * 11.0)); let d: f32 = abs(at - ci - 0.62 + wob); let soft: f32 = mix(0.10, 0.045, flight);
    let m: f32 = (1.0 - smoothstep(halfBar - soft, halfBar + soft, d)) * step(0.0, ci + 0.5) * smoothstep(b0 + 0.08, b0 + 0.16, s) * mix(1.0, smoothstep(0.0, 0.25, run), inner); c = mix(c, mix(mix(grey, vec3f(0.075, 0.056, 0.044), 0.50), vec3f(0.085, 0.058, 0.040) * (1.0 + 1.1 * v.clump), inner), m * mix(0.62, mix(0.74, 0.93, inner), flight)); }
  if (k.b.w > 0.01) { let patch0: f32 = mix(mix(smoothstep(0.05, 0.55, h11(seed * 31.0)), 1.0, step(1.0, k.c.w)), 1.0, flight); let begin0: f32 = mix(mix(0.42, 0.12, clamp(k.b.w - 0.55, 0.0, 1.0)), 0.80, flight); let zone: f32 = k.b.w * smoothstep(begin0, begin0 + mix(0.46, 0.13, flight), s + mix(0.16, 0.07, flight) * (noise2(vec2f(cms * 1.3 + seed * 20.0, cmx * 1.6)) - 0.5) + 0.10 * jag + 0.05 * drift) * patch0; let thru: f32 = mix(1.0, smoothstep(0.30, 0.62, noise2(vec2f(cmx * 6.0 + seed * 17.0, cms * 8.0)) + 0.35 * smoothstep(0.88, 1.0, s) + 0.10), flight); c = mix(c, grey, clamp(zone * mix(0.66, 1.25, flight), 0.0, 0.90) * mix(0.45, 1.0, thru)); }
  // the spot near the tip: a dark drop with a white heart on the upperparts, a plain fleck below
  if (k.c.w > 0.01) { let big: f32 = step(0.7, k.c.w); let d: vec2f = vec2f((s - 0.86) * L / 0.0227 / mix(0.13, 0.43, big), cmx / mix(0.10, 0.18, big)) / mix(1.0, clamp(L * 7.0, 0.5, 1.0) * (0.55 + 0.55 * h11(seed * 19.0)), big); let r: f32 = length(d) + 0.35 * v.clump; let on: f32 = step(mix(0.40, 0.14, big), h11(seed * 53.0)); let dark: f32 = (1.0 - smoothstep(0.85, 1.25, r)) * on; c = mix(c, vec3f(0.050, 0.040, 0.034), dark * mix(0.85, 0.94, big)); c = mix(c, vec3f(0.84, 0.81, 0.76), (1.0 - smoothstep(0.42, 0.66, length(d * vec2f(0.9, 1.0) + vec2f(-0.25, 0.0)))) * on * big); }
  c = mix(c, mix(mix(k.a.xyz, vec3f(0.62, 0.59, 0.55), 0.5), k.b.xyz * 0.92, step(0.3, k.b.w + k.c.w) * (1.0 - flight)), v.fluff * 0.85); return mix(mix(c, vec3f(dot(c, vec3f(0.35, 0.5, 0.15))), 0.08), c, flight);
}
/** Owl vanes are velvety: soft, matt, lit through. Pale keratin also passes light on, which fills its own shadows. */
fn plumeShade(p: vec3f, n0: vec3f, t0: vec3f, side: f32, barb: f32, v: Plume, s: f32, alb: vec3f, sh: f32, seen: f32, soft: f32) -> vec3f {
  let V: vec3f = normalize(F.cam.xyz - p); let face: f32 = select(-1.0, 1.0, dot(n0, V) > 0.0); let N0: vec3f = normalize(n0) * face; let T: vec3f = normalize(t0); let B: vec3f = normalize(cross(N0, T)) * face; let L: vec3f = F.sun.xyz;
  let A: f32 = barb * mix(1.0, 0.62, s); let Tb: vec3f = normalize(T * cos(A) + B * side * sin(A)); let up: vec3f = cross(Tb, N0); let wild: f32 = (v.hair - 0.5) * v.detail;
  let N: vec3f = normalize(N0 + (up * (v.groove * 0.34 * v.detail + wild * 0.22 + v.clump * 0.34) + B * side * min(v.rad, 1.0) * 0.20) * (1.0 - 0.72 * soft)); let H: vec3f = normalize(L + V); let nl: f32 = dot(N, L);
  let a: vec3f = alb * (1.0 + (wild * 0.22 + v.clump * 0.24) * (1.0 - 0.55 * soft)); let wrap: f32 = clamp((nl + 0.35) / 1.35, 0.0, 1.0); let thin: f32 = clamp(-nl * 0.6 + 0.10, 0.0, 1.0);
  let ao: f32 = mix(1.0, 0.86, v.groove * v.groove * v.detail); let sky: vec3f = skyLight(N) * ao * seen;
  var c: vec3f = a * (F.sunCol.xyz * (wrap * sh + thin * 0.55 * (0.45 + 0.55 * sh)) + sky) + a * a * (F.sunCol.xyz * 0.20 * (0.35 + 0.65 * sh) + sky * 0.35);
  let th: f32 = dot(Tb, H); let nv: f32 = max(dot(N, V), 0.0); c = c + F.sunCol.xyz * pow(max(1.0 - th * th, 0.0), 14.0) * clamp(nl, 0.0, 1.0) * sh * 0.020 * (0.4 + v.hair) + sky * pow(1.0 - nv, 3.0) * (0.10 + 0.22 * soft); // velvet rim
  c = mix(c, mix(vec3f(0.62, 0.52, 0.34), vec3f(0.10, 0.060, 0.034), smoothstep(0.45, 0.85, s)) * (F.sunCol.xyz * clamp(nl, 0.0, 1.0) * sh + sky) + F.sunCol.xyz * pow(max(dot(N0, H), 0.0), 60.0) * sh * 0.12, v.shaft * 0.9); return c;
}
