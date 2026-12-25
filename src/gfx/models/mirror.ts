/** 鏡屋: houses of mirror and cut crystal, which can pass for any other building. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model, V2, V3 } from "@leeabc/engine/kit";
import { cross, norm } from "@leeabc/engine/math";
import { cage, FLOOR, paints } from "./parts.ts";

const GLASS: Record<string, Mat> = {
  mirror: { c: "#eceef6", t: T.metal, r: 0.06, m: 1, s: 0.5 },
  silver: { c: "#c6c9d4", t: T.metal, r: 0.27, m: 1, s: 0.6 },
  marble: { c: "#a5a2ab", t: T.marble, r: 0.36, s: 2 },
  slate: { c: "#3a3d55", t: T.tile, r: 0.42, s: 1.4 },
  ice: { c: "#c3cff4", t: T.crystal, r: 0.05, g: 0.62 },
  violet: { c: "#9a89de", t: T.crystal, r: 0.05, g: 1.5 },
  azure: { c: "#74a0e6", t: T.crystal, r: 0.05, g: 1.1 },
  jade: { c: "#82b6b2", t: T.crystal, r: 0.05, g: 1.1 },
  amber: { c: "#d8b078", t: T.crystal, r: 0.05, g: 1.2 },
  rose: { c: "#c584a2", t: T.crystal, r: 0.05, g: 1.4 },
};
const looks = (lv: number) => ({ ...paints(lv, "pane"), ...GLASS });
const COOL = ["ice", "azure", "ice", "violet"] as const, SPECTRUM = ["violet", "azure", "jade", "amber", "rose"] as const;

// ---- cut glass ----

const DEG = 180 / Math.PI;
/**
 * One flat facet: a triangle, or a quad whose first and third edges are parallel; corners counter-clockwise from outside.
 * The kit's round solids blend their normals round the axis, which a cut stone must not. A quarter of a flat disc has a
 * true normal, so that is stretched into place: any stretch is a turn, a scaling and another turn.
 */
function facet(k: Kit, m: string, a: V3, b: V3, c: V3, ...[d]: V3[]): void {
  const length = (p: V3, q: V3) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  if (d && length(c, d) > length(a, b)) return facet(k, m, c, d, a, b);
  // A quad is a triangle with its tip cut off; a rectangle's tip would be infinitely far away.
  const q = d ? Math.min(0.985, length(c, d) / length(a, b)) : 0, tip = d ? ([0, 1, 2].map((i) => a[i]! + (d[i]! - a[i]!) / (1 - q)) as unknown as V3) : c;
  const A = [a[0] - tip[0], a[1] - tip[1], a[2] - tip[2]] as const, B = [b[0] - tip[0], b[1] - tip[1], b[2] - tip[2]] as const, n = norm(cross(A, B)), u = norm(A), v = cross(n, u);
  const x = Math.hypot(...A), y = B[0] * u[0] + B[1] * u[1] + B[2] * u[2], w = B[0] * v[0] + B[1] * v[1] + B[2] * v[2];
  const major = Math.hypot(x + w, y) / 2, minor = Math.hypot(x - w, y) / 2, p = Math.atan2(y, x - w), s = Math.atan2(-y, x + w), t = (s + p) / 2;
  const z = [0, 1, 2].map((i) => u[i]! * Math.cos(t) + v[i]! * Math.sin(t)) as unknown as V3, side = cross(n, z), upright = Math.abs(z[1]) > 0.9999;
  const yaw = upright ? Math.atan2(-side[2], side[0]) : Math.atan2(z[0], z[2]), roll = upright ? 0 : Math.atan2(side[1], n[1]);
  k.at(...tip, () => k.turn(-Math.asin(Math.max(-1, Math.min(1, z[1]))) * DEG, yaw * DEG, roll * DEG, () => k.scale(major - minor, 1, major + minor, () => k.turn(0, ((s - p) / 2) * DEG, 0, () => k.lathe([[1, 0], [q, 0]], 1, { m, span: 90 })))));
}
/** Pane cut to a low pyramid: one facet from each edge up to a point `lift` above the middle. */
function cut(k: Kit, m: string, lift: number, ...p: V3[]) {
  const a = p[0]!, b = p[1]!, c = p[2]!, n = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
  const mid = [0, 1, 2].map((i) => p.reduce((s, q) => s + q[i]!, 0) / p.length + n[i]! * lift) as unknown as V3;
  p.forEach((q, i) => facet(k, m, q, p[(i + 1) % p.length]!, mid));
}
/** A diamond of glass `m` set corner to corner in a pane of ice; the pane's corners run counter-clockwise from the bottom left. */
function diamond(k: Kit, m: string, lift: number, ...p: [V3, V3, V3, V3]) {
  const [a, b, c, d] = p.map((q, i): V3 => [0, 1, 2].map((j) => (q[j]! + p[(i + 1) % 4]![j]!) / 2) as unknown as V3) as [V3, V3, V3, V3];
  cut(k, m, lift, a, b, c, d);
  facet(k, "ice", p[0], a, d), facet(k, "ice", p[1], b, a), facet(k, "ice", p[2], c, b), facet(k, "ice", p[3], d, c);
}
const polar = (r: number, deg: number, y: number): V3 => [Math.sin(deg / DEG) * r, y, Math.cos(deg / DEG) * r];
const bar = (k: Kit, a: V3, b: V3, r = 0.003, m = "silver") => k.tube([a, b], r, { m, sides: 4 });
/** Faceted roof or dome: `n` flat sides stepping through [radius, height] rings, one kind of glass to a tier, leaded with silver; a flat side faces the player. */
function facets(k: Kit, n: number, rings: readonly V2[], tiers: readonly string[], lead = 0.003, lift = 0) {
  const h = 180 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < rings.length; j++) {
    const [r, y] = rings[j]!, [R, Y] = rings[j + 1]!, a = i * h * 2, m = tiers[j]!;
    const A = polar(r, a - h, y), B = polar(r, a + h, y), C = polar(R, a + h, Y), D = R ? [polar(R, a - h, Y)] : [];
    if (lift) cut(k, m, lift, A, B, C, ...D);
    else facet(k, m, A, B, C, ...D);
    if (!lead) continue;
    bar(k, B, C, lead);
    if (j) bar(k, A, B, lead * 0.8);
  }
}
/** Cut stone through [radius, height] rings, each turned half a side against the last, so that every belt is a band of triangles. */
function stone(k: Kit, n: number, rings: readonly V2[], ms: readonly string[], lead = 0) {
  const s = 180 / n;
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) {
    const [r, y] = rings[j]!, [R, Y] = rings[j + 1]!, a = (i * 2 + (j % 2)) * s, A = polar(r, a - s, y), B = polar(r, a + s, y), C = polar(R, a, Y), D = polar(R, a + s * 2, Y);
    if (r) facet(k, ms[(i + j * 2) % ms.length]!, A, B, C);
    if (R) facet(k, ms[(i * 3 + j) % ms.length]!, C, B, D);
    if (!lead) continue;
    if (r) bar(k, A, B, lead), bar(k, A, C, lead);
    bar(k, B, C, lead);
  }
}
/** Double-pointed crystal standing on its tip. */
const gem = (k: Kit, r: number, h: number, n: number, ms: readonly string[]) => stone(k, n, [[0, 0], [r, h * 0.36], [r * 0.8, h * 0.6], [0, h]], ms);
/** Flat n-sided slab, a side facing the player. */
const slab = (k: Kit, n: number, r: number, h: number, m = "marble", b = 0.004) => k.at(0, h / 2, 0, () => k.turn(-90, 0, 0, () => k.prism(Array.from({ length: n }, (_, i) => [Math.sin(((n - i + 0.5) * 2 * Math.PI) / n) * r, Math.cos(((n - i + 0.5) * 2 * Math.PI) / n) * r] as const), h, { m, b })));

