/**
 * The builder's yard: architecture made of real parts. Every tile, sill and baluster is its own little solid with
 * its own seed, so the shader can give each one a slightly different colour. Runs in a worker; nothing is loaded.
 *
 * Units are cells: a building lives in a box one wide, one tall and 0.9 deep around the origin.
 * Solids stand on the current origin (y from 0 up) and are centred in x and z; +z faces the player.
 */
import { apply, ident, mul, norm, trs } from "./math.ts";
import type { M4, P3 } from "./math.ts";

export type V3 = readonly [number, number, number];
export type V2 = readonly [number, number];

/** Surface kinds understood by the shader. */
export const T = {
  stone: 1, brick: 2, plaster: 3, wood: 4, tile: 5, copper: 6, metal: 7, pane: 8, glow: 9, leaf: 10, crystal: 11, canvas: 12, marble: 13, cobble: 14, dark: 15, wall: 16,
} as const;
export interface Mat {
  c: string;
  t: number;
  /** Roughness, metalness, glow strength, pattern scale. */
  r: number;
  m?: number;
  g?: number;
  s?: number;
}
/** Something that moves on its own: turns about `axis` through `at`, or swings when shaken. */
export interface Part {
  at: V3;
  axis?: V3;
  /** Turns per second. */
  spin?: number;
  /** How freely it swings, 0..1. */
  swing?: number;
  /** Drifts up and down by this much. */
  bob?: number;
}
export interface Model {
  mats: Record<string, Mat>;
  parts?: Record<string, Part>;
  /** How large it is drawn at most, if not in its own units. */
  scale?: number;
  /** It turns round as it pleases, and so is seen from every side. */
  loose?: boolean;
  build(k: Kit): void;
}

/** pos f32x3 | normal s8x3 + material u8 | uv u16x2 | seed, part, _, _ u8x4 */
export const STRIDE = 24;
export const MAX_PARTS = 12;
export const MAX_MATS = 26;
/** How a model will be looked at, so that nothing has to be built that nobody could make out. */
export interface Sight {
  /** Length of the smallest thing that can be seen. */
  least: number;
  /** Widest angle between the line of sight and the z axis. */
  lean: number;
}
/** Sizes of piece at which a model may be cut short when it is drawn small. */
export const CUTS = [0.008, 0.014, 0.022, 0.034, 0.06] as const;
export interface MeshData {
  verts: ArrayBuffer;
  index: Uint32Array;
  /** Length of the index that holds every piece at least as large as each of CUTS. */
  cuts: number[];
  /** How open the sky is around each point, with the open direction in rgb. */
  ao: Uint8Array;
  aoSize: [number, number, number];
  min: P3;
  max: P3;
}

interface Solid {
  /** Bevel width; 0 leaves razor edges. */
  b?: number;
  m?: string;
}

export class Kit {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uvs: number[] = [];
  private tag: number[] = [];
  private index: number[] = [];
  /** Where in the index every piece begins. */
  private starts: number[] = [];
  private mats: string[];
  private parts: string[];
  private mat = 0;
  private part = 0;
  private stack: M4[] = [ident()];
  private seed = 1;
  private seeds = 0;
  /** Parts, by number, that show other sides of themselves as they move. */
  private restless: Set<number>;
  /** How it will be looked at, in its own units. */
  private sight: Sight | null;

  /** Without `sight` everything is built as drawn. */
  constructor(model: Model, sight?: Sight) {
    this.sight = sight ? { least: sight.least / (model.scale ?? 1), lean: model.loose ? Math.PI : sight.lean } : null;
    this.mats = Object.keys(model.mats);
    this.parts = Object.keys(model.parts ?? {});
    this.restless = new Set(Object.values(model.parts ?? {}).flatMap(({ axis = [0, 0, 1] }, i) => (axis[0] || axis[1] ? [i + 1] : [])));
    if (this.mats.length > MAX_MATS || this.parts.length >= MAX_PARTS) throw new Error("too many materials or parts");
  }

  // ---- state ----

  /** Chooses the material for what follows. */
  m(name: string) {
    this.mat = this.mats.indexOf(name);
    if (this.mat < 0) throw new Error(`no material ${name}`);
    return this;
  }
  /** Everything built inside `f` moves with the named part. */
  moving(name: string, f: () => void) {
    const was = this.part;
    this.part = this.parts.indexOf(name) + 1;
    if (!this.part) throw new Error(`no part ${name}`);
    f();
    this.part = was;
    return this;
  }
  /** Repeatable randomness, 0..1. */
  rand() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  jitter(amount: number) {
    return (this.rand() * 2 - 1) * amount;
  }
  private inner(m: M4, f: () => void) {
    this.stack.push(mul(this.top, m));
    f();
    this.stack.pop();
    return this;
  }
  private get top() {
    return this.stack[this.stack.length - 1]!;
  }
  /** Moves the origin. */
  at(x: number, y: number, z: number, f: () => void) {
    return this.inner(trs([x, y, z], [0, 0, 0]), f);
  }
  /** Turns the axes, degrees about y, then x, then z. */
  turn(x: number, y: number, z: number, f: () => void) {
    const d = Math.PI / 180;
    return this.inner(trs([0, 0, 0], [x * d, y * d, z * d]), f);
  }
  scale(x: number, y: number, z: number, f: () => void) {
    return this.inner(trs([0, 0, 0], [0, 0, 0], [x, y, z]), f);
  }
  /** Builds it, and its mirror image across x. */
  pair(f: (side: 1 | -1) => void) {
    f(1);
    return this.inner(trs([0, 0, 0], [0, 0, 0], [-1, 1, 1]), () => f(-1));
  }
  /** Four walls: `f` is called facing +z, +x, -z and -x, standing at the middle of each side of a w by d block. */
  sides(w: number, d: number, f: (width: number, side: number) => void) {
    for (let i = 0; i < 4; i++) this.turn(0, i * 90, 0, () => this.at(0, 0, (i % 2 ? w : d) / 2, () => f(i % 2 ? d : w, i)));
    return this;
  }
  /** `n` copies around the y axis at radius `r`, each facing outward. */
  around(n: number, r: number, f: (i: number) => void, from = 0, span = 360) {
    for (let i = 0; i < n; i++) this.turn(0, from + (span * i) / (span === 360 ? n : Math.max(1, n - 1)), 0, () => this.at(0, 0, r, () => f(i)));
    return this;
  }
  /** `n` copies spread evenly over `width` along x. */
  row(n: number, width: number, f: (i: number) => void) {
    for (let i = 0; i < n; i++) this.at(n === 1 ? 0 : -width / 2 + (width * i) / (n - 1), 0, 0, () => f(i));
    return this;
  }

