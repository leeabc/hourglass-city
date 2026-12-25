/** The real thing. Bind groups are made on first use and kept; uniform blocks live in one buffer and are told apart by offset. */
import type { Binding, Block, Shader } from "./reflect.ts";
import type { Buffer, Format, Gpu, Loss, Pass, PassDesc, Pipeline, PipelineDesc, Resource, Target, Texture, TextureDesc } from "./types.ts";
import { shrink } from "./mips.ts";

interface GpuTex extends Texture { tex: GPUTexture; views: Map<string, GPUTextureView> }
interface GpuBuf extends Buffer { buf: GPUBuffer }
interface Layout { id: number; groups: { layout: GPUBindGroupLayout; id: number; list: Binding[] }[]; layout: GPUPipelineLayout }
interface GpuPipe extends Pipeline { layout: Layout; render: GPURenderPipeline | null; sum: GPUComputePipeline | null }

const BLENDS: Record<NonNullable<PipelineDesc["blend"]>, GPUBlendComponent> = {
  add: { srcFactor: "one", dstFactor: "one" }, over: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, mix: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" },
};
/** WebGPU cannot average depth by itself: the first sample of each pixel is copied to where it can be read. */
const DEPTH = `
@group(0) @binding(0) var tex: texture_depth_multisampled_2d;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32((i << 1u) & 2u) * 2. - 1., f32(i & 2u) * 2. - 1., 0., 1.); }
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f { return vec4f(textureLoad(tex, vec2i(at.xy), 0), 0., 0., 1.); }`;
const HALF = `
@group(0) @binding(0) var tex: texture_2d<f32>; @group(0) @binding(1) var lin: sampler;
struct V { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return V(vec4f(p.x * 2. - 1., 1. - p.y * 2., 0., 1.), p); }
@fragment fn fs(v: V) -> @location(0) vec4f { return textureSampleLevel(tex, lin, v.uv, 0.); }`;

export class WebGPU implements Gpu {
  readonly kind = "webgpu";
  readonly lost: Promise<Loss>;
  readonly screen: GpuTex;
  private ids = 1;
  private formats: Record<Format, GPUTextureFormat>;
  private context: GPUCanvasContext;
  private samplers: Record<string, GPUSampler>;
  private layouts = new Map<string, Layout["groups"][number]>();
  private modules = new Map<Shader, GPUShaderModule>();
  private groups = new Map<string, GPUBindGroup>();
  private ring: GPUBuffer;
  private store = new Uint8Array(1 << 20);
  private used = 0;
  private align: number;
  private encoder: GPUCommandEncoder | null = null;
  private deep: GPURenderPipeline;
  private halve: GPURenderPipeline;

