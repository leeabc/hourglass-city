/** The engine as this city uses it: with a sky full of clouds, a vessel of glass, sand, mist and people. */
import { Block, MANY, MESH, Renderer, Swarm } from "@leeabc/engine";
import type { Buffer, Gpu, MeshData, Pass, Pipeline, Scene, Sight, Texture, VertexLayout } from "@leeabc/engine";
import { norm } from "@leeabc/engine/math";
import type { P3 } from "@leeabc/engine/math";
import { SAND_Z, vessel } from "./glass.ts";
import { MODELS } from "./models.ts";
import { JOBS, WEARERS } from "./models/scenery.ts";
import { BACKDROP, GRAINS, OWN } from "./shaders.ts";

export type { Draw } from "@leeabc/engine";
export interface Frame extends Scene {
  folk: Float32Array;
  folkCount: number;
  sand: { low: number; high: number; flow: number; slope: number; g: [number, number]; drop: number; spread: number };
  wounds: [number, number, number, number][];
  /** Strength of the northern lights in each colour, seen only at night. */
  aura: P3;
  /** Which cells of the seven by nine have a house in them, row by row. */
  full: Float32Array;
  /** False for a portrait of one building on its own, without glass, sand or mist. */
  vessel: boolean;
}

export const FOLK_FLOATS = 20, GLOW = 11;
const MAX_FOLK = 128;
const PEOPLE: VertexLayout = { stride: FOLK_FLOATS * 4, instanced: true, attributes: [[4, "float32x4", 0], [5, "float32x4", 16], [6, "float32x4", 32], [7, "float32x4", 48], [8, "float32x4", 64]] };
const PANE: VertexLayout = { stride: 24, attributes: [[0, "float32x3", 0], [1, "float32x3", 12]] };

/** Room for grains on a machine on a desk and on one in the hand. */
const DESK = 262144, HAND = 65536;
/** Held in the hand, a house is never wider than a sixth of the screen's shorter side, and always seen from the front. */
const inHand = (): Sight => ({ least: 6 / (Math.min(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1)), lean: 0.32 });

export class Engine extends Renderer {
  /** Sand and sparks by the thousand. */
  readonly swarm: Swarm;
  private world = new Block(GRAINS.drift.structs.get("World")!);
  private last = 0;
  private backdrop!: Texture;
  private own: Record<"clouds" | "back" | "folk" | "folkCaster" | "sand" | "grain" | "mist" | "glass" | "far", Pipeline>;
  /** For every trade the triangles it needs, and where everyone who follows it stands. */
  private folk: { index: Buffer | null; count: number; who: Buffer; n: number; data: Float32Array }[];
  private wall: { vertices: Buffer; index: Buffer; count: number };
  private hall = new Block(OWN.back.structs.get("Hall")!);
  private now!: Frame;

  constructor(gpu: Gpu) {
    super(gpu, document.querySelector("#builder")!.textContent!, MODELS, matchMedia("(pointer: coarse)").matches ? inHand() : undefined);
    this.bounds = [5.2, 5.3, 2.3];
    const solid = { targets: ["hdr"], samples: MANY, depth: { write: true, test: true } } as const, O = OWN;
    this.own = {
      clouds: gpu.pipeline({ shader: O.clouds, targets: ["rgba8"] }), back: gpu.pipeline({ shader: O.back, ...solid }), sand: gpu.pipeline({ shader: O.sand, ...solid, strip: true }),
      folk: gpu.pipeline({ shader: O.folk, buffers: [MESH, PEOPLE], ...solid }), folkCaster: gpu.pipeline({ shader: O.folkCaster, buffers: [MESH, PEOPLE], fs: null, depth: { write: true, test: true, bias: [3, 1.5] } }),
      far: gpu.pipeline({ shader: O.far, buffers: [PANE], ...solid, depth: { write: false, test: true }, blend: "add" }),
      mist: gpu.pipeline({ shader: O.mist, targets: ["rgba16f"] }), glass: gpu.pipeline({ shader: O.glass, buffers: [PANE], targets: ["hdr"] }), grain: gpu.pipeline({ shader: O.grain, targets: ["hdr"], blend: "over", strip: true }),
    };
    this.swarm = new Swarm(gpu, GRAINS, this.small ? HAND : DESK);
    this.folk = JOBS.map(() => ({ index: null, count: 0, who: gpu.buffer("vertex", MAX_FOLK * FOLK_FLOATS * 4), n: 0, data: new Float32Array(MAX_FOLK * FOLK_FLOATS) }));
    const { v, index } = this.small ? vessel(64, 48) : vessel(96, 96);
    this.wall = { vertices: gpu.buffer("vertex", v), index: gpu.buffer("index", index), count: index.length };
  }

