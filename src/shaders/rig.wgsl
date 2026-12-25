// Posing: everything that moves the owl, run per vertex. Written in the typed subset of WGSL that also translates to GLSL.
// The page supplies rigAt(i), layerAt(x, y) and volumeAt(p). Lengths here are centimetres; see docs/design.md for the numbers.
const DEG: f32 = 0.0174532925;
const CMU: f32 = 0.0227272727;
struct Pt { p: vec3f, n: vec3f, t: vec3f }

fn rotAx(v: vec3f, k: vec3f, a: f32) -> vec3f { let c: f32 = cos(a); let s: f32 = sin(a); return v * c + cross(k, v) * s + k * (dot(k, v) * (1.0 - c)); }
fn rotX(v: vec3f, c: f32, s: f32) -> vec3f { return vec3f(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
/** Trunk space to the world: the trunk leans and sinks about the hips. */
fn trunkP(p: vec3f) -> vec3f { let g: vec4f = rigAt(2); let h: vec3f = rigAt(3).xyz; return h + rotX(p - h, g.x, g.y) + vec3f(0.0, -g.z, rigAt(5).w); }
fn trunkV(v: vec3f) -> vec3f { let g: vec4f = rigAt(2); return rotX(v, g.x, g.y); }
/** The neck takes share w of the head's turn about the pivot. Method 0 turns by a share of the angle, 1 blends straight across, 2 blends and then puts back the lost width. */
fn neckP(p: vec3f, w: f32) -> vec3f {
  let h: vec4f = rigAt(0); let pv: vec3f = rigAt(1).xyz; let m: f32 = rigAt(4).w; let r: vec3f = p - pv;
  if (m < 0.5) { return pv + rotAx(r, h.xyz, h.w * w); }
  let lin: vec3f = mix(r, rotAx(r, h.xyz, h.w), w);
  if (m < 1.5) { return pv + lin; }
  let al: vec3f = h.xyz * dot(h.xyz, lin); let pe: vec3f = lin - al; let want: f32 = length(r - h.xyz * dot(h.xyz, r));
  return pv + al + pe * (want / max(length(pe), 0.00001));
}
fn neckV(v: vec3f, w: f32) -> vec3f { let h: vec4f = rigAt(0); return rotAx(v, h.xyz, h.w * w); }
/** A point bound to the body. Modes: 0 trunk and neck, 1 head, 2 leg, 3 tail, 9 fixed to the world. */
fn poseBody(q: Pt, w: f32, mode: f32) -> Pt {
  var o: Pt = q;
  if (mode > 8.5) { return o; }
  if (mode > 1.5 && mode < 2.5) { // legs are kept as when standing: on the ground the foot stays and the thigh follows the trunk; in the air the whole leg swings from the hip
    let g4: vec4f = rigAt(4); let hip: vec3f = rigAt(3).xyz; let k: f32 = smoothstep(0.8, 7.0, q.p.y); let tr: vec3f = trunkP(q.p);
    let ground: vec3f = vec3f(q.p.x, mix(q.p.y, tr.y, k), mix(q.p.z, tr.z, k)); let cs: f32 = cos(g4.y); let sn: f32 = sin(g4.y);
    o.p = mix(ground, trunkP(hip + rotX(q.p - hip, cs, sn)), g4.z); o.n = normalize(mix(q.n, trunkV(rotX(q.n, cs, sn)), g4.z)); o.t = normalize(mix(q.t, trunkV(rotX(q.t, cs, sn)), g4.z)); return o;
  }
  if (mode > 2.5) { // tail: each feather fans about the base by its own share, then the whole tail pitches
    let b: vec3f = rigAt(5).xyz; let ax: vec3f = rigAt(6).xyz; let a: f32 = w * rigAt(3).w; let tp: f32 = rigAt(4).x; let c: f32 = cos(tp); let s: f32 = sin(tp);
    o.p = b + rotX(rotAx(q.p - b, ax, a), c, s); o.n = rotX(rotAx(q.n, ax, a), c, s); o.t = rotX(rotAx(q.t, ax, a), c, s);
  } else { o.p = neckP(q.p, w); o.n = neckV(q.n, w); o.t = neckV(q.t, w); }
  o.p = trunkP(o.p); o.n = trunkV(o.n); o.t = trunkV(o.t); return o;
}
/** A feather on the body: a cubic through four points, three normals along it. s root to tip, x across in cm. */
fn bodyPt(f: Feather, q: Pose, s: f32, x: f32) -> Pt {
  let w: vec4f = vec4f((1.0 - 3.0 * s) * (1.0 - 1.5 * s) * (1.0 - s), 9.0 * s * (1.0 - 1.5 * s) * (1.0 - s), -4.5 * s * (1.0 - 3.0 * s) * (1.0 - s), s * (1.0 - 3.0 * s) * (1.0 - 1.5 * s));
  let d: vec4f = vec4f(-5.5 + 18.0 * s - 13.5 * s * s, 9.0 - 45.0 * s + 40.5 * s * s, -4.5 + 36.0 * s - 40.5 * s * s, 1.0 - 9.0 * s + 13.5 * s * s);
  var c: vec3f = (f.a.xyz * w.x + f.b.xyz * w.y + f.c.xyz * w.z + f.d.xyz * w.w) / CMU; let t: vec3f = normalize(f.a.xyz * d.x + f.b.xyz * d.y + f.c.xyz * d.z + f.d.xyz * d.w);
  let n0: vec3f = normalize(q.a.xyz * ((1.0 - s) * (1.0 - 3.0 * s)) + q.g.xyz * (4.5 * s * (1.0 - s)) + q.b.xyz * (s * (1.5 * s - 0.5))); let b: vec3f = normalize(cross(n0, t)); let n: vec3f = cross(t, b); let cup: f32 = q.a.w * CMU;
  let mode: f32 = q.b.w; let ruff: f32 = rigAt(1).w * step(mode, 0.5); let len: f32 = f.b.w / CMU; // ruffling lifts each feather about its root
  c = c + normalize(q.a.xyz) * (ruff * s * s * len * 0.30);
  if (mode < 0.5) { c.x = c.x * (1.0 + 0.02 * rigAt(2).w * smoothstep(9.0, 13.0, c.y) * (1.0 - smoothstep(18.0, 22.0, c.y))); }
  return poseBody(Pt(c + b * x - n * (cup * x * x * 0.5), normalize(n + b * (cup * x) + t * (-ruff * 0.5 * s)), t), f.e.z, mode);
}
const AX: vec3f = vec3f(0.0, 0.809, 0.588);
const AXP: vec3f = vec3f(0.0, 18.6, 0.9);
fn pick8(a: vec4f, b: vec4f, k: i32) -> f32 { if (k < 4) { return a[k]; } return b[k - 4]; }
/** Flat wing space to trunk space for the left wing, then onto the body: nothing may be nearer the skin than the coat is thick, and a folded wing takes the body's shape. */
fn wingTo(c: vec3f, base: i32) -> vec3f {
  let r0: vec4f = rigAt(base + 2); let r1: vec4f = rigAt(base + 3); let r2: vec4f = rigAt(base + 4); let flex: f32 = rigAt(base + 1).w; let wr: f32 = rigAt(base + 5).x;
  // a wing laid on the flank curls round the body: flat x becomes distance round a cylinder on the body's axis, tightening only as the wing seats
  let h: f32 = c.z + flex * (c.x * c.x + c.y * c.y); let kap: f32 = wr * wr * wr / 6.2; var ex: f32 = c.x; var en: f32 = h;
  if (kap > 0.0001) { let an: f32 = c.x * kap; ex = sin(an) / kap + h * sin(an); en = (cos(an) - 1.0) / kap + h * cos(an); }
  let l: vec3f = vec3f(ex, c.y, en + wr * 2.3); var q: vec3f = vec3f(dot(r0.xyz, l) + r0.w, dot(r1.xyz, l) + r1.w, dot(r2.xyz, l) + r2.w);
  // folded wings close in over the rump: the further back along the body, the nearer its axis
  let rel: vec3f = q - AXP; let al: f32 = dot(rel, AX); q = q - (rel - AX * al) * (0.30 * wr * smoothstep(3.0, 24.0, -al));
  let d: f32 = volumeAt(q); let e: f32 = 0.7;
  let g: vec3f = vec3f(volumeAt(q + vec3f(e, 0.0, 0.0)) - volumeAt(q - vec3f(e, 0.0, 0.0)), volumeAt(q + vec3f(0.0, e, 0.0)) - volumeAt(q - vec3f(0.0, e, 0.0)), volumeAt(q + vec3f(0.0, 0.0, e)) - volumeAt(q - vec3f(0.0, 0.0, e)));
  let gl: f32 = length(g); let m: f32 = 0.85; let push: f32 = m + 0.45 * log(1.0 + exp(clamp((d - m) / 0.45, -20.0, 20.0)));
  let lay: f32 = 0.30 + 0.45 * log(1.0 + exp(clamp((c.z + 0.55) / 0.45, -20.0, 20.0))); let near: f32 = wr * (1.0 - smoothstep(2.5, 7.5, d));
  if (gl > 0.001) { q = q + g * ((mix(push, lay, near) - d) / gl); }
  return q;
}
/** A wing feather: placed in flat space from the joints, stacked by the solved layers, then carried onto the bird. x across in cm, positive towards the inner vane. */
fn wingPt(f: Feather, s: f32, x: f32, hand: f32) -> Pt {
  let base: i32 = select(7, 13, hand < 0.0); let j0: vec4f = rigAt(base); let j1: vec4f = rigAt(base + 1); let fold: f32 = clamp(j1.z, 0.0, 1.0);
  let root: vec2f = j0.xy * f.a.x + j0.zw * f.a.y + j1.xy * f.a.z + f.b.xy + vec2f(f.b.z, f.c.x) * fold; let ang: f32 = (f.c.y + fold * (f.d.x + fold * f.d.y)) * DEG; let len: f32 = f.b.w + fold * f.c.w;
  let t0: vec2f = vec2f(-sin(ang), -cos(ang)); let b0: vec2f = vec2f(cos(ang), -sin(ang));
  let gf: f32 = fold * 16.0; let i0: i32 = i32(min(floor(gf), 15.0)); let u: f32 = gf - f32(i0); let row: i32 = i32(f.d.z + 0.5); let st: f32 = clamp(s, 0.0, 1.0) * 7.0; let k: i32 = i32(min(floor(st), 6.0)); let v: f32 = st - f32(k);
  let ha0: vec4f = layerAt(i0 * 4, row); let ha1: vec4f = layerAt(i0 * 4 + 1, row); let ra0: vec4f = layerAt(i0 * 4 + 2, row); let ra1: vec4f = layerAt(i0 * 4 + 3, row);
  let hb0: vec4f = layerAt(i0 * 4 + 4, row); let hb1: vec4f = layerAt(i0 * 4 + 5, row); let rb0: vec4f = layerAt(i0 * 4 + 6, row); let rb1: vec4f = layerAt(i0 * 4 + 7, row);
  let h1: f32 = mix(pick8(ha0, ha1, k), pick8(hb0, hb1, k), u); let h2: f32 = mix(pick8(ha0, ha1, k + 1), pick8(hb0, hb1, k + 1), u); let r1: f32 = mix(pick8(ra0, ra1, k), pick8(rb0, rb1, k), u); let r2: f32 = mix(pick8(ra0, ra1, k + 1), pick8(rb0, rb1, k + 1), u);
  let roll: f32 = mix(r1, r2, v); let c0: vec3f = vec3f(root + t0 * (s * len) + b0 * x, mix(h1, h2, v) + roll * x); let slope: f32 = ((h2 - h1) + (r2 - r1) * x) * 7.0 / len;
  let p: vec3f = wingTo(c0, base); let tt: vec3f = normalize(wingTo(c0 + vec3f(t0, slope) * 0.2, base) - p); let bb: vec3f = wingTo(c0 + vec3f(b0, roll) * 0.2, base) - p; let mir: vec3f = vec3f(hand, 1.0, 1.0);
  return Pt(trunkP(p * mir), trunkV(normalize(cross(tt, bb)) * mir), trunkV(tt * mir));
}

/** The arm inside the wing: a flattened tube along shoulder, elbow, wrist and tip, carried by the same steps as the feathers. p is (place along the bones, 0 to 3; angle round; radius in cm). */
fn wingSolid(p: vec3f, hand: f32) -> Pt {
  let base: i32 = select(7, 13, hand < 0.0); let j0: vec4f = rigAt(base); let j1: vec4f = rigAt(base + 1); let seg: f32 = min(floor(p.x), 2.0); let u: f32 = p.x - seg;
  var A: vec2f = vec2f(0.0, 0.0); var B: vec2f = j0.xy; var d0: vec2f = normalize(j0.xy); var d2: vec2f = normalize(j0.zw - j0.xy);
  if (seg > 0.5) { A = j0.xy; B = j0.zw; d2 = normalize(j1.xy - j0.zw); }
  if (seg > 1.5) { A = j0.zw; B = j1.xy; d0 = normalize(j0.zw - j0.xy); }
  let d1: vec2f = normalize(B - A); let dir: vec2f = normalize(mix(mix(d0, d1, clamp(0.5 + u * 2.0, 0.0, 1.0)), d2, clamp((u - 0.75) * 2.0, 0.0, 1.0)));
  let nr: vec2f = vec2f(-dir.y, dir.x); let ca: f32 = cos(p.y); let sa: f32 = sin(p.y); let c0: vec3f = vec3f(mix(A, B, u) + nr * (ca * p.z * 1.5), (sa * 0.30 - 0.30) * p.z); let o1: vec3f = vec3f(nr * ca * 0.4, sa);
  let q: vec3f = wingTo(c0, base); let nn: vec3f = normalize(wingTo(c0 + o1 * 0.25, base) - q); let mir: vec3f = vec3f(hand, 1.0, 1.0);
  return Pt(trunkP(q * mir), trunkV(nn * mir), trunkV(nn * mir));
}
