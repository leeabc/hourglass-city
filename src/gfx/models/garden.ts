/** 花園: everything that grows, from one old tree in an urn to the tree that carries a village. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model, V3 } from "@leeabc/engine/kit";
import { cage, chimney, cornice, FLOOR, paints } from "./parts.ts";

const GREEN = {
  pine: { c: "#34502c", t: T.leaf, r: 0.76 },
  sage: { c: "#5f7a3c", t: T.leaf, r: 0.72 },
  lime: { c: "#7b8d3f", t: T.leaf, r: 0.7 },
  white: { c: "#cdc4b2", t: T.leaf, r: 0.66 },
  crimson: { c: "#a32f3a", t: T.leaf, r: 0.62 },
  violet: { c: "#77579c", t: T.leaf, r: 0.64 },
  // One wood for trees and carpentry alike.
  timber: { c: "#5b4735", t: T.wood, r: 0.86, s: 2.2 },
  water: { c: "#d3ecec", t: T.crystal, r: 0.05, g: 0.5 },
  brick: { c: "#7e5341", t: T.brick, r: 0.9, s: 1.9 },
  marble: { c: "#b3a992", t: T.marble, r: 0.5, s: 2 },
  enamel: { c: "#c3c6b6", t: T.metal, r: 0.42, m: 0.05 },
  blush: { c: "#ff9db4", t: T.glow, r: 0.3, g: 2.6 },
} satisfies Record<string, Mat>;
type Green = keyof typeof GREEN;
const grown = (...names: Green[]): Record<string, Mat> => Object.fromEntries(names.map((n) => [n, GREEN[n]]));

// ---- things that grow ----

/** A soft curve through a few points, for wood and wrought iron. */
export function smooth(p: readonly V3[], n = 4): V3[] {
  const at = (i: number) => p[Math.min(p.length - 1, Math.max(0, i))]!, out: V3[] = [];
  for (let i = 0; i + 1 < p.length; i++) for (let j = 0; j < n; j++) {
    const t = j / n, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    const mix = (k: 0 | 1 | 2) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
    out.push([mix(0), mix(1), mix(2)]);
  }
  return [...out, at(p.length - 1)];
}
/** One pointed leaf growing up from the origin, bowed towards +z. */
export const blade = (k: Kit, l: number, w: number) => k.lathe([[w * 0.65, 0], [0, l]], 1, { from: -50, span: 100 });

/** x, y, z, radius and flatness of one ball of foliage. */
type Blob = readonly [number, number, number, number, number?];
/** Leaves over a ball centred on the origin, hanging outwards like shingles; `low` says how far down they reach, 2 being all round. */
function shingle(k: Kit, r: number, n: number, m: string, size: number, q = 1, low = 1.35) {
  k.m(m);
  for (let i = 0; i < n; i++) {
    const y = 1 - low * ((i + 0.5) / n) ** (low < 2 ? 1.3 : 1), a = i * 2.39996 + k.jitter(0.5), s = Math.sqrt(1 - y * y), R = r * (0.86 + k.rand() * 0.16);
    k.at(Math.sin(a) * s * R, y * R * q, Math.cos(a) * s * R, () => k.turn((Math.acos(y) * 153) / Math.PI + 50 + k.jitter(26), (a * 180) / Math.PI + k.jitter(50), 0, () => blade(k, size * (0.85 + k.rand() * 0.5), size * 0.8)));
  }
}
/** Foliage in masses, each dark within and lit on top. */
export function crown(k: Kit, blobs: readonly Blob[], dark: string, light: string, size: number, thick = 1) {
  for (const [x, y, z, r, q = 1] of blobs) {
    const n = thick * (r / size) ** 2;
    // A plain heart keeps the sky from showing through.
    if (r > 0.04) k.at(x, y - r * q * 0.62, z, () => k.ball(r * 0.62, 6, { m: dark, squash: q }));
    k.at(x, y, z, () => (shingle(k, r * 0.82, Math.round(n * 8.5), dark, size * 1.5, q, 2), shingle(k, r * 1.03, Math.round(n * 9), light, size, q)));
  }
}
/** Open blossoms sprinkled over the upper side of a ball of radius `r` centred on the origin. */
function blossoms(k: Kit, r: number, n: number, m: string, size = 0.009, q = 1, low = 1.25) {
  k.m(m);
  for (let i = 0; i < n; i++) {
    const y = 1 - (low * (i + 0.5)) / n, a = i * 2.39996 + k.jitter(0.6), s = Math.sqrt(1 - y * y);
    k.at(Math.sin(a) * s * r, y * r * q, Math.cos(a) * s * r, () => k.turn((Math.acos(y) * 180) / Math.PI, (a * 180) / Math.PI, 0, () => k.around(5, 0, () => k.turn(-58, 0, 0, () => k.lathe([[0, 0], [size * 0.6, size]], 1, { from: -45, span: 90 })))));
  }
}
/** Low flowering bush standing on the origin. */
function bush(k: Kit, r: number, bloom?: string, n = 12, dark = "pine", light = "sage") {
  crown(k, [[0, r * 0.85, 0, r, 0.85]], dark, light, Math.min(0.0155, r * 0.48), 0.75);
  if (bloom) k.at(0, r * 0.85, 0, () => blossoms(k, r * 1.1, n, bloom, 0.0115, 0.85));
}
/** Vine hanging from the origin, its leaves turned towards +z. */
function trail(k: Kit, length: number, m: string, o: { bloom?: string; size?: number; out?: number } = {}) {
  const size = o.size ?? 0.0165, n = Math.round(length / (size * 0.36)), a = k.jitter(0.016), b = k.rand() * 6, out = o.out ?? 0.012;
  const at = (t: number): V3 => [a * Math.sin(t * 4 + b) - a * Math.sin(b), -length * t, out * Math.sin(Math.min(1, t * 2.2) * 1.57)];
  k.tube([0, 0.3, 0.65, 1].map(at), 0.0016, { m, sides: 3 });
  for (let i = 0; i < n; i++) {
    const t = (i + 0.4) / n, flower = o.bloom && i % 4 === 1;
    k.m(flower ? o.bloom! : m).at(...at(t), () => k.turn(115 + k.jitter(35), k.jitter(100), k.jitter(30), () => blade(k, size * (1.15 - t * 0.45) * (0.8 + k.rand() * 0.5), size * 0.8)));
  }
}
/** Creeper spread over a wall facing +z. A negative `h` lets it hang down from the origin instead. */
export function creeper(k: Kit, w: number, h: number, n: number, ms: readonly string[], size = 0.015, stem = "timber") {
  for (let i = 0; i < 3; i++) k.tube(smooth([[k.jitter(w * 0.1), 0, 0.002], [k.jitter(w * 0.25), h * 0.4, 0.004], [k.jitter(w * 0.3), h * 0.85, 0.003]], 3), 0.002, { m: stem, sides: 3, r2: 0.001 });
  for (let i = 0; i < n; i++) {
    const t = k.rand() ** 1.25, x = k.jitter(w / 2) * (1 - t * 0.5) * (0.75 + 0.25 * Math.sin(t * 21));
    k.m(ms[Math.floor(k.rand() ** 1.5 * ms.length)]!).at(x, h * t, 0.003 + k.rand() * 0.012, () => k.turn(-18 + k.jitter(30), k.jitter(45), 180 + k.jitter(75), () => blade(k, size * (0.75 + k.rand() * 0.5), size * 0.9)));
  }
}
/** Spray of long blades. */
export function grass(k: Kit, n: number, l: number, m = "sage") {
  k.m(m);
  for (let i = 0; i < n; i++) k.turn(14 + k.rand() * 42, i * 137.5, 0, () => blade(k, l * (0.6 + k.rand() * 0.5), l * 0.13));
}
/** Wood that has twisted for a hundred years: strands wound round one path. */
function trunk(k: Kit, path: readonly V3[], r: number, r2: number, n: number, turns: number, step = 4) {
  const line = smooth(path, step);
  for (let j = 0; j < n; j++) k.tube(line.map((p, i): V3 => {
    const t = i / (line.length - 1), a = (j / n) * Math.PI * 2 + turns * Math.PI * 2 * t, R = (r + (r2 - r) * t) * 0.55;
    return [p[0] + Math.sin(a) * R, p[1], p[2] + Math.cos(a) * R];
  }), r * 0.62, { m: "timber", r2: r2 * 0.62, sides: 6 });
}
const limb = (k: Kit, path: readonly V3[], r: number, r2: number) => k.tube(smooth(path, 3), r, { m: "timber", r2, sides: 6 });

function cypress(k: Kit, h: number) {
  k.tube([[0, 0, 0], [0, h * 0.14, 0]], h * 0.022, { m: "timber", sides: 5 });
  for (const [y, r, tall] of [[0.04, 0.088, 0.56], [0.29, 0.08, 0.48], [0.56, 0.052, 0.44]] as const) k.at(0, y * h, 0, () => {
    k.leaves(r * h, Math.round(105 * (r / 0.1) * (h / 0.25)), { m: "pine", size: 0.0155, squash: tall / (2 * r) });
  });
}
/** Palm: ringed stem, and fronds that arch over with a comb of leaflets on both sides. */
function palm(k: Kit, h: number, r: number, fronds: number, m: string, lean = 0) {
  const line = smooth([[0, 0, 0], [lean * 0.2, h * 0.5, 0], [lean, h, 0]], 4);
  k.tube(line, r * 0.075, { m: "timber", r2: r * 0.05, sides: 7 });
  for (const p of line.slice(1)) k.at(p[0], p[1] - h * 0.04, p[2], () => k.lathe([[r * 0.05, 0], [r * 0.085, h * 0.035], [r * 0.045, h * 0.05]], 7, { m: "timber" }));
  k.at(lean, h, 0, () => {
    for (let i = 0; i < fronds; i++) k.turn(0, i * 137.5, 0, () => {
      const lift = 1.25 - (i / fronds) * 1.15 + k.jitter(0.12), at = (t: number): V3 => [0, r * (lift * t - 1.0 * t * t), r * t * (1 - 0.16 * lift * t)];
      k.tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.0025, { m, sides: 3, r2: 0.0008 });
      for (let j = 1; j <= 10; j++) for (const s of [1, -1]) {
        const t = j / 10.5;
        k.m(m).at(...at(t), () => k.turn(98 + t * 28 + k.jitter(8), s * (74 - t * 42), 0, () => blade(k, r * 0.36 * Math.sin(Math.PI * (0.16 + t * 0.74)), r * 0.07)));
      }
    });
  });
}

