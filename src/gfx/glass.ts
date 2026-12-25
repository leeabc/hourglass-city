/** The vessel's outline, shared by everything that has to stay inside it. */
import type { P3 } from "@leeabc/engine/math";

/** Floor and ceiling of the city, and the plane that keeps the sand behind it. */
export const PLATE = 4.5, SAND_Z = -0.56;

/** Half-width of the glass at height y, and its half-depth. It clears the corner of every cell. */
export function waist(y: number): [x: number, z: number] {
  const a = Math.sqrt(y * y + 0.012), line = a < 0.5 ? 0.85 + 2.26 * a - 1.24 * a * a : 1.16 + 1.02 * a;
  const d = Math.max(0, 0.3 - Math.abs(line - 4.06)) / 0.3, x = Math.min(line, 4.06) - d * d * 0.075;
  return [x, 0.75 + 0.32 * x];
}
/** The same outline for the shaders. */
export const WAIST = `
fn waist(y: f32) -> vec2f { let a = sqrt(y * y + .012); let l = select(1.16 + 1.02 * a, .85 + 2.26 * a - 1.24 * a * a, a < .5); let d = max(0., .3 - abs(l - 4.06)) / .3; let x = min(l, 4.06) - d * d * .075; return vec2f(x, .75 + .32 * x); }
`;

/** Vessel as a mesh: position and outward normal, from plate to plate. */
export function vessel(rows: number, seg: number) {
  const v = new Float32Array((rows + 1) * (seg + 1) * 6), index = new Uint32Array(rows * seg * 6);
  for (let i = 0, o = 0; i <= rows; i++) for (let j = 0; j <= seg; j++, o += 6) {
    const y = -PLATE + (2 * PLATE * i) / rows, a = (j / seg) * Math.PI * 2, [x, z] = waist(y), e = 0.01, [x1, z1] = waist(y + e), s = Math.sin(a), c = Math.cos(a);
    // Along the ring, crossed with up the wall.
    const t: P3 = [x * c, 0, -z * s], u: P3 = [((x1 - x) / e) * s, 1, ((z1 - z) / e) * c];
    const n = [t[2] * u[1] - t[1] * u[2], t[0] * u[2] - t[2] * u[0], t[1] * u[0] - t[0] * u[1]], l = -Math.hypot(n[0]!, n[1]!, n[2]!);
    v.set([x * s, y, z * c, n[0]! / l, n[1]! / l, n[2]! / l], o);
  }
  for (let i = 0, o = 0; i < rows; i++) for (let j = 0; j < seg; j++, o += 6) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    index.set([a, a + 1, b + 1, a, b + 1, b], o);
  }
  return { v, index };
}

/** How the sand lies for any lean of the glass: the offset along gravity that leaves `fill` of a bulb below it. */
export class Bulb {
  private pts: [number, number][] = [];
  private keys: Float32Array;
  constructor(high: boolean) {
    for (let i = 0; i < 44; i++) for (let j = 0; j < 40; j++) {
      const y = (0.12 + ((i + 0.5) / 44) * (PLATE - 0.12)) * (high ? 1 : -1), [w, d] = waist(y), reach = w * Math.sqrt(Math.max(0, 1 - (SAND_Z / d) ** 2)), x = ((j + 0.5) / 40) * 8.2 - 4.1;
      if (Math.abs(x) < reach) this.pts.push([x, y]);
    }
    this.keys = new Float32Array(this.pts.length);
  }
  /** `gx, gy` is the unit direction of gravity. Sand is wherever dot(p, g) exceeds the result. */
  level(gx: number, gy: number, fill: number) {
    this.pts.forEach(([x, y], i) => (this.keys[i] = -(x * gx + y * gy)));
    this.keys.sort();
    return -this.keys[Math.min(this.keys.length - 1, Math.max(0, Math.floor(fill * this.keys.length)))]!;
  }
}
