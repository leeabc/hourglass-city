/** The same promises kept with WebGL2, for wherever WebGPU is missing. Shaders arrive as GLSL that `scripts/translate.ts` made of the WGSL. */
import type { Binding, Block, Field } from "./reflect.ts";
import type { Buffer, Format, Gpu, Loss, Pass, PassDesc, Pipeline, PipelineDesc, Resource, Target, Texture, TextureDesc, VertexLayout } from "./types.ts";
import { shrink } from "./mips.ts";

interface GlTexture extends Texture { tex: WebGLTexture | null; rb: WebGLRenderbuffer | null; target: number }
interface GlBuffer extends Buffer { buf: WebGLBuffer; target: number }
interface GlPipeline extends Pipeline {
  p: WebGLProgram;
  /** Textures the program really uses, and the units they go to. */
  textures: { b: Binding; unit: number }[];
  /** Fields of uniform blocks it really uses: where they go, how they are sent, and the number of the change sent last. */
  fields: { block: string; index: number; at: WebGLUniformLocation; send: (at: WebGLUniformLocation, b: Block) => void; seen: number }[];
  mode: number;
}

const ATTRIBUTES = { float32x3: [3, "FLOAT", false], float32x4: [4, "FLOAT", false], snorm8x4: [4, "BYTE", true], unorm8x4: [4, "UNSIGNED_BYTE", true], unorm16x2: [2, "UNSIGNED_SHORT", true] } as const;

export class WebGL implements Gpu {
  readonly kind = "webgl2";
  readonly lost: Promise<Loss>;
  readonly screen: GlTexture;
  private gl: WebGL2RenderingContext;
  private ids = 1;
  private formats: Record<Exclude<Format, "screen">, [internal: number, format: number, type: number]>;
  private fbs = new Map<string, WebGLFramebuffer>();
  private vaos = new Map<string, WebGLVertexArrayObject>();
  /** What the chip is set to, so that nothing is set twice. */
  private now = { pipe: 0, vao: null as WebGLVertexArrayObject | null, tex: [] as number[] };