// ---- things that are made ----

function lamppost(k: Kit, h: number, m = "trim") {
  k.lathe([[0.017, 0], [0.017, 0.008], [0.009, 0.016], [0.006, 0.034], [0.0045, h - 0.012], [0.008, h - 0.006], [0.008, h]], 8, { m });
  k.at(0, h, 0, () => k.lantern(0.017, { frame: m }));
}
/** Iron railing with spear points. */
function spears(k: Kit, w: number, h: number, m = "trim") {
  const n = Math.max(3, Math.round(w / 0.022));
  k.at(0, h * 0.16, 0, () => k.box(w, 0.0045, 0.006, { m, b: 0 }));
  k.at(0, h * 0.78, 0, () => k.box(w, 0.0045, 0.006, { m, b: 0 }));
  k.row(n, w - 0.01, () => (k.box(0.0034, h * 0.9, 0.0034, { m, b: 0 }), k.at(0, h * 0.87, 0, () => k.lathe([[0.002, 0], [0.0048, h * 0.05], [0, h * 0.18]], 4, { m }))));
}
/** Scroll of wrought iron in the x, y plane, curling up from the origin towards +x. */
const scroll = (k: Kit, s: number, m = "trim") => k.tube(Array.from({ length: 13 }, (_, i): V3 => {
  const t = i / 12, a = t * 7.4 - 1.57, q = s * 0.5 * (1 - t * 0.78);
  return [s * 0.32 + Math.sin(a + 1.57) * q * 0.6 - s * 0.32 * (1 - t), s * 0.5 - Math.cos(a + 1.57) * q, 0];
}), s * 0.035, { m, sides: 4 });
/** Paving: flags with a little moss between them. */
function flags(k: Kit, w: number, d: number, nx: number, nz: number, m = "stone") {
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.at(-w / 2 + (w * (i + 0.5)) / nx, 0, -d / 2 + (d * (j + 0.5)) / nz, () => k.box((w / nx) * 0.95, 0.009 + k.rand() * 0.003, (d / nz) * 0.95, { m, b: 0 }));
}
function bench(k: Kit, w = 0.17) {
  for (let i = 0; i < 4; i++) k.at(0, 0.044, -0.02 + i * 0.0135, () => k.box(w, 0.006, 0.0115, { m: "timber", b: 0 }));
  for (let i = 0; i < 3; i++) k.at(0, 0.06 + i * 0.015, -0.031 - i * 0.003, () => k.box(w, 0.011, 0.005, { m: "timber", b: 0 }));
  k.pair(() => k.at(w / 2 - 0.012, 0, 0, () => {
    k.tube(smooth([[0, 0, 0.026], [0, 0.03, 0.02], [0, 0.042, -0.01], [0, 0.066, -0.032], [0, 0.108, -0.042]], 3), 0.0035, { m: "trim", sides: 5 });
    k.tube(smooth([[0, 0, -0.036], [0, 0.03, -0.024], [0, 0.043, -0.014]], 3), 0.0035, { m: "trim", sides: 5 });
    k.tube(smooth([[0, 0.043, 0.024], [0, 0.07, 0.026], [0, 0.073, 0.008], [0, 0.07, -0.032]], 3), 0.003, { m: "trim", sides: 5 });
  }));
}
/** Potted flowers. */
function planter(k: Kit, r: number, bloom: string, m = "stone") {
  k.lathe([[0, 0], [r * 0.72, 0], [r * 0.72, r * 0.16], [r * 0.6, r * 0.24], [r * 0.94, r * 1.3], [r * 1.08, r * 1.36], [r * 1.08, r * 1.56], [r * 0.9, r * 1.56], [r * 0.86, r * 1.35], [0, r * 1.35]], 9, { m });
  k.at(0, r * 1.25, 0, () => bush(k, r * 1.15, bloom, 12));
}
/** Water pouring from the origin over a lip and down by `h`. */
function pour(k: Kit, w: number, h: number, out: number) {
  const n = Math.max(3, Math.round(w / 0.0085));
  k.row(n, w * 0.92, () => {
    const o = out * (0.88 + k.rand() * 0.22), x = k.jitter(0.004);
    k.tube(smooth([[0, 0.002, -0.012], [0, 0, o * 0.55], [x * 0.5, -h * 0.3, o], [x, -h * (0.94 + k.rand() * 0.06), o * 1.14]], 2), 0.0068, { m: "water", sides: 5, r2: 0.0054 });
  });
  for (let i = 0; i < n; i += 2) k.at(k.jitter(w * 0.6), -h - 0.002, out * 1.15 + k.jitter(0.012), () => k.ball(0.006 + k.rand() * 0.005, 5, { m: "water", squash: 0.7 }));
}

// ---- 1 盆栽 ----