  // ---- raw triangles ----

  /** Starts a new piece, so that it gets a colour of its own. */
  private piece() {
    this.seeds = Math.floor(this.rand() * 256);
    this.starts.push(this.index.length);
  }
  private vert(p: V3, n: V3, u = 0, v = 0) {
    const m = this.top, q = apply(m, p);
    // Normals survive uneven scaling because axes are scaled by the inverse.
    const sx = m[0]! ** 2 + m[1]! ** 2 + m[2]! ** 2, sy = m[4]! ** 2 + m[5]! ** 2 + m[6]! ** 2, sz = m[8]! ** 2 + m[9]! ** 2 + m[10]! ** 2;
    const a = n[0] / sx, b = n[1] / sy, c = n[2] / sz;
    const w = norm([m[0]! * a + m[4]! * b + m[8]! * c, m[1]! * a + m[5]! * b + m[9]! * c, m[2]! * a + m[6]! * b + m[10]! * c]);
    this.pos.push(q[0], q[1], q[2]);
    this.nrm.push(w[0], w[1], w[2]);
    this.uvs.push(u, v);
    this.tag.push(this.mat, this.seeds, this.part);
    return this.pos.length / 3 - 1;
  }
  /** Counter-clockwise from outside; mirrored transforms are put right here. */
  private tri(a: number, b: number, c: number) {
    const m = this.top, det = m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[4]! * (m[1]! * m[10]! - m[2]! * m[9]!) + m[8]! * (m[1]! * m[6]! - m[2]! * m[5]!);
    if (det < 0) this.index.push(a, c, b);
    else this.index.push(a, b, c);
  }
  private quad(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  private use(m?: string) {
    if (m) this.m(m);
    this.piece();
  }

  // ---- as much detail as can be seen ----

  /** The smallest length worth building, measured along the current axes; 0 if everything is. */
  private get least() {
    if (!this.sight) return 0;
    const m = this.top;
    return this.sight.least / Math.max(Math.hypot(m[0]!, m[1]!, m[2]!), Math.hypot(m[4]!, m[5]!, m[6]!), Math.hypot(m[8]!, m[9]!, m[10]!));
  }
  /** Sides that make a circle of radius `r` look round, at least `few`: its corners may miss the true curve by half of what can be seen. Shapes meant to have few stay as they are. */
  private round(r: number, asked: number, few: number) {
    return this.sight ? Math.min(asked, Math.max(few, Math.ceil(Math.PI * Math.sqrt(r / this.least)))) : asked;
  }
  /** Leaves out points of a path that lie on the way between their neighbours, as far as can be seen. */
  private straight<P extends readonly number[]>(path: readonly P[]): readonly P[] {
    if (!this.sight || path.length < 3) return path;
    const least = this.least / 2, kept = [path[0]!];
    let from = 0;
    for (let i = 1; i < path.length - 1; i++) {
      const a = path[from]!, b = path[i + 1]!, way = b.map((v, k) => v - a[k]!), long = Math.hypot(...way) || 1;
      const strays = (p: P) => {
        const t = Math.max(0, Math.min(1, p.reduce((s, v, k) => s + (v - a[k]!) * way[k]!, 0) / long ** 2));
        return Math.hypot(...p.map((v, k) => v - a[k]! - way[k]! * t)) > least;
      };
      if (!path.slice(from + 1, i + 1).some(strays)) continue;
      kept.push(path[i]!);
      from = i;
    }
    return [...kept, path[path.length - 1]!];
  }

  // ---- solids ----

  /** Bevelled block. Bevels borrow the faces' normals, so the light rolls over the edge; ones too fine to see are left out. */
  box(w: number, h: number, d: number, o: Solid = {}) {
    this.use(o.m);
    const x = w / 2, z = d / 2, asked = Math.min(o.b ?? 0.005, w * 0.45, h * 0.45, d * 0.45), b = asked < Math.max(0.0028, this.least) ? 0 : asked, id: number[] = [];
    for (let i = 0; i < 8; i++) {
      const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, sz = i & 4 ? 1 : -1;
      const X = sx * x, Y = sy > 0 ? h : 0, Z = sz * z;
      id.push(
        this.vert([X, Y - sy * b, Z - sz * b], [sx, 0, 0], sz * 0.5 + 0.5, sy * 0.5 + 0.5),
        this.vert([X - sx * b, Y, Z - sz * b], [0, sy, 0], sx * 0.5 + 0.5, sz * 0.5 + 0.5),
        this.vert([X - sx * b, Y - sy * b, Z], [0, 0, sz], sx * 0.5 + 0.5, sy * 0.5 + 0.5),
      );
    }
    const f = (a: number, c: number, e: number, g: number, axis: number) => this.quad(id[a * 3 + axis]!, id[c * 3 + axis]!, id[e * 3 + axis]!, id[g * 3 + axis]!);
    f(1, 3, 7, 5, 0); f(0, 4, 6, 2, 0);
    f(2, 6, 7, 3, 1); f(0, 1, 5, 4, 1);
    f(4, 5, 7, 6, 2); f(0, 2, 3, 1, 2);
    if (!b) return this;
    // Twelve edges, each between two corners and two axes, and eight tips.
    const flat = (p: number, q: number, a: number, c: number, out: V3) => {
      const A = id[p * 3 + a]!, B = id[q * 3 + a]!, C = id[q * 3 + c]!, D = id[p * 3 + c]!;
      if (this.faces([A, B, C], out)) this.quad(A, B, C, D);
      else this.quad(A, D, C, B);
    };
    for (let p = 0; p < 8; p++) {
      const s: V3 = [p & 1 ? 1 : -1, p & 2 ? 1 : -1, p & 4 ? 1 : -1];
      if (!(p & 1)) flat(p, p | 1, 1, 2, [0, s[1], s[2]]);
      if (!(p & 2)) flat(p, p | 2, 0, 2, [s[0], 0, s[2]]);
      if (!(p & 4)) flat(p, p | 4, 0, 1, [s[0], s[1], 0]);
      const A = id[p * 3]!, B = id[p * 3 + 1]!, C = id[p * 3 + 2]!;
      if (this.faces([A, B, C], s)) this.tri(A, B, C);
      else this.tri(A, C, B);
    }
    return this;
  }
  /** Whether a triangle of finished vertices looks along `out`, given in the current axes. */
  private faces(t: [number, number, number], out: V3) {
    const p = (i: number, k: number) => this.pos[t[i]! * 3 + k]!, u = [0, 1, 2].map((k) => p(1, k) - p(0, k)), v = [0, 1, 2].map((k) => p(2, k) - p(0, k));
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], m = this.top;
    const w = [0, 1, 2].map((k) => m[k]! * out[0] + m[4 + k]! * out[1] + m[8 + k]! * out[2]), flip = m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[4]! * (m[1]! * m[10]! - m[2]! * m[9]!) + m[8]! * (m[1]! * m[6]! - m[2]! * m[5]!) < 0;
    return n[0]! * w[0]! + n[1]! * w[1]! + n[2]! * w[2]! > 0 !== flip;
  }

