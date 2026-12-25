// Turns the restricted WGSL in common.wgsl into GLSL ES 3.00.
const TYPES: Record<string, string> = { f32: 'float', i32: 'int', u32: 'uint', vec2f: 'vec2', vec3f: 'vec3', vec4f: 'vec4', vec2i: 'ivec2', mat4x4f: 'mat4' };
export function wgslToGlsl(src: string): string {
  let s = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(new RegExp(`\\b(${Object.keys(TYPES).join('|')})\\b`, 'g'), (m) => TYPES[m]);
  s = s.replace(/\bstruct (\w+) \{([^}]*)\}/g, (_m, n: string, b: string) => `struct ${n} {\n${b.split(',').map((l) => l.trim()).filter(Boolean).map((l) => { const [a, t] = l.split(':').map((x) => x.trim()); return `  ${t} ${a};`; }).join('\n')}\n};`);
  s = s.replace(/\bfn (\w+)\(([^)]*)\) -> (\w+)/g, (_m, n: string, a: string, r: string) => `${r} ${n}(${a.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [k, t] = x.split(':').map((y) => y.trim()); return `${t} ${k}`; }).join(', ')})`);
  return s.replace(/\bconst (\w+): (\w+)/g, 'const $2 $1').replace(/\b(?:let|var) (\w+): (\w+)/g, '$2 $1');
}