const bonsai: Model = {
  mats: { ...paints(1, "copper"), ...grown("pine", "sage", "lime", "white", "crimson", "violet", "timber", "marble") },
  parts: { lampA: { at: [-0.183, -0.004, 0.035], swing: 0.7 }, lampB: { at: [0.2, 0.064, 0.02], swing: 0.7 } },
  build(k) {
    cage(k, 1);
    k.at(0, FLOOR, 0, () => {
      flags(k, 0.88, 0.78, 6, 5);
      k.at(0, 0.008, -0.05, () => {
        // Plinth.
        k.box(0.37, 0.024, 0.37, { m: "stone" });
        k.at(0, 0.024, 0, () => k.box(0.31, 0.02, 0.31, { m: "stone" }));
        k.at(0, 0.044, 0, () => (k.box(0.25, 0.086, 0.25, { m: "stone" }), k.sides(0.25, 0.25, (_, s) => {
          k.at(0, 0.014, 0.001, () => k.box(0.18, 0.058, 0.006, { m: "marble", b: 0.003 }));
          k.at(0, 0.043, 0.005, () => k.turn(90, 0, 0, () => (k.hoop(0.02, 0.0028, { m: "stone", seg: 14, sides: 4 }), k.lathe([[0.014, 0], [0.01, 0.004], [0.006, 0.003], [0, 0.006]], 8, { m: "stone" }))));
          if (s < 2) k.pair(() => k.at(0.026, 0.033, 0.005, () => scroll(k, 0.036, "stone")));
        })));
        k.at(0, 0.13, 0, () => cornice(k, 0.25, 0.25, { h: 0.02 }));
        // Urn: fluted bowl, garlands, a pair of scrolled handles.
        k.at(0, 0.15, 0, () => {
          k.lathe([[0, 0], [0.088, 0], [0.088, 0.01], [0.072, 0.018], [0.042, 0.03], [0.035, 0.044], [0.044, 0.05], [0.037, 0.057], [0.052, 0.066], [0.1, 0.085], [0.13, 0.113], [0.137, 0.137], [0.126, 0.163], [0.121, 0.187], [0.132, 0.21], [0.16, 0.226], [0.173, 0.23], [0.177, 0.239], [0.169, 0.246], [0.15, 0.244], [0.14, 0.232], [0, 0.232]], 32, { m: "marble" });
          k.around(24, 0, () => k.tube([[0, 0.069, 0.056], [0, 0.087, 0.103], [0, 0.133, 0.137]], 0.004, { m: "marble", sides: 5, r2: 0.008 }));
          k.around(34, 0.168, () => k.at(0, 0.219, 0, () => k.box(0.009, 0.0085, 0.008, { m: "marble", b: 0 })));
          k.around(8, 0.124, () => k.at(0, 0.196, 0, () => k.ball(0.008, 6, { m: "brass" })));
          k.around(8, 0, () => k.tube(Array.from({ length: 7 }, (_, i): V3 => {
            const a = ((i / 6 - 0.5) * Math.PI) / 4;
            return [Math.sin(a) * 0.13, 0.196 - Math.cos((i / 6 - 0.5) * Math.PI) * 0.026, Math.cos(a) * 0.13];
          }), 0.0045, { m: "marble", sides: 5 }), 22.5);
          k.pair(() => k.tube(smooth([[0.13, 0.12, 0], [0.165, 0.126, 0], [0.19, 0.16, 0], [0.185, 0.2, 0], [0.16, 0.208, 0], [0.152, 0.192, 0], [0.163, 0.184, 0]], 3), 0.007, { m: "marble", r2: 0.005 }));
          k.at(0, 0.236, 0, () => {
            k.drum(0.145, 0.012, 24, { m: "pine" });
            // The tree.
            trunk(k, [[0.0, 0, 0], [-0.035, 0.045, 0.012], [0.028, 0.1, 0.005], [-0.012, 0.155, -0.008], [0.03, 0.21, 0], [0.024, 0.255, 0]], 0.036, 0.014, 5, 0.8, 3);
            for (let i = 0; i < 6; i++) k.turn(0, i * 60 + 12, 0, () => limb(k, [[0, 0.036, 0.014], [0, 0.02, 0.04], [0.012, 0.007, 0.075 + k.rand() * 0.025], [0.02, -0.002, 0.11]], 0.012, 0.004));
            limb(k, [[-0.02, 0.05, 0.01], [-0.075, 0.07, 0.03], [-0.12, 0.062, 0.05], [-0.185, 0.085, 0.05]], 0.014, 0.004);
            limb(k, [[0.02, 0.1, 0], [0.07, 0.112, 0.02], [0.11, 0.14, 0.01], [0.2, 0.14, 0.02]], 0.013, 0.004);
            limb(k, [[-0.01, 0.15, 0], [-0.05, 0.185, -0.03], [-0.1, 0.19, -0.04], [-0.14, 0.215, -0.02]], 0.011, 0.004);
            limb(k, [[0, 0.14, 0], [0.01, 0.16, 0.05], [0.04, 0.16, 0.09]], 0.009, 0.004);
            limb(k, [[0.02, 0.2, 0], [0.07, 0.225, -0.02], [0.13, 0.24, -0.04]], 0.009, 0.004);
            crown(k, [
              [-0.19, 0.103, 0.05, 0.075, 0.52], [-0.125, 0.112, 0.075, 0.06, 0.52], [0.2, 0.158, 0.02, 0.078, 0.5], [0.14, 0.168, 0.05, 0.055, 0.52],
              [-0.145, 0.232, -0.02, 0.08, 0.5], [-0.075, 0.236, 0.012, 0.056, 0.52], [0.045, 0.178, 0.1, 0.05, 0.55], [0.125, 0.256, -0.04, 0.07, 0.52],
              [0.015, 0.292, 0, 0.09, 0.55], [0.03, 0.33, -0.01, 0.055, 0.6], [0, 0.22, -0.11, 0.075, 0.55],
            ], "pine", "sage", 0.0178, 0.88);
            for (const [x, y, z, r] of [[-0.19, 0.103, 0.05, 0.076], [0.2, 0.158, 0.02, 0.079], [-0.145, 0.232, -0.02, 0.081], [0.015, 0.292, 0, 0.092], [0.125, 0.256, -0.04, 0.071]] as const) k.at(x, y + 0.004, z, () => blossoms(k, r, 11, "white", 0.011, 0.55));
            // Flowers crowd the rim and spill over it.
            k.around(12, 0.124, (i) => k.at(0, 0.002, 0, () => bush(k, 0.027 + (i % 3) * 0.004, ["crimson", "white", "violet"][i % 3], 10, "pine", i % 2 ? "sage" : "lime")));
            k.around(14, 0.163, (i) => k.at(0, 0.014, 0, () => trail(k, [0.1, 0.17, 0.07, 0.21, 0.12][(i * 2) % 5]!, i % 3 ? "sage" : "lime", { bloom: i % 2 ? "violet" : undefined, out: 0.022 })), -100, 200);
          });
        });
      });
      const hung = (len: number) => (k.tube([[0, 0.004, 0], [0, -len, 0]], 0.0014, { m: "brass", sides: 4 }), k.at(0, -len - 0.027, 0, () => k.lantern(0.0145)));
      k.moving("lampA", () => k.at(-0.183, 0.458, 0.035, () => hung(0.052)));
      k.moving("lampB", () => k.at(0.2, 0.526, 0.02, () => hung(0.06)));
      // Around the plinth.
      k.at(0.29, 0.01, 0.2, () => k.turn(0, -14, 0, () => bench(k)));
      k.at(-0.36, 0.01, 0.16, () => lamppost(k, 0.24));
      k.at(0.4, 0.01, -0.04, () => lamppost(k, 0.2));
      k.at(-0.26, 0.01, 0.2, () => planter(k, 0.032, "crimson"));
      for (const [x, z, r, b] of [[-0.21, 0.04, 0.034, "violet"], [0.21, 0.06, 0.03, "crimson"], [-0.3, -0.06, 0.036, "white"], [0.27, -0.16, 0.036, "violet"], [-0.33, -0.25, 0.05, "crimson"]] as const) k.at(x, 0.006, z, () => bush(k, r, b, 14));
      for (const [x, z] of [[-0.31, 0.27], [0.2, 0.13], [0.39, 0.09], [-0.08, 0.2], [0.09, 0.2], [-0.39, 0.02]] as const) k.at(x, 0.008, z, () => grass(k, 14, 0.05, k.rand() > 0.5 ? "sage" : "lime"));
      // Watering can.
      k.at(0.14, 0.01, 0.27, () => k.turn(0, 24, 0, () => {
        k.lathe([[0, 0], [0.021, 0], [0.022, 0.004], [0.019, 0.032], [0.015, 0.034], [0, 0.034]], 12, { m: "copper" });
        k.tube([[0.017, 0.009, 0], [0.036, 0.026, 0], [0.048, 0.043, 0]], 0.0042, { m: "copper", r2: 0.003, sides: 5 });
        k.at(0.047, 0.041, 0, () => k.turn(0, 0, -40, () => k.drum(0.004, 0.006, 8, { m: "copper", top: 0.009 })));
        k.tube(smooth([[-0.018, 0.008, 0], [-0.036, 0.022, 0], [-0.022, 0.05, 0], [0.012, 0.046, 0], [0.013, 0.033, 0]], 3), 0.0024, { m: "copper", sides: 5 });
      }));
    });
  },
};

// ---- 2 小庭園 ----

