/** WebGL2 renderer: shadows, MSAA scene, occlusion, mist, refracting glass, sprites, lens blur, bloom and grade. */
import { invert, lookAt, mul, norm, ortho, perspective, rgb } from "./math.ts";
import type { M4, P3 } from "./math.ts";
import { CUTS, MAX_MATS, MAX_PARTS, STRIDE, T } from "./kit.ts";
import type { MeshData, Model } from "./kit.ts";
import type { Light } from "./daylight.ts";
import { SAND_Z, vessel } from "./glass.ts";
import { MODELS } from "./models.ts";
import * as GLSL from "./shaders.ts";

export interface Draw {
  mesh: string;
  /** World matrix, and one matrix per moving part after the first. */
  model: M4;
  parts?: Float32Array;
  /** How many of its windows are lit, 0..1. */
  lit?: number;
  tint?: P3;
  flash?: P3;
  rim?: P3;
  /** 0 solid, else the opacity of a blueprint. */
  ghost?: number;
  /** Height up to which it has been built, 0..1. */
  rise?: number;
  /** World matrices of its pieces once it is smashed. */
  shards?: Float32Array;
}
export interface Frame {
  light: Light;
  /** Directions in the world, and the turn that takes city space into it. */
  sun: P3;
  moon: P3;
  spin: Float32Array;
  /** Main light and up, already in city space. */
  key: P3;
  up: P3;
  draws: Draw[];
  folk: Float32Array;
  folkCount: number;
  sprites: Float32Array;
  spriteCount: number;
  /** Light of the windows, one RGBA texel per cell of an 11 by 11 board. */
  glow: Float32Array;
  sand: { low: number; high: number; flow: number; slope: number; g: [number, number]; drop: number; spread: number };
  wounds: [number, number, number, number][];
  shocks: [number, number, number, number][];
  hit: number;
  fade: number;
  chill: number;
  /** Everyone's lanterns. */
  dark: number;
  /** Strength of the northern lights in each colour, seen only at night. */
  aura: P3;
  /** False for a portrait of one building on its own, without glass, sand or mist. */
  vessel: boolean;
  /** Nothing large is moving: last frame's shadows will do for a moment. */
  calm: boolean;
}

interface Mesh { vao: WebGLVertexArrayObject; count: number; cuts: number[]; matA: Float32Array; matB: Float32Array; ao: WebGLTexture; aoMin: P3; aoSize: P3; thin: boolean }
interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }
interface Program { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
type Pass = "main" | "shadow";
type Name = "clouds" | "back" | "scene" | "sceneCut" | "shadow" | "shadowCut" | "folk" | "folkShadow" | "sand" | "grain" | "fog" | "ssao" | "merge" | "glass" | "glassBack" | "focus" | "sprite" | "down" | "up" | "bokeh" | "final";

const SHADOW = 2048, NEAR = 0.8, FAR = 90;
export const FOLK_FLOATS = 20, SPRITE_FLOATS = 12, GLOW = 11;
/** Where a body comes apart: one seed per shard. */
export const SEEDS: P3[] = [[-0.3, -0.35, 0.15], [0.3, -0.38, -0.1], [0.02, -0.3, 0.3], [-0.05, -0.2, -0.3], [-0.36, -0.02, -0.12], [0.36, 0.0, 0.16], [-0.12, 0.05, 0.28], [0.12, 0.02, -0.26], [-0.26, 0.32, 0.18], [0.28, 0.34, 0.1], [0.02, 0.3, -0.2], [0.0, 0.42, 0.2]];
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const STILL = new Float32Array(MAX_PARTS * 16);
for (let i = 0; i < MAX_PARTS; i++) STILL.set(IDENTITY, i * 16);

export class Engine {
  readonly gl: WebGL2RenderingContext;
  meshes = new Map<string, Mesh>();
  W = 1; H = 1;
  w = 1; h = 1;
  eye: P3 = [0, 0, 26];
  target: P3 = [0, 0, 0];
  roll = 0;
  fov = 0.42;
  vp: M4 = IDENTITY;
  /** Distance in focus, and how quickly things blur away from it. */
  focus = 26;
  aperture = 0.5;
  /** 0 low, 1 medium, 2 high. */
  quality = 2;
  /** Most pixels to draw, however many the screen has. */
  budget = 2.4e6;
  time = 0;
  triangles = 0;

