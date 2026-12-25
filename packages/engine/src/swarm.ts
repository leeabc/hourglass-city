/**
 * Particles by the hundred thousand. The page only says where a burst goes off, and the graphics chip does the rest. With WebGPU it remembers
 * every grain, moves it on and lets it bounce off the world. WebGL2 has no memory for that, so there the way of a grain is a formula of its
 * number and its age: it looks the same, but flies through everything.
 */
import { Block } from "./gpu/reflect.ts";
import type { Shader } from "./gpu/reflect.ts";
import type { Buffer, Gpu, Pass, Pipeline, Resource } from "./gpu/types.ts";
import type { P3 } from "./math.ts";
import { DEPTH, FRAME, HEAD, library } from "./shaders.ts";

/** Many grains let go at once. Lengths are in the scene's units, times in seconds. */
export interface Burst {
  at: P3;
  /** How many, on a machine that can take them all. */
  n: number;
  /** How far around `at` they start. */
  spread?: number;
  /** Which way they fly, and how far to either side of it: pi is every way. */
  way?: readonly [x: number, y: number];
  cone?: number;
  /** Speed towards and away from the viewer, as a share of the rest. */
  depth?: number;
  /** They share this many ways between them, and so draw lines through the air. Each finds its own if there is no number. */
  rays?: number;
  slow: number;
  fast: number;
  life: number;
  /** They range from the first colour to the second; along a ray the second is at its tip. */
  c: P3;
  to?: P3;
  size: number;
  /** Share of gravity they feel, and of their speed that the air takes each second. */
  weight?: number;
  drag?: number;
  /** Share of their speed they keep when they hit something. Those without fly through everything. */
  bounce?: number;
  /** 1 for sand, which daylight falls on and which hides what is behind it; 0 for light, which only adds to it. */
  solid?: number;
}

const KEPT = "struct Grain { p: vec4f, v: vec4f, c: vec4f, k: vec4f } /* place, age; speed, life; colour, size; weight, drag, bounce, solidity */";
const GRAIN = `${KEPT}
/* Chance without patterns, one number after another. */
var<private> dice: u32;
fn roll() -> f32 { dice = dice * 747796405u + 2891336453u; let w = ((dice >> ((dice >> 28u) + 4u)) ^ dice) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.; }
`;
const STORE = "@group(0) @binding(9) var<storage, read_write> S: array<Grain>;";
/** How each grain of a burst sets out. */
const BORN = `
struct Burst { at: vec3f, spread: f32, way: vec2f, cone: f32, depth: f32, c: vec3f, slow: f32, to: vec3f, fast: f32, k: vec4f, g: vec3f, age: f32, life: f32, size: f32, rays: f32, first: u32, count: u32, seed: u32 }
@group(1) @binding(8) var<uniform> U: Burst;
fn born(i: u32) -> Grain { dice = (i + 1u) * 1973u + U.seed * 9277u; roll();
  let ray = floor(roll() * U.rays) + .5; let side = select(roll(), fract(ray * .618034 + f32(U.seed % 97u)), U.rays > 0.) * 2. - 1.; let z = (select(roll(), ray / max(U.rays, 1.), U.rays > 0.) * 2. - 1.) * U.depth;
  let a = side * U.cone; let w = vec3f(vec2f(cos(a) * U.way.x - sin(a) * U.way.y, sin(a) * U.way.x + cos(a) * U.way.y) * sqrt(1. - z * z), z); let far = sqrt(roll()); let speed = mix(U.slow, U.fast, far);
  let b = roll() * 6.28319; let r = sqrt(roll()) * U.spread; let at = U.at + vec3f(cos(b) * r, sin(b) * r, (roll() - .5) * U.spread);
  return Grain(vec4f(at, 0.), vec4f(w * speed, U.life * (.45 + .55 * roll())), vec4f(mix(U.c, U.to, select(roll(), far * far * far, U.rays > 0.)), U.size * (.55 + .75 * roll())), U.k); }`;
