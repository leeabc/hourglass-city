/** The smallest scene with everything in it: a model with a moving part, daylight, a sky, a fountain of grains and a steady pace. */
import { MANY, MAX_PARTS, open, Pace, Renderer, Swarm } from "@leeabc/engine";
import type { Gpu, Light, Pass, Pipeline, Scene } from "@leeabc/engine";
import { about, ident, norm, rgb, trs } from "@leeabc/engine/math";
import { MODELS } from "./models.ts";
import { GRAINS, OWN } from "./shaders.ts";

const LIGHT: Light = {
  zenith: rgb("#3f7fc6"), horizon: rgb("#cfe2ee"), nadir: rgb("#8db2d4"), glare: [1.5, 1.35, 1.1], cloudLit: [0.9, 0.9, 0.9], cloudDark: [0.2, 0.3, 0.4], key: [8.4, 7.4, 6], up: [0.6, 0.8, 1], down: [0.4, 0.35, 0.3], fill: [0.5, 0.5, 0.6],
  low: 0, stars: 0, sun: 1, moon: 0, mist: 0, gain: 1, hi: [1, 1, 1], lo: [1, 1, 1],
};

class Garden extends Renderer {
  readonly swarm: Swarm;
  private back: Pipeline;
  private last = 0;
  constructor(gpu: Gpu) {
    super(gpu, document.querySelector("#builder")!.textContent!, MODELS);
    this.back = gpu.pipeline({ shader: OWN.back, targets: ["hdr"], samples: MANY, depth: { write: true, test: true } });
    this.swarm = new Swarm(gpu, GRAINS, 65536);
  }
  async begin() {
    await Promise.all([this.volumes(), this.load("pavilion")]);
  }
  render(s: Scene) {
    this.draw(s);
  }
  protected override sums(g: Gpu) {
    this.swarm.advance(g, this.time - this.last, [0, -1, 0], {});
    this.last = this.time;
  }
  protected override solids(p: Pass) {
    p.use(this.back).mesh([]).draw(3);
  }
  protected override air(p: Pass) {
    this.swarm.draw(p);
  }
}

// GLSL made by `translate.ts` would go where the empty object is, to run without WebGPU as well.
const garden = new Garden(await open(document.querySelector("canvas")!, {}, "webgpu")), pace = new Pace(garden), key = norm([0.5, 0.8, 0.6]), parts = new Float32Array(MAX_PARTS * 16);
await garden.begin();
garden.eye = [0, 1.5, 14];
garden.focus = 14;
garden.resize(innerWidth, innerHeight);
addEventListener("resize", () => garden.resize(innerWidth, innerHeight));

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = pace.tick(now);
  if (dt === null) return;
  garden.time += dt;
  const { wheel } = MODELS.pavilion.parts!, turn = garden.time * wheel!.spin! * Math.PI * 2;
  parts.set(ident(), 0);
  parts.set(about(trs([0, 0, 0], [0, 0, turn]), wheel!.at), 16);
  garden.swarm.emit({ at: [0, 1.2, 0], n: 200, way: [0, 1], cone: 0.35, depth: 0.35, slow: 1.5, fast: 2.6, life: 3, c: [0.05, 0.2, 0.5], to: [0.4, 0.5, 0.6], size: 0.01, weight: 0.5, drag: 0.3, bounce: 0.5 });
  garden.render({
    light: LIGHT, sun: key, moon: norm([-0.5, -0.8, 0]), spin: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), key, up: [0, 1, 0], draws: [{ mesh: "pavilion", model: ident(), parts, lit: 1 }],
    sprites: new Float32Array(0), spriteCount: 0, glow: new Float32Array(11 * 11 * 4), shocks: [], hit: 0, fade: 1, chill: 0, motion: "some",
  });
}
requestAnimationFrame(frame);
