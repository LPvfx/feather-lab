import common from '../shaders/common.wgsl?raw';
import plumeSrc from '../shaders/plume.wgsl?raw';
import rigSrc from '../shaders/rig.wgsl?raw';
import owlSrc from '../shaders/owl.wgsl?raw';
import sharedSrc from '../shaders/shared.wgsl?raw';
import { F, FRAME_WORDS, strip } from './frame';
import { SOLID, type Owl } from '../owl/build';
import { VOL } from '../owl/volume';
/** Draws the owl. Everything is uploaded once; a frame sends the camera and the rig (96 numbers) and nothing else. */
export interface Assets { layers: Float32Array; volume: Uint8Array; kinds: Float32Array }
export interface OwlEngine {
  readonly kind: 'WebGPU' | 'WebGL2'; readonly detail: string; readonly software: boolean; gpuMs: number;
  resize(w: number, h: number): void; frame(u: Float32Array, rig: Float32Array, draw?: boolean): void;
  /** Swap the solid geometry (for the layer views) and say whether feathers are drawn. */
  setSolids(v: Float32Array, feathers: boolean): void;
  capture(draw: () => void): Promise<ImageData>; idle(): Promise<unknown>; destroy(): void; onLost: ((why: string) => void) | null;
}
export const RIG_WORDS = 96;
export async function createOwlGPU(canvas: HTMLCanvasElement, owl: Owl, as: Assets, o: { seg: number; shadow: number }): Promise<OwlEngine> {
  if (!navigator.gpu) throw new Error('not available'); const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!adapter) throw new Error('no adapter');
  const device = await adapter.requestDevice(), ctx = canvas.getContext('webgpu'); if (!ctx) { device.destroy(); throw new Error('no canvas'); }
  const format = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device, format, alphaMode: 'opaque' }); const info = adapter.info, detail = [...new Set([info.vendor, info.architecture, info.description])].filter(Boolean).join(' ') || 'GPU';
  const U = GPUBufferUsage, T = GPUTextureUsage, mk = (size: number, usage: number) => device.createBuffer({ size: Math.ceil(size / 4) * 4, usage }), load = (d: Float32Array | Uint16Array, usage: number) => { const b = mk(d.byteLength, usage | U.COPY_DST); device.queue.writeBuffer(b, 0, d as BufferSource); return b; };
  const ubo = mk(FRAME_WORDS * 4, U.UNIFORM | U.COPY_DST), skyU = mk(FRAME_WORDS * 4, U.UNIFORM | U.COPY_DST), skyF = new Float32Array(FRAME_WORDS), rigU = mk(RIG_WORDS * 4, U.UNIFORM | U.COPY_DST), kinds = load(as.kinds, U.UNIFORM), feathers = load(owl.feathers, U.STORAGE), poses = load(owl.poses, U.STORAGE);
  const n = owl.perWing, layerT = device.createTexture({ size: [68, n], format: 'rgba32float', usage: T.TEXTURE_BINDING | T.COPY_DST }); device.queue.writeTexture({ texture: layerT }, as.layers as BufferSource, { bytesPerRow: 68 * 16 }, [68, n]);
  const volT = device.createTexture({ size: VOL.n, dimension: '3d', format: 'r8unorm', usage: T.TEXTURE_BINDING | T.COPY_DST }); device.queue.writeTexture({ texture: volT }, as.volume as BufferSource, { bytesPerRow: VOL.n[0], rowsPerImage: VOL.n[1] }, VOL.n);
  const wide = strip(14, 9), slim = strip(o.seg, 3), wdV = load(wide.v, U.VERTEX), wdI = load(wide.i, U.INDEX), slV = load(slim.v, U.VERTEX), slI = load(slim.i, U.INDEX); let solid = load(owl.solids, U.VERTEX), solidN = owl.solids.length / SOLID, drawFeathers = true;
  const VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, V = GPUShaderStage.VERTEX;
  const drawBGL = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VF, buffer: { type: 'uniform' } }, { binding: 1, visibility: VF, buffer: { type: 'read-only-storage' } }, { binding: 2, visibility: VF, buffer: { type: 'read-only-storage' } }, { binding: 3, visibility: VF, buffer: { type: 'uniform' } }, { binding: 4, visibility: V, buffer: { type: 'uniform' } },
    { binding: 5, visibility: V, texture: { sampleType: 'unfilterable-float' } }, { binding: 6, visibility: V, texture: { sampleType: 'float', viewDimension: '3d' } }, { binding: 7, visibility: V, sampler: { type: 'filtering' } }] });
  const shBGL = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } }] });
  const shadowT = device.createTexture({ size: [o.shadow * 2, o.shadow], format: 'depth32float', usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING }), shadowV = shadowT.createView();
  const vol = `const VMIN = vec3f(${VOL.min.join(', ')}); const VSIZE = vec3f(${VOL.size.join(', ')}); const VSPAN: f32 = ${VOL.dspan}; const VDMIN: f32 = ${VOL.dmin};\n`, rm = device.createShaderModule({ code: common + plumeSrc + vol + owlSrc + rigSrc + sharedSrc });
  const mainPL = device.createPipelineLayout({ bindGroupLayouts: [drawBGL, shBGL] }), shPL = device.createPipelineLayout({ bindGroupLayouts: [drawBGL] });
  const v2: GPUVertexBufferLayout = { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }, vs: GPUVertexBufferLayout = { arrayStride: SOLID * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }, { shaderLocation: 3, offset: 40, format: 'float32x2' }, { shaderLocation: 4, offset: 48, format: 'float32x2' }] };
  const main = (v: string, f: string, p: { buf?: GPUVertexBufferLayout; a2c?: boolean; far?: boolean; layout?: GPUPipelineLayout } = {}) => device.createRenderPipelineAsync({ layout: p.layout ?? mainPL, vertex: { module: rm, entryPoint: v, buffers: p.buf ? [p.buf] : [] }, fragment: { module: rm, entryPoint: f, targets: [{ format }] }, primitive: { topology: 'triangle-list' }, multisample: { count: 4, alphaToCoverageEnabled: !!p.a2c }, depthStencil: { format: 'depth24plus', depthWriteEnabled: !p.far, depthCompare: p.far ? 'less-equal' : 'less' } });
  const shad = (v: string, buf: GPUVertexBufferLayout) => device.createRenderPipelineAsync({ layout: shPL, vertex: { module: rm, entryPoint: v, buffers: [buf] }, primitive: { topology: 'triangle-list' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 1, depthBiasSlopeScale: 1.5 } });
  device.pushErrorScope('validation'); const info2 = await rm.getCompilationInfo(); for (const m of info2.messages) if (m.type === 'error') console.error(`[wgsl] ${m.lineNum}:${m.linePos} ${m.message}`);
  const skyBGL = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } }] }), backPL = device.createPipelineLayout({ bindGroupLayouts: [drawBGL, shBGL, skyBGL] });
  const pBake = device.createRenderPipelineAsync({ layout: 'auto', vertex: { module: rm, entryPoint: 'backVS' }, fragment: { module: rm, entryPoint: 'skyBakeFS', targets: [{ format: 'rgba8unorm' }] }, primitive: { topology: 'triangle-list' } });
  const [pFeather, pSolid, pBack, sFeather, sSolid] = await Promise.all([main('owlVS', 'owlFS', { buf: v2, a2c: true }), main('owlSolidVS', 'solidFS', { buf: vs }), main('backVS', 'skyFS', { far: true, layout: backPL }), shad('owlShadowVS', v2), shad('owlSolidShadowVS', vs)]);
  const err = await device.popErrorScope(); if (err) { device.destroy(); throw new Error(err.message); }
  const smp = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge', addressModeW: 'clamp-to-edge' }), bg = (layout: GPUBindGroupLayout, r: GPUBindingResource[]) => device.createBindGroup({ layout, entries: r.map((resource, binding) => ({ binding, resource })) });
  const group = (frame: GPUBuffer) => bg(drawBGL, [{ buffer: frame }, { buffer: feathers }, { buffer: poses }, { buffer: kinds }, { buffer: rigU }, layerT.createView(), volT.createView(), smp]), drawBG = group(ubo), upBG = group(skyU), shBG = bg(shBGL, [shadowV, device.createSampler({ compare: 'less', magFilter: 'linear', minFilter: 'linear' })]);
  const skyT = device.createTexture({ size: [1024, 512], format: 'rgba8unorm', usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING }), skyBG = bg(skyBGL, [skyT.createView(), device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'clamp-to-edge' })]);
  { const e = device.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: skyT.createView(), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(await pBake); p.draw(3); p.end(); device.queue.submit([e.finish()]); }
  let msaa: GPUTexture | null = null, depth: GPUTexture | null = null, shot: GPUTexture | null = null, dead = false;
  const eng: OwlEngine = {
    kind: 'WebGPU', detail, software: !!(info as GPUAdapterInfo & { isFallbackAdapter?: boolean }).isFallbackAdapter || /swiftshader|llvmpipe|basic render/i.test(detail), gpuMs: 0, onLost: null,
    resize(w, h) { canvas.width = w; canvas.height = h; msaa?.destroy(); depth?.destroy(); msaa = device.createTexture({ size: [w, h], format, sampleCount: 4, usage: T.RENDER_ATTACHMENT }); depth = device.createTexture({ size: [w, h], format: 'depth24plus', sampleCount: 4, usage: T.RENDER_ATTACHMENT }); },
    setSolids(v, f) { solid.destroy(); solid = load(v, U.VERTEX); solidN = v.length / SOLID; drawFeathers = f; },
    frame(u, rig, draw = true) {
      if (dead || !draw) return; u[F.res + 2] = o.shadow; device.queue.writeBuffer(ubo, 0, u as BufferSource); skyF.set(u.subarray(0, FRAME_WORDS)); skyF.set(u.subarray(F.skyVp, F.skyVp + 16), F.svp); device.queue.writeBuffer(skyU, 0, skyF); device.queue.writeBuffer(rigU, 0, rig as BufferSource);
      const e = device.createCommandEncoder(), all = (p: GPURenderPassEncoder, feather: GPURenderPipeline, sol: GPURenderPipeline) => { p.setPipeline(sol); p.setVertexBuffer(0, solid); p.draw(solidN); if (!drawFeathers) return; p.setPipeline(feather); p.setVertexBuffer(0, wdV); p.setIndexBuffer(wdI, 'uint16'); p.drawIndexed(wide.i.length, owl.wings); p.setVertexBuffer(0, slV); p.setIndexBuffer(slI, 'uint16'); p.drawIndexed(slim.i.length, owl.count - owl.wings, 0, 0, owl.wings); };
      const s = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: shadowV, depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 1 } });
      for (const [half, g] of [[0, drawBG], [1, upBG]] as const) { s.setViewport(half * o.shadow, 0, o.shadow, o.shadow, 0, 1); s.setBindGroup(0, g); all(s, sFeather, sSolid); } s.end();
      const m = e.beginRenderPass({ colorAttachments: [{ view: msaa!.createView(), resolveTarget: (shot ?? ctx.getCurrentTexture()).createView(), loadOp: 'clear', storeOp: 'discard' }], depthStencilAttachment: { view: depth!.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 1 } });
      m.setBindGroup(0, drawBG); m.setBindGroup(1, shBG); all(m, pFeather, pSolid); m.setPipeline(pBack); m.setBindGroup(2, skyBG); m.draw(3); m.end(); device.queue.submit([e.finish()]);
    },
    idle: () => device.queue.onSubmittedWorkDone(),
    async capture(draw) {
      const { width: w, height: h } = canvas, row = Math.ceil(w * 4 / 256) * 256; shot = device.createTexture({ size: [w, h], format, usage: T.RENDER_ATTACHMENT | T.COPY_SRC }); draw();
      const b = mk(row * h, U.MAP_READ | U.COPY_DST), e = device.createCommandEncoder(); e.copyTextureToBuffer({ texture: shot }, { buffer: b, bytesPerRow: row }, [w, h]); device.queue.submit([e.finish()]); shot.destroy(); shot = null; await b.mapAsync(GPUMapMode.READ);
      const src = new Uint8Array(b.getMappedRange()), out = new Uint8ClampedArray(w * h * 4), k = format === 'bgra8unorm' ? 2 : 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * row + x * 4, q = (y * w + x) * 4; out[q] = src[i + k]; out[q + 1] = src[i + 1]; out[q + 2] = src[i + 2 - k]; out[q + 3] = 255; }
      b.destroy(); return new ImageData(out, w, h);
    },
    destroy() { dead = true; device.destroy(); },
  };
  device.lost.then((i) => { if (dead) return; dead = true; eng.onLost?.(i.message || i.reason); }); device.onuncapturederror = (ev) => console.error('[gpu]', ev.error.message); return eng;
}