const cottageGarden: Model = {
  mats: { ...paints(2, "slate", "frame", "pane"), ...grown("pine", "sage", "white", "crimson", "violet", "water", "timber", "brick") },
  build(k) {
    cage(k, 2);
    k.at(0, FLOOR, 0, () => {
      k.box(0.88, 0.006, 0.78, { m: "pine", b: 0.002 });
      k.scale(1.12, 1, 1, () => k.leaves(0.37, 520, { m: "sage", size: 0.026, squash: 0.02 }));
      // Path from the gate, round the fountain, to the shed.
      k.at(0, 0.006, 0.24, () => flags(k, 0.13, 0.26, 3, 6));
      k.at(0, 0.006, 0.06, () => k.around(16, 0.125, () => k.box(0.05, 0.009, 0.042, { m: "stone", b: 0 })));
      k.at(0.16, 0.006, -0.05, () => k.turn(0, 40, 0, () => flags(k, 0.09, 0.12, 2, 3)));
      // Walls: tall at the back and sides, low with a railing in front.
      const wall = (w: number, h: number) => {
        k.box(w, h, 0.028, { m: "brick", b: 0.002 });
        k.box(w, 0.016, 0.036, { m: "stone", b: 0.002 });
        k.at(0, h, 0, () => k.row(Math.round(w / 0.07), w - 0.07, () => k.box(0.0685, 0.012, 0.042, { m: "stone", b: 0.003 })));
      };
      const pier = (h: number, ball = true) => {
        k.box(0.05, h, 0.05, { m: "brick", b: 0.002 });
        k.box(0.058, 0.02, 0.058, { m: "stone", b: 0.003 });
        k.at(0, h, 0, () => (k.box(0.064, 0.012, 0.064, { m: "stone", b: 0.003 }), k.at(0, 0.012, 0, () => k.lathe([[0.024, 0], [0.012, 0.008], [0.01, 0.014]], 10, { m: "stone" })), ball && k.at(0, 0.024, 0, () => k.ball(0.019, 8, { m: "stone" }))));
      };
      k.at(0, 0, -0.375, () => wall(0.84, 0.3));
      k.pair(() => k.at(0.412, 0, 0, () => k.turn(0, 90, 0, () => wall(0.7, 0.24))));
      k.pair(() => (k.at(0.418, 0, 0.36, () => pier(0.22)), k.at(0.418, 0, -0.368, () => pier(0.33))));
      k.pair(() => k.at(0.253, 0, 0.36, () => (wall(0.27, 0.072), k.at(0, 0.082, 0, () => spears(k, 0.275, 0.1)))));
      // Gate piers with lanterns, the gate ajar, an iron arch smothered in roses.
      k.pair(() => k.at(0.1, 0, 0.36, () => (pier(0.21, false), k.at(0, 0.234, 0, () => k.lantern(0.017, { frame: "trim" })))));
      k.pair(() => k.at(0.072, 0.012, 0.356, () => k.turn(0, 38, 0, () => k.at(-0.034, 0, 0, () => {
        spears(k, 0.064, 0.2, "trim");
        k.at(0, 0.068, 0.002, () => k.pair(() => k.at(0.002, 0, 0, () => scroll(k, 0.054, "trim"))));
      }))));
      k.at(0, 0, 0.32, () => {
        const arc = (R: number, n = 15): V3[] => [[R, 0, 0], [R, 0.16, 0], ...Array.from({ length: n }, (_, i): V3 => [Math.cos((i / (n - 1)) * Math.PI) * R, 0.32 + Math.sin((i / (n - 1)) * Math.PI) * R, 0]), [-R, 0.16, 0], [-R, 0, 0]];
        for (const z of [-0.028, 0.012]) for (const R of [0.118, 0.142]) k.at(0, 0, z, () => k.tube(arc(R), 0.0032, { m: "trim", sides: 5 }));
        arc(0.13).forEach(([x, y], i) => i % 2 && k.at(x, y, -0.008, () => k.box(0.005, 0.005, 0.042, { m: "trim", b: 0 })));
        for (let i = 0; i < 19; i++) {
          const t = i / 18, turn = t * 1.9 - 0.45, a = Math.PI * Math.min(1, Math.max(0, turn)), y = turn < 0 ? 0.32 + turn * 0.6 : turn > 1 ? 0.32 - (turn - 1) * 0.6 : 0.32 + Math.sin(a) * 0.132;
          k.at(Math.cos(a) * 0.132 + k.jitter(0.008), y, -0.004 + k.jitter(0.012), () => {
            const r = 0.024 + k.rand() * 0.012;
            crown(k, [[0, 0, 0, r]], "pine", "sage", 0.0145, 0.95);
            blossoms(k, r * 1.04, 8, i % 5 === 3 ? "white" : "crimson", 0.0105, 1, 1.5);
          });
        }
      });
      // Fountain.
      k.at(0, 0.008, 0.06, () => {
        k.lathe([[0, 0], [0.088, 0], [0.088, 0.008], [0.08, 0.014], [0.082, 0.032], [0.092, 0.038], [0.092, 0.045], [0.074, 0.045], [0.07, 0.024], [0, 0.024]], 24, { m: "stone" });
        k.drum(0.073, 0.036, 24, { m: "water", b: 0 });
        k.lathe([[0.024, 0.03], [0.024, 0.044], [0.013, 0.054], [0.01, 0.08], [0.016, 0.094], [0.012, 0.1], [0.05, 0.116], [0.054, 0.123], [0.046, 0.123], [0, 0.112]], 18, { m: "stone" });
        k.at(0, 0.11, 0, () => (k.lathe([[0.014, 0], [0.007, 0.016], [0.013, 0.034], [0.022, 0.042], [0.018, 0.046], [0, 0.04]], 12, { m: "brass" }), k.at(0, 0.04, 0, () => k.lathe([[0.006, 0], [0.004, 0.018], [0, 0.034]], 6, { m: "water" }))));
        k.around(10, 0, () => k.tube([[0, 0.122, 0.049], [0, 0.119, 0.057], [0, 0.09, 0.063], [0, 0.036, 0.066]], 0.0032, { m: "water", sides: 4 }));
        k.around(6, 0, () => k.tube([[0, 0.156, 0.018], [0, 0.156, 0.026], [0, 0.14, 0.033], [0, 0.12, 0.035]], 0.0022, { m: "water", sides: 4 }), 15);
      });
      // Shed.
      k.at(0.215, 0.006, -0.205, () => {
        const w = 0.27, d = 0.24, h = 0.24;
        k.box(w + 0.02, 0.028, d + 0.02, { m: "stone" });
        k.box(w, h, d, { m: "timber" });
        k.sides(w, d, (q) => k.row(Math.round(q / 0.024), q - 0.022, () => k.at(0, 0.028, 0.001, () => k.box(0.0215, h - 0.03, 0.007, { m: "timber", b: 0.002 }))));
        k.at(0, h, 0, () => {
          k.gable(w, 0.19, d, { roof: "slate", wall: "timber", over: 0.026, tile: 0.041, along: true });
          for (const s of [1, -1]) k.at(0, 0.196, d / 2 + 0.026, () => k.turn(0, 0, s * 144.6, () => k.box(0.014, 0.262, 0.008, { m: "frame", b: 0.002 })));
          k.at(0, 0.062, d / 2, () => k.window(0.056, 0.066, { arch: true, bars: [2, 2], t: 0.006 }));
          k.at(0.075, 0.08, -0.07, () => chimney(k, 0.15, "brick", 0.045));
        });
        k.at(0, 0, d / 2 + 0.004, () => {
          k.at(-0.062, 0, 0, () => k.door(0.075, 0.17, { m: "pine", arch: true }));
          k.at(0.06, 0.08, 0, () => (k.window(0.092, 0.095, { bars: [3, 3], t: 0.007 }), k.at(0, -0.03, 0.02, () => (k.box(0.11, 0.018, 0.024, { m: "frame", b: 0.002 }), k.row(4, 0.08, (i) => k.at(0, 0.006, 0, () => bush(k, 0.016, i % 2 ? "white" : "crimson", 8)))))));
          k.at(-0.002, 0.15, 0.012, () => k.lantern(0.011, { frame: "trim" }));
          k.at(-0.12, 0, 0, () => creeper(k, 0.08, 0.36, 130, ["sage", "pine", "violet"]));
          k.at(-0.02, 0.235, 0.006, () => creeper(k, 0.2, -0.06, 90, ["sage", "violet", "pine"]));
        });
        k.at(-w / 2 - 0.004, 0, 0, () => k.turn(0, -90, 0, () => k.at(0, 0.08, 0, () => k.window(0.08, 0.09, { bars: [3, 3], t: 0.006 }))));
      });
      // The old tree, and a young one in blossom.
      k.at(-0.222, 0.004, -0.17, () => {
        trunk(k, [[0.01, 0, 0.01], [-0.012, 0.1, 0], [0.016, 0.22, 0], [0, 0.34, 0], [0.01, 0.5, -0.01]], 0.03, 0.011, 4, 0.5, 3);
        for (const p of [[[0, 0.24, 0], [-0.06, 0.32, 0.02], [-0.13, 0.4, 0.04]], [[0.01, 0.26, 0], [0.07, 0.35, 0.03], [0.1, 0.42, 0.05]], [[0, 0.32, 0], [-0.03, 0.42, -0.05], [-0.07, 0.52, -0.06]], [[0, 0.24, 0.01], [0.0, 0.32, 0.07], [-0.03, 0.38, 0.11]]] as const) limb(k, p, 0.012, 0.004);
        crown(k, [[-0.115, 0.42, 0.04, 0.088, 0.85], [0.1, 0.45, 0.045, 0.088, 0.85], [-0.02, 0.42, 0.11, 0.08, 0.85], [-0.06, 0.55, -0.05, 0.1, 0.85], [0.07, 0.57, -0.02, 0.095, 0.85], [0.0, 0.655, 0, 0.085, 0.85], [0.0, 0.47, -0.1, 0.085], [-0.13, 0.5, -0.05, 0.065], [0.02, 0.53, 0.09, 0.075, 0.85]], "pine", "sage", 0.024, 0.9);
      });
      k.at(-0.31, 0.004, 0.17, () => {
        limb(k, [[0, 0, 0], [0.012, 0.08, 0], [-0.006, 0.17, 0], [0.006, 0.24, 0]], 0.011, 0.005);
        limb(k, [[0.004, 0.12, 0], [0.03, 0.17, 0.01], [0.05, 0.22, 0.02]], 0.006, 0.003);
        crown(k, [[0, 0.265, 0, 0.055, 0.9], [0.042, 0.232, 0.022, 0.042, 0.9], [-0.038, 0.228, 0.012, 0.042, 0.9]], "sage", "white", 0.0145);
        for (const [x, y, z, r] of [[0, 0.268, 0, 0.056], [0.042, 0.235, 0.024, 0.044], [-0.038, 0.231, 0.014, 0.044]] as const) k.at(x, y, z, () => blossoms(k, r, 12, "crimson", 0.0085, 0.9));
      });
      // Beds: taller at the back, a mix of colours in front.
      const bed = (x: number, z: number, w: number, n: number, blooms: readonly string[]) => k.at(x, 0.006, z, () => {
        k.box(w, 0.012, 0.075, { m: "stone", b: 0.002 });
        k.row(n, w - 0.04, (i) => k.at(0, 0.008, k.jitter(0.01), () => bush(k, 0.025 + k.rand() * 0.009, blooms[i % blooms.length], 10, "pine", i % 2 ? "sage" : "pine")));
      });
      bed(0.25, 0.27, 0.26, 5, ["violet", "crimson", "white"]);
      bed(-0.25, 0.28, 0.26, 5, ["white", "violet", "crimson"]);
      k.at(-0.375, 0, -0.03, () => k.turn(0, 90, 0, () => bed(0, 0, 0.3, 4, ["violet", "white"])));
      k.at(0.375, 0, 0.13, () => k.turn(0, 90, 0, () => bed(0, 0, 0.18, 3, ["crimson", "violet"])));
      k.pair((s) => k.at(0.42, 0.25, s * 0.08, () => k.turn(0, 90, 0, () => creeper(k, 0.34, -0.22, 190, ["pine", "sage", s > 0 ? "white" : "violet"], 0.012))));
      k.at(-0.02, 0, -0.36, () => creeper(k, 0.22, 0.32, 150, ["pine", "sage", "crimson"]));
      for (const x of [0.345, 0.17]) k.at(x, 0.084, 0.372, () => creeper(k, 0.1, -0.075, 40, ["pine", "sage"], 0.0135));
      for (const x of [-0.36, -0.19]) k.at(x, 0.084, 0.372, () => creeper(k, 0.1, -0.078, 42, ["sage", "pine", "violet"], 0.0135));
    });
  },
};

// ---- 3 溫室 ----

