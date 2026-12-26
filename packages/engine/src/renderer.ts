/**
 * Draws a scene: shadows, solid things with many samples per pixel, occlusion, mist, lens blur, sprites, bloom and grade.
 * A game extends it and fills in what is its own: `shadows`, `solids`, `haze`, `panes` and `air` are called at the right moments.
 */
import { Crew } from "./crew.ts";
import { Block } from "./gpu/reflect.ts";
import type { Buffer, Gpu, Pass, Pipeline, Texture, VertexLayout } from "./gpu/types.ts";
import { CUTS, MAX_MATS, MAX_PARTS, STRIDE, T } from "./kit.ts";
import type { MeshData, Model, Sight } from "./kit.ts";
import { ident, invert, lookAt, mul, ortho, perspective, rgb } from "./math.ts";
import type { M4, P3 } from "./math.ts";
import { ENGINE } from "./shaders.ts";

/** The hour of the day as light: the sky's colours, clouds in and out of the sun, and what falls on the scene. */
export interface Light {
  zenith: P3; horizon: P3; nadir: P3;
  /** Glow around the sun, and how clouds look in and out of the light. */
  glare: P3; cloudLit: P3; cloudDark: P3;
  /** Direct light, sky light from above and below, and a soft lamp by the camera. */
  key: P3; up: P3; down: P3; fill: P3;
  /** 1 when clouds are lit from the side. */
  low: number;
  stars: number; sun: number; moon: number;
  mist: number; gain: number;
  /** Tints of bright and dark places. */
  hi: P3; lo: P3;
}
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
export interface Scene {
  light: Light;
  /** Directions in the world, and the turn that takes the scene's space into it. */
  sun: P3;
  moon: P3;
  spin: Float32Array;
  /** Main light and up, already in the scene's space. */
  key: P3;
  up: P3;
  draws: Draw[];
  sprites: Float32Array;
  spriteCount: number;
  /** Light of the windows, one RGBA texel per cell of an 11 by 11 board. */
  glow: Float32Array;
  /** Waves that bend the picture: place from the top left in 0..1, radius, strength. */
  shocks: [number, number, number, number][];
  /** How far a blow splits the colours, how much of the picture shows (1 is all of it), and how far the colours have drained. */
  hit: number;
  fade: number;
  chill: number;
  /** What has changed since the last picture: next to nothing, some of it, or everything. */
  motion: "none" | "some" | "cut";
}

export interface Mesh { vertices: Buffer; index: Buffer; count: number; cuts: number[]; paint: Block; open: Texture; thin: boolean }

const NEAR = 0.8, FAR = 90, GLOW = 11, MAX_SPRITES = 4096;
export const SPRITE_FLOATS = 12;
/** Samples per pixel that solid things are drawn with. WebGPU knows no other number. */
export const MANY = 4;
/** Where a body comes apart: one seed per shard. */
export const SEEDS: P3[] = [[-0.3, -0.35, 0.15], [0.3, -0.38, -0.1], [0.02, -0.3, 0.3], [-0.05, -0.2, -0.3], [-0.36, -0.02, -0.12], [0.36, 0.0, 0.16], [-0.12, 0.05, 0.28], [0.12, 0.02, -0.26], [-0.26, 0.32, 0.18], [0.28, 0.34, 0.1], [0.02, 0.3, -0.2], [0.0, 0.42, 0.2]];
/** How the vertices of a model are laid out. */
export const MESH: VertexLayout = { stride: STRIDE, attributes: [[0, "float32x3", 0], [1, "snorm8x4", 12], [2, "unorm16x2", 16], [3, "unorm8x4", 20]] };
const SPARK: VertexLayout = { stride: SPRITE_FLOATS * 4, instanced: true, attributes: [[0, "float32x4", 0], [1, "float32x4", 16], [2, "float32x4", 32]] };
const STILL = new Float32Array(MAX_PARTS * 16), WHITE: P3 = [1, 1, 1], BLACK: P3 = [0, 0, 0];
for (let i = 0; i < MAX_PARTS; i++) STILL.set(ident(), i * 16);