const SPAWN = `${GRAIN}${STORE}${BORN}
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) { if (g.x < U.count) { S[(U.first + g.x) % arrayLength(&S)] = born(g.x); } }`;
const DRIFT = (world: string) => `${GRAIN}${STORE}
struct Step { g: vec3f, dt: f32, time: f32, first: u32, count: u32 }
@group(0) @binding(0) var<uniform> U: Step;
${world}
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) { if (g.x >= U.count) { return; } let i = (U.first + g.x) % arrayLength(&S); var q = S[i]; if (q.p.w >= q.v.w) { return; } dice = i * 7919u + u32(U.time * 6000.);
  var p = q.p.xyz; var v = (q.v.xyz + U.g * q.k.x * 9. * U.dt) * exp(-q.k.y * U.dt);
  /* The air is never quite still. */
  v += sin(p.yzx * 3.1 + U.time * 1.7 + f32(i % 97u)) * .22 * U.dt * q.k.y; p += v * U.dt; if (q.k.z > 0.) { meet(&p, &v, q.k.z); }
  S[i].p = vec4f(p, q.p.w + U.dt); S[i].v = vec4f(v, q.v.w); }`;
/** One corner of one grain. */
const SPECK = `
struct V { @builtin(position) at: vec4f, @location(0) q: vec2f, @location(1) c: vec4f }
fn speck(i: u32, n: u32, g: Grain) -> V { let p = g.p; let v = g.v; let c = g.c; let k = g.k; let old = p.w / max(v.w, 1e-4); if (old >= 1. || v.w <= 0.) { return V(vec4f(2., 2., 2., 1.), vec2f(0.), vec4f(0.)); }
  /* Whatever is fast is drawn out along its way. */
  let head = F.vp * vec4f(p.xyz, 1.); let tail = F.vp * vec4f(p.xyz - v.xyz * .02, 1.); let wide = vec2f(F.view.y / F.view.x, 1.); let d = (head.xy / head.w - tail.xy / tail.w) / wide; let l = length(d); let way = select(vec2f(0., 1.), d / max(l, 1e-6), l > 1e-5); let q = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  /* Never thinner than a pixel: what is smaller grows dimmer instead. */
  let real = c.w * F.zoom / head.w * (1. - old * old * .6); let r = max(real, 1.1 / F.res.y); let x = vec2f(way.y, -way.x) * q.x * r + way * q.y * (r + l * .5);
  /* A burst starts as a crowd in one spot, which must not add up to a white ball: grains of light reach their strength on the way. */
  let blink = mix((.55 + .45 * sin(F.time * 13. + f32(n) * 2.4)) * min(1., .04 + p.w * p.w * 7.), 1., k.w); return V(vec4f((head.xy / head.w + x * wide - way * l * .5 * wide) * head.w, head.zw), q, vec4f(c.rgb * mix(vec3f(1.), F.keyCol * .12 + F.ambUp * .6 + .04, k.w), k.w) * min(1., sq(real / r)) * min(1., (1. - old) * 2.5) * blink); }
@fragment fn fs(v: V) -> @location(0) vec4f { if (v.at.z > textureLoad(depth, vec2i(v.at.xy), 0).r) { discard; } return v.c * exp(-dot(v.q, v.q) * 2.6); }`;
const SHOW = `${HEAD}${FRAME}${DEPTH}${KEPT}${SPECK}
@group(1) @binding(9) var<storage, read> S: array<Grain>;
struct Range { first: u32 }
@group(1) @binding(8) var<uniform> R: Range;
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) nth: u32) -> V { let n = (R.first + nth) % arrayLength(&S); return speck(i, n, S[n]); }`;
/** What DRIFT does step by step, all at once. */
const TRACE = `${HEAD}${FRAME}${DEPTH}${GRAIN}${BORN}${SPECK}
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> V { var g = born(n); let t = U.age; let k = max(g.k.y, .02); let e = exp(-k * t); let gone = (1. - e) / k; let fall = U.g * g.k.x * 9. / k;
  g.p = vec4f(g.p.xyz + g.v.xyz * gone + fall * (t - gone), t); g.v = vec4f(g.v.xyz * e + fall * (1. - e), g.v.w); return speck(i, n, g); }`;
/** Shaders of a swarm. `world` has to define `fn meet(p: ptr<function, vec3f>, v: ptr<function, vec3f>, bounce: f32)`, which keeps grains out of things. */
export const swarmShaders = (world: string) => library({ spawn: SPAWN, drift: DRIFT(world), show: SHOW, trace: TRACE });