  static async open(canvas: HTMLCanvasElement) {
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return null;
    const packed = adapter.features.has("rg11b10ufloat-renderable");
    // Some browsers have an adapter to show but no device to give.
    const device = await adapter.requestDevice({ requiredFeatures: packed ? ["rg11b10ufloat-renderable"] : [] }).catch(() => null), context = device && canvas.getContext("webgpu");
    return context && new WebGPU(canvas, device, context, packed);
  }
  private constructor(private canvas: HTMLCanvasElement, readonly device: GPUDevice, context: GPUCanvasContext, packed: boolean) {
    this.context = context;
    this.lost = new Promise((tell) => {
      void device.lost.then(() => tell("gone"));
      device.addEventListener("uncapturederror", () => tell("refused"));
    });
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "opaque" });
    this.formats = { hdr: packed ? "rg11b10ufloat" : "rgba16float", rgba16f: "rgba16float", rgba8: "rgba8unorm", r8: "r8unorm", depth: "depth24plus", screen: format };
    this.align = device.limits.minUniformBufferOffsetAlignment;
    this.ring = this.room(this.store.length);
    this.samplers = {
      lin: device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" }),
      tile: device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", addressModeW: "repeat" }),
      cmp: device.createSampler({ magFilter: "linear", minFilter: "linear", compare: "less-equal" }),
    };
    this.screen = { id: 0, w: canvas.width, h: canvas.height, desc: { size: [1, 1], format: "screen" }, tex: null!, views: new Map() };
    const plain = (code: string, to: GPUTextureFormat) => {
      const module = device.createShaderModule({ code });
      return device.createRenderPipeline({ layout: "auto", vertex: { module }, fragment: { module, targets: [{ format: to }] } });
    };
    this.deep = plain(DEPTH, "r32float");
    this.halve = plain(HALF, "rgba8unorm");
  }
  private room(size: number) {
    return this.device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }

  texture(d: TextureDesc): GpuTex {
    const [w, h, depth = 1] = d.size, many = d.samples ?? 1, flat = d.dim !== "3d";
    // Depth that will be read arrives by a copy, and is kept as plain numbers.
    const format = d.format === "depth" && d.filter === "nearest" ? "r32float" : this.formats[d.format];
    const tex = this.device.createTexture({
      size: [w, h, d.dim === "cube" ? 6 : depth], dimension: flat ? "2d" : "3d", format, sampleCount: many, mipLevelCount: d.mips ? Math.floor(Math.log2(Math.max(w, h, flat ? 1 : depth))) + 1 : 1,
      usage: GPUTextureUsage.TEXTURE_BINDING | (flat ? GPUTextureUsage.RENDER_ATTACHMENT : 0) | (many > 1 ? 0 : GPUTextureUsage.COPY_DST),
    });
    if (d.data) [{ w, h, d: depth, data: d.data }, ...(d.mips ? shrink(w, h, depth, d.data) : [])].forEach((m, mipLevel) => {
      const bytes = m.data.length / (m.w * m.h * m.d);
      this.device.queue.writeTexture({ texture: tex, mipLevel }, m.data as Uint8Array<ArrayBuffer>, { bytesPerRow: m.w * bytes, rowsPerImage: m.h }, [m.w, m.h, m.d]);
    });
    return { id: this.ids++, w, h, desc: d, tex, views: new Map() };
  }
  private view(t: GpuTex, d: GPUTextureViewDescriptor = {}, key = "") {
    const old = t.views.get(key);
    if (old) return old;
    const v = t.tex.createView(d);
    t.views.set(key, v);
    return v;
  }
  buffer(use: "vertex" | "index" | "storage", data: ArrayBufferView | number): GpuBuf {
    const size = Math.ceil((typeof data === "number" ? data : data.byteLength) / 4) * 4;
    const buf = this.device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | (use === "index" ? GPUBufferUsage.INDEX : GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE) }), b = { id: this.ids++, size, buf };
    if (typeof data !== "number") this.write(b, data);
    return b;
  }
  write(b: Buffer, data: ArrayBufferView) {
    if (data.byteLength) this.device.queue.writeBuffer((b as GpuBuf).buf, 0, data.buffer as ArrayBuffer, data.byteOffset, data.byteLength);
  }
  private halves = new Uint16Array(0);
  fill(t: Texture, data: Float32Array | Uint8Array) {
    let from: Uint8Array | Uint16Array = data as Uint8Array;
    if (data instanceof Float32Array) {
      if (this.halves.length !== data.length) this.halves = new Uint16Array(data.length);
      from = this.halves;
      for (let i = 0; i < data.length; i++) from[i] = half(data[i]!);
    }
    this.device.queue.writeTexture({ texture: (t as GpuTex).tex }, from as Uint8Array<ArrayBuffer>, { bytesPerRow: from.byteLength / t.h }, [t.w, t.h]);
  }
  mips(t: Texture) {
    const e = this.device.createCommandEncoder(), { tex } = t as GpuTex;
    for (let face = 0; face < tex.depthOrArrayLayers; face++) for (let level = 1; level < tex.mipLevelCount; level++) {
      const side = (baseMipLevel: number) => tex.createView({ dimension: "2d", baseArrayLayer: face, arrayLayerCount: 1, baseMipLevel, mipLevelCount: 1 });
      const p = e.beginRenderPass({ colorAttachments: [{ view: side(level), loadOp: "clear", storeOp: "store" }] });
      p.setPipeline(this.halve);
      p.setBindGroup(0, this.device.createBindGroup({ layout: this.halve.getBindGroupLayout(0), entries: [{ binding: 0, resource: side(level - 1) }, { binding: 1, resource: this.samplers.lin! }] }));
      p.draw(3);
      p.end();
    }
    this.device.queue.submit([e.finish()]);
  }
  drop(r: Resource) {
    if ("desc" in r) (r as GpuTex).tex.destroy();
    else (r as GpuBuf).buf.destroy();
    for (const key of this.groups.keys()) if (key.split(" ").includes(String(r.id))) this.groups.delete(key);
  }
  resize(w: number, h: number) {
    this.canvas.width = w;
    this.canvas.height = h;
    Object.assign(this.screen, { w, h });
  }

  private layout(s: Shader, compute: boolean): Layout {
    const visibility = compute ? GPUShaderStage.COMPUTE : GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, last = Math.max(-1, ...s.bindings.map((b) => b.group)), groups = Array.from({ length: last + 1 }, (_, g) => {
      const list = s.bindings.filter((b) => b.group === g).sort((a, b) => a.slot - b.slot), size = (b: Binding) => s.structs.get(b.struct!)!.size, key = `${compute} ${list.map((b) => `${b.slot}${b.name}${b.kind}${b.dim}${b.sample}${b.writes}${b.struct ? size(b) : ""}`).join()}`;
      const old = this.layouts.get(key);
      if (old) return old;
      const made = {
        id: this.ids++, list, layout: this.device.createBindGroupLayout({
          entries: list.map((b): GPUBindGroupLayoutEntry => ({
            binding: b.slot, visibility,
            ...(b.kind === "uniform" ? { buffer: { hasDynamicOffset: true, minBindingSize: size(b) } }
              : b.kind === "storage" ? { buffer: { type: b.writes ? "storage" : "read-only-storage" } }
              : b.kind === "texture" ? { texture: { viewDimension: b.dim, sampleType: b.sample === "plain" ? "unfilterable-float" : b.sample } }
              : { sampler: { type: b.kind === "compare" ? "comparison" : "filtering" } }),
          })),
        }),
      };
      this.layouts.set(key, made);
      return made;
    });
    return { id: this.ids++, groups, layout: this.device.createPipelineLayout({ bindGroupLayouts: groups.map((g) => g.layout) }) };
  }
  pipeline(desc: PipelineDesc): GpuPipe {
    const { shader: s, blend, depth } = desc, compute = desc.vs === undefined && s.code.includes("@compute");
    let module = this.modules.get(s);
    if (!module) this.modules.set(s, (module = this.device.createShaderModule({ code: s.code, label: s.name })));
    const layout = this.layout(s, compute), fs = desc.fs === undefined ? "fs" : desc.fs, made: GpuPipe = { id: this.ids++, desc, layout, render: null, sum: null };
    if (compute) made.sum = this.device.createComputePipeline({ label: s.name, layout: layout.layout, compute: { module } });
    else made.render = this.device.createRenderPipeline({
      label: s.name, layout: layout.layout,
      vertex: { module, entryPoint: desc.vs ?? "vs", buffers: (desc.buffers ?? []).map((l) => ({ arrayStride: l.stride, stepMode: l.instanced ? "instance" : "vertex", attributes: l.attributes.map(([shaderLocation, format, offset]) => ({ shaderLocation, format, offset })) })) },
      ...(fs ? { fragment: { module, entryPoint: fs, targets: (desc.targets ?? []).map((t) => ({ format: this.formats[t], ...(blend ? { blend: { color: BLENDS[blend], alpha: blend === "mix" ? BLENDS.over : BLENDS[blend] } } : {}) })) } } : {}),
      primitive: { topology: desc.strip ? "triangle-strip" : "triangle-list", cullMode: desc.cull ? "back" : "none" },
      ...(depth ? { depthStencil: { format: this.formats.depth, depthWriteEnabled: depth.write, depthCompare: depth.test ? "less-equal" as const : "always" as const, ...(depth.bias ? { depthBias: depth.bias[0], depthBiasSlopeScale: depth.bias[1] } : {}) } } : {}),
      multisample: { count: desc.samples ?? 1 },
    });
    return made;
  }

  /** Copies a block for this frame and tells where. */
  hold(b: Block) {
    const at = this.used, need = at + b.bytes.length;
    // It cannot grow in the middle of a frame, which already points into it.
    if (need > this.store.length) throw new Error("too many uniforms in one frame");
    this.store.set(b.bytes, at);
    this.used = Math.ceil(need / this.align) * this.align;
    return at;
  }
  group(pipe: GpuPipe, g: number, bound: Map<string, Resource>): GPUBindGroup {
    const { layout, id, list } = pipe.layout.groups[g]!, res = (b: Binding) => {
      const r = bound.get(b.name);
      if (!r) throw new Error(`${pipe.desc.shader.name}: nothing bound for ${b.name}`);
      return r;
    }, key = `${id} ${list.map((b) => (b.kind === "texture" || b.kind === "storage" ? res(b).id : "")).join(" ")}`, old = this.groups.get(key);
    if (old) return old;
    const made = this.device.createBindGroup({
      layout, entries: list.map((b) => ({
        binding: b.slot,
        resource: b.kind === "uniform" ? { buffer: this.ring, size: pipe.desc.shader.structs.get(b.struct!)!.size } : b.kind === "storage" ? { buffer: (res(b) as GpuBuf).buf } : b.kind === "texture" ? this.view(res(b) as GpuTex, { dimension: b.dim }, b.dim) : this.samplers[b.name]!,
      })),
    });
    this.groups.set(key, made);
    return made;
  }

  frame(f: (g: Gpu) => void) {
    this.used = 0;
    this.encoder = this.device.createCommandEncoder();
    f(this);
    if (this.used) this.device.queue.writeBuffer(this.ring, 0, this.store, 0, this.used);
    this.device.queue.submit([this.encoder.finish()]);
    this.encoder = null;
  }
  pass(d: PassDesc, f: (p: Pass) => void) {
    const e = this.encoder!, side = (t: Target) => t.tex === this.screen ? this.context.getCurrentTexture().createView() : t.face === undefined ? this.view(t.tex as GpuTex) : this.view(t.tex as GpuTex, { dimension: "2d", baseArrayLayer: t.face, arrayLayerCount: 1, baseMipLevel: 0, mipLevelCount: 1 }, `face${t.face}`), first = (d.color?.[0] ?? d.depth)!.tex;
    const p = e.beginRenderPass({
      colorAttachments: (d.color ?? []).map((c) => ({ view: side(c), clearValue: [0, 0, 0, 1], loadOp: c.clear ? "clear" as const : "load" as const, storeOp: c.resolve ? "discard" as const : "store" as const, ...(c.resolve ? { resolveTarget: this.view(c.resolve as GpuTex) } : {}) })),
      ...(d.depth ? { depthStencilAttachment: { view: side(d.depth), depthLoadOp: d.depth.clear ? "clear" as const : "load" as const, depthClearValue: 1, depthStoreOp: "store" as const } } : {}),
    });
    if (d.rows) p.setScissorRect(0, d.rows[0], first.w, d.rows[1]);
    f(new GpuPass(this, p));
    p.end();
    if (!d.depth?.resolve) return;
    const q = e.beginRenderPass({ colorAttachments: [{ view: this.view(d.depth.resolve as GpuTex), loadOp: "clear", storeOp: "store" }] }), key = `depth ${d.depth.tex.id}`;
    let g = this.groups.get(key);
    if (!g) this.groups.set(key, (g = this.device.createBindGroup({ layout: this.deep.getBindGroupLayout(0), entries: [{ binding: 0, resource: this.view(d.depth.tex as GpuTex) }] })));
    q.setPipeline(this.deep);
    q.setBindGroup(0, g);
    q.draw(3);
    q.end();
  }
  compute(p: Pipeline, binds: Record<string, Resource | Block>, groups: readonly [number, number?, number?]) {
    const pipe = p as GpuPipe, c = this.encoder!.beginComputePass(), bound = new Map<string, Resource>(), at = new Map<string, number>();
    for (const [name, r] of Object.entries(binds)) "bytes" in r ? at.set(name, this.hold(r)) : bound.set(name, r);
    c.setPipeline(pipe.sum!);
    pipe.layout.groups.forEach(({ list }, g) => c.setBindGroup(g, this.group(pipe, g, bound), list.flatMap((b) => (b.kind === "uniform" ? [at.get(b.name)!] : []))));
    c.dispatchWorkgroups(...(groups as [number, number?, number?]));
    c.end();
  }
  async sync() {
    await this.device.queue.onSubmittedWorkDone();
  }
}