export class Renderer {
  W = 1; H = 1;
  w = 1; h = 1;
  eye: P3 = [0, 0, 26];
  target: P3 = [0, 0, 0];
  roll = 0;
  fov = 0.42;
  vp: M4 = ident();
  /** Half the size of the box around the origin that has shadows. */
  bounds: P3 = [5, 5, 2];
  /** Distance in focus, and how quickly things blur away from it. */
  focus = 26;
  aperture = 0.5;
  /** 0 low, 1 medium, 2 high. */
  quality: 0 | 1 | 2 = 2;
  /** Most pixels to draw, however many the screen has. */
  budget = 2.4e6;
  time = 0;
  readonly meshes = new Map<string, Mesh>();

  protected noise!: Texture;
  protected crack!: Texture;
  /** Filled by the game before the first picture. */
  protected clouds: Texture;
  protected glow: Texture;
  protected shadowMap: Texture;
  /** The scene once its samples are averaged, and its depth. */
  protected resolved!: Texture;
  protected depth!: Texture;
  /** Two copies of the picture before anything transparent: one to look through glass at, one to draw on. */
  protected mid!: Texture;
  protected hdr!: Texture;
  protected mist!: Texture;
  protected crew: Crew;
  private msaa: { color: Texture; depth: Texture } | null = null;
  private hush!: Texture;
  private soft!: Texture;
  private chain: Texture[] = [];
  private ups: Texture[] = [];
  private asked = new Map<string, Promise<void>>();
  private sparks: Buffer;
  private pipes: Record<"scene" | "sceneThin" | "cut" | "caster" | "casterThin" | "casterCut" | "ssao" | "merge" | "bokeh" | "focus" | "down" | "up" | "add" | "final" | "sprite", Pipeline>;
  private frame = new Block(ENGINE.scene.structs.get("Frame")!);
  private sunView = new Block(ENGINE.scene.structs.get("Frame")!);
  private body = new Block(ENGINE.scene.structs.get("Body")!);
  private shards = new Block(ENGINE.sceneCut.structs.get("Shards")!);
  private lens = new Block(ENGINE.bokeh.structs.get("Lens")!);
  private step = new Block(ENGINE.down.structs.get("Step")!);
  private look = new Block(ENGINE.final.structs.get("Look")!);
  /** The light's view when the shadow map was last drawn. */
  private shadowVP: M4 = ident();
  /** Frames since anything moved. */
  private rest = 0;
  /** Nothing is left from the last picture that this one could use. */
  stale = true;
  /** The model asked for last to be looked at closely. */
  private near: string | null = null;

  /**
   * `sight` is for small screens. It says how models are looked at, so that they are built with no more detail than can be seen there,
   * whatever is soft about the picture is drawn smaller, and only half as many pictures are drawn a second.
   */
  constructor(readonly gpu: Gpu, worker: string, private models: Record<string, Model>, private sight?: Sight) {
    const solid = { buffers: [MESH], targets: ["hdr"], depth: { write: true, test: true }, samples: MANY } as const, caster = { buffers: [MESH], fs: null, depth: { write: true, test: true, bias: [3, 1.5] } } as const, E = ENGINE;
    this.pipes = {
      scene: gpu.pipeline({ shader: E.scene, ...solid, cull: true }), sceneThin: gpu.pipeline({ shader: E.scene, ...solid }), cut: gpu.pipeline({ shader: E.sceneCut, ...solid }),
      caster: gpu.pipeline({ shader: E.caster, ...caster, cull: true }), casterThin: gpu.pipeline({ shader: E.caster, ...caster }), casterCut: gpu.pipeline({ shader: E.casterCut, ...caster, fs: "hollow" }),
      ssao: gpu.pipeline({ shader: E.ssao, targets: ["r8"] }), merge: gpu.pipeline({ shader: E.merge, targets: ["hdr", "hdr"] }), bokeh: gpu.pipeline({ shader: E.bokeh, targets: ["rgba16f"] }), focus: gpu.pipeline({ shader: E.focus, targets: ["hdr"], blend: "mix" }),
      down: gpu.pipeline({ shader: E.down, targets: ["hdr"] }), up: gpu.pipeline({ shader: E.up, targets: ["hdr"] }), add: gpu.pipeline({ shader: E.up, targets: ["hdr"], blend: "add" }), final: gpu.pipeline({ shader: E.final, targets: ["screen"] }),
      sprite: gpu.pipeline({ shader: E.sprite, buffers: [SPARK], targets: ["hdr"], blend: "over", strip: true }),
    };
    this.shards.set("seeds", SEEDS.flatMap((s) => [...s, 0]));
    this.body.set("parts", STILL);
    const side = sight ? 1024 : 2048;
    this.shadowMap = gpu.texture({ size: [side, side], format: "depth", filter: "compare" });
    this.glow = gpu.texture({ size: [GLOW, GLOW], format: "rgba16f" });
    this.clouds = gpu.texture({ size: [192, 192], format: "rgba8", dim: "cube", mips: true });
    this.sparks = gpu.buffer("vertex", MAX_SPRITES * SPRITE_FLOATS * 4);
    this.crew = new Crew(worker);
  }
  /** Drawn for a small screen. */
  get small() {
    return !!this.sight;
  }
  /** True while models are still being built. */
  get busy() {
    return this.crew.busy;
  }