  /** Convex or star-shaped outline in x, y pushed out along z, centred on z = 0. Points run counter-clockwise. */
  prism(outline: readonly V2[], d: number, o: Solid = {}) {
    this.use(o.m);
    const n = outline.length, z = d / 2, asked = Math.min(o.b ?? 0.004, d * 0.4), b = asked < this.least ? 0 : asked;
    const cx = outline.reduce((s, p) => s + p[0], 0) / n, cy = outline.reduce((s, p) => s + p[1], 0) / n;
    const edge = outline.map((p, i) => {
      const q = outline[(i + 1) % n]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] as const;
    });
    const shrink = outline.map((p) => {
      const l = Math.hypot(p[0] - cx, p[1] - cy) || 1;
      return [p[0] - ((p[0] - cx) / l) * b, p[1] - ((p[1] - cy) / l) * b] as const;
    });
    for (const s of [1, -1]) {
      const c = this.vert([cx, cy, s * z], [0, 0, s]), rim = shrink.map((p) => this.vert([p[0], p[1], s * z], [0, 0, s]));
      for (let i = 0; i < n; i++) s > 0 ? this.tri(c, rim[i]!, rim[(i + 1) % n]!) : this.tri(c, rim[(i + 1) % n]!, rim[i]!);
      if (b) for (let i = 0; i < n; i++) {
        const p = outline[i]!, q = outline[(i + 1) % n]!, e = edge[i]!, A = this.vert([p[0], p[1], s * (z - b)], [e[0], e[1], 0]), B = this.vert([q[0], q[1], s * (z - b)], [e[0], e[1], 0]);
        s > 0 ? this.quad(rim[i]!, A, B, rim[(i + 1) % n]!) : this.quad(A, rim[i]!, rim[(i + 1) % n]!, B);
      }
    }
    for (let i = 0; i < n; i++) {
      const p = outline[i]!, q = outline[(i + 1) % n]!, e = edge[i]!, N: V3 = [e[0], e[1], 0], y = z - b;
      this.quad(this.vert([p[0], p[1], y], N), this.vert([p[0], p[1], -y], N), this.vert([q[0], q[1], -y], N), this.vert([q[0], q[1], y], N));
    }
    return this;
  }

  /** Spun around y: `outline` lists [radius, height] from bottom to top. Corners sharper than 40 degrees stay crisp. */
  lathe(outline: readonly V2[], sides = 16, o: { m?: string; from?: number; span?: number } = {}) {
    this.use(o.m);
    const { from = 0, span = 360 } = o, A = (from * Math.PI) / 180, S = (span * Math.PI) / 180, profile = this.straight(outline), seg = this.round(Math.max(...profile.map((p) => p[0])), sides, Math.ceil((5 * span) / 360));
    const dirs = profile.slice(0, -1).map((p, i) => {
      const q = profile[i + 1]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] as const;
    });
    for (let i = 0; i + 1 < profile.length; i++) {
      const p = profile[i]!, q = profile[i + 1]!, n = dirs[i]!;
      if (p[0] === q[0] && p[1] === q[1]) continue;
      const soft = (other?: readonly [number, number]) => (other && other[0] * n[0] + other[1] * n[1] > 0.77 ? norm([other[0] + n[0], other[1] + n[1], 0]) : ([n[0], n[1], 0] as const));
      const lo = soft(dirs[i - 1]), hi = soft(dirs[i + 1]);
      let a = 0, b = 0;
      for (let j = 0; j <= seg; j++) {
        const t = A + (S * j) / seg, s = Math.sin(t), c = Math.cos(t);
        const e = this.vert([p[0] * s, p[1], p[0] * c], [lo[0] * s, lo[1], lo[0] * c], j / seg, i / profile.length), f = this.vert([q[0] * s, q[1], q[0] * c], [hi[0] * s, hi[1], hi[0] * c], j / seg, (i + 1) / profile.length);
        if (j) this.quad(a, e, f, b);
        [a, b] = [e, f];
      }
    }
    return this;
  }
  /** Capped cylinder or cone. */
  drum(r: number, h: number, seg = 16, o: { m?: string; top?: number; b?: number } = {}) {
    const t = o.top ?? r, b = Math.min(o.b ?? 0.004, h * 0.4, r * 0.4);
    return this.lathe([[0, 0], [r - b, 0], [r, b], [t, h - b], [Math.max(0, t - b), h], [0, h]], seg, o);
  }
  ball(r: number, seg = 12, o: { m?: string; squash?: number } = {}) {
    const n = Math.max(4, seg >> 1), q = o.squash ?? 1;
    return this.lathe(Array.from({ length: n + 1 }, (_, i) => [Math.max(0, Math.sin((i / n) * Math.PI)) * r, (1 - Math.cos((i / n) * Math.PI)) * r * q] as const), seg, o);
  }

  /** Round bar along a path; `r2` tapers it. Closed paths meet themselves. */
  tube(way: readonly V3[], r: number, o: { m?: string; sides?: number; r2?: number; closed?: boolean } = {}) {
    this.use(o.m);
    const { r2 = r, closed = false } = o, path = closed ? this.straight([...way, way[0]!]).slice(0, -1) : this.straight(way), sides = this.round(Math.max(r, r2), o.sides ?? 6, 4), n = path.length, rings: number[][] = [];
    let up: P3 = [0, 1, 0];
    for (let i = 0; i < n; i++) {
      const p = path[i]!, a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!, b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!, t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      if (!i && Math.abs(t[1]) > 0.9) up = [1, 0, 0];
      // Carry the last side direction along, so the bar never twists.
      const dot = up[0] * t[0] + up[1] * t[1] + up[2] * t[2], u = norm([up[0] - t[0] * dot, up[1] - t[1] * dot, up[2] - t[2] * dot]), v: P3 = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      up = u;
      const R = r + ((r2 - r) * i) / Math.max(1, n - 1), ring: number[] = [];
      for (let j = 0; j <= sides; j++) {
        const q = (j / sides) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), N: P3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
        ring.push(this.vert([p[0] + N[0] * R, p[1] + N[1] * R, p[2] + N[2] * R], N, j / sides, i / n));
      }
      rings.push(ring);
      if (!closed && (i === 0 || i === n - 1)) {
        const s = i ? 1 : -1, N: V3 = [t[0] * s, t[1] * s, t[2] * s], c = this.vert(p, N), cap = Array.from({ length: sides + 1 }, (_, j) => {
          const q = (j / sides) * Math.PI * 2, k = Math.cos(q) * R, l = Math.sin(q) * R;
          return this.vert([p[0] + u[0] * k + v[0] * l, p[1] + u[1] * k + v[1] * l, p[2] + u[2] * k + v[2] * l], N);
        });
        for (let j = 0; j < sides; j++) s > 0 ? this.tri(c, cap[j]!, cap[j + 1]!) : this.tri(c, cap[j + 1]!, cap[j]!);
      }
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < sides; j++) {
      const a = rings[i]!, b = rings[(i + 1) % n]!;
      this.quad(a[j]!, a[j + 1]!, b[j + 1]!, b[j]!);
    }
    return this;
  }
  /** Ring lying flat, or standing up when turned. */
  hoop(R: number, r: number, o: { m?: string; seg?: number; sides?: number } = {}) {
    const n = o.seg ?? 24;
    return this.tube(Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * R, 0, Math.cos((i / n) * Math.PI * 2) * R] as const), r, { m: o.m, sides: o.sides, closed: true });
  }
  /** Links from one point to another, sagging by `sag`. */
  chain(a: V3, b: V3, o: { m?: string; link?: number; sag?: number } = {}) {
    const link = o.link ?? 0.03, sag = o.sag ?? 0, n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (link * 0.72)));
    const on = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
    if (o.m) this.m(o.m);
    for (let i = 0; i < n; i++) {
      const p = on((i + 0.5) / n), q = on((i + 0.6) / n), t = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), yaw = Math.atan2(t[0], t[2]), pitch = -Math.asin(t[1]);
      this.inner(trs(p, [pitch, yaw, i % 2 ? Math.PI / 2 : 0]), () => this.tube(Array.from({ length: 8 }, (_, j) => [Math.cos((j / 8) * Math.PI * 2) * link * 0.3, 0, Math.sin((j / 8) * Math.PI * 2) * link * 0.52] as const), link * 0.11, { sides: 4, closed: true }));
    }
    return this;
  }
  /** Toothed wheel standing in the x, y plane, its hub at the origin. */
  gear(R: number, teeth: number, t: number, o: { m?: string; spokes?: number } = {}) {
    if (o.m) this.m(o.m);
    const h = Math.min(R * 0.2, (R * 1.9) / teeth), out: V2[] = [];
    for (let i = 0; i < teeth; i++) for (const [k, q] of [[0, R - h], [0.18, R], [0.42, R], [0.6, R - h]] as const) {
      const a = ((i + k) / teeth) * Math.PI * 2;
      out.push([-Math.sin(a) * q, Math.cos(a) * q]);
    }
    const spokes = o.spokes ?? 5, rim = R - h - R * 0.16;
    // An open wheel: toothed rim, hub and spokes, so that what is behind it shows.
    this.use();
    const n = out.length, ring = out.map((p) => {
      const l = Math.hypot(...p);
      return [(p[0] / l) * rim, (p[1] / l) * rim] as const;
    });
    for (const s of [1, -1]) {
      const a = out.map((p) => this.vert([p[0], p[1], (s * t) / 2], [0, 0, s])), b = ring.map((p) => this.vert([p[0], p[1], (s * t) / 2], [0, 0, s]));
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        s > 0 ? this.quad(b[i]!, a[i]!, a[j]!, b[j]!) : this.quad(b[i]!, b[j]!, a[j]!, a[i]!);
      }
    }
    for (const [list, way] of [[out, 1], [ring, -1]] as const) for (let i = 0; i < n; i++) {
      const p = list[i]!, q = list[(i + 1) % n]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, N: V3 = [((q[1] - p[1]) / l) * way, (-(q[0] - p[0]) / l) * way, 0], z = t / 2;
      const a = this.vert([p[0], p[1], z], N), b = this.vert([p[0], p[1], -z], N), c = this.vert([q[0], q[1], -z], N), d = this.vert([q[0], q[1], z], N);
      way > 0 ? this.quad(a, b, c, d) : this.quad(a, d, c, b);
    }
    this.turn(90, 0, 0, () => this.at(0, -t * 0.8, 0, () => this.drum(R * 0.2, t * 1.6, 12)));
    for (let i = 0; i < spokes; i++) this.turn(0, 0, (i / spokes) * 360, () => this.at(0, R * 0.12, 0, () => this.box(R * 0.13, rim - R * 0.1, t * 0.7, { b: t * 0.15 })));
    return this;
  }

  // ---- parts of buildings ----

  /** One slope of a roof, hinged at the origin along x and falling towards +z. Laid with real tiles. */
  slope(width: number, length: number, pitch: number, o: { m?: string; tile?: number; lap?: number; taper?: number } = {}) {
    if (o.m) this.m(o.m);
    const tile = o.tile ?? 0.05, lap = o.lap ?? 0.7, rows = Math.max(1, Math.round(length / (tile * lap)));
    return this.turn(pitch, 0, 0, () => {
      for (let i = 0; i < rows; i++) {
        const z = ((i + 0.5) / rows) * length, w = width * (1 - (o.taper ?? 0) * (1 - (i + 0.5) / rows)), n = Math.max(1, Math.round(w / tile)), step = w / n;
        for (let j = 0; j < n; j++) this.at(-w / 2 + (j + 0.5) * step + (i % 2 && n > 2 ? this.jitter(step * 0.1) : 0), this.rand() * 0.003, z, () => this.turn(-5 + this.jitter(2), this.jitter(2.5), this.jitter(2), () => this.box(step * 0.95, 0.009, tile * 1.02, { b: 0 })));
      }
    });
  }
  /** Gabled roof over a w by d plan, ridge along x (or z when `along` is set), eaves reaching out by `over`. */
  gable(w: number, h: number, d: number, o: { roof?: string; wall?: string; over?: number; tile?: number; along?: boolean; ridge?: string } = {}) {
    if (o.along) return this.turn(0, 90, 0, () => this.gable(d, h, w, { ...o, along: false }));
    const over = o.over ?? 0.03, half = d / 2, pitch = (Math.atan2(h, half) * 180) / Math.PI, run = Math.hypot(h, half) + over;
    this.turn(0, 90, 0, () => this.prism([[-half, 0], [half, 0], [0, h]], w - 0.004, { b: 0, m: o.wall ?? o.roof }));
    for (const y of [0, 180]) this.turn(0, y, 0, () => this.at(0, h + 0.006, 0, () => this.slope(w + over * 2, run, pitch, { m: o.roof, tile: o.tile })));
    this.at(-w / 2 - over, h + 0.012, 0, () => this.tube([[0, 0, 0], [w + over * 2, 0, 0]], 0.012, { m: o.ridge ?? o.roof, sides: 6 }));
    return this;
  }
  /** Four-sided roof rising to a point (or a flat of `top`), laid with tiles. */
  hip(w: number, h: number, d: number, o: { roof?: string; over?: number; tile?: number; top?: number; ridge?: string } = {}) {
    const over = o.over ?? 0.03, top = o.top ?? 0;
    this.sides(0, 0, (_, i) => {
      const span = (i % 2 ? d : w) + over * 2, deep = ((i % 2 ? w : d) + over * 2 - top) / 2, cut = top / span;
      this.at(0, h, top / 2, () => this.slope(span, Math.hypot(h, deep), (Math.atan2(h, deep) * 180) / Math.PI, { m: o.roof, tile: o.tile, taper: 1 - cut }));
    });
    const x = w / 2 + over, z = d / 2 + over, t = top / 2;
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) this.tube([[a * t, h + 0.008, b * t], [a * x, 0.006, b * z]], 0.01, { m: o.ridge ?? o.roof, sides: 5 });
    return this;
  }
  /** Round roof of tiles, straight or bell-curved by `flare`. */
  spire(r: number, h: number, o: { m?: string; tile?: number; seg?: number; flare?: number } = {}) {
    if (o.m) this.m(o.m);
    const tile = o.tile ?? 0.045, rows = Math.max(3, Math.round(h / (tile * 0.62))), flare = o.flare ?? 0, at = (t: number) => r * (1 - t) * (1 - flare * Math.sin(t * Math.PI) * 0.55);
    this.lathe(Array.from({ length: 9 }, (_, i) => [Math.max(0, at(i / 8) - 0.008), (i / 8) * h] as const), o.seg ?? 16);
    for (let i = 0; i < rows; i++) {
      const t = i / rows, R = at(t), q = at(Math.min(1, t + 1 / rows)), n = Math.max(5, Math.round((R * Math.PI * 2) / tile)), lean = (Math.atan2(h / rows, R - q) * 180) / Math.PI;
      this.around(n, R, () => this.turn(lean + this.jitter(2), 0, this.jitter(2), () => this.box(((R * Math.PI * 2) / n) * 0.96, 0.008, tile * 0.95, { b: 0 })), (i % 2) * (180 / n));
    }
    return this;
  }
  /** Window standing on the origin and facing +z: frame, glazing bars, sill; the room behind it is painted by the shader. */
  window(w: number, h: number, o: { frame?: string; pane?: string; arch?: boolean; bars?: V2; sill?: string; shutters?: string; t?: number } = {}) {
    const t = o.t ?? 0.012, frame = o.frame ?? "frame", [nx, ny] = o.bars ?? [2, 2], rise = o.arch ? w / 2 : 0, body = h - rise;
    this.m(o.pane ?? "pane");
    this.piece();
    // The pane carries its own 0..1 coordinates for the painted room.
    const N: V3 = [0, 0, 1], p = (x: number, y: number) => this.vert([x, y, 0.002], N, x / w + 0.5, y / h);
    if (o.arch) {
      const c = p(0, body), rim = [p(w / 2, 0), ...Array.from({ length: 9 }, (_, i) => p(Math.cos((i / 8) * Math.PI) * (w / 2), body + Math.sin((i / 8) * Math.PI) * rise)), p(-w / 2, 0)];
      for (let i = 0; i + 1 < rim.length; i++) this.tri(c, rim[i]!, rim[i + 1]!);
      this.tri(c, rim[rim.length - 1]!, rim[0]!);
    } else this.quad(p(-w / 2, 0), p(w / 2, 0), p(w / 2, h), p(-w / 2, h));
    const bar = (x: number, y: number, a: number, b: number, z = t) => this.at(x, y, z / 2, () => this.box(a, b, z, { b: Math.min(0.003, a * 0.3, b * 0.3) }));
    this.m(frame);
    this.pair(() => bar(w / 2, 0, t, body));
    if (o.arch) this.tube(Array.from({ length: 11 }, (_, i) => [Math.cos((i / 10) * Math.PI) * (w / 2), body + Math.sin((i / 10) * Math.PI) * rise, t / 2] as const), t * 0.55, { sides: 5 });
    else bar(0, h - t / 2, w + t, t);
    for (let i = 1; i < nx; i++) bar(-w / 2 + (w * i) / nx, 0, t * 0.5, h - (o.arch ? rise * 0.12 : 0), t * 0.7);
    for (let i = 1; i < ny; i++) bar(0, (body * i) / ny - t * 0.25, w, t * 0.5, t * 0.7);
    this.at(0, -t, t, () => this.box(w + t * 3, t * 1.2, t * 2.6, { m: o.sill ?? frame }));
    if (o.shutters) {
      this.m(o.shutters);
      this.pair(() => this.at(w / 2 + t + w * 0.24, 0, t * 0.6, () => {
        this.box(w * 0.44, body, t * 0.7, { b: 0.003 });
        for (let i = 0; i < 5; i++) this.at(0, body * (0.1 + i * 0.18), t * 0.4, () => this.box(w * 0.34, body * 0.07, t * 0.4, { b: 0.002 }));
      }));
    }
    return this;
  }
  /** Door with planks, a frame and a knob. */
  door(w: number, h: number, o: { m?: string; frame?: string; arch?: boolean; knob?: string } = {}) {
    const rise = o.arch ? w / 2 : 0, body = h - rise, frame = o.frame ?? "frame";
    this.m(o.m ?? "door");
    for (let i = 0; i < 4; i++) this.at(-w / 2 + (w * (i + 0.5)) / 4, 0, 0.004, () => this.box((w / 4) * 0.94, body + (o.arch ? Math.sqrt(Math.max(0, rise ** 2 - ((w * (i + 0.5)) / 4 - w / 2) ** 2)) : 0), 0.012, { b: 0.002 }));
    this.m(frame);
    this.pair(() => this.at(w / 2 + 0.006, 0, 0.008, () => this.box(0.014, body, 0.018)));
    if (o.arch) this.tube(Array.from({ length: 11 }, (_, i) => [Math.cos((i / 10) * Math.PI) * (w / 2 + 0.006), body + Math.sin((i / 10) * Math.PI) * (rise + 0.006), 0.008] as const), 0.008, { sides: 5 });
    else this.at(0, h, 0.008, () => this.box(w + 0.03, 0.016, 0.02));
    return this.at(w * 0.3, h * 0.42, 0.014, () => this.ball(0.006, 6, { m: o.knob ?? frame }));
  }
  /** Balustrade along x, standing on the origin. */
  rail(width: number, h: number, o: { m?: string; n?: number; top?: number } = {}) {
    if (o.m) this.m(o.m);
    const n = o.n ?? Math.max(2, Math.round(width / 0.035)), t = o.top ?? 0.009;
    this.row(n, width - t, () => this.box(t * 0.55, h, t * 0.55, { b: 0.0015 }));
    return this.at(0, h, 0, () => this.box(width, t * 0.9, t * 1.5, { b: 0.002 }));
  }
  /** Steps climbing away from the player. */
  stairs(w: number, h: number, d: number, n: number, o: Solid = {}) {
    for (let i = 0; i < n; i++) this.at(0, 0, d / 2 - (d * (i + 0.5)) / n, () => this.box(w, (h * (i + 1)) / n, d / n, { b: 0.003, m: o.m }));
    return this;
  }
  /** Round shaft with base and capital. */
  column(r: number, h: number, o: { m?: string; seg?: number } = {}) {
    return this.lathe([[0, 0], [r * 1.7, 0], [r * 1.7, r * 0.5], [r * 1.25, r * 0.9], [r * 1.05, r * 1.4], [r * 0.9, h - r * 1.6], [r * 1.2, h - r * 1.1], [r * 1.7, h - r * 0.5], [r * 1.7, h], [0, h]], o.seg ?? 10, o);
  }
  /** Leaves scattered over a ball of radius `r` sitting on the origin. */
  leaves(r: number, n: number, o: { m?: string; size?: number; squash?: number } = {}) {
    if (o.m) this.m(o.m);
    const size = o.size ?? 0.035, q = o.squash ?? 1;
    this.at(0, r * 0.28 * q, 0, () => this.ball(r * 0.72, 8, { squash: q }));
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + this.jitter(0.5), s = Math.sqrt(1 - y * y), R = r * (0.78 + this.rand() * 0.24), N: P3 = [Math.cos(a) * s, y, Math.sin(a) * s];
      this.piece();
      const t = norm([N[2] + this.jitter(0.5), this.jitter(0.9), -N[0] + this.jitter(0.5)]), b = norm([N[1] * t[2] - N[2] * t[1], N[2] * t[0] - N[0] * t[2], N[0] * t[1] - N[1] * t[0]]), L = size * (0.7 + this.rand() * 0.6), lift = L * 0.35;
      const c: P3 = [N[0] * R, (N[1] * R + r) * q, N[2] * R], at = (u: number, v: number, l: number): V3 => [c[0] + t[0] * u * L + b[0] * v * L + N[0] * l, c[1] + t[1] * u * L + b[1] * v * L + N[1] * l, c[2] + t[2] * u * L + b[2] * v * L + N[2] * l];
      const n2 = norm([N[0] + this.jitter(0.4), N[1] + 0.25 + this.jitter(0.4), N[2] + this.jitter(0.4)]);
      const A = this.vert(at(-0.5, 0, 0), n2), B = this.vert(at(0, -0.3, lift), n2), C = this.vert(at(0.5, 0, 0), n2), D = this.vert(at(0, 0.3, lift), n2);
      this.quad(A, B, C, D);
    }
    return this;
  }
  /** Bell hanging from the origin, with its clapper. */
  bell(r: number, o: { m?: string; clapper?: string } = {}) {
    this.at(0, -r * 1.75, 0, () => this.lathe([[r * 0.9, 0], [r, 0.02 * r], [r * 0.96, r * 0.16], [r * 0.74, r * 0.5], [r * 0.6, r * 1.0], [r * 0.52, r * 1.35], [r * 0.3, r * 1.58], [0, r * 1.62]], 18, o));
    this.at(0, -r * 1.7, 0, () => this.lathe([[0, r * 1.5], [r * 0.5, r * 1.3], [r * 0.86, 0.05 * r]], 18, o));
    this.at(0, -r * 0.14, 0, () => this.tube([[0, -0.02 * r, 0], [0, r * 0.14, 0]], r * 0.12, { m: o.m }));
    return this.at(0, -r * 2.05, 0, () => {
      this.ball(r * 0.17, 8, { m: o.clapper ?? o.m });
      this.tube([[0, r * 0.3, 0], [0, r * 1.5, 0]], r * 0.04, { sides: 4 });
    });
  }
  /** Lantern standing on the origin: base, glass, cap. */
  lantern(r: number, o: { frame?: string; glass?: string } = {}) {
    const frame = o.frame ?? "brass";
    this.drum(r * 0.8, r * 0.25, 8, { m: frame });
    this.at(0, r * 0.25, 0, () => this.drum(r * 0.62, r * 1.5, 8, { m: o.glass ?? "glow" }));
    this.around(4, r * 0.7, () => this.at(0, r * 0.25, 0, () => this.box(r * 0.1, r * 1.5, r * 0.1, { m: frame, b: 0 })), 45);
    return this.at(0, r * 1.75, 0, () => this.lathe([[0, 0], [r, 0], [r * 0.9, r * 0.12], [r * 0.35, r * 0.6], [r * 0.12, r * 0.7], [r * 0.16, r * 0.85], [0, r]], 8, { m: frame }));
  }

  // ---- finishing ----

  finish(): MeshData {
    const index = new Uint32Array(this.index), min: P3 = [1e9, 1e9, 1e9], max: P3 = [-1e9, -1e9, -1e9];
    this.pos.forEach((p, i) => {
      const k = (i % 3) as 0 | 1 | 2;
      min[k] = Math.min(min[k], p);
      max[k] = Math.max(max[k], p);
    });
    // What is left out for want of sight still takes light away from its surroundings.
    const shade = occlude(this.pos, index, min, max), sorted = this.sorted();
    if (this.sight) this.tidy(sorted.index);
    return { verts: this.packed(), min, max, ...shade, ...sorted };
  }
  /** Lays the corners that are still in use one after another, and tells the index where they went. */
  private tidy(index: Uint32Array) {
    const to = new Map<number, number>(), old = { pos: this.pos, nrm: this.nrm, uvs: this.uvs, tag: this.tag };
    this.pos = [], this.nrm = [], this.uvs = [], this.tag = [];
    index.forEach((v, i) => {
      let at = to.get(v);
      if (at === undefined) {
        to.set(v, (at = to.size));
        for (const k of ["pos", "nrm", "tag"] as const) this[k].push(old[k][v * 3]!, old[k][v * 3 + 1]!, old[k][v * 3 + 2]!);
        this.uvs.push(old.uvs[v * 2]!, old.uvs[v * 2 + 1]!);
      }
      index[i] = at;
    });
  }
  private packed() {
    const n = this.pos.length / 3, buf = new ArrayBuffer(n * STRIDE), f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf), u16 = new Uint16Array(buf);
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE;
      for (const k of [0, 1, 2] as const) {
        f[(o >> 2) + k] = this.pos[i * 3 + k]!;
        i8[o + 12 + k] = this.nrm[i * 3 + k]! * 127;
      }
      u8[o + 15] = this.tag[i * 3]!;
      u16[(o + 16) >> 1] = Math.min(1, Math.max(0, this.uvs[i * 2]!)) * 65535;
      u16[(o + 18) >> 1] = Math.min(1, Math.max(0, this.uvs[i * 2 + 1]!)) * 65535;
      u8[o + 20] = this.tag[i * 3 + 1]!;
      u8[o + 21] = this.tag[i * 3 + 2]!;
    }
    return buf;
  }
  /** The triangles of a piece, in the index from `from` to `to`, that anybody could make out. */
  private seen(from: number, to: number): number[] {
    const { least, lean } = this.sight!, all: { at: number; area: number; wide: number }[] = [], p = (j: number, k: number) => this.pos[this.index[j]! * 3 + k]!;
    for (let j = from; j < to; j += 3) {
      const [ux, uy, uz, vx, vy, vz] = [p(j + 1, 0) - p(j, 0), p(j + 1, 1) - p(j, 1), p(j + 1, 2) - p(j, 2), p(j + 2, 0) - p(j, 0), p(j + 2, 1) - p(j, 1), p(j + 2, 2) - p(j, 2)] as const;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, whole = Math.hypot(nx, ny, nz);
      if (!whole) continue;
      // Parts that turn show every side. All else is judged from where most of it can be seen.
      const facing = this.restless.has(this.tag[this.index[j]! * 3 + 2]!) ? 1 : Math.cos(Math.max(0, Math.acos(Math.max(-1, Math.min(1, nz / whole))) - lean));
      if (facing <= 0) continue;
      const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz));
      all.push({ at: j, area: whole * facing, wide: (whole / long) * facing });
    }
    // An edge too thin to see goes, unless the piece is nothing but thin edges, like a wire.
    const most = Math.max(0, ...all.map((t) => t.area));
    return all.filter((t) => t.wide > least / 2 || t.area > most / 3).flatMap(({ at }) => [this.index[at]!, this.index[at + 1]!, this.index[at + 2]!]);
  }
  /** Large pieces first, so that drawing only the front of the index leaves out what would be too small to see. */
  private sorted(): Pick<MeshData, "index" | "cuts"> {
    const ends = [...this.starts.slice(1), this.index.length], pieces = this.starts.flatMap((from, i) => {
      const to = ends[i]!, lo = [9, 9, 9], hi = [-9, -9, -9];
      for (let j = from; j < to; j++) for (let k = 0; k < 3; k++) {
        const p = this.pos[this.index[j]! * 3 + k]!;
        lo[k] = Math.min(lo[k]!, p);
        hi[k] = Math.max(hi[k]!, p);
      }
      return to > from ? [{ from, to, size: Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) }] : [];
    }).sort((a, b) => b.size - a.size);
    const index = new Uint32Array(this.index.length), cuts = CUTS.map(() => 0);
    let n = 0;
    for (const { from, to, size } of pieces) {
      if (this.sight && size < this.sight.least) break;
      for (const v of this.sight ? this.seen(from, to) : this.index.slice(from, to)) index[n++] = v;
      CUTS.forEach((least, i) => size >= least && (cuts[i] = n));
    }
    return { index: index.slice(0, n), cuts };
  }
}