  /** Noise, then the sky, a few tiles per frame so that nothing stalls. */
  async open(tick: (k: number) => void) {
    await this.volumes();
    // A small cube map for reflections, and one large picture of the only part of the sky ever looked at.
    const { gpu, clouds } = this, large = [640, 1024, 1408][this.quality]!, B = BACKDROP, face = new Block(OWN.clouds.structs.get("Face")!).set("sunA", norm([-0.78, 0.5, -0.3])).set("sunB", norm([0.42, 0.17, -0.9]));
    this.backdrop = gpu.texture({ size: [large, large], format: "rgba8" });
    const faces = [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]];
    const jobs = [...faces.map((m, side) => ({ m, face: side as number | undefined, tex: clouds, strips: 1 })), { m: [B, 0, 0, 0, B, 0, 0, 0, -1], face: undefined, tex: this.backdrop, strips: 16 }];
    let done = 0;
    for (const { m, face: side, tex, strips } of jobs) for (let s = 0; s < strips; s++) {
      const { promise, resolve } = Promise.withResolvers<number>(), rows = tex.h / strips;
      requestAnimationFrame(resolve);
      await promise;
      gpu.frame((g) => g.pass({ color: [{ tex, face: side }], rows: [rows * s, rows] }, (p) => p.use(this.own.clouds).push("C", face.set("m", m)).bind("noise", this.noise).bind("crack", this.crack).draw(3)));
      tick(++done / 22);
    }
    gpu.mips(clouds);
  }

  /** Gives every trade an index of its own, without what others wear. */
  protected override upload(key: string, name: string, d: MeshData) {
    super.upload(key, name, d);
    if (name !== "folk") return;
    const bytes = new Uint8Array(d.verts), stuff = d.index.map((v) => bytes[v * MESH.stride + 15]!);
    this.folk.forEach((f, job) => {
      const index = d.index.filter((_, i) => (WEARERS[stuff[i]!]! >> job) & 1);
      f.index = this.gpu.buffer("index", index);
      f.count = index.length;
    });
  }

  render(f: Frame) {
    this.now = f;
    for (const t of this.folk) t.n = 0;
    for (let i = 0; i < f.folkCount; i++) {
      const at = i * FOLK_FLOATS, t = this.folk[f.folk[at + 16]!]!;
      t.data.set(f.folk.subarray(at, at + FOLK_FLOATS), t.n++ * FOLK_FLOATS);
    }
    for (const { who, n, data } of this.folk) if (n) this.gpu.write(who, data.subarray(0, n * FOLK_FLOATS));
    const { sand } = f, wounds = new Float32Array(12);
    f.wounds.slice(0, 3).forEach((w, i) => wounds.set(w, i * 4));
    this.hall.set("level", [sand.low, sand.high, sand.flow, sand.slope]).set("g", sand.g).set("z", SAND_Z).set("flow", sand.flow).set("aura", f.aura).set("drop", sand.drop).set("spread", sand.spread).set("wounds", wounds).set("steps", f.vessel ? [8, 12, 16][this.quality]! : 0);
    this.draw(f);
  }

  protected override sums(g: Gpu) {
    // Portraits are taken between two pictures of the city, and time stands still for them.
    if (!this.now.vessel) return;
    const dt = Math.min(0.05, Math.max(0, this.time - this.last)), [gx, gy] = this.now.sand.g;
    this.last = this.time;
    this.swarm.share = [0.25, 0.6, 1][this.quality]! * (this.small ? 0.3 : 1);
    this.swarm.advance(g, dt, [gx, gy, 0], { W: this.world.set("cells", this.now.full) });
  }
  private people(p: Pass, pipe: Pipeline) {
    const m = this.meshes.get("folk");
    if (m) for (const { index, count, who, n } of this.folk) if (n) p.use(pipe).push("P", m.paint).mesh([m.vertices, who], index).draw(count, n);
  }
  protected override shadows(p: Pass) {
    this.people(p, this.own.folkCaster);
  }
  protected override solids(p: Pass) {
    const { own, wall, now } = this;
    this.people(p, own.folk);
    p.push("H", this.hall).bind("backdrop", this.backdrop).mesh([]);
    if (now.vessel) p.use(own.sand).draw(4);
    p.use(own.back).draw(3);
    // Glints on the far wall of the glass.
    if (now.vessel) p.use(own.far).mesh([wall.vertices], wall.index).draw(wall.count);
  }
  protected override haze(p: Pass) {
    p.use(this.own.mist).push("H", this.hall).draw(3);
  }
  protected override panes(p: Pass) {
    // The near wall bends everything behind it.
    if (this.now.vessel) p.use(this.own.glass).push("H", this.hall).mesh([this.wall.vertices], this.wall.index).draw(this.wall.count);
  }
  protected override air(p: Pass) {
    if (!this.now.vessel) return;
    if (this.now.sand.flow > 0) p.use(this.own.grain).push("H", this.hall).draw(4, [900, 1800, 3000][this.quality]!);
    this.swarm.draw(p);
  }
}