// ---- walls ----

const archway = (w: number, h: number, z: number, n = 10): V3[] => [[w / 2, 0, z], ...Array.from({ length: n + 1 }, (_, i): V3 => [Math.cos((i / n) * Math.PI) * (w / 2), h - w / 2 + Math.sin((i / n) * Math.PI) * (w / 2), z]), [-w / 2, 0, z]];
/** Half-round head of cut glass over an arched opening, its springing line on the origin. */
function lunette(k: Kit, w: number, n = 6) {
  const rim = (j: number, r = w / 2): V3 => [Math.cos((j / n) * Math.PI) * r, Math.sin((j / n) * Math.PI) * r, 0.002];
  for (let i = 0; i < n; i++) {
    facet(k, Math.min(i, n - 1 - i) % 2 ? "violet" : "azure", [0, 0, 0.007], rim(i), rim(i + 1));
    bar(k, [0, 0, 0.007], rim(i), 0.0016);
  }
}
/** Arched looking glass on a wall facing +z: bevelled mirrors, each leaning back its own way to catch the sky, under a silver arch. */
function looking(k: Kit, w: number, h: number, nx: number, ny: number) {
  const body = h - w / 2, a = w / nx, b = body / ny, e = Math.min(a, b) * 0.17;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = -w / 2 + i * a, y = j * b, lean = (b / 2 - e) * (0.1 + 0.16 * k.rand()), lo = 0.004 + lean * 2, hi = 0.004;
    const A: V3 = [x, y, 0.001], B: V3 = [x + a, y, 0.001], C: V3 = [x + a, y + b, 0.001], D: V3 = [x, y + b, 0.001], E: V3 = [x + e, y + e, lo], F: V3 = [x + a - e, y + e, lo], G: V3 = [x + a - e, y + b - e, hi], H: V3 = [x + e, y + b - e, hi];
    for (const [p, q, u, v] of [[E, F, G, H], [A, B, F, E], [B, C, G, F], [C, D, H, G], [D, A, E, H]] as const) facet(k, "mirror", p, q, u, v);
  }
  k.at(0, body, 0, () => lunette(k, w));
  k.tube(archway(w, h, 0.004), 0.0045, { m: "silver", sides: 5 });
  for (let i = 1; i < nx; i++) k.at(-w / 2 + i * a, 0, 0.003, () => k.box(0.0026, body, 0.004, { m: "silver" }));
  for (let j = 0; j <= ny; j++) k.at(0, j * b - 0.0013, 0.003, () => k.box(w, 0.0026, 0.004, { m: "silver" }));
}
/** Tall lit doors under a head of cut glass, in a silver arch. */
function portal(k: Kit, w: number, h: number, bars: V2, t = 0.005) {
  const body = h - w / 2;
  k.window(w, body, { bars, t, frame: "silver" });
  k.at(0, 0, 0.002, () => k.pair(() => k.at(w / 4, 0, 0, () => k.box(w * 0.4, body * 0.16, t, { m: "silver", b: 0.001 }))));
  k.box(t * 1.1, body, t * 1.8, { m: "silver", b: 0 });
  k.at(0, body, 0.002, () => lunette(k, w, 8));
  k.tube(archway(w + t, h + t / 2, t, 12), t, { m: "silver", sides: 6 });
}
const lamplit = (k: Kit, w: number, h: number, bars: V2 = [2, 3], arch = true, t = 0.0045) => k.window(w, h, { arch, bars, t, frame: "silver", sill: "marble" });
/** Moulded marble band round a block, shaded by dentils, edged in silver. */
function band(k: Kit, w: number, d: number, h = 0.018, dentils = true) {
  k.box(w + h * 0.8, h * 0.5, d + h * 0.8, { m: "marble", b: 0.002 });
  k.at(0, h * 0.5, 0, () => k.box(w + h * 1.8, h * 0.34, d + h * 1.8, { m: "marble", b: 0.002 }));
  k.at(0, h * 0.84, 0, () => k.box(w + h * 2, h * 0.16, d + h * 2, { m: "silver", b: 0 }));
  if (dentils) k.sides(w, d, (q) => k.row(Math.round(q / 0.02), q - 0.006, () => k.at(0, -h * 0.5, h * 0.16, () => k.box(0.008, h * 0.5, h * 0.5, { m: "marble", b: 0 }))));
}
/** Silver cresting along x: a fine rail with a spearhead on every bar. */
const cresting = (k: Kit, w: number, h: number, n: number) => {
  k.at(0, h * 0.42, 0, () => k.box(w, 0.0024, 0.0024, { m: "silver", b: 0 }));
  k.row(n, w - 0.004, (i) => (k.box(0.0024, h * (i % 2 ? 0.66 : 0.9), 0.0024, { m: "silver", b: 0 }), k.at(0, h * (i % 2 ? 0.5 : 0.74), 0, () => k.lathe([[0, 0], [0.0045, h * 0.1], [0, h * 0.28]], 4, { m: "silver" }))));
};
/** Finial: a silver cup holding a cut stone; `h` in all. */
const finial = (k: Kit, h: number, ms: readonly string[] = ["violet", "ice"], n = 6) => {
  k.lathe([[h * 0.16, 0], [h * 0.08, h * 0.08], [h * 0.05, h * 0.2], [h * 0.12, h * 0.27], [h * 0.04, h * 0.33], [h * 0.15, h * 0.44], [0, h * 0.4]], 8, { m: "silver" });
  k.at(0, h * 0.36, 0, () => gem(k, h * 0.16, h * 0.64, n, ms));
};
/** Lamp on a marble pedestal with a crystal in place of the flame. */
const beacon = (k: Kit, h: number) => {
  k.box(h * 0.34, h * 0.08, h * 0.34, { m: "marble", b: 0.003 });
  k.at(0, h * 0.08, 0, () => k.box(h * 0.24, h * 0.36, h * 0.24, { m: "marble", b: 0.003 }));
  k.at(0, h * 0.44, 0, () => k.box(h * 0.32, h * 0.05, h * 0.32, { m: "silver", b: 0.002 }));
  k.at(0, h * 0.49, 0, () => finial(k, h * 0.51, ["ice", "azure", "violet"]));
};

// ---- the five houses ----