  private progs: Record<Name, Program>;
  private noise!: WebGLTexture;
  private crack!: WebGLTexture;
  private clouds: WebGLTexture;
  private backdrop: WebGLTexture;
  private shadowTex!: WebGLTexture;
  private shadowFb!: WebGLFramebuffer;
  private glowTex: WebGLTexture;
  /** The light's view when the shadow map was last drawn, and how many frames ago. */
  private shadowVP: M4 = IDENTITY;
  /** Frames since anything in the city moved. */
  private rest = 0;
  private msaa: { fb: WebGLFramebuffer; rbs: WebGLRenderbuffer[] } | null = null;
  private scene!: Target & { depth: WebGLTexture };
  private mid!: Target;
  private hdr!: Target;
  /** Writes `mid` and `hdr` in one go: one to look through the glass at, one to draw the glass on. */
  private pair!: WebGLFramebuffer;
  private fog!: Target;
  private occlusion!: Target;
  private soft!: Target;
  private chain: Target[] = [];
  private ups: Target[] = [];
  private empty: WebGLVertexArrayObject;
  private glass!: { vao: WebGLVertexArrayObject; count: number };
  private folkVao: WebGLVertexArrayObject | null = null;
  private folkBuf: WebGLBuffer;
  private spriteVao!: WebGLVertexArrayObject;
  private spriteBuf: WebGLBuffer;
  /** Workers with nothing to do, and names waiting for one. */
  private idle: Worker[] = [];
  private queue: string[] = [];
  private crew = 0;
  private waiting = new Map<string, (m: MeshData | [Uint8Array, number]) => void>();
  private asked = new Map<string, Promise<void>>();

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("webgl2");
    this.gl = gl;
    this.empty = gl.createVertexArray()!;
    this.folkBuf = gl.createBuffer()!;
    this.spriteBuf = gl.createBuffer()!;
    const mk = (vs: string, fs: string) => this.compile(vs, fs), F = GLSL.FULL_VS;
    this.progs = {
      clouds: mk(F, GLSL.CLOUDS_FS), back: mk(F, GLSL.BACK_FS), scene: mk(GLSL.SCENE_VS, GLSL.sceneFs(false)), sceneCut: mk(GLSL.SCENE_VS, GLSL.sceneFs(true)), shadow: mk(GLSL.SCENE_VS, GLSL.shadowFs(false)), shadowCut: mk(GLSL.SCENE_VS, GLSL.shadowFs(true)),
      folk: mk(GLSL.FOLK_VS, GLSL.FOLK_FS), folkShadow: mk(GLSL.FOLK_VS, GLSL.FOLK_SHADOW_FS), sand: mk(GLSL.SAND_VS, GLSL.SAND_FS), grain: mk(GLSL.GRAIN_VS, GLSL.GRAIN_FS),
      fog: mk(F, GLSL.FOG_FS), ssao: mk(F, GLSL.SSAO_FS), merge: mk(F, GLSL.MERGE_FS), glass: mk(GLSL.GLASS_VS, GLSL.GLASS_FS), glassBack: mk(GLSL.GLASS_VS, GLSL.GLASS_BACK_FS),
      focus: mk(F, GLSL.FOCUS_FS), sprite: mk(GLSL.SPRITE_VS, GLSL.SPRITE_FS), down: mk(F, GLSL.DOWN_FS), up: mk(F, GLSL.UP_FS), bokeh: mk(F, GLSL.BOKEH_FS), final: mk(F, GLSL.FINAL_FS),
    };
    this.makeShadow();
    this.makeSprites();
    this.makeGlass();
    this.clouds = gl.createTexture()!;
    this.backdrop = gl.createTexture()!;
    this.glowTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.glowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, GLOW, GLOW);
    this.sampling(gl.TEXTURE_2D, gl.LINEAR);

