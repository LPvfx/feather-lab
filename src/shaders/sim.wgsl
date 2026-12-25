@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var skinT: texture_2d<f32>;
@group(0) @binding(2) var<storage, read> feathers: array<Feather>;
@group(0) @binding(3) var<storage, read> goals: array<vec4f>;
@group(0) @binding(4) var<storage, read> nearby: array<vec4u>;
@group(0) @binding(5) var<storage, read> was: array<Pose>;
@group(0) @binding(6) var<storage, read_write> now: array<Pose>;
fn skinAt(x: i32, y: i32) -> vec4f { return textureLoad(skinT, vec2i(x, y), 0); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= u32(F.misc.x)) { return; }
  let n = nearby[i]; let a = was[n.x].a; let b = was[n.y].a; let c = was[n.z].a; let d = was[n.w].a;
  now[i] = stepPose(feathers[i], was[i], goals[i], vec2f(a.x, b.x), vec2f(c.x, d.x), vec2f(a.z + b.z, c.z + d.z) * 0.5);
}