const pavilion: Model = {
  mats: looks(1),
  build(k) {
    cage(k, 1);
    k.at(0, FLOOR, 0, () => {
      [0.405, 0.375, 0.345].forEach((r, i) => k.at(0, i * 0.02, 0, () => slab(k, 8, r, 0.021)));
      k.at(0, 0.061, 0, () => {
        const R = 0.27, side = 2 * R * Math.sin(Math.PI / 8), h = 0.33;
        slab(k, 8, R, h, "marble", 0);
        k.around(8, R * Math.cos(Math.PI / 8), (i) => {
          k.at(0, 0, 0.004, () => k.box(side * 0.94, 0.036, 0.018, { m: "marble", b: 0.003 }));
          k.at(0, 0.036, 0, () => (i % 2 ? looking(k, 0.15, 0.265, 3, 4) : i ? lamplit(k, 0.115, 0.25, [3, 5], true, 0.006) : void 0));
          if (i) return;
          // The doors: two tall lit leaves in a silver porch.
          k.at(0, 0, 0.012, () => {
            portal(k, 0.13, 0.288, [4, 5], 0.0065);
            k.at(0, 0.294, 0, () => k.box(0.018, 0.03, 0.016, { m: "marble", b: 0.003 }));
          });
        });
        k.around(8, 0.292, () => {
          k.box(0.044, 0.02, 0.044, { m: "marble", b: 0.003 });
          k.at(0, 0.02, 0, () => k.column(0.0115, h - 0.02, { m: "silver", seg: 12 }));
          k.at(0, h * 0.34, 0, () => k.hoop(0.0125, 0.0025, { m: "silver", seg: 10, sides: 4 }));
        }, 22.5);
        k.at(0, h, 0, () => {
          slab(k, 8, 0.318, 0.012);
          k.at(0, 0.012, 0, () => slab(k, 8, 0.312, 0.022));
          k.around(8, 0.312 * Math.cos(Math.PI / 8), (i) => k.row(9, 0.2, (j) => k.at(0, 0.014, 0.002, () => k.turn(0, 0, 45, () => k.box(0.009, 0.009, 0.004, { m: (i + j) % 2 ? "silver" : "azure", b: 0 })))));
          k.at(0, 0.034, 0, () => slab(k, 8, 0.336, 0.01));
          k.at(0, 0.044, 0, () => {
            slab(k, 8, 0.326, 0.004, "silver", 0);
            k.around(8, 0.312, () => finial(k, 0.075), 22.5);
            k.around(8, 0.326 * Math.cos(Math.PI / 8) - 0.012, () => cresting(k, 0.2, 0.026, 13));
            // Every side of the roof is a tapering lattice of three lights.
            const rings = [[0.29, 0.004], [0.264, 0.052], [0.216, 0.1], [0.148, 0.145], [0.076, 0.185]] as const;
            facets(k, 8, rings.map(([r, y]) => [r - 0.004, y - 0.004] as const), ["slate", "slate", "slate", "slate"], 0);
            k.around(8, 0, () => {
              const t = Math.tan(Math.PI / 8), on = (j: number, u: number): V3 => [rings[j]![0] * Math.cos(Math.PI / 8) * t * u, rings[j]![1], rings[j]![0] * Math.cos(Math.PI / 8)];
              for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) {
                const u = (i * 2) / 3 - 1, U = u + 2 / 3;
                diamond(k, j > 1 ? "violet" : "azure", 0.006, on(j, u), on(j, U), on(j + 1, U), on(j + 1, u));
                bar(k, on(j, u), on(j + 1, u), i ? 0.0022 : 0.0046);
                bar(k, on(j, u), on(j, U), 0.0026);
              }
            });
            k.at(0, 0.181, 0, () => {
              slab(k, 8, 0.086, 0.008, "silver");
              k.drum(0.05, 0.05, 8, { m: "glow" });
              k.around(8, 0.06, () => k.column(0.0045, 0.052, { m: "silver", seg: 6 }), 22.5);
              k.at(0, 0.052, 0, () => (slab(k, 8, 0.084, 0.008, "silver"), k.at(0, 0.008, 0, () => facets(k, 8, [[0.076, 0], [0.034, 0.028], [0.012, 0.05]], ["azure", "violet"], 0.0026)), k.at(0, 0.052, 0, () => finial(k, 0.105, ["ice", "violet", "azure"]))));
            });
          });
        });
      });
      for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.375, 0, z * 0.33, () => beacon(k, 0.15));
      k.pair(() => k.at(0.085, 0.061, 0.29, () => k.lantern(0.014, { frame: "silver" })));
    });
  },
};