  // ---- resources ----

  /** Noise for the shaders. Nothing can be drawn before it is there. */
  protected async volumes() {
    const make = async (name: string) => this.gpu.texture({ size: [64, 64, 64], format: "rgba8", dim: "3d", mips: true, repeat: true, data: await this.crew.ask<Uint8Array>({ key: name, name }, true) });
    [this.noise, this.crack] = await Promise.all([make("#fbm"), make("#crack")]);
  }
  /** Builds a model in a worker once; `now` moves it to the front of the line. */
  load(name: string, now = false): Promise<void> {
    return this.make(name, name, now, this.sight);
  }
  private make(key: string, name: string, now: boolean, sight?: Sight): Promise<void> {
    const old = this.asked.get(key);
    if (old) {
      if (now) this.crew.hurry(key);
      return old;
    }
    const job = this.crew.ask({ key, name, sight }, now).then((d) => this.upload(key, name, d));
    this.asked.set(key, job);
    return job;
  }
  /** The mesh to draw where a model fills the screen. Until the one with all its detail is there, that is the usual one. */
  closeup(name: string): string {
    const key = `${name} close`;
    if (!this.sight) return name;
    if (this.near !== key) {
      // They are large, so there is only ever one.
      if (this.near) this.forget(this.near);
      this.near = key;
      void this.make(key, name, true).then(() => this.near !== key && this.forget(key));
    }
    return this.meshes.has(key) ? key : name;
  }
  private forget(key: string) {
    const m = this.meshes.get(key);
    // One that is still being built is let go of as soon as it arrives.
    if (!m) return;
    for (const r of [m.vertices, m.index, m.open]) this.gpu.drop(r);
    this.meshes.delete(key);
    this.asked.delete(key);
  }
  protected upload(key: string, name: string, d: MeshData) {
    const { gpu } = this, paint = new Block(ENGINE.scene.structs.get("Paint")!), mats = Object.values(this.models[name]!.mats), a = new Float32Array(MAX_MATS * 4), b = new Float32Array(MAX_MATS * 4);
    mats.forEach((m, i) => {
      a.set([...rgb(m.c), m.r], i * 4);
      b.set([m.m ?? 0, m.t, m.g ?? 1, m.s ?? 1], i * 4);
    });
    paint.set("a", a).set("b", b).set("aoMin", d.min).set("aoSize", [d.max[0] - d.min[0], d.max[1] - d.min[1], d.max[2] - d.min[2]]);
    this.meshes.set(key, {
      vertices: gpu.buffer("vertex", new Uint8Array(d.verts)), index: gpu.buffer("index", d.index), count: d.index.length, cuts: d.cuts, paint,
      open: gpu.texture({ size: d.aoSize, format: "rgba8", dim: "3d", data: d.ao }), thin: mats.some((m) => m.t === T.leaf || m.t === T.canvas),
    });
  }

