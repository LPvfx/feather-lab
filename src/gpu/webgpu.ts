import common from '../shaders/common.wgsl?raw';
import simSrc from '../shaders/sim.wgsl?raw';
import plumeSrc from '../shaders/plume.wgsl?raw';
import renderSrc from '../shaders/render.wgsl?raw';
import sharedSrc from '../shaders/shared.wgsl?raw';
import { FEATHER_FLOATS, FRAME_WORDS, F, POSE_FLOATS, SOLID_FLOATS, skinIndex, strip, type Engine } from './frame';

export async function createWebGPU(canvas: HTMLCanvasElement, o: { max: number; seg: number; shadow: number; sheet?: boolean; quills?: boolean; coat?: boolean }): Promise<Engine> {
  if (!navigator.gpu) throw new Error('not available');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!adapter) throw new Error('no adapter');
  const timing = adapter.features.has('timestamp-query') && !/apple/i.test(adapter.info.vendor); // iPhone reports nonsense across passes
  const device = await adapter.requestDevice({ requiredFeatures: timing ? ['timestamp-query'] : [] });
  const ctx = canvas.getContext('webgpu'); if (!ctx) { device.destroy(); throw new Error('no canvas'); }
  const format = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device, format, alphaMode: 'opaque' });
  const info = adapter.info, detail = [...new Set([info.vendor, info.architecture, info.description])].filter(Boolean).join(' ') || 'GPU';
  const U = GPUBufferUsage, T = GPUTextureUsage, mk = (size: number, usage: number) => device.createBuffer({ size: Math.ceil(size / 4) * 4, usage });
  const load = (d: Float32Array | Uint32Array | Uint16Array, usage: number) => { const b = mk(d.byteLength, usage | U.COPY_DST); device.queue.writeBuffer(b, 0, d as BufferSource, 0, d.length & ~1); return b; };
  const MAX = o.max, STEPS = 8, STRIDE = 512;
  const skyU = mk(FRAME_WORDS * 4, U.UNIFORM | U.COPY_DST), skyF = new Float32Array(FRAME_WORDS), ubo = mk(STRIDE * (STEPS + 1), U.UNIFORM | U.COPY_DST), regions = mk(100 * 16, U.UNIFORM | U.COPY_DST);
  const feathers = mk(MAX * FEATHER_FLOATS * 4, U.STORAGE | U.COPY_DST), goals = mk(MAX * 16, U.STORAGE | U.COPY_DST), near = mk(MAX * 16, U.STORAGE | U.COPY_DST);
  const spine = mk(o.coat ? 800 * 80 + 128 : 64, U.STORAGE | U.COPY_DST);
  const poses = [0, 1].map(() => mk(MAX * POSE_FLOATS * 4, U.STORAGE | U.COPY_DST | U.COPY_SRC));
  const skinT = device.createTexture({ size: [64, 588], format: 'rgba32float', usage: T.TEXTURE_BINDING | T.COPY_DST });
  const st = strip(o.seg), stV = load(st.v, U.VERTEX), stI = load(st.i, U.INDEX), wide = strip(14, 9), wdV = load(wide.v, U.VERTEX), wdI = load(wide.i, U.INDEX), si = skinIndex(), siB = load(si, U.INDEX);
  let wings = 0; let solid = mk(64, U.VERTEX | U.COPY_DST), solidN = 0, count = 0, cur = 0;
  const VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, CS = GPUShaderStage.COMPUTE;
  const simBGL = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: CS, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: FRAME_WORDS * 4 } }, { binding: 1, visibility: CS, texture: { sampleType: 'unfilterable-float' } },
    ...[2, 3, 4, 5].map((binding) => ({ binding, visibility: CS, buffer: { type: 'read-only-storage' as const } })), { binding: 6, visibility: CS, buffer: { type: 'storage' } }] });
  const drawBGL = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: VF, buffer: { type: 'uniform' } }, { binding: 1, visibility: VF, texture: { sampleType: 'unfilterable-float' } },
    ...[2, 3].map((binding) => ({ binding, visibility: VF, buffer: { type: 'read-only-storage' as const } })), { binding: 4, visibility: VF, buffer: { type: 'uniform' } }, { binding: 5, visibility: VF, buffer: { type: 'read-only-storage' } }] });
  const shBGL = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } }] });
  const shadowT = device.createTexture({ size: [o.shadow * 2, o.shadow], format: 'depth32float', usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING }), shadowV = shadowT.createView();
  const sm = device.createShaderModule({ code: common + simSrc }), rm = device.createShaderModule({ code: common + plumeSrc + renderSrc + sharedSrc });
  const mainPL = device.createPipelineLayout({ bindGroupLayouts: [drawBGL, shBGL] }), shPL = device.createPipelineLayout({ bindGroupLayouts: [drawBGL] });
  const v2: GPUVertexBufferLayout = { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] };
  const vs: GPUVertexBufferLayout = { arrayStride: SOLID_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }, { shaderLocation: 3, offset: 40, format: 'float32x2' }] };
  const main = (v: string, f: string, p: { buf?: GPUVertexBufferLayout; a2c?: boolean; depth?: boolean; blend?: boolean; strip?: boolean; far?: boolean } = {}) => device.createRenderPipelineAsync({
    layout: mainPL, vertex: { module: rm, entryPoint: v, buffers: p.buf ? [p.buf] : [] },
    fragment: { module: rm, entryPoint: f, targets: [{ format, blend: p.blend ? { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } : undefined }] },
    primitive: { topology: p.strip ? 'triangle-strip' : 'triangle-list' }, multisample: { count: 4, alphaToCoverageEnabled: !!p.a2c },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: p.depth !== false && !p.far, depthCompare: p.far ? 'less-equal' : p.depth === false ? 'always' : 'less' } });
  const shad = (v: string, f: string | null, buf?: GPUVertexBufferLayout) => device.createRenderPipelineAsync({ layout: shPL, vertex: { module: rm, entryPoint: v, buffers: buf ? [buf] : [] }, fragment: f ? { module: rm, entryPoint: f, targets: [] } : undefined, primitive: { topology: 'triangle-list' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 1, depthBiasSlopeScale: 1.5 } });
  device.pushErrorScope('validation');
  const [pSim, pFeather, pSkin, pSolid, pBack, pLeaf, sFeather, sSkin, sSolid] = await Promise.all([
    device.createComputePipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [simBGL] }), compute: { module: sm, entryPoint: 'main' } }),
    main(o.coat ? 'coatVS' : o.quills ? 'quillVS' : o.sheet ? 'plumeVS' : 'featherVS', o.coat ? 'coatFS' : o.quills ? 'quillFS' : o.sheet ? 'plumeFS' : 'featherFS', { buf: v2, a2c: true }), main('skinVS', 'skinFS'), main('solidVS', 'solidFS', { buf: vs }), main('backVS', o.coat ? 'duskFS' : o.sheet ? 'sheetFS' : 'backFS', { far: true }), main('leafVS', 'leafFS', { depth: false, blend: true, strip: true }),
    shad(o.coat ? 'coatShadowVS' : o.quills ? 'quillShadowVS' : o.sheet ? 'plumeShadowVS' : 'featherShadowVS', null, v2), shad('skinShadowVS', null), shad('solidShadowVS', null, { ...vs, attributes: [(vs.attributes as GPUVertexAttribute[])[0]] })]);
  const err = await device.popErrorScope(); if (err) { device.destroy(); throw new Error(err.message); }
  const B = (buffer: GPUBuffer, size?: number) => ({ buffer, size });
  const bg = (layout: GPUBindGroupLayout, r: GPUBindingResource[]) => device.createBindGroup({ layout, entries: r.map((resource, binding) => ({ binding, resource })) });
  const skV = skinT.createView(), simBG = [0, 1].map((k) => bg(simBGL, [B(ubo, FRAME_WORDS * 4), skV, B(feathers), B(goals), B(near), B(poses[k]), B(poses[1 - k])]));
  const drawBG = [0, 1].map((k) => bg(drawBGL, [B(ubo, FRAME_WORDS * 4), skV, B(feathers), B(poses[k]), B(regions), B(spine)]));
  const skyBG = [0, 1].map((k) => bg(drawBGL, [B(skyU, FRAME_WORDS * 4), skV, B(feathers), B(poses[k]), B(regions), B(spine)]));
  const shBG = bg(shBGL, [shadowV, device.createSampler({ compare: 'less', magFilter: 'linear', minFilter: 'linear' })]);
  let msaa: GPUTexture | null = null, depth: GPUTexture | null = null, shot: GPUTexture | null = null, dead = false;
  const qs = timing ? device.createQuerySet({ type: 'timestamp', count: 2 }) : null, qb = qs ? mk(16, U.QUERY_RESOLVE | U.COPY_SRC) : null, ring = qs ? [0, 1, 2].map(() => ({ b: mk(16, U.MAP_READ | U.COPY_DST), busy: false })) : [];
  const eng: Engine = {
    kind: 'WebGPU', detail, software: !!(info as GPUAdapterInfo & { isFallbackAdapter?: boolean }).isFallbackAdapter || /swiftshader|llvmpipe|basic render/i.test(detail), maxFeathers: MAX, gpuMs: 0, onLost: null,
    resize(w, h) { canvas.width = w; canvas.height = h; msaa?.destroy(); depth?.destroy(); msaa = device.createTexture({ size: [w, h], format, sampleCount: 4, usage: T.RENDER_ATTACHMENT }); depth = device.createTexture({ size: [w, h], format: 'depth24plus', sampleCount: 4, usage: T.RENDER_ATTACHMENT }); },
    setBird(b, g, grown) {
      count = Math.min(b.count, MAX); device.queue.writeBuffer(feathers, 0, b.feathers as BufferSource, 0, count * FEATHER_FLOATS); device.queue.writeBuffer(near, 0, b.near as BufferSource, 0, count * 4); device.queue.writeBuffer(goals, 0, g as BufferSource, 0, count * 4);
      const p = new Float32Array(count * POSE_FLOATS); for (let i = 0; i < count; i++) { p[i * 12 + 7] = grown; p[i * 12 + 8] = g[i * 4]; p[i * 12 + 9] = g[i * 4 + 1]; p[i * 12 + 10] = g[i * 4 + 2]; }
      for (const q of poses) device.queue.writeBuffer(q, 0, p);
    },
    setQuills(f, p, n) { count = Math.min(n, MAX); device.queue.writeBuffer(feathers, 0, f as BufferSource, 0, count * FEATHER_FLOATS); for (const q of poses) device.queue.writeBuffer(q, 0, p as BufferSource, 0, count * POSE_FLOATS); },
    setSpine(d, n) { wings = n; device.queue.writeBuffer(spine, 0, d as BufferSource); },
    setGoals(g, a, b) { if (b > a) device.queue.writeBuffer(goals, a * 16, g as BufferSource, a * 4, (b - a) * 4); },
    setSkin(t) { device.queue.writeTexture({ texture: skinT }, t as BufferSource, { bytesPerRow: 1024 }, [64, 588]); },
    setRegions(r) { device.queue.writeBuffer(regions, 0, r as BufferSource); },
    setSolid(v) { if (solid.size < v.byteLength) { solid.destroy(); solid = mk(v.byteLength, U.VERTEX | U.COPY_DST); } device.queue.writeBuffer(solid, 0, v as BufferSource); solidN = v.length / SOLID_FLOATS; },
    frame(u, times, draw) {
      if (dead) return; const n = Math.min(times.length, STEPS), t = u[F.cam + 3]; u[F.res + 2] = o.shadow; u[F.misc] = count;
      for (let i = 0; i < n; i++) { u[F.cam + 3] = times[i]; device.queue.writeBuffer(ubo, STRIDE * (i + 1), u as BufferSource); }
      u[F.cam + 3] = t; device.queue.writeBuffer(ubo, 0, u as BufferSource);
      skyF.set(u.subarray(0, FRAME_WORDS)); skyF.set(u.subarray(F.skyVp, F.skyVp + 16), F.svp); device.queue.writeBuffer(skyU, 0, skyF);
      const e = device.createCommandEncoder();
      if (n) { const c = e.beginComputePass(qs ? { timestampWrites: { querySet: qs, beginningOfPassWriteIndex: 0 } } : undefined); c.setPipeline(pSim); for (let i = 0; i < n; i++) { c.setBindGroup(0, simBG[cur], [STRIDE * (i + 1)]); c.dispatchWorkgroups(Math.ceil(count / 64)); cur = 1 - cur; } c.end(); }
      if (draw) {
        const s = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: shadowV, depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 1 } }); for (const [half, group] of [[0, drawBG[cur]], [1, skyBG[cur]]] as const) { s.setViewport(half * o.shadow, 0, o.shadow, o.shadow, 0, 1); s.setBindGroup(0, group);
        if (!o.sheet) { s.setPipeline(sSkin); s.setIndexBuffer(siB, 'uint16'); s.drawIndexed(si.length); } if (solidN) { s.setPipeline(sSolid); s.setVertexBuffer(0, solid); s.draw(solidN); }
        s.setPipeline(sFeather); if (wings) { s.setVertexBuffer(0, wdV); s.setIndexBuffer(wdI, 'uint16'); s.drawIndexed(wide.i.length, wings); } s.setVertexBuffer(0, stV); s.setIndexBuffer(stI, 'uint16'); s.drawIndexed(st.i.length, count - wings, 0, 0, wings); } s.end();
        const m = e.beginRenderPass({ colorAttachments: [{ view: msaa!.createView(), resolveTarget: (shot ?? ctx.getCurrentTexture()).createView(), loadOp: 'clear', storeOp: 'discard' }], depthStencilAttachment: { view: depth!.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 1 }, ...(qs && n ? { timestampWrites: { querySet: qs, endOfPassWriteIndex: 1 } } : {}) });
        m.setBindGroup(0, drawBG[cur]); m.setBindGroup(1, shBG);
        // nearest and solid first, the background last, so hidden pixels are rejected before they are shaded
        if (!o.sheet) { m.setPipeline(pSkin); m.setIndexBuffer(siB, 'uint16'); m.drawIndexed(si.length); } if (solidN) { m.setPipeline(pSolid); m.setVertexBuffer(0, solid); m.draw(solidN); }
        m.setPipeline(pFeather); if (wings) { m.setVertexBuffer(0, wdV); m.setIndexBuffer(wdI, 'uint16'); m.drawIndexed(wide.i.length, wings); } m.setVertexBuffer(0, stV); m.setIndexBuffer(stI, 'uint16'); m.drawIndexed(st.i.length, count - wings, 0, 0, wings); m.setPipeline(pBack); m.draw(3);
        if (!o.sheet) { m.setPipeline(pLeaf); m.draw(4, 4); } m.end();
      }
      const q = draw && n ? ring.find((x) => !x.busy) : undefined; if (q) { e.resolveQuerySet(qs!, 0, 2, qb!, 0); e.copyBufferToBuffer(qb!, 0, q.b, 0, 16); }
      device.queue.submit([e.finish()]);
      if (q) { q.busy = true; q.b.mapAsync(GPUMapMode.READ).then(() => { const d = new BigUint64Array(q.b.getMappedRange()), ms = Number(d[1] - d[0]) / 1e6; if (ms > 0 && ms < 3000) eng.gpuMs = eng.gpuMs ? eng.gpuMs * 0.9 + ms * 0.1 : ms; q.b.unmap(); q.busy = false; }).catch(() => {}); }
    },
    idle: () => device.queue.onSubmittedWorkDone(),
    async peek() { const b = mk(count * POSE_FLOATS * 4, U.MAP_READ | U.COPY_DST), e = device.createCommandEncoder(); e.copyBufferToBuffer(poses[cur], 0, b, 0, count * POSE_FLOATS * 4); device.queue.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ); const d = new Float32Array(b.getMappedRange().slice(0)); b.destroy(); return d; },
    async capture(draw) {
      const { width: w, height: h } = canvas, row = Math.ceil(w * 4 / 256) * 256; shot = device.createTexture({ size: [w, h], format, usage: T.RENDER_ATTACHMENT | T.COPY_SRC }); draw();
      const b = mk(row * h, U.MAP_READ | U.COPY_DST), e = device.createCommandEncoder(); e.copyTextureToBuffer({ texture: shot }, { buffer: b, bytesPerRow: row }, [w, h]); device.queue.submit([e.finish()]); shot.destroy(); shot = null; await b.mapAsync(GPUMapMode.READ);
      const src = new Uint8Array(b.getMappedRange()), out = new Uint8ClampedArray(w * h * 4), k = format === 'bgra8unorm' ? 2 : 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * row + x * 4, q = (y * w + x) * 4; out[q] = src[i + k]; out[q + 1] = src[i + 1]; out[q + 2] = src[i + 2 - k]; out[q + 3] = 255; }
      b.destroy(); return new ImageData(out, w, h);
    },
    destroy() { dead = true; device.destroy(); },
  };
  device.lost.then((i) => { if (dead) return; dead = true; eng.onLost?.(i.message || i.reason); });
  device.onuncapturederror = (ev) => console.error('[gpu]', ev.error.message);
  return eng;
}