  constructor(private canvas: HTMLCanvasElement, private glsl: Record<string, string>) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("webgl2");
    this.gl = gl;
    // Asking for the context back is what makes the browser say when it has gone for good.
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.lost = new Promise((tell) => canvas.addEventListener("webglcontextrestored", () => tell("gone")));
    this.formats = {
      hdr: [gl.R11F_G11F_B10F, gl.RGB, gl.FLOAT], rgba16f: [gl.RGBA16F, gl.RGBA, gl.FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT],
    };
    this.screen = { id: 0, w: canvas.width, h: canvas.height, desc: { size: [1, 1], format: "screen" }, tex: null, rb: null, target: gl.TEXTURE_2D };
    gl.clearColor(0, 0, 0, 1);
    // Drawing upside down, as WebGPU's rows demand, turns every triangle round.
    gl.frontFace(gl.CW);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  texture(d: TextureDesc): GlTexture {
    const gl = this.gl, [w, h, depth = 1] = d.size, [internal, format, type] = this.formats[d.format as Exclude<Format, "screen">], target = d.dim === "3d" ? gl.TEXTURE_3D : d.dim === "cube" ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
    const t: GlTexture = { id: this.ids++, w, h, desc: d, tex: null, rb: null, target };
    if ((d.samples ?? 1) > 1) {
      t.rb = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, d.samples!, internal, w, h);
      return t;
    }
    t.tex = gl.createTexture()!;
    this.touch(t);
    const levels = d.mips ? Math.floor(Math.log2(Math.max(w, h, depth))) + 1 : 1;
    if (target === gl.TEXTURE_3D) gl.texStorage3D(target, levels, internal, w, h, depth);
    else gl.texStorage2D(target, levels, internal, w, h);
    const near = d.filter === "nearest", mag = near ? gl.NEAREST : gl.LINEAR, wrap = d.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, d.mips ? gl.LINEAR_MIPMAP_LINEAR : mag);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(target, k, wrap);
    if (d.filter === "compare") {
      gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    }
    if (d.data) [{ w, h, d: depth, data: d.data }, ...(d.mips ? shrink(w, h, depth, d.data) : [])].forEach((m, level) => {
      if (target === gl.TEXTURE_3D) gl.texSubImage3D(target, level, 0, 0, 0, m.w, m.h, m.d, format, type, m.data);
      else gl.texSubImage2D(target, level, 0, 0, m.w, m.h, format, type, m.data);
    });
    return t;
  }
  /** Binds a texture for work on it, on a unit no program uses. */
  private touch(t: GlTexture) {
    this.gl.activeTexture(this.gl.TEXTURE15);
    this.gl.bindTexture(t.target, t.tex);
  }
  buffer(use: "vertex" | "index" | "storage", data: ArrayBufferView | number): GlBuffer {
    const gl = this.gl, target = use === "index" ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER, buf = gl.createBuffer()!;
    this.loose();
    gl.bindBuffer(target, buf);
    if (typeof data === "number") gl.bufferData(target, data, gl.STREAM_DRAW);
    else gl.bufferData(target, data, gl.STATIC_DRAW);
    return { id: this.ids++, size: typeof data === "number" ? data : data.byteLength, buf, target };
  }
  /** Lets go of the vertex array, which would otherwise remember whatever index buffer is bound next. */
  private loose() {
    this.gl.bindVertexArray(null);
    this.now.vao = null;
  }
  write(b: Buffer, data: ArrayBufferView) {
    const gl = this.gl, { buf, target } = b as GlBuffer;
    this.loose();
    gl.bindBuffer(target, buf);
    // A fresh store spares waiting for the frame that still reads the old one.
    gl.bufferData(target, data, gl.STREAM_DRAW);
  }
  fill(t: Texture, data: Float32Array | Uint8Array) {
    const gl = this.gl, [, format, type] = this.formats[t.desc.format as Exclude<Format, "screen">];
    this.touch(t as GlTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.w, t.h, format, type, data);
  }
  mips(t: Texture) {
    this.touch(t as GlTexture);
    this.gl.generateMipmap((t as GlTexture).target);
  }
  drop(r: Resource) {
    const gl = this.gl;
    if ("desc" in r) {
      const t = r as GlTexture;
      if (t.rb) gl.deleteRenderbuffer(t.rb);
      gl.deleteTexture(t.tex);
      for (const [key, fb] of this.fbs) if (key.split(/[ :]/).includes(String(t.id))) gl.deleteFramebuffer(fb), this.fbs.delete(key);
    } else {
      gl.deleteBuffer((r as GlBuffer).buf);
      for (const [key, vao] of this.vaos) if (key.split(" ").includes(String(r.id))) gl.deleteVertexArray(vao), this.vaos.delete(key);
    }
  }
  resize(w: number, h: number) {
    this.canvas.width = w;
    this.canvas.height = h;
    Object.assign(this.screen, { w, h });
  }

  pipeline(desc: PipelineDesc): GlPipeline {
    const gl = this.gl, { shader } = desc, onScreen = desc.targets?.[0] === "screen", vs = desc.vs ?? "vs", fs = desc.fs === undefined ? "fs" : desc.fs, p = gl.createProgram()!;
    const source = (entry: string) => {
      const s = this.glsl[`${shader.name}.${entry}`];
      if (!s) throw new Error(`${shader.name}.${entry} has not been translated: run bun run shaders`);
      return s;
    };
    const parts = [[gl.VERTEX_SHADER, source(onScreen ? `${vs}.screen` : vs)], [gl.FRAGMENT_SHADER, fs ? source(fs) : "#version 300 es\nvoid main(){}"]].map(([type, text]) => {
      const s = gl.createShader(type as number)!;
      gl.shaderSource(s, text as string);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${shader.name}: ${gl.getProgramInfoLog(p)}\n${parts.map((s) => gl.getShaderInfoLog(s)).join("\n")}`);
    gl.useProgram(p);
    this.now.pipe = 0;
    const textures: GlPipeline["textures"] = [], fields: GlPipeline["fields"] = [], where = (b: Binding, field = "") => ["vs", "fs"].map((s) => gl.getUniformLocation(p, `_group_${b.group}_binding_${b.slot}_${s}${field}`)).filter((l) => l !== null);
    for (const b of shader.bindings) {
      if (b.kind === "uniform") for (const [name, f] of shader.structs.get(b.struct!)!.fields) for (const at of where(b, `_${name}`)) fields.push({ block: b.name, index: f.index, at, send: this.sender(f), seen: 0 });
      else if (b.kind === "texture") {
        const at = where(b), unit = textures.length;
        if (!at.length) continue;
        for (const l of at) gl.uniform1i(l, unit);
        textures.push({ b, unit });
      }
    }
    return { id: this.ids++, desc, p, textures, fields, mode: desc.strip ? gl.TRIANGLE_STRIP : gl.TRIANGLES };
  }
  /** How one field of a block reaches the program. */
  private sender({ offset, width, count, mat3, whole }: Field): GlPipeline["fields"][number]["send"] {
    const gl = this.gl, from = offset >> 2;
    if (mat3) {
      const tight = new Float32Array(9);
      return (at, { f }) => {
        for (let i = 0; i < 9; i++) tight[i] = f[from + i + Math.floor(i / 3)]!;
        gl.uniformMatrix3fv(at, false, tight);
      };
    }
    const n = width * count;
    if (width === 16) return (at, { f }) => gl.uniformMatrix4fv(at, false, f, from, n);
    if (width === 4) return (at, { f }) => gl.uniform4fv(at, f, from, n);
    if (count > 1) throw new Error("arrays in uniform blocks have to be of vec4f or mat4x4f");
    if (whole) return (at, { u }) => gl.uniform1ui(at, u[from]!);
    return width === 3 ? (at, { f }) => gl.uniform3fv(at, f, from, n) : width === 2 ? (at, { f }) => gl.uniform2fv(at, f, from, n) : (at, { f }) => gl.uniform1f(at, f[from]!);
  }

  private framebuffer(color: readonly (Target | undefined)[], depth?: Texture): WebGLFramebuffer | null {
    if (color[0]?.tex === this.screen) return null;
    const key = `${color.map((c) => `${c?.tex.id}:${c?.face ?? ""}`).join(" ")} ${depth?.id ?? ""}`, old = this.fbs.get(key);
    if (old) return old;
    const gl = this.gl, fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const attach = (slot: number, t: GlTexture, face?: number) => t.rb ? gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, t.rb) : gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, face === undefined ? gl.TEXTURE_2D : gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, t.tex, 0);
    color.forEach((c, i) => c && attach(gl.COLOR_ATTACHMENT0 + i, c.tex as GlTexture, c.face));
    if (depth) attach(gl.DEPTH_ATTACHMENT, depth as GlTexture);
    gl.drawBuffers(color.length ? color.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    this.fbs.set(key, fb);
    return fb;
  }
  private vertices(layouts: readonly VertexLayout[], buffers: readonly GlBuffer[], index: GlBuffer | null) {
    const key = `${layouts.map((l) => l.stride + l.attributes.map((a) => a.join()).join(";")).join("/")} ${buffers.map((b) => b.id).join(" ")} ${index?.id ?? ""}`, old = this.vaos.get(key);
    if (old) return old;
    const gl = this.gl, vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    this.now.vao = vao;
    layouts.forEach((l, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]!.buf);
      for (const [at, format, offset] of l.attributes) {
        const [n, type, normal] = ATTRIBUTES[format];
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, n, gl[type], normal, l.stride, offset);
        gl.vertexAttribDivisor(at, l.instanced ? 1 : 0);
      }
    });
    if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index.buf);
    this.vaos.set(key, vao);
    return vao;
  }

  frame(f: (g: Gpu) => void) {
    f(this);
  }
  pass(d: PassDesc, f: (p: Pass) => void) {
    const gl = this.gl, first = (d.color?.[0] ?? d.depth)!.tex, from = this.framebuffer(d.color ?? [], d.depth?.tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from);
    gl.viewport(0, 0, first.w, first.h);
    if (d.rows) gl.enable(gl.SCISSOR_TEST), gl.scissor(0, d.rows[0], first.w, d.rows[1]);
    const bits = (d.color?.some((c) => c.clear) ? gl.COLOR_BUFFER_BIT : 0) | (d.depth?.clear ? gl.DEPTH_BUFFER_BIT : 0);
    // Clearing obeys whatever the last pipeline said about writing depth.
    if (d.depth?.clear) gl.depthMask(true), (this.now.pipe = 0);
    if (bits) gl.clear(bits);
    f(new GlPass(this));
    if (d.rows) gl.disable(gl.SCISSOR_TEST);
    const to = d.color?.[0]?.resolve;
    if (!to) return;
    const into = this.framebuffer([{ tex: to }], d.depth?.resolve);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into);
    gl.blitFramebuffer(0, 0, first.w, first.h, 0, 0, first.w, first.h, gl.COLOR_BUFFER_BIT | (d.depth?.resolve ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, ...(d.depth ? [gl.DEPTH_ATTACHMENT] : [])]);
  }
  /** Everything one draw depends on, set only where it differs from the last. */
  run(p: GlPipeline, bound: Map<string, Resource>, blocks: Map<string, Block>, buffers: readonly GlBuffer[], index: GlBuffer | null, count: number, instances: number) {
    const gl = this.gl, { now } = this, { desc } = p;
    if (now.pipe !== p.id) {
      now.pipe = p.id;
      gl.useProgram(p.p);
      if (desc.blend) {
        gl.enable(gl.BLEND);
        if (desc.blend === "add") gl.blendFunc(gl.ONE, gl.ONE);
        else gl.blendFunc(desc.blend === "over" ? gl.ONE : gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      } else gl.disable(gl.BLEND);
      if (desc.depth) {
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(desc.depth.test ? gl.LEQUAL : gl.ALWAYS);
        gl.depthMask(desc.depth.write);
        if (desc.depth.bias) gl.enable(gl.POLYGON_OFFSET_FILL), gl.polygonOffset(desc.depth.bias[1], desc.depth.bias[0]);
        else gl.disable(gl.POLYGON_OFFSET_FILL);
      } else gl.disable(gl.DEPTH_TEST);
      if (desc.cull) gl.enable(gl.CULL_FACE);
      else gl.disable(gl.CULL_FACE);
    }
    const vao = this.vertices(desc.buffers ?? [], buffers, index);
    if (now.vao !== vao) gl.bindVertexArray((now.vao = vao));
    for (const f of p.fields) {
      const block = blocks.get(f.block);
      if (!block) throw new Error(`${desc.shader.name}: nothing pushed for ${f.block}`);
      const stamp = block.stamps[f.index]!;
      if (f.seen !== stamp) (f.seen = stamp), f.send(f.at, block);
    }
    for (const { b, unit } of p.textures) {
      const t = bound.get(b.name) as GlTexture | undefined;
      if (!t) throw new Error(`${desc.shader.name}: nothing bound for ${b.name}`);
      if (now.tex[unit] === t.id) continue;
      now.tex[unit] = t.id;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(t.target, t.tex);
    }
    if (index) gl.drawElementsInstanced(p.mode, count, gl.UNSIGNED_INT, 0, instances);
    else gl.drawArraysInstanced(p.mode, 0, count, instances);
  }
  compute(): never {
    throw new Error("webgl2 cannot compute");
  }
  sync() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return Promise.resolve();
  }
}

class GlPass implements Pass {
  private pipe!: GlPipeline;
  private bound = new Map<string, Resource>();
  private blocks = new Map<string, Block>();
  private buffers: readonly GlBuffer[] = [];
  private index: GlBuffer | null = null;
  constructor(private g: WebGL) {}
  use(p: Pipeline) {
    this.pipe = p as GlPipeline;
    return this;
  }
  bind(name: string, r: Resource) {
    this.bound.set(name, r);
    return this;
  }
  push(name: string, b: Block) {
    this.blocks.set(name, b);
    return this;
  }
  mesh(vertices: readonly Buffer[], index: Buffer | null = null) {
    this.buffers = vertices as readonly GlBuffer[];
    this.index = index as GlBuffer | null;
    return this;
  }
  draw(count: number, instances = 1) {
    this.g.run(this.pipe, this.bound, this.blocks, this.buffers, this.index, count, instances);
    return this;
  }
}