  /** Pixels to each point of the screen, as far as anyone can tell them apart. A screen in the hand is looked at from closer by. */
  get density() {
    return Math.min(this.sight ? 3 : 2, devicePixelRatio || 1);
  }
  resize(W: number, H: number) {
    this.W = W;
    this.H = H;
    const { gpu } = this, dpr = Math.min(this.density, Math.sqrt(this.budget / (W * H))), w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr));
    this.stale = true;
    if (w === this.w && h === this.h && this.msaa) return this.aim();
    this.w = w;
    this.h = h;
    gpu.resize(w, h);
    if (this.msaa) for (const t of [this.msaa.color, this.msaa.depth, this.resolved, this.depth, this.mid, this.hdr, this.mist, this.hush, this.soft, ...this.chain, ...this.ups]) gpu.drop(t);
    // Few samples do where pixels are small.
    const size = [w, h] as const, samples = gpu.kind === "webgpu" || (this.quality && dpr < 1.3 && !this.sight) ? MANY : 2, hdr = () => gpu.texture({ size, format: "hdr" });
    this.msaa = { color: gpu.texture({ size, format: "hdr", samples }), depth: gpu.texture({ size, format: "depth", samples }) };
    this.resolved = hdr();
    this.depth = gpu.texture({ size, format: "depth", filter: "nearest" });
    this.mid = hdr();
    this.hdr = hdr();
    // Mist, occlusion, blur and bloom are soft by nature: they keep one size however sharp the picture is.
    const small = (pixels: number): [number, number] => {
      const k = Math.min(this.sight ? 0.36 : 0.5, Math.sqrt(pixels / (w * h)));
      return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))];
    };
    this.mist = gpu.texture({ size: small(0.3e6), format: "rgba16f" });
    this.hush = gpu.texture({ size: small(0.6e6), format: "r8" });
    this.soft = gpu.texture({ size: small(0.45e6), format: "rgba16f" });
    this.chain = [];
    this.ups = [];
    for (let i = 0, [a, b] = small(0.4e6); i < 5 && Math.min(a, b) > 6; i++, a >>= 1, b >>= 1) {
      this.chain.push(gpu.texture({ size: [a, b], format: "hdr" }));
      if (i) this.ups.push(gpu.texture({ size: [this.chain[i - 1]!.w, this.chain[i - 1]!.h], format: "hdr" }));
    }
    this.aim();
  }
  /** Fewer pixels than this look soft: one for every point of a big window, more for a small one, never more than the screen has. */
  get floor() {
    const points = this.W * this.H;
    return Math.min(points * Math.min(2, devicePixelRatio || 1) ** 2, Math.max(2.4e6, Math.min(3.6e6, points)));
  }

  // ---- camera ----

  aim() {
    this.vp = mul(perspective(this.fov, this.W / this.H, NEAR, FAR), lookAt(this.eye, this.target, [Math.sin(this.roll), Math.cos(this.roll), 0]));
  }
  /** The scene's space to CSS pixels, plus distance along the view. */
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
    const a = at(0), b = at(1), t = (a[2] - depth) / (a[2] - b[2]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, depth];
  }

  // ---- what a game adds ----

  /** Lets the chip do sums before anything is drawn. */
  protected sums(_g: Gpu) {}
  /** Casts further shadows. */
  protected shadows(_p: Pass) {}
  /** Draws further solid things, and at last whatever is behind everything. */
  protected solids(_p: Pass) {}
  /** Fills `mist` with light scattered on the way (rgb) and how much gets through (a). */
  protected haze(_p: Pass) {}
  /** Draws glass and the like onto the picture; `mid` is what lies behind. */
  protected panes(_p: Pass) {}
  /** Draws loose things in the air, before the sprites. */
  protected air(_p: Pass) {}

  // ---- drawing ----

  /** Gives a pass what most shaders ask for. */
  protected known(p: Pass, view = this.frame) {
    return p.push("F", view).bind("noise", this.noise).bind("crack", this.crack).bind("clouds", this.clouds).bind("glow", this.glow).bind("shade_map", this.shadowMap);
  }
  private describe(s: Scene) {
    const { light: l } = s, f = this.frame;
    f.set("vp", this.vp).set("inv", invert(this.vp)).set("shadowVP", this.shadowVP).set("spin", s.spin);
    f.set("sunW", s.sun).set("moonW", s.moon).set("zenith", l.zenith).set("horizon", l.horizon).set("nadir", l.nadir).set("glare", l.glare).set("cloudLit", l.cloudLit).set("cloudDark", l.cloudDark);
    f.set("key", s.key).set("keyCol", l.key).set("ambUp", l.up).set("ambDown", l.down).set("fill", l.fill).set("up", s.up).set("eye", this.eye);
    f.set("low", l.low).set("stars", l.stars).set("sunDisc", l.sun).set("moonDisc", l.moon).set("mist", l.mist).set("time", this.time).set("near", NEAR).set("far", FAR).set("zoom", 1 / Math.tan(this.fov / 2));
    f.set("res", [this.w, this.h]).set("view", [this.W, this.H]);
  }
  /** Draws either the whole things or the cut ones: half built, in pieces, or mere blueprints. */
  private batch(p: Pass, draws: readonly Draw[], shadow: boolean) {
    // Pieces smaller than about a pixel are left out, and shadows can do without anything finer than the map resolves well.
    const pixel = (2 * Math.tan(this.fov / 2) * this.eye[2]) / this.h, least = shadow ? 70 / this.shadowMap.w : pixel * (this.sight ? 1.9 : 1.4), fine = CUTS.findLastIndex((c) => c <= least), { body, pipes } = this;
    let last = "", whole = true;
    // The shards of whatever is not in pieces are never looked at, but something has to be there.
    p.push("S", this.shards);
    for (const cut of [false, true]) for (const d of draws) {
      const m = this.meshes.get(d.mesh);
      if (!m || cut !== !!(d.shards || d.ghost || (d.rise ?? 9) < 2) || (shadow && d.ghost)) continue;
      p.use(shadow ? (cut ? pipes.casterCut : m.thin ? pipes.casterThin : pipes.caster) : cut ? pipes.cut : m.thin ? pipes.sceneThin : pipes.scene);
      if (d.mesh !== last) {
        p.mesh([m.vertices], m.index);
        if (!shadow) p.push("P", m.paint).bind("open", m.open);
        last = d.mesh;
      }
      body.set("model", d.model).set("breaks", d.shards ? 1 : 0).set("rise", d.rise ?? 9);
      // Most things have no moving parts, and need not say so again and again.
      if (d.parts || !whole) body.set("parts", d.parts ?? STILL);
      whole = !d.parts;
      if (!shadow) body.set("lit", d.lit ?? 0).set("ghost", d.ghost ?? 0).set("tint", d.tint ?? WHITE).set("flash", d.flash ?? BLACK).set("rim", d.rim ?? BLACK);
      p.push("B", body);
      if (d.shards) p.push("S", this.shards.set("m", d.shards));
      p.draw(fine < 0 ? m.count : m.cuts[fine]!);
    }
    body.set("parts", STILL);
  }

  protected draw(s: Scene) {
    const { gpu, pipes, frame, lens, step } = this;
    if (s.spriteCount) gpu.write(this.sparks, s.sprites.subarray(0, s.spriteCount * SPRITE_FLOATS));
    gpu.fill(this.glow, s.glow);
    // The shadow map is just large enough for the scene from wherever the light stands.
    const K = s.key, view = lookAt([K[0] * 20, K[1] * 20, K[2] * 20], [0, 0, 0], Math.abs(K[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]), [bx, by, bz] = this.bounds, reach = (r: number) => Math.abs(view[r]!) * bx + Math.abs(view[r + 4]!) * by + Math.abs(view[r + 8]!) * bz;
    // A scene at rest changes so slowly that everything soft about it can take turns. Where half as many pictures are drawn, shadows wait for half as many.
    const rest = s.motion === "none" ? this.rest++ : (this.rest = 0), all = this.stale || s.motion === "cut" || rest < 2;
    const fresh = all || rest % (this.sight ? 2 : 4) === 0, even = all || rest % 2 === 1, odd = all || rest % 2 === 0;
    this.stale = s.motion === "cut";
    if (fresh) this.shadowVP = mul(ortho(reach(0), reach(1), 8, 32), view);
    this.describe(s);
    lens.set("focus", this.focus).set("aperture", this.aperture).set("texel", [this.h / 900 / this.w, 1 / 900]);
    gpu.frame((g) => {
      this.sums(g);
      if (fresh) {
        this.sunView.copy(frame).set("vp", this.shadowVP);
        g.pass({ depth: { tex: this.shadowMap, clear: true } }, (p) => {
          this.known(p, this.sunView);
          this.batch(p, s.draws, true);
          this.shadows(p);
        });
      }
      // The solid world, nearest things first, then the sky in whatever is left.
      g.pass({ color: [{ tex: this.msaa!.color, clear: true, resolve: this.resolved }], depth: { tex: this.msaa!.depth, clear: true, resolve: this.depth } }, (p) => {
        this.known(p);
        this.batch(p, s.draws, false);
        this.solids(p);
      });
      if (even) g.pass({ color: [{ tex: this.hush }] }, (p) => p.use(pipes.ssao).push("F", frame).bind("depth", this.depth).draw(3));
      if (odd) g.pass({ color: [{ tex: this.mist, clear: true }] }, (p) => this.haze(this.known(p).bind("depth", this.depth)));
      g.pass({ color: [{ tex: this.mid }, { tex: this.hdr }] }, (p) => p.use(pipes.merge).push("F", frame).bind("scene", this.resolved).bind("mist", this.mist).bind("hush", this.hush).bind("depth", this.depth).draw(3));
      const panes = (p: Pass) => this.panes(this.known(p).bind("depth", this.depth).bind("scene", this.mid)), blur = even && this.quality;
      if (blur) {
        g.pass({ color: [{ tex: this.hdr }] }, panes);
        g.pass({ color: [{ tex: this.soft }] }, (p) => p.use(pipes.bokeh).push("F", frame).push("L", lens).bind("tex", this.hdr).bind("depth", this.depth).draw(3));
      }
      g.pass({ color: [{ tex: this.hdr }] }, (p) => {
        // Every pass moves the whole picture in and out of the chip's own memory, so glass gets one of its own only if the blur has to see it.
        if (blur) this.known(p).bind("depth", this.depth);
        else panes(p), p.mesh([]);
        // The distance goes out of focus first, so that sparks flying in front of it stay sharp.
        if (this.quality) p.use(pipes.focus).push("L", lens).bind("tex", this.soft).draw(3);
        this.air(p);
        if (s.spriteCount) p.use(pipes.sprite).mesh([this.sparks]).draw(4, s.spriteCount);
      });
      if (odd) this.bloom(g, step);
      // The more the browser has to stretch the picture afterwards, the harder it is sharpened first.
      const shocks = new Float32Array(12), sharp = 0.3 + 0.35 * Math.min(1, (this.W * this.density) / this.w - 1);
      s.shocks.slice(-3).forEach((k, i) => shocks.set(k, i * 4));
      this.look.set("res", [this.w, this.h]).set("time", this.time).set("hit", s.hit).set("fade", s.fade).set("chill", s.chill).set("gain", s.light.gain).set("tintHi", s.light.hi).set("tintLo", s.light.lo).set("sharp", sharp).set("shock", shocks);
      g.pass({ color: [{ tex: g.screen, clear: true }] }, (p) => p.use(pipes.final).push("K", this.look).bind("tex", this.hdr).bind("bloom", this.ups[0] ?? this.chain[0]!).draw(3));
    });
  }
  private bloom(g: Gpu, step: Block) {
    const { pipes, chain, ups } = this;
    chain.forEach((t, i) => g.pass({ color: [{ tex: t }] }, (p) => p.use(pipes.down).push("Q", step.set("texel", [0.5 / t.w, 0.5 / t.h]).set("gain", 1).set("first", i ? 0 : 1)).bind("tex", i ? chain[i - 1]! : this.hdr).draw(3)));
    for (let i = chain.length - 2, acc = chain.at(-1)!; i >= 0; acc = ups[i]!, i--) {
      const from = acc;
      g.pass({ color: [{ tex: ups[i]! }] }, (p) => {
        p.use(pipes.up).push("Q", step.set("texel", [0, 0]).set("gain", 1)).bind("tex", chain[i]!).draw(3);
        p.use(pipes.add).push("Q", step.set("texel", [1 / from.w, 1 / from.h]).set("gain", 0.85)).bind("tex", from).draw(3);
      });
    }
  }
}