const prism: Model = {
  mats: looks(2),
  build(k) {
    cage(k, 2);
    k.at(0, FLOOR, 0, () => {
      k.at(0, 0, -0.04, () => k.box(0.87, 0.022, 0.68, { m: "marble" }));
      k.at(0, 0.022, -0.04, () => k.box(0.84, 0.02, 0.64, { m: "marble" }));
      k.at(0, 0.042, 0, () => {
        // Marble wings, half hidden behind the prism.
        k.pair(() => k.at(0.282, 0, -0.08, () => {
          const w = 0.27, d = 0.46, h = 0.36;
          k.box(w, h, d, { m: "marble" });
          k.box(w + 0.014, 0.03, d + 0.014, { m: "marble" });
          k.at(0, h * 0.5 - 0.004, 0, () => band(k, w, d, 0.012, false));
          k.sides(w, d, (q, i) => [0.05, 0.215].forEach((y, f) => k.at(i ? 0 : 0.035, y, 0, () => k.row(i % 2 ? 4 : 2, i % 2 ? q - 0.1 : 0.105, () => (lamplit(k, 0.058, f ? 0.105 : 0.115, [2, 4], f > 0), k.at(0, f ? 0.124 : 0.13, 0.004, () => k.box(f ? 0.02 : 0.082, 0.009, 0.014, { m: f ? "silver" : "marble", b: 0.002 })))))));
          k.at(0, h, 0, () => {
            band(k, w, d, 0.022);
            k.at(0, 0.022, 0, () => {
              k.hip(w - 0.01, 0.13, d - 0.01, { roof: "slate", top: 0.05, tile: 0.03, over: 0, ridge: "silver" });
              k.at(0.035, 0, 0.172, () => {
                k.box(0.082, 0.078, 0.09, { m: "marble", b: 0.003 });
                k.at(0, 0.014, 0.045, () => lamplit(k, 0.046, 0.056, [2, 2]));
                k.at(0, 0.076, 0, () => {
                  k.box(0.096, 0.007, 0.102, { m: "silver", b: 0.002 });
                  k.prism([[-0.044, 0.007], [0.044, 0.007], [0, 0.048]], 0.094, { m: "slate", b: 0 });
                  cut(k, "azure", 0.004, [-0.036, 0.01, 0.048], [0.036, 0.01, 0.048], [0, 0.043, 0.048]);
                  k.pair(() => k.tube([[0.05, 0.007, 0.047], [0, 0.053, 0.047]], 0.0042, { m: "silver", sides: 5 }));
                  k.pair(() => k.tube([[0.05, 0.007, 0.047], [0.05, 0.007, -0.08]], 0.003, { m: "silver", sides: 4 }));
                });
              });
              k.at(0, 0.13, 0, () => (k.turn(0, 90, 0, () => cresting(k, 0.2, 0.034, 15)), k.at(0, 0.002, 0.1, () => finial(k, 0.07)), k.at(0, 0.002, -0.1, () => finial(k, 0.07))));
              for (const x of [w / 2 - 0.004]) for (const z of [1, -1]) k.at(x, 0, (z * d) / 2, () => finial(k, 0.062));
            });
          });
        }));
        const half = 0.262, H = 0.79, front = 0.25, back = -0.32, n = 9;
        k.at(0, 0, (front + back) / 2, () => k.prism([[-half + 0.012, 0], [half - 0.012, 0], [0, H - 0.03]], front - back - 0.012, { m: "slate", b: 0 }));
        // Leaded triangles, each cut to a point: cool light at the foot, violet towards the tip.
        const at = (i: number, j: number, z = front): V3 => [((i + j / 2) / n - 0.5) * half * 2, (j / n) * H, z];
        const tone = (i: number, j: number) => (j > 6 ? "violet" : COOL[(i * 3 + j * 5) % 4]!);
        for (const s of [0, 180]) k.turn(0, s, 0, () => {
          const z = s ? -back : front;
          for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++) {
            cut(k, tone(i, j), 0.011, at(i, j, z), at(i + 1, j, z), at(i, j + 1, z));
            if (i + j < n - 1) cut(k, tone(i + 1, j + 2), 0.007, at(i + 1, j, z), at(i + 1, j + 1, z), at(i, j + 1, z));
          }
          for (let j = 0; j < n; j++) bar(k, at(0, j, z + 0.002), at(n - j, j, z + 0.002), 0.0032), bar(k, at(j, 0, z + 0.002), at(j, n - j, z + 0.002), 0.0032), bar(k, at(n - j, 0, z + 0.002), at(0, n - j, z + 0.002), 0.0032);
        });
        k.pair(() => {
          const edge = (j: number, z: number): V3 => [half * (1 - j / n), (j / n) * H, z], q = 5, zs = (i: number) => front + ((back - front) * i) / q;
          for (let j = 0; j < n; j++) for (let i = 0; i < q; i++) {
            const tones = (i + j) % 2 ? "ice" : j > 5 ? "violet" : "azure", [a, b, c, d] = [edge(j, zs(i)), edge(j, zs(i + 1)), edge(j + 1, zs(i + 1)), edge(j + 1, zs(i))] as const;
            facet(k, tones, a, b, d), facet(k, "ice", b, c, d);
            bar(k, b, d, 0.0024);
          }
          for (let i = 1; i < q; i++) bar(k, edge(0, zs(i)), edge(n, zs(i)), 0.0034);
          for (let j = 1; j < n; j++) bar(k, edge(j, front), edge(j, back), 0.0026);
          for (const z of [front, back]) k.tube([edge(0, z), edge(n, z)], 0.0095, { m: "silver", sides: 6 });
          // Crockets climb both slopes of the front.
          for (let j = 1; j < n; j++) k.at(...edge(j, front), () => k.turn(0, 0, -70, () => k.lathe([[0.006, 0], [0.003, 0.012], [0.0065, 0.019], [0, 0.03]], 6, { m: "silver" })));
        });
        k.tube([[0, H, front], [0, H, back]], 0.011, { m: "silver", sides: 6 });
        k.at(0, H - 0.004, front, () => finial(k, 0.076, ["rose", "violet", "azure"]));
        k.at(0, H - 0.004, back, () => finial(k, 0.076));
        // The porch: white light goes in at the tip and comes out over the door as a rainbow.
        k.at(0, 0, front, () => {
          const r = 0.112, y = 0.135;
          k.at(0, 0, 0.012, () => k.pair(() => (k.at(0.1, 0, 0, () => k.box(0.026, y, 0.05, { m: "marble", b: 0.003 })), k.at(0.056, 0, -0.004, () => lamplit(k, 0.046, y - 0.012, [2, 4], false)))));
          k.at(0, 0, 0.018, () => looking(k, 0.058, y + 0.02, 2, 4));
          k.at(0, y, 0.016, () => {
            k.box(0.245, 0.012, 0.056, { m: "marble", b: 0.003 });
            k.at(0, 0.012, 0, () => {
              const c = 9, p = (R: number, i: number, z: number): V3 => [Math.cos((i / c) * Math.PI) * R, Math.sin((i / c) * Math.PI) * R, z];
              // Nine rays, the spectrum running up from both sides to the middle.
              for (let i = 0; i < c; i++) {
                const ray = SPECTRUM[4 - Math.abs(4 - i)]!;
                facet(k, "ice", [0, 0, 0.018], p(0.032, i, 0.012), p(0.032, i + 1, 0.012));
                cut(k, ray, 0.005, p(0.032, i, 0.012), p(0.078, i, 0.012), p(0.078, i + 1, 0.012), p(0.032, i + 1, 0.012));
                cut(k, i % 2 ? "ice" : ray, 0.005, p(0.078, i, 0.012), p(r, i, 0.012), p(r, i + 1, 0.012), p(0.078, i + 1, 0.012));
              }
              for (let i = 1; i < c; i++) bar(k, p(0.032, i, 0.014), p(r, i, 0.014), 0.0026);
              for (const R of [0.032, 0.078]) k.tube(Array.from({ length: c + 1 }, (_, i) => p(R, i, 0.014)), 0.0026, { m: "silver", sides: 4 });
              k.tube(Array.from({ length: 17 }, (_, i): V3 => [Math.cos((i / 16) * Math.PI) * (r + 0.007), Math.sin((i / 16) * Math.PI) * (r + 0.007), 0.006]), 0.0105, { m: "marble", sides: 6 });
              k.at(0, r + 0.012, 0.008, () => finial(k, 0.05));
            });
          });
        });
      });
      k.at(0, 0, 0.345, () => k.stairs(0.26, 0.042, 0.09, 4, { m: "marble" }));
      k.pair(() => {
        k.at(0.16, 0, 0.345, () => beacon(k, 0.15));
        k.at(0.3, 0.022, 0.29, () => k.rail(0.22, 0.045, { m: "silver", n: 17, top: 0.005 }));
        k.at(0.415, 0, 0.29, () => beacon(k, 0.13));
      });
    });
  },
};

/** Barrel vault along z, `n` flat panes round and `bays` along, springing from the origin; the kinds of glass climb from the springing to the ridge. */
function vault(k: Kit, r: number, len: number, n: number, bays: number, ms: readonly string[], lead = 0.0036) {
  const p = (i: number, j: number, R = r): V3 => [Math.cos((i / n) * Math.PI) * R, Math.sin((i / n) * Math.PI) * R, (j / bays - 0.5) * len];
  for (let j = 0; j < bays; j++) for (let i = 0; i < n; i++) facet(k, ms[Math.min(i, n - 1 - i) % ms.length]!, p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1));
  for (let j = 0; j <= bays; j++) k.tube(Array.from({ length: n + 1 }, (_, i) => p(i, j)), lead, { m: "silver", sides: 4 });
  for (let i = 1; i < n; i++) bar(k, p(i, 0), p(i, bays), lead * 0.6);
}
/** Silver figure in a long robe, about `h` tall, lifting a crystal. */
function statue(k: Kit, h: number, gemstone = "violet") {
  k.lathe([[0, 0], [h * 0.15, 0], [h * 0.125, h * 0.12], [h * 0.09, h * 0.38], [h * 0.07, h * 0.5], [h * 0.095, h * 0.64], [h * 0.09, h * 0.71], [h * 0.03, h * 0.75], [h * 0.028, h * 0.78]], 9, { m: "silver" });
  for (let i = 0; i < 7; i++) bar(k, polar(h * 0.15, i * 51, h * 0.01), polar(h * 0.075, i * 51 + 14, h * 0.47), h * 0.014);
  k.at(0, h * 0.76, 0, () => k.ball(h * 0.055, 8, { m: "silver", squash: 1.2 }));
  k.tube([[h * 0.085, h * 0.69, 0], [h * 0.17, h * 0.74, h * 0.04], [h * 0.14, h * 0.92, h * 0.05]], h * 0.026, { m: "silver", sides: 5, r2: h * 0.016 });
  k.tube([[-h * 0.085, h * 0.69, 0], [-h * 0.16, h * 0.55, h * 0.03], [-h * 0.09, h * 0.45, h * 0.09]], h * 0.026, { m: "silver", sides: 5, r2: h * 0.016 });
  k.at(h * 0.14, h * 0.9, h * 0.05, () => gem(k, h * 0.055, h * 0.2, 4, [gemstone]));
}