/** Bytes of one grain. */
const GRAIN_SIZE = 64;
/** Without a store every burst is a draw of its own, which fewer grains than this are not worth. */
const FEW = 80;

export class Swarm {
  /** Share of the grains asked for that this machine is given. */
  share = 1;
  /** Where the chip remembers grains, and what it does with them there. */
  private store: { grains: Buffer; spawn: Pipeline; drift: Pipeline; show: Pipeline; step: Block; range: Block } | null = null;
  private trace: Pipeline | null = null;
  private queue: Burst[] = [];
  /** Bursts still in the air, oldest first. Their grains lie one after another in a ring, so whatever lives is in one stretch of it. */
  private live: { n: number; since: number; until: number; block: Block }[] = [];
  /** Where that stretch begins, and how many grains it has. */
  private first = 0;
  count = 0;
  private now = 0;

  constructor(gpu: Gpu, private shaders: Record<"spawn" | "drift" | "show" | "trace", Shader>, private room: number) {
    const drawn = { targets: ["hdr"], blend: "over", strip: true } as const;
    if (gpu.kind === "webgl2") this.trace = gpu.pipeline({ shader: shaders.trace, ...drawn });
    else this.store = {
      grains: gpu.buffer("storage", room * GRAIN_SIZE), spawn: gpu.pipeline({ shader: shaders.spawn }), drift: gpu.pipeline({ shader: shaders.drift }), show: gpu.pipeline({ shader: shaders.show, ...drawn }),
      step: new Block(shaders.drift.structs.get("Step")!), range: new Block(shaders.show.structs.get("Range")!),
    };
  }
  emit(b: Burst) {
    if (this.queue.length < 64) this.queue.push(b);
  }
  /** Forgets every grain. */
  clear() {
    this.queue.length = this.live.length = this.count = 0;
  }
  /** Gives up the oldest burst. */
  private drop() {
    const { n } = this.live.shift()!;
    this.first = (this.first + n) % this.room;
    this.count -= n;
  }
  /** Moves everything on, before the first pass of a frame. `world` binds whatever `meet` asks for. */
  advance(g: Gpu, dt: number, gravity: P3, world: Record<string, Block | Resource>) {
    this.now += dt;
    while (this.live[0] && this.live[0].until <= this.now) this.drop();
    const { store } = this;
    for (const b of this.queue) {
      const n = Math.min(this.room >> 1, Math.round(b.n * this.share));
      if (n < (store ? 1 : FEW)) continue;
      while (this.count + n > this.room) this.drop();
      const u = new Block(this.shaders.trace.structs.get("Burst")!);
      u.set("at", b.at).set("spread", b.spread ?? 0.05).set("way", b.way ?? [0, 1]).set("cone", b.cone ?? Math.PI).set("depth", b.depth ?? 0.4).set("c", b.c).set("to", b.to ?? b.c).set("slow", b.slow).set("fast", b.fast).set("life", b.life).set("size", b.size).set("rays", b.rays ?? 0);
      u.set("k", [b.weight ?? 0, b.drag ?? 0, b.bounce ?? 0, b.solid ?? 0]).set("first", (this.first + this.count) % this.room).set("count", n).set("seed", (Math.random() * 1e9) | 0);
      if (store) g.compute(store.spawn, { S: store.grains, U: u }, [Math.ceil(n / 64)]);
      this.live.push({ n, since: this.now, until: this.now + b.life, block: u });
      this.count += n;
    }
    this.queue.length = 0;
    if (!store) for (const b of this.live) b.block.set("age", this.now - b.since).set("g", gravity);
    else if (this.count) g.compute(store.drift, { ...world, S: store.grains, U: store.step.set("g", gravity).set("dt", dt).set("time", this.now).set("first", this.first).set("count", this.count) }, [Math.ceil(this.count / 64)]);
  }
  /** Draws them onto the picture. The pass has to know the frame and the depth. */
  draw(p: Pass) {
    if (!this.count) return;
    if (this.store) p.use(this.store.show).bind("S", this.store.grains).push("R", this.store.range.set("first", this.first)).draw(4, this.count);
    else for (const { n, block } of this.live) p.use(this.trace!).push("U", block).draw(4, n);
  }
}