    const url = URL.createObjectURL(new Blob([document.querySelector("#builder")!.textContent!], { type: "text/javascript" }));
    for (let i = 0; i < Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)); i++) {
      const w = new Worker(url);
      w.onmessage = (e: MessageEvent<{ name: string; data: MeshData | [Uint8Array, number] }>) => {
        this.waiting.get(e.data.name)?.(e.data.data);
        this.waiting.delete(e.data.name);
        this.idle.push(w);
        this.dispatch();
      };
      this.idle.push(w);
      this.crew++;
    }
  }
  /** True while models are still being built. */
  get busy() {
    return this.idle.length < this.crew;
  }

  // ---- resources ----

  private compile(vs: string, fs: string): Program {
    const gl = this.gl, p = gl.createProgram()!, shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
      const s = gl.createShader(type as number)!;
      gl.shaderSource(s, src as string);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${gl.getProgramInfoLog(p)}\n${shaders.map((s) => gl.getShaderInfoLog(s)).join("\n")}`);
    const u: Program["u"] = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name;
      u[name.replace("[0]", "")] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  private sampling(target: number, min: number, wrap: number = this.gl.CLAMP_TO_EDGE) {
    const gl = this.gl;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(target, k, wrap);
  }

  private dispatch() {
    while (this.idle.length && this.queue.length) this.idle.pop()!.postMessage(this.queue.shift());
  }
  private ask(name: string, first = false) {
    const { promise, resolve } = Promise.withResolvers<MeshData | [Uint8Array, number]>();
    this.waiting.set(name, resolve);
    if (first) this.queue.unshift(name);
    else this.queue.push(name);
    this.dispatch();
    return promise;
  }

  /** Noise volumes, then the sky, a few tiles per frame so that nothing stalls. */
  async open(tick: (k: number) => void) {
    const gl = this.gl;
    const up = async (kind: string) => {
      const [data, size] = (await this.ask(kind, true)) as [Uint8Array, number], t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_3D, t);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, size, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.generateMipmap(gl.TEXTURE_3D);
      this.sampling(gl.TEXTURE_3D, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
      return t;
    };
    [this.noise, this.crack] = await Promise.all([up("#fbm"), up("#crack")]);

    // A small cube map for reflections, and one large picture of the only part of the sky ever looked at.
    const small = 192, large = [640, 1024, 1408][this.quality]!, P = this.progs.clouds, fb = gl.createFramebuffer()!, B = GLSL.BACKDROP;
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.clouds);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 8, gl.RGBA8, small, small);
    this.sampling(gl.TEXTURE_CUBE_MAP, gl.LINEAR_MIPMAP_LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, this.backdrop);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, large, large);
    this.sampling(gl.TEXTURE_2D, gl.LINEAR);
    const faces = [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]];
    const jobs = faces.map((m, f) => ({ m, size: small, target: gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, tex: this.clouds, strips: 1 }));
    jobs.push({ m: [B, 0, 0, 0, B, 0, 0, 0, -1], size: large, target: gl.TEXTURE_2D, tex: this.backdrop, strips: 16 });
    let done = 0;
    for (const j of jobs) for (let s = 0; s < j.strips; s++) {
      const { promise, resolve } = Promise.withResolvers<number>();
      requestAnimationFrame(resolve);
      await promise;
      gl.useProgram(P.p);
      this.bind(P, 0, "uNoise", this.noise, gl.TEXTURE_3D);
      this.bind(P, 1, "uCrack", this.crack, gl.TEXTURE_3D);
      gl.uniformMatrix3fv(P.u.uFace ?? null, false, j.m);
      gl.uniform3fv(P.u.uSunA ?? null, norm([-0.78, 0.5, -0.3]));
      gl.uniform3fv(P.u.uSunB ?? null, norm([0.42, 0.17, -0.9]));
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, j.target, j.tex, 0);
      gl.viewport(0, 0, j.size, j.size);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, (j.size / j.strips) * s, j.size, j.size / j.strips);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      tick(++done / 22);
    }
    gl.deleteFramebuffer(fb);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.clouds);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  }

  /** Builds a model in a worker once; `now` moves it to the front of the line. */
  load(name: string, now = false): Promise<void> {
    if (this.meshes.has(name)) return Promise.resolve();
    const old = this.asked.get(name);
    if (old) {
      if (now && this.queue.includes(name)) this.queue.unshift(...this.queue.splice(this.queue.indexOf(name), 1));
      return old;
    }
    const job = this.ask(name, now).then((d) => this.upload(name, d as MeshData, MODELS[name]!));
    this.asked.set(name, job);
    return job;
  }
  private attributes(offset: (i: number) => void) {
    const gl = this.gl, attr = (i: number, n: number, type: number, normal: boolean, off: number) => (gl.enableVertexAttribArray(i), gl.vertexAttribPointer(i, n, type, normal, STRIDE, off));
    attr(0, 3, gl.FLOAT, false, 0);
    attr(1, 4, gl.BYTE, true, 12);
    attr(2, 2, gl.UNSIGNED_SHORT, true, 16);
    attr(3, 4, gl.UNSIGNED_BYTE, true, 20);
    offset(4);
  }
  private upload(name: string, d: MeshData, model: Model) {
    const gl = this.gl, vao = gl.createVertexArray()!, vbo = gl.createBuffer()!, ibo = gl.createBuffer()!;
    const fill = () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    };
    gl.bindVertexArray(vao);
    fill();
    gl.bufferData(gl.ARRAY_BUFFER, d.verts, gl.STATIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.index, gl.STATIC_DRAW);
    this.attributes(() => {});
    if (name === "folk") {
      this.folkVao = gl.createVertexArray()!;
      gl.bindVertexArray(this.folkVao);
      fill();
      this.attributes((first) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.folkBuf);
        for (let i = 0; i < FOLK_FLOATS / 4; i++) {
          gl.enableVertexAttribArray(first + i);
          gl.vertexAttribPointer(first + i, 4, gl.FLOAT, false, FOLK_FLOATS * 4, i * 16);
          gl.vertexAttribDivisor(first + i, 1);
        }
      });
    }
    gl.bindVertexArray(null);
    const ao = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, ao);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, ...d.aoSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, d.ao);
    this.sampling(gl.TEXTURE_3D, gl.LINEAR);
    const matA = new Float32Array(MAX_MATS * 4), matB = new Float32Array(MAX_MATS * 4), mats = Object.values(model.mats);
    mats.forEach((m, i) => {
      matA.set([...rgb(m.c), m.r], i * 4);
      matB.set([m.m ?? 0, m.t, m.g ?? 1, m.s ?? 1], i * 4);
    });
    this.meshes.set(name, { vao, count: d.index.length, cuts: d.cuts, matA, matB, ao, aoMin: d.min, aoSize: [d.max[0] - d.min[0], d.max[1] - d.min[1], d.max[2] - d.min[2]], thin: mats.some((m) => m.t === T.leaf || m.t === T.canvas) });
  }

  private makeShadow() {
    const gl = this.gl;
    this.shadowTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    this.sampling(gl.TEXTURE_2D, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
  }
  private makeSprites() {
    const gl = this.gl;
    this.spriteVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, SPRITE_FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  }
  private makeGlass() {
    const gl = this.gl, { v, index } = vessel(), vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    for (const i of [0, 1]) gl.enableVertexAttribArray(i), gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    gl.bindVertexArray(null);
    this.glass = { vao, count: index.length };
  }

  private color(w: number, h: number, format: number = this.gl.R11F_G11F_B10F): Target {
    const gl = this.gl, tex = gl.createTexture()!, fb = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    this.sampling(gl.TEXTURE_2D, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }

  resize(W: number, H: number) {
    this.W = W;
    this.H = H;
    const gl = this.gl, dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(this.budget / (W * H)));
    const w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr));
    if (w === this.w && h === this.h && this.msaa) return this.aim();
    this.rest = 0;
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    const kill = (t?: Target) => t && (gl.deleteTexture(t.tex), gl.deleteFramebuffer(t.fb));
    if (this.pair) gl.deleteFramebuffer(this.pair);
    for (const t of [this.scene, this.mid, this.hdr, this.fog, this.occlusion, this.soft, ...this.chain, ...this.ups]) kill(t);
    if (this.scene) gl.deleteTexture(this.scene.depth);
    if (this.msaa) this.msaa.rbs.forEach((r) => gl.deleteRenderbuffer(r)), gl.deleteFramebuffer(this.msaa.fb);

    const fb = gl.createFramebuffer()!, rbs = [gl.createRenderbuffer()!, gl.createRenderbuffer()!], samples = this.quality && dpr < 1.3 ? 4 : 2;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    [[gl.R11F_G11F_B10F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([fmt, slot], i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, rbs[i]!);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt!, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot!, gl.RENDERBUFFER, rbs[i]!);
    });
    this.msaa = { fb, rbs };
    const scene = this.color(w, h), depth = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
    this.sampling(gl.TEXTURE_2D, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    this.scene = { ...scene, depth };
    this.mid = this.color(w, h);
    this.hdr = this.color(w, h);
    this.pair = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pair);
    [this.mid, this.hdr].forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    // Mist, occlusion, blur and bloom are soft by nature: they keep one size however sharp the city is.
    const soft = (pixels: number): [number, number] => {
      const k = Math.min(0.5, Math.sqrt(pixels / (w * h)));
      return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))];
    };
    this.fog = this.color(...soft(0.3e6), gl.RGBA16F);
    this.occlusion = this.color(...soft(0.6e6), gl.R8);
    this.soft = this.color(...soft(0.45e6), gl.RGBA16F);
    this.chain = [];
    this.ups = [];
    for (let i = 0, [a, b] = soft(0.4e6); i < 5 && Math.min(a, b) > 6; i++, a >>= 1, b >>= 1) {
      this.chain.push(this.color(a, b));
      if (i) this.ups.push(this.color(this.chain[i - 1]!.w, this.chain[i - 1]!.h));
    }
    this.aim();
  }
  /** Fewer pixels than this look soft: one for every point of a big window, more for a small one, never more than the screen has. */
  get floor() {
    const points = this.W * this.H;
    return Math.min(points * Math.min(2, devicePixelRatio || 1) ** 2, Math.max(2.4e6, Math.min(3.6e6, points)));
  }
  /** Finds out by drawing how many pixels this machine fills in `ms`, and settles on that many. */
  tune(draw: () => void, ms: number) {
    const gl = this.gl, out = new Uint8Array(4), { W, H } = this;
    const frame = () => {
      const t = performance.now();
      draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out); // waits until the picture is really finished
      return performance.now() - t;
    };
    const cost = (budget: number) => {
      this.budget = budget;
      this.resize(W, H);
      frame();
      const t = Array.from({ length: 5 }, frame).sort((a, b) => a - b)[1]!;
      return { t, n: this.w * this.h };
    };
    // A graphics chip that was idle needs a moment to wake up.
    for (let i = 0; i < 6; i++) frame();
    const a = cost(1.2e6), b = a.t < ms ? cost(4e6) : a;
    this.budget = Math.min(5e6, Math.max(this.floor, b.n > a.n ? a.n + ((ms - a.t) * (b.n - a.n)) / Math.max(0.1, b.t - a.t) : 0));
    this.resize(W, H);
  }

  // ---- camera ----

  aim() {
    this.vp = mul(perspective(this.fov, this.W / this.H, NEAR, FAR), lookAt(this.eye, this.target, [Math.sin(this.roll), Math.cos(this.roll), 0]));
  }
  /** City space to CSS pixels, plus distance along the view. */
  project(p: readonly number[]): P3 {
    const m = this.vp, x = p[0]!, y = p[1]!, z = p[2]!, w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
    return [((m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w * 0.5 + 0.5) * this.W, (0.5 - (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w * 0.5) * this.H, w];
  }
  /** Where a pixel's line of sight crosses the plane z = depth. */
  pick(px: number, py: number, depth = 0): P3 {
    const inv = invert(this.vp), u = (px / this.W) * 2 - 1, v = 1 - (py / this.H) * 2, at = (z: number): P3 => {
      const w = inv[3]! * u + inv[7]! * v + inv[11]! * z + inv[15]!;
      return [(inv[0]! * u + inv[4]! * v + inv[8]! * z + inv[12]!) / w, (inv[1]! * u + inv[5]! * v + inv[9]! * z + inv[13]!) / w, (inv[2]! * u + inv[6]! * v + inv[10]! * z + inv[14]!) / w];
    };
    const a = at(-1), b = at(1), t = (a[2] - depth) / (a[2] - b[2]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, depth];
  }

  // ---- drawing ----

  private bind(p: Program, unit: number, name: string, tex: WebGLTexture, kind: number = this.gl.TEXTURE_2D) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(kind, tex);
    gl.uniform1i(p.u[name] ?? null, unit);
  }
  /** Everything a program might want to know about sky, light and shadow. */
  private common(p: Program, f: Frame, shadowVP: M4) {
    const gl = this.gl, u = p.u, l = f.light, v3 = (n: string, v: P3) => gl.uniform3fv(u[n] ?? null, v), v1 = (n: string, v: number) => gl.uniform1f(u[n] ?? null, v);
    gl.useProgram(p.p);
    this.bind(p, 0, "uNoise", this.noise, gl.TEXTURE_3D);
    this.bind(p, 1, "uCrack", this.crack, gl.TEXTURE_3D);
    this.bind(p, 2, "uShadow", this.shadowTex);
    this.bind(p, 3, "uClouds", this.clouds, gl.TEXTURE_CUBE_MAP);
    this.bind(p, 4, "uGlow", this.glowTex);
    gl.uniformMatrix4fv(u.uShadowVP ?? null, false, shadowVP);
    gl.uniformMatrix4fv(u.uVP ?? null, false, this.vp);
    gl.uniformMatrix4fv(u.uInvVP ?? null, false, invert(this.vp));
    gl.uniformMatrix3fv(u.uSpin ?? null, false, f.spin);
    v3("uSunW", f.sun); v3("uMoonW", f.moon); v3("uZenith", l.zenith); v3("uHorizon", l.horizon); v3("uNadir", l.nadir); v3("uGlare", l.glare);
    v3("uCloudLit", l.cloudLit); v3("uCloudDark", l.cloudDark); v3("uKey", f.key); v3("uKeyCol", l.key); v3("uAmbUp", l.up); v3("uAmbDown", l.down); v3("uFillCol", l.fill); v3("uUp", f.up); v3("uEye", this.eye);
    v1("uLow", l.low); v1("uStars", l.stars); v3("uAura", f.aura); v1("uSunDisc", l.sun); v1("uMoonDisc", l.moon); v1("uMist", l.mist); v1("uTime", this.time); v1("uNear", NEAR); v1("uFar", FAR);
    gl.uniform2f(u.uRes ?? null, this.w, this.h);
    gl.uniform2f(u.uView ?? null, this.W, this.H);
    gl.uniform2fv(u.uG ?? null, f.sand.g);
  }
  /** Draws either the whole things or the `cut` ones: half built, in pieces, or mere blueprints. */
  private batch(prog: Program, draws: Draw[], vp: M4, pass: Pass, cut: boolean) {
    const gl = this.gl, u = prog.u;
    gl.useProgram(prog.p);
    gl.uniformMatrix4fv(u.uVP ?? null, false, vp);
    if (cut) gl.uniform3fv(u.uSeeds ?? null, SEEDS.flat());
    // Pieces smaller than about a pixel are left out, and shadows can do without anything finer than the map resolves well.
    const pixel = (2 * Math.tan(this.fov / 2) * this.eye[2]) / this.h, least = pass === "shadow" ? 0.034 : pixel * 1.4, fine = CUTS.findLastIndex((c) => c <= least);
    let last = "";
    for (const d of draws) {
      const m = this.meshes.get(d.mesh);
      if (!m || cut !== !!(d.shards || d.ghost || (d.rise ?? 9) < 2) || (pass === "shadow" && d.ghost)) continue;
      if (d.mesh !== last) {
        gl.bindVertexArray(m.vao);
        if (pass === "main") {
          gl.uniform4fv(u.uMatA ?? null, m.matA);
          gl.uniform4fv(u.uMatB ?? null, m.matB);
          gl.uniform3fv(u.uAoMin ?? null, m.aoMin);
          gl.uniform3fv(u.uAoSize ?? null, m.aoSize);
          this.bind(prog, 5, "uAO", m.ao, gl.TEXTURE_3D);
        }
        last = d.mesh;
      }
      if (m.thin || d.shards || d.ghost) gl.disable(gl.CULL_FACE);
      else gl.enable(gl.CULL_FACE);
      gl.uniformMatrix4fv(u.uModel ?? null, false, d.model);
      gl.uniformMatrix4fv(u.uParts ?? null, false, d.parts ?? STILL);
      gl.uniform1f(u.uBreak ?? null, d.shards ? 1 : 0);
      if (d.shards) gl.uniformMatrix4fv(u.uShards ?? null, false, d.shards);
      gl.uniform1f(u.uRise ?? null, d.rise ?? 9);
      if (pass === "main") {
        gl.uniform1f(u.uLit ?? null, d.lit ?? 0);
        gl.uniform1f(u.uGhost ?? null, d.ghost ?? 0);
        gl.uniform3fv(u.uTint ?? null, d.tint ?? [1, 1, 1]);
        gl.uniform3fv(u.uFlash ?? null, d.flash ?? [0, 0, 0]);
        gl.uniform3fv(u.uRim ?? null, d.rim ?? [0, 0, 0]);
      }
      const count = fine < 0 ? m.count : m.cuts[fine]!;
      this.triangles += count / 3;
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    }
  }
  private people(p: Program, vp: M4, f: Frame) {
    const gl = this.gl, m = this.meshes.get("folk");
    if (!m || !f.folkCount) return;
    gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u.uVP ?? null, false, vp);
    gl.uniform4fv(p.u.uMatA ?? null, m.matA);
    gl.uniform4fv(p.u.uMatB ?? null, m.matB);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.folkVao);
    gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, f.folkCount);
  }
  private full(t: Target | null) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t?.fb ?? null);
    gl.viewport(0, 0, t?.w ?? this.w, t?.h ?? this.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render(f: Frame) {
    const gl = this.gl, P = this.progs, set1 = (p: Program, n: string, v: number) => gl.uniform1f(p.u[n] ?? null, v);
    this.triangles = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.folkBuf);
    gl.bufferData(gl.ARRAY_BUFFER, f.folk.subarray(0, f.folkCount * FOLK_FLOATS), gl.STREAM_DRAW);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.glowTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GLOW, GLOW, gl.RGBA, gl.FLOAT, f.glow);

    // Shadow map just large enough for the city from wherever the light stands.
    const K = f.key, view = lookAt([K[0] * 20, K[1] * 20, K[2] * 20], [0, 0, 0], Math.abs(K[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]);
    let ex = 0, ey = 0;
    for (const x of [-5.2, 5.2]) for (const y of [-5.3, 5.3]) for (const z of [-2.3, 2.3]) {
      ex = Math.max(ex, Math.abs(view[0]! * x + view[4]! * y + view[8]! * z));
      ey = Math.max(ey, Math.abs(view[1]! * x + view[5]! * y + view[9]! * z));
    }
    // A city at rest changes so slowly that everything soft about it can take turns.
    const rest = f.calm && f.vessel ? this.rest++ : (this.rest = 0), turn = (n: number) => rest < 2 || rest % 4 === n, fresh = turn(0), even = turn(1) || turn(3), odd = turn(2) || turn(0);
    if (fresh) this.shadowVP = mul(ortho(ex, ey, 8, 32), view);
    const { shadowVP } = this;
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    if (fresh) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 3);
      this.batch(P.shadow, f.draws, shadowVP, "shadow", false);
      this.batch(P.shadowCut, f.draws, shadowVP, "shadow", true);
      this.people(P.folkShadow, shadowVP, f);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    // The solid world, nearest things first, then sand, then the sky in whatever is left.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaa!.fb);
    gl.viewport(0, 0, this.w, this.h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.common(P.scene, f, shadowVP);
    this.batch(P.scene, f.draws, this.vp, "main", false);
    if (f.draws.some((d) => d.shards || d.ghost || (d.rise ?? 9) < 2)) {
      this.common(P.sceneCut, f, shadowVP);
      this.batch(P.sceneCut, f.draws, this.vp, "main", true);
    }
    this.common(P.folk, f, shadowVP);
    set1(P.folk, "uLit", f.dark);
    this.people(P.folk, this.vp, f);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.empty);
    if (f.vessel) {
      this.common(P.sand, f, shadowVP);
      set1(P.sand, "uZ", SAND_Z);
      gl.uniform4f(P.sand.u.uLevel ?? null, f.sand.low, f.sand.high, f.sand.flow, f.sand.slope);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    this.common(P.back, f, shadowVP);
    this.bind(P.back, 5, "uBackdrop", this.backdrop);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (f.vessel) {
      // Glints on the far wall of the glass.
      this.common(P.glassBack, f, shadowVP);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.bindVertexArray(this.glass.vao);
      gl.drawElements(gl.TRIANGLES, this.glass.count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(this.empty);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa!.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.fb);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    if (even) {
      this.common(P.ssao, f, shadowVP);
      this.bind(P.ssao, 6, "uDepth", this.scene.depth);
      gl.uniform2f(P.ssao.u.uTexel ?? null, 1 / this.w, 1 / this.h);
      this.full(this.occlusion);
    }
    if (odd) {
      this.common(P.fog, f, shadowVP);
      this.bind(P.fog, 6, "uDepth", this.scene.depth);
      gl.uniform1i(P.fog.u.uSteps ?? null, f.vessel ? [8, 12, 16][this.quality]! : 0);
      this.full(this.fog);
    }
    gl.useProgram(P.merge.p);
    this.bind(P.merge, 0, "uScene", this.scene.tex);
    this.bind(P.merge, 1, "uFog", this.fog.tex);
    this.bind(P.merge, 2, "uAoTex", this.occlusion.tex);
    this.bind(P.merge, 6, "uDepth", this.scene.depth);
    gl.uniform2f(P.merge.u.uTexel ?? null, 1 / this.fog.w, 1 / this.fog.h);
    gl.uniform2f(P.merge.u.uFine ?? null, 1 / this.occlusion.w, 1 / this.occlusion.h);
    set1(P.merge, "uNear", NEAR);
    set1(P.merge, "uFar", FAR);
    this.full({ ...this.mid, fb: this.pair });

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdr.fb);
    if (f.vessel) {
      // The near wall bends everything behind it.
      this.common(P.glass, f, shadowVP);
      this.bind(P.glass, 6, "uDepth", this.scene.depth);
      this.bind(P.glass, 7, "uScene", this.mid.tex);
      gl.uniform4fv(P.glass.u.uWounds ?? null, Array.from({ length: 3 }, (_, i) => f.wounds[i] ?? [0, 0, 0, 0]).flat());
      gl.bindVertexArray(this.glass.vao);
      gl.drawElements(gl.TRIANGLES, this.glass.count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(this.empty);
    }

    // The distance goes out of focus first, so that sparks flying in front of it stay sharp.
    const lens = (p: Program) => {
      this.bind(p, 6, "uDepth", this.scene.depth);
      set1(p, "uFocus", this.focus);
      set1(p, "uAperture", this.aperture);
      set1(p, "uNear", NEAR);
      set1(p, "uFar", FAR);
    };
    if (even) {
      gl.useProgram(P.bokeh.p);
      this.bind(P.bokeh, 0, "uTex", this.hdr.tex);
      gl.uniform2f(P.bokeh.u.uTexel ?? null, (this.h / 900) / this.w, (this.h / 900) / this.h);
      lens(P.bokeh);
      this.full(this.soft);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P.focus.p);
    this.bind(P.focus, 0, "uSoft", this.soft.tex);
    lens(P.focus);
    this.full(this.hdr);

    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (f.vessel && f.sand.flow > 0) {
      this.common(P.grain, f, shadowVP);
      this.bind(P.grain, 6, "uDepth", this.scene.depth);
      gl.bindVertexArray(this.empty);
      set1(P.grain, "uFlow", f.sand.flow);
      set1(P.grain, "uDrop", f.sand.drop);
      set1(P.grain, "uSpread", f.sand.spread);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, [900, 1800, 3000][this.quality]!);
    }
    if (f.spriteCount) {
      this.common(P.sprite, f, shadowVP);
      this.bind(P.sprite, 6, "uDepth", this.scene.depth);
      set1(P.sprite, "uZoom", 1 / Math.tan(this.fov / 2));
      gl.bindVertexArray(this.spriteVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
      gl.bufferData(gl.ARRAY_BUFFER, f.sprites.subarray(0, f.spriteCount * SPRITE_FLOATS), gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, f.spriteCount);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.empty);

    if (odd) {
      gl.useProgram(P.down.p);
      let src: Target = this.hdr;
      this.chain.forEach((t, i) => {
        this.bind(P.down, 0, "uTex", src.tex);
        // The first step may shrink by more than half; its samples spread to match.
        gl.uniform2f(P.down.u.uTexel ?? null, 0.5 / t.w, 0.5 / t.h);
        set1(P.down, "uFirst", i === 0 ? 1 : 0);
        this.full(t);
        src = t;
      });
      gl.useProgram(P.up.p);
      let acc = this.chain[this.chain.length - 1]!;
      for (let i = this.chain.length - 2; i >= 0; i--) {
        const out = this.ups[i]!;
        this.bind(P.up, 0, "uTex", this.chain[i]!.tex);
        gl.uniform2f(P.up.u.uTexel ?? null, 0, 0);
        set1(P.up, "uGain", 1);
        this.full(out);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        this.bind(P.up, 0, "uTex", acc.tex);
        gl.uniform2f(P.up.u.uTexel ?? null, 1 / acc.w, 1 / acc.h);
        set1(P.up, "uGain", 0.85);
        this.full(out);
        gl.disable(gl.BLEND);
        acc = out;
      }
    }

    const F = P.final, shocks = new Float32Array(12);
    gl.useProgram(F.p);
    this.bind(F, 0, "uTex", this.hdr.tex);
    this.bind(F, 1, "uBloom", (this.ups[0] ?? this.chain[0]!).tex);
    gl.uniform2f(F.u.uRes ?? null, this.w, this.h);
    // The more the browser has to stretch the picture afterwards, the harder it is sharpened first.
    set1(F, "uSharp", 0.3 + 0.35 * Math.min(1, (this.W * Math.min(2, devicePixelRatio || 1)) / this.w - 1));
    set1(F, "uTime", this.time);
    set1(F, "uHit", f.hit);
    set1(F, "uFade", f.fade);
    set1(F, "uGain", f.light.gain);
    set1(F, "uChill", f.chill);
    f.shocks.slice(-3).forEach((s, i) => shocks.set(s, i * 4));
    gl.uniform4fv(F.u.uShock ?? null, shocks);
    gl.uniform3fv(F.u.uTintHi ?? null, f.light.hi);
    gl.uniform3fv(F.u.uTintLo ?? null, f.light.lo);
    this.full(null);
  }
}