const palace: Model = {
  mats: looks(3),
  build(k) {
    cage(k, 3);
    k.at(0, FLOOR, 0, () => {
      k.at(0, 0, -0.04, () => k.box(0.89, 0.024, 0.7, { m: "marble" }));
      k.at(0, 0.024, -0.04, () => k.box(0.86, 0.022, 0.66, { m: "marble" }));
      /** One glazed storey: lit arches between silver shafts under a frieze of cut glass. */
      const storey = (w: number, d: number, h: number, pitch: number, skip: number) => {
        k.box(w, h, d, { m: "slate", b: 0 });
        k.box(w + 0.01, 0.02, d + 0.01, { m: "marble", b: 0.002 });
        k.sides(w, d, (q, s) => {
          const n = Math.round(q / (s === 2 ? pitch * 2 : pitch)), a = q / n, top = h - 0.046;
          for (let i = 0; i <= n; i++) k.at(-q / 2 + i * a, 0, 0.002, () => {
            if (!s && Math.abs(i * a - q / 2) < skip) return;
            k.box(0.0072, h - 0.01, 0.009, { m: "silver", b: 0 });
            k.at(0, top - 0.012, 0, () => k.box(0.013, 0.01, 0.014, { m: "silver", b: 0 }));
            if (i === n) return;
            k.at(a / 2, 0.022, 0, () => k.window(a * 0.74, top - 0.03, { arch: true, bars: [2, 4], t: 0.0036, frame: "silver" }));
            cut(k, i % 2 ? "azure" : "ice", 0.006, [0.004, top, 0], [a - 0.004, top, 0], [a - 0.004, h - 0.012, 0], [0.004, h - 0.012, 0]);
            k.at(a / 2, top - 0.004, 0.002, () => k.box(a, 0.004, 0.006, { m: "silver", b: 0 }));
          });
        });
        k.at(0, h - 0.012, 0, () => band(k, w, d, 0.014, false));
      };
      k.at(0, 0.046, -0.05, () => {
        const low = 0.225, W = 0.82, D = 0.52, w = 0.68, d = 0.33;
        storey(W, D, low, 0.086, 0.15);
        k.at(0, low + 0.002, 0, () => {
          // Lean-to glass between the lower and the upper storey.
          const rise = 0.045;
          for (const s of [0, 180]) k.turn(0, s, 0, () => {
            for (let i = 0; i < 12; i++) facet(k, COOL[(i * 3) % 4]!, [-W / 2 + (i * W) / 12, 0, D / 2], [-W / 2 + ((i + 1) * W) / 12, 0, D / 2], [-w / 2 + ((i + 1) * w) / 12, rise, d / 2], [-w / 2 + (i * w) / 12, rise, d / 2]);
            for (let i = 0; i <= 12; i++) bar(k, [-W / 2 + (i * W) / 12, 0.001, D / 2], [-w / 2 + (i * w) / 12, rise + 0.001, d / 2], 0.003);
          });
          k.at(0, 0, D / 2, () => k.pair(() => k.at(0.285, 0, 0, () => cresting(k, 0.23, 0.032, 19))));
          k.at(0, 0.012, 0, () => {
            storey(w, d, 0.125, 0.0755, 0.15);
            k.at(0, 0.127, 0, () => k.turn(0, 90, 0, () => {
              vault(k, d / 2 - 0.006, w - 0.01, 10, 12, ["azure", "ice", "azure", "ice", "violet"]);
              for (const s of [0, 180]) k.turn(0, s, 0, () => k.at(0, 0, w / 2 - 0.007, () => fan(k, d / 2 - 0.006, 7, ["azure", "violet"])));
            }));
          });
        });
        // Marble corner pavilions under crystal pyramids.
        for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.365, 0, z * 0.225, () => {
          k.box(0.12, 0.29, 0.12, { m: "marble" });
          k.sides(0.12, 0.12, (_, s) => s !== (z > 0 ? 2 : 0) && s !== (x > 0 ? 3 : 1) && (k.at(0, 0.03, 0, () => lamplit(k, 0.056, 0.13, [2, 4])), k.at(0, 0.19, 0, () => looking(k, 0.05, 0.075, 2, 2))));
          k.at(0, 0.172, 0, () => band(k, 0.12, 0.12, 0.01, false));
          k.at(0, 0.29, 0, () => {
            band(k, 0.12, 0.12, 0.018);
            k.at(0, 0.018, 0, () => facets(k, 4, [[0.088, 0], [0.066, 0.036], [0.041, 0.077], [0.012, 0.12]], ["ice", "azure", "ice", "violet"], 0.0032, 0.004));
            k.at(0, 0.13, 0, () => finial(k, 0.075));
          });
        });
      });
      // The transept runs from front to back right through the building.
      const half = 0.172, spring = 0.415, face = 0.265;
      k.at(0, 0.046, 0, () => {
        k.at(0, 0, (face - 0.33) / 2, () => {
          k.box(half * 2, spring - 0.046, face + 0.33, { m: "slate", b: 0 });
          k.at(0, spring - 0.046, 0, () => vault(k, half, face + 0.33, 12, 9, ["azure", "ice", "azure", "ice", "ice", "violet"]));
        });
        for (const s of [0, 180]) k.turn(0, s, 0, () => k.at(0, 0, s ? 0.33 : face, () => {
          k.pair(() => k.at(half + 0.004, 0, -0.008, () => (k.box(0.036, spring - 0.046, 0.05, { m: "marble", b: 0.003 }), k.at(0, 0.03, 0.026, () => looking(k, 0.02, spring - 0.1, 1, 9)), k.at(0, spring - 0.046, 0, () => (k.box(0.05, 0.014, 0.064, { m: "marble", b: 0.003 }), !s && k.at(0.006, 0.014, 0, () => statue(k, 0.115)))))));
          k.row(3, 0.212, (i) => k.at(0, 0, 0.002, () => portal(k, 0.088, i === 1 ? 0.238 : 0.226, [4, 5], 0.0045)));
          // A frieze of cut diamonds, each in a square of paler glass.
          if (!s) k.row(7, 0.27, (i) => k.at(0, 0.264, 0.002, () => {
            const x = 0.0212, h = 0.084, tips = [[0, 0, 0.002], [x, h / 2, 0.002], [0, h, 0.002], [-x, h / 2, 0.002]] as const;
            diamond(k, i % 2 ? "azure" : "violet", 0.01, [-x, 0, 0], [x, 0, 0], [x, h, 0], [-x, h, 0]);
            tips.forEach((q, e) => bar(k, q, tips[(e + 1) % 4]!, 0.0018));
            if (i) k.at(-0.0225, 0, 0.002, () => k.box(0.004, h, 0.006, { m: "silver", b: 0 }));
          }));
          k.row(4, 0.318, () => k.at(0, 0, 0.006, () => k.column(0.0068, spring - 0.06, { m: "silver", seg: 8 })));
          for (const y of [0.25, 0.35]) k.at(0, y, 0.004, () => k.box(half * 2, 0.012, 0.018, { m: y > 0.3 ? "marble" : "silver", b: 0.002 }));
          k.at(0, spring - 0.046, 0.002, () => {
            fan(k, half - 0.008, 11, ["violet", "ice", "azure", "ice"]);
            k.tube(Array.from({ length: 25 }, (_, i): V3 => [Math.cos((i / 24) * Math.PI) * half, Math.sin((i / 24) * Math.PI) * half, 0]), 0.0105, { m: "silver", sides: 6 });
            if (!s) for (let i = 1; i < 16; i++) k.turn(0, 0, 90 - i * 11.25, () => k.at(0, half + 0.007, 0, () => k.lathe([[0.004, 0], [0.002, 0.01], [0.0052, 0.016], [0, 0.028]], 5, { m: "silver" })));
          });
        }));
        // The dome stands on the crossing.
        k.at(0, 0.5, -0.05, () => {
          slab(k, 12, 0.176, 0.026);
          k.at(0, 0.026, 0, () => {
            slab(k, 12, 0.148, 0.062, "slate", 0);
            k.around(12, 0.148 * Math.cos(Math.PI / 12), () => k.window(0.044, 0.056, { arch: true, bars: [2, 2], t: 0.0034, frame: "silver" }));
            k.around(12, 0.15, () => k.box(0.009, 0.062, 0.011, { m: "silver", b: 0 }), 15);
            k.at(0, 0.062, 0, () => {
              slab(k, 12, 0.17, 0.012);
              k.at(0, 0.012, 0, () => {
                facets(k, 12, [[0.156, 0], [0.153, 0.044], [0.13, 0.092], [0.088, 0.128], [0.036, 0.148]], ["ice", "azure", "ice", "violet"], 0.0032, 0.004);
                k.at(0, 0.144, 0, () => (k.drum(0.042, 0.01, 12, { m: "silver" }), k.at(0, 0.01, 0, () => (k.drum(0.02, 0.024, 8, { m: "glow" }), k.around(8, 0.026, () => k.box(0.004, 0.024, 0.004, { m: "silver", b: 0 })))), k.at(0, 0.034, 0, () => (k.lathe([[0.034, 0], [0.03, 0.005], [0.012, 0.013], [0, 0.014]], 12, { m: "silver" }), k.at(0, 0.01, 0, () => finial(k, 0.072))))));
              });
            });
          });
        });
      });
      k.at(0, 0, 0.345, () => k.stairs(0.33, 0.046, 0.1, 5, { m: "marble" }));
      k.pair(() => {
        for (const x of [0.2, 0.385]) k.at(x, 0, 0.35, () => (k.box(0.052, 0.062, 0.052, { m: "marble" }), k.at(0, 0.062, 0, () => (k.box(0.06, 0.008, 0.06, { m: "silver", b: 0.002 }), k.at(0, 0.008, 0, () => statue(k, 0.125, x > 0.3 ? "azure" : "rose"))))));
        k.at(0.2925, 0.012, 0.355, () => k.rail(0.132, 0.042, { m: "silver", n: 12, top: 0.0045 }));
      });
    });
  },
};
/** Half-round fan window facing +z, its centre at the origin: two rings of cut panes in silver tracery. */
function fan(k: Kit, r: number, n: number, ms: readonly string[]) {
  const p = (R: number, i: number): V3 => [Math.cos((i / n) * Math.PI) * R, Math.sin((i / n) * Math.PI) * R, 0];
  for (let i = 0; i < n; i++) {
    cut(k, ms[Math.min(i, n - 1 - i) % ms.length]!, 0.006, p(r * 0.6, i), p(r, i), p(r, i + 1), p(r * 0.6, i + 1));
    cut(k, ms[(Math.min(i, n - 1 - i) + 1) % ms.length]!, 0.005, p(r * 0.18, i), p(r * 0.6, i), p(r * 0.6, i + 1), p(r * 0.18, i + 1));
    facet(k, "amber", [0, 0, 0.004], p(r * 0.18, i), p(r * 0.18, i + 1));
  }
  for (let i = 0; i <= n; i++) bar(k, [p(r * 0.18, i)[0], p(r * 0.18, i)[1], 0.003], [p(r, i)[0], p(r, i)[1], 0.003], 0.0028);
  for (const q of [0.18, 0.6]) k.tube(Array.from({ length: n + 1 }, (_, i): V3 => [p(r * q, i)[0], p(r * q, i)[1], 0.003]), 0.0032, { m: "silver", sides: 4 });
}