class GpuPass implements Pass {
  private pipe: GpuPipe | null = null;
  private bound = new Map<string, Resource>();
  private at = new Map<string, number>();
  private set: { group: GPUBindGroup; key: number }[] = [];
  private vertices: readonly GpuBuf[] = [];
  private index: GpuBuf | null = null;
  private fresh = true;
  constructor(private g: WebGPU, private p: GPURenderPassEncoder) {}
  use(p: Pipeline) {
    if (this.pipe !== p) this.p.setPipeline((this.pipe = p as GpuPipe).render!);
    return this;
  }
  bind(name: string, r: Resource) {
    this.bound.set(name, r);
    return this;
  }
  push(name: string, b: Block) {
    this.at.set(name, this.g.hold(b));
    return this;
  }
  mesh(vertices: readonly Buffer[], index: Buffer | null = null) {
    if (this.vertices !== vertices || this.index !== index) this.fresh = true;
    this.vertices = vertices as readonly GpuBuf[];
    this.index = index as GpuBuf | null;
    return this;
  }
  draw(count: number, instances = 1) {
    const { p, g } = this, pipe = this.pipe!;
    pipe.layout.groups.forEach(({ list }, i) => {
      const group = g.group(pipe, i, this.bound), offsets: number[] = [];
      let key = 0;
      for (const b of list) if (b.kind === "uniform") {
        const at = this.at.get(b.name);
        if (at === undefined) throw new Error(`${pipe.desc.shader.name}: nothing pushed for ${b.name}`);
        offsets.push(at);
        key = key * 4099 + at;
      }
      const was = this.set[i];
      if (was?.group === group && was.key === key) return;
      this.set[i] = { group, key };
      p.setBindGroup(i, group, offsets);
    });
    if (this.fresh) {
      this.vertices.forEach((b, i) => p.setVertexBuffer(i, b.buf));
      if (this.index) p.setIndexBuffer(this.index.buf, "uint32");
      this.fresh = false;
    }
    if (this.index) p.drawIndexed(count, instances);
    else p.draw(count, instances);
    return this;
  }
}

const F = new Float32Array(1), U = new Uint32Array(F.buffer);
/** A number as the sixteen bits of a half float; tiny ones become nothing. */
function half(v: number) {
  F[0] = v;
  const x = U[0]!, sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112;
  return e <= 0 ? sign : e >= 31 ? sign | 0x7bff : sign | (e << 10) | ((x >>> 13) & 0x3ff);
}