/** Fills a small volume with how much open air surrounds every point, by walking rays through the solid cells. */
function occlude(pos: readonly number[], index: Uint32Array, min: P3, max: P3): { ao: Uint8Array; aoSize: [number, number, number] } {
  const pad = 0.12;
  for (const k of [0, 1, 2] as const) (min[k] -= pad), (max[k] += pad);
  const long = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]), step = long / 40, size = [0, 1, 2].map((k) => Math.max(4, Math.ceil((max[k]! - min[k]!) / step))) as [number, number, number], [X, Y, Z] = size;
  // An empty border as wide as the longest ray spares every step a bounds check.
  const reach = 11, W = X + reach * 2, H = Y + reach * 2, solid = new Uint8Array(W * H * (Z + reach * 2)), at = (x: number, y: number, z: number) => x + reach + W * (y + reach + H * (z + reach));
  const gx = X / (max[0] - min[0]), gy = Y / (max[1] - min[1]), gz = Z / (max[2] - min[2]), p = pos;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3;
    const ax = (p[a]! - min[0]) * gx, ay = (p[a + 1]! - min[1]) * gy, az = (p[a + 2]! - min[2]) * gz, ux = (p[b]! - min[0]) * gx - ax, uy = (p[b + 1]! - min[1]) * gy - ay, uz = (p[b + 2]! - min[2]) * gz - az, vx = (p[c]! - min[0]) * gx - ax, vy = (p[c + 1]! - min[1]) * gy - ay, vz = (p[c + 2]! - min[2]) * gz - az;
    const n = Math.ceil(Math.max(Math.abs(ux), Math.abs(uy), Math.abs(uz), Math.abs(vx), Math.abs(vy), Math.abs(vz)) * 1.7) + 1;
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const s = u / n, t = v / n;
      solid[at(Math.floor(ax + ux * s + vx * t), Math.floor(ay + uy * s + vy * t), Math.floor(az + uz * s + vz * t))] = 1;
    }
  }
  const rays = 28, hops = 9, dirs = Array.from({ length: rays }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / rays, s = Math.sqrt(1 - y * y), a = i * 2.39996;
    return [Math.cos(a) * s, y, Math.sin(a) * s] as const;
  });
  const far = Array.from({ length: hops }, (_, h) => 1.2 + h * 1.15), freed = far.map((s) => (s / reach) ** 1.2 * 0.8);
  const hop = new Int32Array(rays * hops);
  dirs.forEach(([dx, dy, dz], r) => far.forEach((s, h) => (hop[r * hops + h] = Math.floor(0.5 + dx * s) + W * (Math.floor(0.5 + dy * s) + H * Math.floor(0.5 + dz * s)))));
  const ao = new Uint8Array(X * Y * Z * 4);
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    const here = at(x, y, z);
    let open = 0, bx = 0, by = 0, bz = 0;
    for (let r = 0; r < rays; r++) {
      let h = 0;
      while (h < hops && !solid[here + hop[r * hops + h]!]) h++;
      const free = h < hops ? freed[h]! : 1, d = dirs[r]!;
      open += free;
      bx += d[0] * free; by += d[1] * free; bz += d[2] * free;
    }
    const o = (x + X * (y + Y * z)) * 4, l = Math.hypot(bx, by, bz) || 1;
    ao[o] = (bx / l) * 127 + 128; ao[o + 1] = (by / l) * 127 + 128; ao[o + 2] = (bz / l) * 127 + 128; ao[o + 3] = (open / rays) * 255;
  }
  return { ao, aoSize: size };
}