const EYE = 0.518, FACE = 0.2;
const hub = (z: number): V3 => [0, FLOOR + EYE, FACE + z];
/** Ring of a kaleidoscope facing +z: in every sector a kite, with a triangle outside and inside it, all cut to a point. */
function rosette(k: Kit, n: number, r0: number, r1: number, kite: readonly string[], outer: string, inner: string) {
  const h = 180 / n, rm = r0 + (r1 - r0) * 0.46, p = (r: number, a: number, z = 0): V3 => [Math.sin(a / DEG) * -r, Math.cos(a / DEG) * r, z];
  for (let i = 0; i < n; i++) {
    const a = i * h * 2, A = p(r0, a), B = p(rm, a - h), C = p(r1, a), D = p(rm, a + h);
    cut(k, kite[i % kite.length]!, 0.013, A, B, C, D);
    cut(k, outer, 0.007, D, C, p(r1, a + h * 2));
    cut(k, inner, 0.007, A, D, p(r0, a + h * 2));
    for (const [u, v] of [[A, B], [B, C], [C, D], [D, A]] as const) bar(k, [u[0], u[1], 0.002], [v[0], v[1], 0.002], 0.0024);
    k.at(D[0], D[1], 0.002, () => k.turn(90, 0, 0, () => k.lathe([[0.0062, 0], [0.0045, 0.005], [0, 0.0065]], 6, { m: "silver" })));
  }
  for (const r of [r0, r1]) k.turn(90, 0, 0, () => k.hoop(r, 0.0052, { m: "silver", seg: n * 3, sides: 6 }));
}