const glasshouse: Model = {
  mats: { ...paints(3, "brick", "pane"), ...grown("pine", "sage", "lime", "white", "crimson", "violet", "timber", "enamel") },
  build(k) {
    cage(k, 3);
    const bar = (p: readonly V3[], r = 0.0034, sides = r < 0.003 ? 3 : 4) => k.tube(p, r, { m: "enamel", sides });
    k.at(0, FLOOR, -0.02, () => {
      flags(k, 0.88, 0.74, 8, 7);
      const base = 0.05;
      /** A rib from the wall up its curve: half width `a`, wall `h`, rise `v`. Returns [out, up]. */
      const rib = (a: number, h: number, v: number, stop = 0, n = 8) => [[a, 0], ...Array.from({ length: n + 1 }, (_, i) => {
        const t = (i / n) * (Math.PI / 2 - stop);
        return [Math.cos(t) ** 0.9 * a, h + Math.sin(t) * v] as const;
      })] as const;
      // ---- wings: straight in the middle, round at the end ----
      k.pair((side) => {
        const x0 = 0.17, x1 = 0.262, a = 0.158, h = 0.155, v = 0.185, z0 = -0.02, line = rib(a, h, v);
        k.at(0, 0, z0, () => {
          // Low brick wall and its stone sill.
          for (const s of [1, -1]) k.at((x0 + x1) / 2, 0, s * a, () => (k.box(x1 - x0 + 0.004, base, 0.016, { m: "brick", b: 0.002 }), k.at(0, base, 0, () => k.box(x1 - x0 + 0.004, 0.008, 0.024, { m: "stone", b: 0.002 }))));
          k.at(x1, 0, 0, () => {
            k.lathe([[a - 0.008, 0], [a + 0.008, 0], [a + 0.008, base], [a + 0.012, base], [a + 0.012, base + 0.008], [a - 0.012, base + 0.008], [a - 0.012, base]], 20, { m: "stone", from: 0, span: 180 });
          });
          k.at(0, base + 0.008, 0, () => {
            for (let i = 0; i <= 4; i++) for (const s of [1, -1]) k.at(x0 + ((x1 - x0) * i) / 4, 0, 0, () => bar(line.map(([o, y]): V3 => [0, y, s * o]), i % 4 ? 0.0024 : 0.0042));
            for (let i = 1; i < 12; i++) k.at(x1, 0, 0, () => k.turn(0, i * 15, 0, () => bar(line.map(([o, y]): V3 => [0, y, o]), i % 3 ? 0.0024 : 0.0042)));
            // Purlins follow the plan at several heights.
            for (const [o, y] of [[a, h * 0.5], line[1]!, line[3]!, line[5]!, line[7]!] as const) bar([[x0, y, o], ...Array.from({ length: 13 }, (_, i): V3 => [x1 + Math.sin((i / 12) * Math.PI) * o, y, Math.cos((i / 12) * Math.PI) * o]), [x0, y, -o]], y === h ? 0.0052 : 0.0028);
            // Cresting along the ridge.
            k.at((x0 + x1) / 2, h + v, 0, () => (k.box(x1 - x0 + 0.02, 0.006, 0.012, { m: "enamel", b: 0.001 }), k.row(7, x1 - x0, () => k.lathe([[0.0035, 0.004], [0.002, 0.011], [0.0045, 0.016], [0, 0.026]], 5, { m: "enamel" }))));
            k.at(x1, h + v, 0, () => k.lathe([[0.012, 0], [0.012, 0.005], [0.005, 0.012], [0.008, 0.02], [0.002, 0.034], [0, 0.046]], 8, { m: "brass" }));
          });
        });
        // Beds and palms of the wing.
        k.at(0.27, 0.008, z0, () => {
          k.around(9, 0.106, (i) => bush(k, 0.026 + (i % 3) * 0.005, ["crimson", "white", "violet", undefined][i % 4], 12, "pine", i % 2 ? "sage" : "lime"), -20, 220);
          k.at(0, 0, 0.0, () => palm(k, 0.15, 0.13, 13, side > 0 ? "sage" : "pine"));
          crown(k, [[0.015, 0.075, -0.075, 0.06], [-0.055, 0.1, -0.03, 0.055], [0.07, 0.06, -0.01, 0.045]], "pine", "sage", 0.0225, 0.9);
          // Small lamps among the leaves, so that the wing glows from within.
          k.around(9, 0.128, (i) => k.at(0, 0.07 + (i % 3) * 0.022, 0, () => k.ball(0.0055, 4, { m: "glow" })), -10, 200);
          k.at(-0.055, 0, 0.055, () => grass(k, 20, 0.12, "lime"));
          k.at(0.05, 0, 0.07, () => grass(k, 16, 0.09, "sage"));
          k.at(-0.04, 0, -0.07, () => palm(k, 0.19, 0.11, 8, "pine"));
          k.at(0.005, 0.292, 0, () => (k.tube([[0, 0.055, 0], [0, 0, 0]], 0.0015, { m: "brass", sides: 4 }), k.at(0, -0.03, 0, () => k.lantern(0.02))));
        });
      });
      // ---- the great pavilion ----
      const W = 0.182, D = 0.275, H = 0.335, V = 0.185, stop = 0.62, up = rib(1, H, V, stop), neck = up[up.length - 1]!;
      const quarter = (o: number): V3[] => [[W * o, 0, D * o], [W * o, 0, -D * o], [-W * o, 0, -D * o], [-W * o, 0, D * o]];
      k.sides(W * 2, D * 2, (w, s) => {
        if (s) (k.box(w + 0.016, base, 0.016, { m: "brick", b: 0.002 }), k.at(0, base, 0, () => k.box(w + 0.024, 0.008, 0.024, { m: "stone", b: 0.002 })));
        else k.pair(() => k.at(w / 2 - 0.045, 0, 0, () => (k.box(0.1, base, 0.018, { m: "brick", b: 0.002 }), k.at(0, base, 0, () => k.box(0.106, 0.008, 0.026, { m: "stone", b: 0.002 })))));
      });
      k.at(0, base + 0.008, 0, () => {
        // Corner posts and hips, thick; glazing bars between them, thin.
        for (const sx of [1, -1]) for (const sz of [1, -1]) {
          bar(up.map(([o, y]): V3 => [sx * W * o, y, sz * D * o]), 0.0055, 5);
          k.at(sx * W, H + 0.004, sz * D, () => k.lathe([[0.01, 0], [0.01, 0.005], [0.004, 0.012], [0.008, 0.022], [0.001, 0.044], [0, 0.045]], 8, { m: "brass" }));
        }
        const bars = (n: number, across: boolean) => {
          for (const s of [1, -1]) for (let i = 1; i < n; i++) {
            const f = (i / n) * 2 - 1;
            // The doorway keeps its own frame.
            const from = across && s > 0 && Math.abs(f) < 0.42 ? 1 : 0;
            bar(up.slice(from).map(([o, y]): V3 => (across ? [f * W * o, y, s * D * o] : [s * W * o, y, f * D * o])), i % 3 ? 0.0024 : 0.0038);
          }
        };
        bars(9, true);
        bars(12, false);
        for (const i of [1, 3, 5, 7]) k.tube(quarter(up[i]![0]).map((p): V3 => [p[0], up[i]![1], p[2]]), i === 1 ? 0.006 : 0.003, { m: "enamel", sides: 4, closed: true });
        for (const y of [0.11, 0.225]) for (const s of [1, -1]) {
          if (s < 0) bar([[-W, y, -D], [W, y, -D]], 0.003);
          else k.pair(() => bar([[W * 0.42, y, D], [W, y, D]], 0.003));
          if (y > 0.2) bar([[s * W, y, D], [s * W, y, -D]], 0.003);
        }
        // Gutter with palmettes.
        k.at(0, H - 0.004, 0, () => k.sides(W * 2, D * 2, (w) => (k.box(w + 0.012, 0.01, 0.016, { m: "enamel", b: 0.002 }), k.row(Math.round(w / 0.032), w - 0.03, () => k.at(0, 0.01, 0, () => k.lathe([[0.003, 0], [0.006, 0.008], [0, 0.02]], 5, { m: "enamel" }))))));
        // Clerestory: a second little house of light on top.
        const nw = W * neck[0], nd = D * neck[0], cw = nw * 2, cd = nd * 2, ch = 0.062;
        k.at(0, neck[1], 0, () => {
          k.box(cw + 0.02, 0.01, cd + 0.02, { m: "enamel", b: 0.003 });
          k.at(0, 0.01, 0, () => {
            k.box(cw - 0.012, ch, cd - 0.012, { m: "timber", b: 0 });
            k.sides(cw - 0.01, cd - 0.01, (w) => k.row(Math.round(w / 0.042), w - 0.04, () => k.at(0, 0.008, 0, () => k.window(0.03, ch - 0.014, { frame: "enamel", bars: [2, 2], t: 0.0045 }))));
            k.at(0, ch, 0, () => {
              k.box(cw + 0.024, 0.009, cd + 0.024, { m: "enamel", b: 0.003 });
              const top = rib(1, 0, 0.075, 0, 6).slice(1), q = nw + 0.004, e = nd + 0.004;
              for (const s of [1, -1]) {
                for (let i = 0; i <= 10; i++) bar(top.map(([o, y]): V3 => [s * q * o, y + 0.008, (i / 5 - 1) * (e - 0.045 * (1 - o))]), i % 5 ? 0.0024 : 0.0038);
                for (let i = 1; i < 6; i++) bar(top.slice(0, 6).map(([o, y]): V3 => [(i / 3 - 1) * q * o, y + 0.008, s * (e - 0.045 * (1 - o))]), 0.0024);
              }
              for (const i of [2, 4]) k.tube(([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([a, b]): V3 => [a * q * top[i]![0], top[i]![1] + 0.008, b * (e - 0.045 * (1 - top[i]![0]))]), 0.0026, { m: "enamel", sides: 4, closed: true });
              k.at(0, 0.02, 0, () => k.ball(0.022, 12, { m: "glow" }));
              k.at(0, 0.083, 0, () => {
                k.box(0.014, 0.007, (e - 0.045) * 2 + 0.02, { m: "enamel", b: 0.002 });
                for (const z of [e - 0.045, 0.045 - e]) k.at(0, 0.006, z, () => k.lathe([[0.007, 0], [0.003, 0.008], [0.006, 0.014], [0.001, 0.032], [0, 0.033]], 8, { m: "brass" }));
                k.at(0, 0.006, 0, () => (k.lathe([[0.01, 0], [0.004, 0.01], [0.009, 0.02], [0.0025, 0.03], [0.0018, 0.062], [0, 0.064]], 8, { m: "brass" }), k.at(0.0, 0.046, 0, () => (k.box(0.05, 0.003, 0.002, { m: "brass", b: 0 }), k.at(0.022, 0.0015, 0, () => k.turn(0, 0, -90, () => k.lathe([[0.007, 0], [0, 0.014]], 4, { m: "brass" })))))));
              });
            });
          });
        });
      });
      // The door, under a fan of light.
      k.at(0, 0, D, () => {
        k.pair(() => k.at(0.078, 0, 0, () => (k.box(0.016, 0.235, 0.024, { m: "enamel", b: 0.003 }), k.at(0, 0.235, 0, () => k.box(0.022, 0.008, 0.03, { m: "enamel", b: 0.002 })))));
        k.pair(() => k.at(0.036, 0.022, 0.002, () => (k.window(0.058, 0.17, { frame: "enamel", bars: [2, 4], t: 0.006 }), k.at(-0.022, 0.07, 0.008, () => k.ball(0.004, 6, { m: "brass" })))));
        k.at(0, 0.21, 0.004, () => {
          k.box(0.158, 0.008, 0.02, { m: "enamel", b: 0.002 });
          for (const r of [0.072, 0.044]) bar(Array.from({ length: 13 }, (_, i): V3 => [Math.cos((i / 12) * Math.PI) * r, 0.034 + Math.sin((i / 12) * Math.PI) * r, 0]), r > 0.05 ? 0.005 : 0.003);
          for (let i = 1; i < 8; i++) bar([[0, 0.034, 0], [Math.cos((i / 8) * Math.PI) * 0.072, 0.034 + Math.sin((i / 8) * Math.PI) * 0.072, 0]], 0.0024);
          k.box(0.15, 0.036, 0.006, { m: "enamel", b: 0.002 });
          k.at(0, 0.034, 0.006, () => k.ball(0.009, 8, { m: "brass" }));
        });
        k.at(0, 0, 0.032, () => k.stairs(0.19, 0.022, 0.06, 3, { m: "stone" }));
        k.pair(() => k.at(0.12, 0.008, 0.035, () => lamppost(k, 0.15, "trim")));
      });
      // The jungle inside.
      k.at(0, 0.008, 0, () => {
        k.at(0.015, 0, -0.02, () => palm(k, 0.35, 0.165, 17, "sage", -0.015));
        k.at(-0.075, 0, 0.12, () => palm(k, 0.25, 0.13, 13, "pine", 0.01));
        k.at(0.085, 0, 0.13, () => palm(k, 0.19, 0.12, 13, "sage", -0.01));
        k.at(0.08, 0, -0.16, () => palm(k, 0.27, 0.13, 9, "pine"));
        // Tree ferns and creepers close the gaps, so the house looks full from outside.
        crown(k, [[-0.1, 0.16, -0.05, 0.07], [0.11, 0.14, 0.02, 0.062], [0, 0.11, -0.13, 0.095], [-0.05, 0.27, -0.14, 0.075], [0.07, 0.3, -0.05, 0.06]], "pine", "sage", 0.0235, 0.9);
        k.pair((s) => k.at(0.115, 0, 0.21, () => (bush(k, 0.045, s > 0 ? "crimson" : "white", 22, "pine", "sage"), k.at(-0.045, 0, -0.03, () => grass(k, 18, 0.12, "lime")))));
        k.pair((s) => k.at(0.12, 0, 0.02, () => bush(k, 0.045, s > 0 ? "violet" : "crimson", 20, "pine", "sage")));
        for (const [x, y, z] of [[-0.07, 0.33, 0.13], [0.075, 0.37, 0.09], [0.0, 0.32, 0.2]] as const) k.at(x, y, z, () => (k.tube([[0, 0.18, 0], [0, 0.028, 0]], 0.0015, { m: "brass", sides: 4 }), k.lantern(0.018)));
        for (const [x, z] of [[-0.12, 0.2], [0.12, 0.2], [-0.12, -0.1], [0.12, -0.05]] as const) k.at(x, 0.395, z, () => k.around(3, 0.006, () => trail(k, 0.09 + k.rand() * 0.08, k.rand() > 0.5 ? "sage" : "lime", { size: 0.013, bloom: "violet" })));
      });
      // Parterre in front.
      k.pair((s) => {
        k.at(0.28, 0.008, 0.31, () => (k.box(0.25, 0.012, 0.085, { m: "stone", b: 0.003 }), k.at(0, 0.008, 0, () => {
          k.row(5, 0.19, (i) => bush(k, 0.029, [s > 0 ? "crimson" : "violet", "white"][i % 2], 10));
          k.pair(() => k.at(0.108, 0, 0, () => k.leaves(0.02, 60, { m: "pine", size: 0.011, squash: 2.4 })));
        })));
        k.at(0.4, 0.008, 0.22, () => cypress(k, 0.2));
      });
    });
  },
};

// ---- 4 空中花園 ----

/** Row of arches facing +z at the origin, with lit rooms behind them unless they stand open. */
function arches(k: Kit, n: number, w: number, h: number, m: string, o: { skip?: number; rooms?: boolean } = {}) {
  const bay = w / n, pier = bay * 0.24, r = (bay - pier) / 2, spring = h - 0.03 - r;
  k.row(n + 1, w, () => (k.at(0, 0, -0.012, () => k.box(pier, h, 0.036, { m, b: 0 })), k.at(0, spring - 0.008, -0.01, () => k.box(pier + 0.009, 0.009, 0.04, { m, b: 0.002 })), k.at(0, 0, -0.01, () => k.box(pier + 0.009, 0.014, 0.04, { m, b: 0.002 }))));
  k.row(n, w - bay, (i) => {
    const arc = (j: number) => [Math.cos((j / 6) * Math.PI) * r, spring + Math.sin((j / 6) * Math.PI) * r] as const;
    for (let j = 0; j < 6; j++) k.at(0, 0, -0.014, () => k.prism([arc(j + 1), arc(j), [arc(j)[0], h], [arc(j + 1)[0], h]], 0.026, { m, b: 0 }));
    k.tube(Array.from({ length: 7 }, (_, j): V3 => [...arc(j), 0.001]), 0.0042, { m, sides: 3 });
    k.at(0, spring + r - 0.004, 0.002, () => k.box(0.013, 0.022, 0.014, { m, b: 0.002 }));
    if (i !== o.skip && o.rooms !== false) k.at(0, 0, -0.031, () => k.window(r * 2 + 0.004, spring + r, { frame: "iron", arch: true, bars: [2, 3], t: 0.006, sill: m }));
  });
}

const hanging: Model = {
  mats: { ...paints(4, "pane", "iron"), ...grown("pine", "sage", "lime", "white", "crimson", "violet", "water", "timber", "marble") },
  parts: { sphere: { at: [0, 0.335, -0.215], axis: [0.2, 1, 0], spin: 0.05 } },
  build(k) {
    cage(k, 4);
    const urn = (bloom: string, r = 0.017) => (k.box(r * 1.7, 0.036, r * 1.7, { m: "marble", b: 0.003 }), k.at(0, 0.036, 0, () => planter(k, r, bloom, "marble")));
    /** One terrace: arcades on every side, a moulding, a balustrade with a gap for the water, creepers over the edge. */
    const tier = (w: number, d: number, h: number, nx: number, nz: number, gap: number) => {
      k.box(w - 0.07, h - 0.004, d - 0.07, { m: "marble", b: 0 });
      k.sides(w, d, (q, s) => {
        if (s !== 2) return void arches(k, s % 2 ? nz : nx, q - 0.03, h, "marble", { skip: s === 0 ? nx >> 1 : undefined });
        // The back is a plain wall with windows.
        k.at(0, 0, -0.02, () => (k.box(q, h, 0.03, { m: "marble", b: 0.002 }), k.at(0, h * 0.2, 0.016, () => k.row(nx, q * 0.82, () => k.window(0.05, h * 0.55, { frame: "iron", arch: true, bars: [2, 3], t: 0.005, sill: "marble" })))));
      });
      k.at(0, h, 0, () => {
        cornice(k, w, d, { m: "marble", h: 0.018 });
        k.at(0, 0.018, 0, () => {
          k.sides(w, d, (q, s) => {
            const bal = (len: number) => k.rail(len, 0.03, { m: "marble", n: Math.round(len / 0.0185), top: 0.0075 });
            if (s) bal(q);
            else k.pair(() => k.at((q + gap) / 4, 0, 0, () => bal((q - gap) / 2)));
            if (s === 2) return;
            const n = Math.round(q / 0.05);
            k.at(0, 0.004, 0.012, () => k.row(n, q - 0.05, (i) => {
              if (!s && Math.abs(i - (n - 1) / 2) * ((q - 0.05) / (n - 1)) < gap * 0.62) return;
              const m = ["sage", "pine", "lime", "sage"][i % 4]!;
              for (let j = 0; j < 2; j++) k.at(k.jitter(0.022), 0, 0, () => trail(k, h * (0.18 + k.rand() ** 1.6 * 0.72), m, { bloom: ["violet", undefined, "white", "crimson", undefined][(i + s) % 5], out: 0.013 }));
            }));
          });
          k.pair((s) => k.at(w / 2 - 0.01, 0, d / 2 - 0.01, () => urn(s > 0 ? "crimson" : "white")));
        });
      });
    };
    const hedge = (n: number, w: number, r: number, blooms: readonly (string | undefined)[]) => k.row(n, w, (i) => k.at(0, 0, k.jitter(0.012), () => bush(k, r * (0.8 + k.rand() * 0.4), blooms[i % blooms.length], 9, "pine", i % 3 ? "sage" : "lime")));
    k.at(0, FLOOR, 0, () => {
      k.box(0.9, 0.012, 0.8, { m: "marble", b: 0.004 });
      k.at(0, 0.012, -0.075, () => tier(0.81, 0.6, 0.195, 7, 3, 0.13));
      k.at(0, 0.225, -0.15, () => tier(0.63, 0.43, 0.17, 5, 2, 0.11));
      k.at(0, 0.413, -0.205, () => tier(0.4, 0.3, 0.145, 3, 2, 0.085));
      // Tempietto with a turning armillary.
      k.at(0, 0.576, -0.215, () => {
        k.drum(0.1, 0.014, 28, { m: "marble" });
        k.at(0, 0.014, 0, () => k.drum(0.092, 0.01, 28, { m: "marble" }));
        k.at(0, 0.024, 0, () => {
          k.around(8, 0.078, () => k.column(0.0072, 0.14, { m: "marble", seg: 8 }), 22.5);
          k.at(0, 0.14, 0, () => {
            k.lathe([[0.066, 0], [0.09, 0], [0.09, 0.01], [0.096, 0.013], [0.096, 0.02], [0.084, 0.022], [0.082, 0.034], [0.07, 0.055], [0.048, 0.07], [0.02, 0.078], [0, 0.079]], 24, { m: "marble" });
            k.around(12, 0, () => k.tube([[0, 0.024, 0.084], [0, 0.036, 0.082], [0, 0.056, 0.07], [0, 0.071, 0.048], [0, 0.079, 0.02]], 0.0022, { m: "brass", sides: 4 }));
            k.at(0, 0.076, 0, () => k.lathe([[0.012, 0], [0.012, 0.006], [0.005, 0.012], [0.01, 0.022], [0.002, 0.046], [0, 0.048]], 10, { m: "brass" }));
          });
          k.lathe([[0.022, 0], [0.022, 0.008], [0.01, 0.016], [0.007, 0.03], [0.014, 0.036], [0, 0.038]], 10, { m: "brass" });
        });
      });
      // Water falls from terrace to terrace.
      k.at(0, 0.594, -0.055, () => {
        k.at(0, -0.018, -0.03, () => k.box(0.075, 0.018, 0.085, { m: "marble", b: 0.003 }));
        k.at(0, 0, -0.03, () => k.box(0.06, 0.004, 0.08, { m: "water", b: 0 }));
        k.at(0, 0, 0.012, () => pour(k, 0.056, 0.16, 0.022));
      });
      const basin = (y: number, z: number, w: number, d: number) => k.at(0, y, z, () => (k.box(w, 0.022, d, { m: "marble", b: 0.004 }), k.at(0, 0.02, 0, () => k.box(w - 0.02, 0.005, d - 0.016, { m: "water", b: 0 }))));
      basin(0.412, 0.012, 0.13, 0.115);
      k.at(0, 0.434, 0.068, () => pour(k, 0.076, 0.19, 0.022));
      basin(0.224, 0.165, 0.16, 0.13);
      k.at(0, 0.246, 0.228, () => pour(k, 0.1, 0.215, 0.026));
      k.at(0, 0.012, 0.29, () => (k.lathe([[0, 0], [0.095, 0], [0.095, 0.02], [0.103, 0.024], [0.103, 0.032], [0.086, 0.032], [0.084, 0.018], [0, 0.018]], 28, { m: "marble" }), k.drum(0.086, 0.025, 28, { m: "water", b: 0 })));
      // Trees and hedges of every terrace.
      k.at(0, 0.225, 0, () => {
        k.pair((s) => {
          k.at(0.25, 0, 0.15, () => hedge(4, 0.24, 0.029, s > 0 ? ["crimson", "white", undefined] : ["violet", undefined, "white"]));
          k.at(0.37, 0, -0.1, () => k.turn(0, 90, 0, () => hedge(5, 0.35, 0.029, ["white", "violet", "crimson"])));
          k.at(0.37, 0, 0.1, () => cypress(k, 0.27));
          k.at(0.365, 0, -0.2, () => cypress(k, 0.24));
          k.at(0.24, 0, 0.125, () => cypress(k, 0.18));
        });
      });
      k.at(0, 0.413, 0, () => {
        k.pair((s) => {
          k.at(0.19, 0, 0.015, () => hedge(3, 0.14, 0.027, s > 0 ? ["white", "violet"] : ["crimson", "white"]));
          k.at(0.255, 0, -0.03, () => cypress(k, 0.23));
          k.at(0.258, 0, -0.17, () => k.turn(0, 90, 0, () => hedge(3, 0.18, 0.029, ["crimson", undefined, "violet"])));
          k.at(0.26, 0, -0.3, () => cypress(k, 0.21));
        });
      });
      k.at(0, 0.576, 0, () => k.pair((s) => {
        k.at(0.145, 0, -0.1, () => cypress(k, 0.21));
        k.at(0.15, 0, -0.29, () => cypress(k, 0.23));
        k.at(0.145, 0, -0.19, () => bush(k, 0.034, s > 0 ? "violet" : "crimson", 18));
        k.at(0.08, 0, -0.085, () => bush(k, 0.022, "white", 14));
      }));
      // Foot of the terraces.
      k.pair((s) => {
        k.at(0.28, 0.012, 0.29, () => hedge(5, 0.23, 0.031, s > 0 ? ["crimson", undefined, "white"] : ["white", "violet", undefined]));
        k.at(0.395, 0.012, 0.315, () => cypress(k, 0.2));
        k.at(0.13, 0.012, 0.345, () => lamppost(k, 0.13, "iron"));
      });
    });
    k.moving("sphere", () => k.at(0, 0.215, -0.215, () => {
      k.ball(0.013, 12, { m: "glow" });
      k.at(0, 0.013, 0, () => { for (const [x, z] of [[0, 0], [62, 0], [90, 0], [90, 60]] as const) k.turn(x, z, 0, () => k.hoop(0.034, 0.0016, { m: "brass", seg: 18, sides: 4 })); });
    }));
  },
};

// ---- 5 世界樹 ----

const worldTree: Model = {
  mats: { ...paints(5, "cobble", "plaster", "slate", "frame", "pane"), ...grown("pine", "sage", "lime", "timber", "blush") },
  parts: { motes: { at: [0, 0.1, 0], axis: [0.06, 1, 0.04], spin: 0.03, bob: 0.01 }, lampA: { at: [-0.29, -0.02, 0.2], swing: 0.6 }, lampB: { at: [0.3, 0.0, 0.19], swing: 0.6 }, lampC: { at: [0.12, 0.03, 0.28], swing: 0.6 } },
  build(k) {
    cage(k, 5);
    /** A round hut with a pointed roof, its door towards +z. */
    const hut = (r: number, h: number, wall = "plaster") => {
      k.drum(r, h, 14, { m: wall });
      k.drum(r * 1.06, 0.008, 14, { m: "timber" });
      k.at(0, 0.008, r * 0.955, () => (k.at(0, 0, 0, () => k.box(r * 0.5, h * 0.62, 0.006, { m: "timber", b: 0.002 }))));
      k.around(4, r * 0.97, (i) => i !== 0 && k.at(0, h * 0.32, 0, () => k.window(r * 0.46, h * 0.46, { bars: [2, 2], t: 0.004, arch: true })), 0);
      k.around(2, r * 0.97, () => k.at(0, h * 0.34, 0, () => k.window(r * 0.42, h * 0.42, { bars: [2, 2], t: 0.0035 })), -46, 92);
      k.around(7, r * 0.99, () => k.box(0.005, h, 0.004, { m: "timber", b: 0 }), 24);
      k.at(0, h - 0.003, 0, () => (k.spire(r * 1.42, r * 2.1, { m: "slate", tile: 0.0185, flare: 0.5, seg: 12 }), k.at(0, r * 2.02, 0, () => k.lathe([[0.004, 0], [0.0025, 0.008], [0.0055, 0.013], [0, 0.03]], 6, { m: "brass" }))));
    };
    /** A round deck with a railing, carried by struts that lean on the wood below. */
    const deck = (r: number, struts = 0) => {
      k.at(0, -0.008, 0, () => k.drum(r, 0.008, 24, { m: "timber", b: 0.002 }));
      k.at(0, -0.003, 0, () => k.hoop(r, 0.0035, { m: "brass", seg: 24, sides: 4 }));
      const n = Math.round((r * 6.28) / 0.022);
      k.around(n, r - 0.003, () => k.box(0.0028, 0.026, 0.0028, { m: "timber", b: 0 }));
      k.at(0, 0.026, 0, () => k.hoop(r - 0.003, 0.0026, { m: "timber", seg: 24, sides: 4 }));
      if (struts) k.around(struts, 0, () => k.tube([[0, -0.008, r * 0.92], [0, -0.075, r * 0.42]], 0.0045, { m: "timber", sides: 5 }));
    };
    /** Rope bridge between two points. */
    const bridge = (a: V3, b: V3, sag: number) => {
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = (Math.atan2(b[0] - a[0], b[2] - a[2]) * 180) / Math.PI, n = Math.round(l / 0.0095), at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
      for (let i = 0; i < n; i++) k.at(...at((i + 0.5) / n), () => k.turn(0, yaw, 0, () => (k.box(0.032, 0.003, 0.0075, { m: "timber", b: 0 }), i % 2 && k.pair(() => k.at(0.0155, 0, 0, () => k.box(0.0018, 0.021, 0.0018, { m: "timber", b: 0 }))))));
      const c = Math.cos((yaw * Math.PI) / 180) * 0.0155, s = Math.sin((yaw * Math.PI) / 180) * 0.0155;
      for (const q of [1, -1]) k.tube(Array.from({ length: 9 }, (_, i): V3 => { const p = at(i / 8); return [p[0] + c * q, p[1] + 0.021, p[2] - s * q]; }), 0.0016, { m: "timber", sides: 3 });
    };
    k.at(0, FLOOR, 0, () => {
      k.box(0.89, 0.008, 0.79, { m: "cobble", b: 0.002 });
      k.scale(1.12, 1, 1, () => {
        k.lathe([[0, 0], [0.27, 0], [0.2, 0.026], [0.1, 0.05], [0, 0.055]], 24, { m: "pine" });
        // Moss creeping over what is left of the paving.
        for (let i = 0; i < 17; i++) k.turn(0, i * 137.5, 0, () => k.at(0, 0.002, 0.11 + 0.042 * Math.sqrt(i * 1.35), () => k.leaves(0.06 + k.rand() * 0.032, 52, { m: i % 3 ? "pine" : "sage", size: 0.026, squash: 0.17 })));
      });
      // ---- wood ----
      trunk(k, [[0, 0.045, -0.02], [-0.012, 0.12, -0.02], [0.014, 0.26, -0.01], [-0.006, 0.4, -0.01], [0.004, 0.52, -0.01]], 0.112, 0.062, 9, 0.55, 5);
      k.drum(0.07, 0.42, 12, { m: "timber", top: 0.045 });
      // Roots: over the ground, over the ruins, and into it.
      for (let i = 0; i < 15; i++) {
        const a = i * 24 + k.jitter(7), l = 0.26 + k.rand() * 0.1, h = 0.035 + k.rand() * 0.04, w = k.jitter(0.05);
        k.turn(0, a, 0, () => {
          k.tube(smooth([[0, 0.2, 0.05], [w * 0.2, 0.1, 0.095], [w * 0.7, 0.05 + h * 0.4, 0.15], [w, 0.03 + h * 0.6, l * 0.72], [w * 0.3, 0.012, l]], 4), 0.027, { m: "timber", r2: 0.0055, sides: 7 });
          if (i % 2) k.tube(smooth([[w * 0.7, 0.055, 0.15], [w + 0.05, 0.05, l * 0.7], [w + 0.085, 0.01, l * 0.92]], 3), 0.013, { m: "timber", r2: 0.004, sides: 5 });
        });
      }
      // Limbs reach out to the masses of leaves.
      const limbs: readonly (readonly [number, number, number, number])[] = [[-0.3, 0.52, 0.07, 0.03], [0.31, 0.55, 0.05, 0.03], [-0.17, 0.66, -0.17, 0.026], [0.2, 0.69, -0.12, 0.026], [0.02, 0.58, 0.24, 0.022], [-0.14, 0.72, 0.1, 0.024], [0.09, 0.78, 0.05, 0.024], [-0.31, 0.57, -0.17, 0.022], [0.29, 0.57, -0.2, 0.022]];
      for (const [x, y, z, r] of limbs) {
        const path: V3[] = [[x * 0.06, 0.36, z * 0.06 - 0.01], [x * 0.3, 0.46 + (y - 0.5) * 0.2, z * 0.35], [x * 0.66, y - 0.055, z * 0.6], [x, y, z]];
        trunk(k, path, r * 1.15, 0.009, 3, 0.7, 4);
        limb(k, [path[2]!, [x * 0.9, y + 0.01, z + 0.06], [x * 1.05, y + 0.05, z + 0.1]], 0.009, 0.003);
        limb(k, [path[2]!, [x * 0.7, y + 0.03, z * 0.9 - 0.04], [x * 0.72, y + 0.09, z - 0.06]], 0.009, 0.003);
      }
      // ---- canopy, in layers with air between them ----
      const ring = (n: number, rx: number, rz: number, y: number, r: number, q: number, from: number): Blob[] => Array.from({ length: n }, (_, i) => {
        const a = ((from + (i * 360) / n) * Math.PI) / 180;
        return [Math.sin(a) * rx, y + k.jitter(0.018), Math.cos(a) * rz, r * (0.88 + k.rand() * 0.24), q] as const;
      });
      const low = ring(12, 0.327, 0.265, 0.585, 0.098, 0.62, 15), mid = ring(9, 0.235, 0.19, 0.69, 0.108, 0.62, 0), high = ring(6, 0.13, 0.11, 0.785, 0.104, 0.62, 30), tips: Blob[] = [[0, 0.832, 0, 0.1, 0.6], [-0.37, 0.53, 0.05, 0.054, 0.7], [0.37, 0.55, 0, 0.054, 0.7]];
      crown(k, [...low, ...mid], "pine", "sage", 0.0205);
      crown(k, [...high, ...tips], "pine", "lime", 0.0205);
      for (const [x, y, z, r, q = 1] of [...low, ...mid, ...high, ...tips]) k.at(x, y, z, () => blossoms(k, r * 1.05, 11, "blush", 0.0105, q, 1.1));
      // Trailing boughs and lights at the edge of the canopy.
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2, x = Math.sin(a) * 0.36, z = Math.cos(a) * 0.3;
        k.at(x, 0.55 + k.jitter(0.012), z, () => k.turn(0, (a * 180) / Math.PI, 0, () => trail(k, 0.06 + k.rand() * 0.1, i % 3 ? "sage" : "lime", { size: 0.0155, bloom: i % 2 ? "blush" : undefined })));
      }
      // ---- the village ----
      const y = 0.3;
      k.at(0, y, -0.01, () => {
        deck(0.17, 9);
        k.at(-0.075, 0, 0.098, () => k.turn(0, -28, 0, () => hut(0.039, 0.06)));
        k.at(0.075, 0, 0.1, () => k.turn(0, 26, 0, () => hut(0.034, 0.076)));
        k.at(0, 0, 0.125, () => k.lantern(0.011));
      });
      // Stair winding up the trunk from the roots.
      const steps = 30;
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1), a = -100 + t * 330, r = 0.138 - t * 0.012;
        k.turn(0, a, 0, () => k.at(0, 0.055 + t * (y - 0.066), r, () => {
          k.box(0.022, 0.006, 0.05, { m: "timber", b: 0 });
          k.at(0, 0.004, 0.022, () => k.box(0.0026, 0.028, 0.0026, { m: "timber", b: 0 }));
          if (i % 7 === 3) k.at(0, 0.034, 0.022, () => k.ball(0.006, 6, { m: "glow" }));
          k.tube([[0, -0.001, 0.016], [0, -0.02, -0.03]], 0.003, { m: "timber", sides: 3 });
        }));
      }
      k.tube(Array.from({ length: 31 }, (_, i): V3 => {
        const t = i / 30, a = ((-100 + t * 330) * Math.PI) / 180, r = 0.16 - t * 0.012;
        return [Math.sin(a) * r, 0.087 + t * (y - 0.066), Math.cos(a) * r];
      }), 0.0024, { m: "timber", sides: 3 });
      // Outlying huts stand on their own trees and are tied to the great one by bridges.
      for (const [x, z, h, r, tilt] of [[-0.31, 0.13, 0.34, 0.048, -20], [0.32, 0.1, 0.37, 0.045, 24]] as const) {
        trunk(k, [[x * 1.05, 0, z * 1.1], [x * 0.98, h * 0.35, z * 0.95], [x * 1.03, h * 0.7, z], [x, h - 0.006, z]], 0.026, 0.018, 3, 0.6, 3);
        k.around(5, 0, () => k.tube(smooth([[0, 0.07, 0.012], [0, 0.02, 0.035], [0, 0.0, 0.07]], 2), 0.0105, { m: "timber", r2: 0.004, sides: 5 }));
        k.at(x, h, z, () => (deck(r * 1.6, 5), k.turn(0, tilt, 0, () => hut(r, 0.066))));
        const s = Math.sign(x);
        bridge([s * 0.158, y + 0.001, 0.04], [x - s * r * 1.5, h, z - 0.012], 0.018);
        k.at(x * 1.02, 0.02, z + 0.06, () => bush(k, 0.034, "blush", 10));
      }
      // A high lookout breaks through the leaves.
      k.at(0.055, 0.655, 0.225, () => (limb(k, [[-0.03, -0.09, -0.02], [0, -0.05, 0], [0, -0.006, 0]], 0.012, 0.01), deck(0.05), hut(0.029, 0.05)));
      k.at(-0.17, 0.72, 0.15, () => (limb(k, [[0.03, -0.07, -0.05], [0, -0.04, 0], [0, -0.006, 0]], 0.012, 0.01), deck(0.042), hut(0.024, 0.044)));
      // ---- the city it grew over ----
      const broken = (h: number) => (k.box(0.046, 0.014, 0.046, { m: "stone", b: 0.003 }), k.at(0, 0.014, 0, () => (k.column(0.014, h, { m: "stone", seg: 12 }), k.around(12, 0.0133, () => k.at(0, 0.02, 0, () => k.box(0.0025, h - 0.042, 0.003, { m: "stone", b: 0 }))))));
      k.at(-0.2, 0.006, 0.31, () => k.turn(0, 14, 0, () => {
        k.box(0.24, 0.014, 0.075, { m: "stone", b: 0.003 });
        k.at(0, 0.014, 0.012, () => arches(k, 3, 0.2, 0.125, "stone", { rooms: false }));
        k.at(-0.04, 0.139, 0, () => (k.box(0.15, 0.013, 0.046, { m: "stone", b: 0.002 }), k.at(-0.035, 0.013, 0, () => k.box(0.06, 0.026, 0.034, { m: "stone", b: 0.003 })), k.at(0.03, 0.013, 0, () => k.box(0.04, 0.014, 0.034, { m: "stone", b: 0.003 }))));
        k.at(-0.02, 0.15, 0.024, () => creeper(k, 0.2, -0.11, 90, ["pine", "sage", "lime"], 0.014));
      }));
      k.at(0.2, 0.01, 0.306, () => (broken(0.13), k.at(0.07, 0, 0.012, () => broken(0.075)), k.at(-0.06, 0.014, 0.03, () => k.turn(0, 25, 82, () => k.column(0.014, 0.085, { m: "stone", seg: 12 }))), k.at(0, 0.13, 0.014, () => creeper(k, 0.03, -0.1, 26, ["sage", "pine"], 0.013))));
      for (const [x, z, w, t] of [[0.36, 0.22, 0.05, -30], [0.03, 0.34, 0.04, 12], [-0.37, 0.02, 0.05, 40], [0.37, -0.05, 0.055, 10]] as const) k.at(x, 0.004, z, () => k.turn(k.jitter(9), t, k.jitter(9), () => k.box(w, 0.026, w * 0.7, { m: "stone", b: 0.004 })));
      for (let i = 0; i < 12; i++) k.turn(0, i * 30 + 10, 0, () => k.at(0, 0.01, 0.33 + k.jitter(0.02), () => (i % 3 ? grass(k, 12, 0.045, i % 2 ? "sage" : "lime") : bush(k, 0.026, "blush", 7))));
      k.pair(() => k.at(0.06, 0.02, 0.345, () => lamppost(k, 0.075, "trim")));
    });
    const hung = (part: string, x: number, y: number, z: number, len: number) => k.moving(part, () => k.at(x, y, z, () => (k.tube([[0, 0.05, 0], [0, -len, 0]], 0.0014, { m: "brass", sides: 4 }), k.at(0, -len - 0.026, 0, () => k.lantern(0.014)))));
    hung("lampA", -0.29, 0.03, 0.2, 0.05);
    hung("lampB", 0.3, 0.05, 0.19, 0.045);
    hung("lampC", 0.12, 0.06, 0.28, 0.06);
    k.moving("motes", () => { for (let i = 0; i < 16; i++) k.turn(0, i * 137.5, 0, () => k.at(0, -0.12 + k.rand() * 0.26, 0.24 + k.rand() * 0.12, () => k.ball(0.0035, 4, { m: "glow" }))); });
  },
};

export const GARDEN: Model[] = [bonsai, cottageGarden, glasshouse, hanging, worldTree];
