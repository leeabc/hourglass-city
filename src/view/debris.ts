/** What is left of a smashed building, or of anything else built to the size of one: twelve pieces that tumble, bounce on the plate and sink into the sand. */
import { SEEDS } from "@leeabc/engine";
import { waist } from "../gfx/glass.ts";
import { mul, trs } from "@leeabc/engine/math";
import type { M4, P3 } from "@leeabc/engine/math";

interface Shard { p: P3; v: P3; r: P3; w: P3; seat: M4 }
const between = (a: number, b: number) => a + Math.random() * (b - a);

export class Debris {
  age = 0;
  readonly shards = new Float32Array(SEEDS.length * 16);
  private list: Shard[];
  /** `scale` is how much larger than a building it stood. */
  constructor(readonly mesh: string, x: number, y: number, turned: boolean, up: number, power: number, readonly life = 2.6, private scale = 1) {
    const s = turned ? -1 : 1;
    this.list = SEEDS.map((q) => {
      // What hits the floor first bounces highest.
      const h = 0.5 - q[1] * s * up;
      return {
        p: [x + q[0] * s * scale, y + q[1] * s * scale, q[2] * scale],
        v: [q[0] * s * between(3, 7) * power + between(-0.6, 0.6), up * (between(0.6, 2.4) + h * 2.6) * power, q[2] * between(2, 6) + between(0.2, 1.6)],
        r: [0, 0, turned ? Math.PI : 0], w: [between(-7, 7), between(-7, 7), between(-9, 9)],
        // Each piece turns about its own middle.
        seat: trs([-q[0], -q[1], -q[2]], [0, 0, 0]),
      };
    });
    this.pack();
  }
  private pack() {
    const size = Math.min(1, Math.max(0, (this.life - this.age) / 0.7)) * this.scale;
    this.list.forEach((s, i) => this.shards.set(mul(trs(s.p, s.r, size), s.seat), i * 16));
  }
  /** False once nothing is left. */
  update(dt: number, g: readonly [number, number], floor: number) {
    this.age += dt;
    const up = -Math.sign(g[1]) || 1, rest = floor + up * 0.07;
    for (const s of this.list) {
      s.v[0] += g[0] * 24 * dt;
      s.v[1] += g[1] * 24 * dt;
      for (const k of [0, 1, 2] as const) (s.p[k] += s.v[k] * dt), (s.r[k] += s.w[k] * dt);
      if ((s.p[1] - rest) * up < 0) {
        s.p[1] = rest;
        const soft = Math.exp(-14 * dt);
        if (s.v[1] * up < -0.6) s.v[1] *= -0.32;
        else s.v[1] = 0;
        s.v[0] *= soft; s.v[2] *= soft;
        for (const k of [0, 1, 2] as const) s.w[k] *= soft;
      }
      const [wx, wz] = waist(s.p[1]);
      if (Math.abs(s.p[0]) > wx - 0.15) (s.p[0] = Math.sign(s.p[0]) * (wx - 0.15)), (s.v[0] *= -0.4);
      if (s.p[2] > wz - 0.12) (s.p[2] = wz - 0.12), (s.v[2] *= -0.4);
      if (s.p[2] < -0.4) (s.p[2] = -0.4), (s.v[2] *= -0.3);
    }
    this.pack();
    return this.age < this.life;
  }
}