const kaleidoscope: Model = {
  mats: looks(4),
  parts: {
    outer: { at: hub(0), axis: [0, 0, 1], spin: 0.018 },
    middle: { at: hub(0), axis: [0, 0, 1], spin: -0.028 },
    inner: { at: hub(0), axis: [0, 0, 1], spin: 0.045 },
    heart: { at: hub(0), axis: [0, 0, 1], spin: -0.08 },
    left: { at: [-0.293, FLOOR + 0.225, FACE], axis: [0, 0, 1], spin: -0.12 },
    right: { at: [0.293, FLOOR + 0.225, FACE], axis: [0, 0, 1], spin: -0.12 },
  },
  build(k) {
    cage(k, 4);
    k.at(0, FLOOR, 0, () => {
      const half = 0.355, back = -0.33, deep = FACE - back, mid = (FACE + back) / 2;
      k.at(0, 0, -0.045, () => k.box(0.89, 0.02, 0.69, { m: "marble" }));
      k.at(0, 0.02, -0.045, () => k.box(0.87, 0.02, 0.65, { m: "marble" }));
      k.at(0, 0, mid, () => {
        k.prism([[-half, 0.03], [half, 0.03], ...Array.from({ length: 25 }, (_, i): V2 => [Math.cos((i / 24) * Math.PI) * half, EYE + Math.sin((i / 24) * Math.PI) * half])], deep, { m: "marble" });
        // Mirror-plated barrel roof between two marble rims.
        k.at(0, EYE, 0, () => vault(k, half + 0.006, deep - 0.05, 18, 6, ["mirror", "azure", "mirror", "ice", "mirror", "mirror", "ice", "mirror", "violet"], 0.004));
        k.sides(half * 2, deep, (q, s) => {
          if (!s) return;
          [0.075, 0.225, 0.375].forEach((y, f) => k.at(0, y, 0, () => {
            k.row(s === 2 ? 5 : 4, q - 0.16, (i) => ((i + f) % 2 ? looking(k, 0.066, 0.115, 2, 3) : lamplit(k, 0.066, 0.115)));
            k.at(0, 0.13, 0.002, () => k.box(q, 0.009, 0.012, { m: "marble", b: 0.002 }));
          }));
        });
        k.at(0, 0, -deep / 2, () => k.turn(0, 180, 0, () => k.at(0, EYE, 0.002, () => fan(k, 0.29, 13, ["azure", "ice", "violet", "ice"]))));
      });
      // Four octagonal turrets bind the corners.
      for (const x of [1, -1]) for (const z of [FACE - 0.012, back + 0.02]) k.at(x * 0.393, 0.04, z, () => {
        const h = 0.6;
        slab(k, 8, 0.05, h, "marble", 0);
        slab(k, 8, 0.057, 0.03);
        for (let f = 0; f < 4; f++) k.at(0, 0.035 + f * 0.142, 0, () => {
          k.around(4, 0.0462, () => (f % 2 ? looking(k, 0.025, 0.105, 1, 5) : lamplit(k, 0.024, 0.1, [1, 3], true, 0.0036)));
          k.at(0, 0.12, 0, () => slab(k, 8, 0.055, 0.009, f % 2 ? "silver" : "marble", 0.002));
        });
        k.at(0, h, 0, () => {
          slab(k, 8, 0.057, 0.012);
          k.around(8, 0.05, () => k.lathe([[0.004, 0], [0.002, 0.012], [0.005, 0.02], [0, 0.034]], 5, { m: "silver" }), 22.5);
          k.at(0, 0.012, 0, () => facets(k, 8, [[0.047, 0], [0.038, 0.055], [0.008, 0.155]], ["violet", "azure", "ice"], 0.0028));
          k.at(0, 0.16, 0, () => finial(k, 0.065));
        });
      });
      // The great eye: voussoirs, a silver bezel and four turning rings one inside the other.
      k.at(0, EYE, FACE, () => {
        for (let i = 0; i < 48; i++) k.turn(0, 0, i * 7.5, () => k.at(0, 0.325, 0.008, () => k.box(i % 2 ? 0.078 : 0.008, i % 2 ? 0.032 : 0.035, i % 2 ? 0.03 : 0.036, { m: i % 2 ? "marble" : "slate", b: 0.003 })));
        k.turn(90, 0, 0, () => {
          k.lathe([[0.326, 0], [0.33, 0.026], [0.32, 0.03], [0.313, 0.012]], 56, { m: "silver" });
          k.drum(0.32, 0.003, 48, { m: "slate", b: 0 });
          k.around(40, 0.324, () => k.at(0, 0.024, 0, () => k.box(0.005, 0.008, 0.005, { m: "silver", b: 0 })));
        });
        for (let i = 1; i < 14; i++) k.turn(0, 0, 90 - i * (180 / 14), () => k.at(0, half + 0.002, -0.006, () => (i === 7 ? finial(k, 0.04) : k.lathe([[0.007, 0], [0.003, 0.012], [0.0075, 0.02], [0, 0.034]], 6, { m: "silver" }))));
      });
      k.at(0, EYE, FACE, () => {
        k.at(0, 0, 0.008, () => k.moving("outer", () => rosette(k, 18, 0.228, 0.307, ["violet", "azure", "violet"], "ice", "jade")));
        k.at(0, 0, 0.015, () => k.moving("middle", () => rosette(k, 12, 0.142, 0.217, ["rose", "violet"], "azure", "ice")));
        k.at(0, 0, 0.022, () => k.moving("inner", () => rosette(k, 8, 0.062, 0.132, ["azure", "ice"], "violet", "amber")));
        k.at(0, 0, 0.029, () => k.moving("heart", () => {
          k.turn(90, 0, 0, () => (k.hoop(0.051, 0.0045, { m: "silver", seg: 24, sides: 5 }), facets(k, 6, [[0.049, 0], [0.03, 0.016], [0, 0.026]], ["rose", "amber"], 0.0024)));
        }));
      });
      for (const [name, x] of [["left", -0.293], ["right", 0.293]] as const) k.at(x, 0.225, FACE + 0.006, () => k.moving(name, () => k.gear(0.052, 18, 0.01, { m: "silver", spokes: 6 })));
      // Porch under the eye.
      k.at(0, 0.04, FACE, () => {
        k.pair(() => {
          k.at(0.085, 0, 0.018, () => (k.box(0.03, 0.01, 0.036, { m: "marble", b: 0.002 }), k.at(0, 0.01, 0, () => k.column(0.0085, 0.092, { m: "silver" }))));
          for (const [i, x] of [0.15, 0.215, 0.28].entries()) k.at(x, 0.016, 0, () => (i % 2 ? lamplit(k, 0.044, 0.094) : looking(k, 0.044, 0.094, 2, 3)));
        });
        lamplit(k, 0.1, 0.1, [4, 3], false, 0.006);
        k.at(0, 0.102, 0.016, () => {
          k.box(0.218, 0.013, 0.044, { m: "marble", b: 0.003 });
          k.at(0, 0.013, 0, () => k.prism([[-0.106, 0], [0.106, 0], [0, 0.042]], 0.03, { m: "marble", b: 0.002 }));
          k.pair(() => k.tube([[0.11, 0.014, 0.014], [0, 0.058, 0.014]], 0.004, { m: "silver", sides: 5 }));
          cut(k, "violet", 0.006, [-0.06, 0.018, 0.016], [0.06, 0.018, 0.016], [0, 0.044, 0.016]);
        });
      });
      k.at(0, 0, 0.315, () => k.stairs(0.26, 0.04, 0.15, 5, { m: "marble" }));
      k.pair(() => {
        k.at(0.165, 0, 0.34, () => beacon(k, 0.13));
        k.at(0.4, 0, 0.34, () => beacon(k, 0.13));
        k.at(0.2825, 0.012, 0.34, () => k.rail(0.19, 0.04, { m: "silver", n: 17, top: 0.0045 }));
      });
    });
  },
};

const HEART = 0.565;
const heart: V3 = [0, FLOOR + HEART, 0];
const lean = (deg: number): V3 => [Math.sin(deg / DEG), Math.cos(deg / DEG), 0];
const formless: Model = {
  mats: looks(5),
  parts: {
    crystal: { at: heart, axis: [0, 1, 0], spin: 0.035, bob: 0.006 },
    near: { at: heart, axis: lean(16), spin: -0.06 },
    far: { at: heart, axis: lean(-16), spin: 0.045 },
  },
  build(k) {
    cage(k, 5);
    k.at(0, FLOOR, 0, () => {
      const step = 0.014, W = 0.62, D = 0.54, h = 0.185;
      for (let i = 0; i < 5; i++) k.at(0, i * step, 0, () => k.box(0.76 - i * 0.02, step + 0.001, 0.68 - i * 0.02, { m: "marble", b: 0.003 }));
      k.at(0, step * 5, 0, () => {
        k.box(W, h, D, { m: "marble" });
        k.sides(W, D, (q) => {
          // On every side the same silver gate and the same mirrored colonnade.
          k.pair(() => {
            const n = 3, a = (q / 2 - 0.09) / n;
            for (let i = 0; i < n; i++) k.at(0.09 + (i + 0.5) * a, 0.014, 0, () => {
              if (i === 1) lamplit(k, a * 0.66, h - 0.046, [2, 4], true, 0.004);
              else looking(k, a * 0.7, h - 0.042, 2, 4);
              k.at(a / 2, -0.014, 0.014, () => k.column(0.0062, h, { m: "silver", seg: 8 }));
            });
          });
          k.at(0, 0, 0.012, () => {
            k.at(0, 0, -0.004, () => portal(k, 0.092, 0.165, [4, 3], 0.0045));
            k.pair(() => k.at(0.062, 0, 0.016, () => (k.box(0.03, 0.012, 0.04, { m: "marble", b: 0.002 }), k.at(0, 0.012, 0, () => k.column(0.0092, h - 0.022, { m: "silver", seg: 10 })), k.at(0.018, 0, -0.012, () => k.box(0.014, h - 0.01, 0.03, { m: "mirror", b: 0.002 })))));
            k.at(0, h - 0.01, 0.01, () => {
              k.box(0.17, 0.014, 0.056, { m: "marble", b: 0.003 });
              k.at(0, 0.014, 0.004, () => {
                k.prism([[-0.082, 0], [0.082, 0], [0, 0.066]], 0.036, { m: "marble", b: 0.002 });
                k.pair(() => k.tube([[0.086, 0, 0.018], [0, 0.07, 0.018]], 0.0045, { m: "silver", sides: 5 }));
                cut(k, "violet", 0.01, [-0.05, 0.008, 0.019], [0.05, 0.008, 0.019], [0, 0.05, 0.019]);
                k.at(0, 0.066, 0, () => finial(k, 0.05));
              });
            });
          });
          k.at(0, 0, 0.082, () => (k.at(0, -step * 5, 0, () => {
            k.stairs(0.13, step * 5, 0.09, 7, { m: "marble" });
            for (let i = 1; i <= 7; i++) k.at(0, (i * step * 5) / 7, 0.0455 - (0.09 * (i - 1)) / 7, () => k.box(0.13, 0.0028, 0.004, { m: "silver", b: 0 }));
          }), k.pair(() => k.at(0.075, -step * 5, 0.012, () => (k.box(0.018, step * 5 + 0.006, 0.064, { m: "marble", b: 0.003 }), k.at(0, step * 5 + 0.006, 0.02, () => finial(k, 0.052)))))));
        });
        k.at(0, h, 0, () => {
          band(k, W, D, 0.02);
          k.at(0, 0.02, 0, () => {
            k.sides(W, D, (q) => k.pair(() => k.at(q / 4 + 0.02, 0, -0.006, () => k.rail(q / 2 - 0.13, 0.03, { m: "silver", n: Math.round(q * 26), top: 0.004 }))));
            // A lotus of cut glass, from which the crystal has risen.
            [0.225, 0.2, 0.175].forEach((r, i) => k.at(0, i * 0.011, 0, () => slab(k, 16, r, 0.012, i === 1 ? "silver" : "marble", 0.002)));
            k.at(0, 0.033, 0, () => {
              k.drum(0.05, 0.02, 16, { m: "glow" });
              for (const [n, r, l, up, m] of [[16, 0.09, 0.075, 28, "azure"], [12, 0.062, 0.07, 52, "violet"]] as const) k.around(n, r, () => k.turn(90 - up, 0, 0, () => {
                const p: V3[] = [[-0.016, l * 0.5, 0], [0, 0, 0], [0.016, l * 0.5, 0], [0, l, 0]], c: V3 = [0, l * 0.5, -0.008];
                p.forEach((q, i) => (facet(k, m, p[(i + 1) % 4]!, q, c), facet(k, m, q, p[(i + 1) % 4]!, [0, l * 0.5, 0.003])));
              }), r > 0.07 ? 0 : 15);
              k.around(16, 0.155, () => k.lathe([[0.005, 0], [0.002, 0.012], [0.006, 0.02], [0, 0.034]], 5, { m: "silver" }));
            });
          });
        });
      });
      // Four mirror pylons, each pointing the way with a crystal.
      for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.365, 0, z * 0.31, () => {
        k.box(0.13, 0.03, 0.13, { m: "marble" });
        k.at(0, 0.03, 0, () => {
          k.box(0.1, 0.43, 0.1, { m: "marble" });
          k.sides(0.1, 0.1, () => (k.at(0, 0.02, 0, () => looking(k, 0.062, 0.15, 2, 5)), k.at(0, 0.205, 0, () => lamplit(k, 0.054, 0.19, [2, 6]))));
          k.at(0, 0.185, 0, () => band(k, 0.1, 0.1, 0.01, false));
          k.at(0, 0.43, 0, () => {
            band(k, 0.1, 0.1, 0.018);
            for (const a of [1, -1]) for (const b of [1, -1]) k.at(a * 0.052, 0.018, b * 0.052, () => finial(k, 0.045));
            k.at(0, 0.018, 0, () => (k.box(0.07, 0.014, 0.07, { m: "silver", b: 0.002 }), k.at(0, 0.014, 0, () => facets(k, 4, [[0.046, 0], [0.041, 0.05], [0.036, 0.1], [0.03, 0.15], [0, 0.2]], ["ice", "azure", "ice", "violet"], 0.003, 0.005))));
          });
        });
      });
      // Eight silver ribs close over the crystal without ever hiding it.
      k.around(8, 0, () => {
        const y0 = 0.275, y1 = 0.845, rib = Array.from({ length: 15 }, (_, i): V3 => {
          const t = i / 14;
          return [0, y0 + (y1 - y0) * t ** 0.9, 0.262 + 0.03 * Math.sin(t * Math.PI) - 0.172 * t ** 3.2];
        });
        k.tube(rib, 0.0086, { m: "silver", sides: 6, r2: 0.006 });
        for (let i = 3; i < 13; i += 2) k.at(...rib[i]!, () => k.turn(70 - i * 5, 0, 0, () => k.lathe([[0.005, 0], [0.002, 0.01], [0.0052, 0.016], [0, 0.028]], 5, { m: "silver" })));
        k.at(0, y0 - 0.002, 0.262, () => k.box(0.026, 0.026, 0.026, { m: "marble", b: 0.003 }));
      }, 22.5);
      k.at(0, 0.84, 0, () => {
        k.lathe([[0.07, 0], [0.104, 0], [0.104, 0.01], [0.07, 0.01]], 24, { m: "silver" });
        k.at(0, 0.01, 0, () => (slab(k, 8, 0.1, 0.002, "slate", 0), facets(k, 8, [[0.098, 0], [0.062, 0.022], [0.02, 0.032]], ["ice", "violet", "azure"], 0.003)));
        k.at(0, 0.036, 0, () => finial(k, 0.04));
      });
      k.at(0, HEART, 0, () => {
        k.moving("crystal", () => k.at(0, -0.23, 0, () => stone(k, 8, [[0, 0], [0.092, 0.115], [0.158, 0.215], [0.142, 0.3], [0.078, 0.405], [0, 0.49]], ["ice", "azure", "ice", "violet", "ice"], 0.0026)));
        for (const [name, deg, r, n] of [["near", -16, 0.207, 10], ["far", 16, 0.233, 12]] as const) k.moving(name, () => k.turn(0, 0, deg, () => {
          k.hoop(r, 0.0022, { m: "silver", seg: 48, sides: 4 });
          k.around(n, r, (i) => {
            const s = i % 2 ? 0.7 : 1;
            k.at(0, -0.054 * s, 0, () => gem(k, 0.0165 * s, 0.108 * s, 4, ["mirror", "ice"]));
          });
        }));
      });
    });
  },
};

export const MIRROR: Model[] = [pavilion, prism, palace, kaleidoscope, formless];
