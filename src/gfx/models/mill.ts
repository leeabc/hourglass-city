/** 風車: weathered boards, pale canvas and green copper, and always something large turning in the wind. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model, V2, V3 } from "@leeabc/engine/kit";
import { cage, FLOOR, paints } from "./parts.ts";
import type { Paint } from "./parts.ts";

const WIND = {
  board: { c: "#8d7f6b", t: T.wood, r: 0.84, s: 1.6 },
  verdigris: { c: "#5d6b52", t: T.copper, r: 0.5, m: 0.9, s: 1.4 },
  canvas: { c: "#a3967a", t: T.canvas, r: 0.92 },
  patch: { c: "#8a7452", t: T.canvas, r: 0.94 },
} satisfies Record<string, Mat>;
const winds = (lv: number, ...names: Paint[]): Record<string, Mat> => ({ ...paints(lv, ...names), ...WIND });
const shingle: Mat = { c: "#6b6459", t: T.tile, r: 0.8, s: 1.4 };
const DEG = 180 / Math.PI;

// ---- carpentry ----

/** Square timber between two points anywhere. */
function beam(k: Kit, a: V3, b: V3, w: number, h = w, m = "timber") {
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(x, y, z);
  k.at(...a, () => k.turn(-Math.asin(y / l) * DEG, Math.atan2(x, z) * DEG, 0, () => k.at(0, -h / 2, l / 2, () => k.box(w, h, l, { m, b: 0.0028 }))));
}
/** Lapped weatherboards on a wall facing +z, `w` wide at the foot and `top` at the head, set back by `inset` over `h`. */
function boards(k: Kit, w: number, h: number, o: { top?: number; inset?: number; m?: string; board?: number } = {}) {
  const { top = w, inset = 0, m = "board" } = o, l = Math.hypot(h, inset), n = Math.max(2, Math.round(l / (o.board ?? 0.021)));
  k.turn(-Math.atan2(inset, h) * DEG, 0, 0, () => {
    for (let i = 0; i < n; i++) {
      const q = w + ((top - w) * i) / n, cut = q * (0.3 + k.rand() * 0.4);
      k.at(0, (i * l) / n, 0.002, () => k.turn(-9, 0, 0, () => {
        for (const [x, s] of [[-q / 2 + cut / 2, cut], [q / 2 - (q - cut) / 2, q - cut]] as const) k.at(x, 0, 0, () => k.box(s - 0.001, (l / n) * 1.12, 0.007, { m, b: 0 }));
      }));
    }
  });
}
/** Round balustrade of radius `r`. */
function ringRail(k: Kit, r: number, h: number, n: number, m = "board") {
  k.around(n, r, () => k.box(0.005, h, 0.005, { m, b: 0 }));
  for (const y of [h * 0.5, h]) k.at(0, y, 0, () => k.hoop(r, y === h ? 0.0045 : 0.0025, { m, seg: n, sides: 5 }));
}
/** Slumped sack of flour standing on the origin, tied at the neck. */
function sack(k: Kit, s = 0.03) {
  k.turn(k.jitter(7), k.rand() * 180, k.jitter(7), () => k.scale(1.15, 1, 0.82, () => {
    k.lathe([[0, 0], [s * 0.86, 0], [s * 1.04, s * 0.28], [s * 0.98, s * 0.9], [s * 0.7, s * 1.35], [s * 0.24, s * 1.58], [s * 0.2, s * 1.68], [s * 0.5, s * 1.98], [s * 0.1, s * 1.8]], 9, { m: "canvas" });
    k.at(0, s * 1.63, 0, () => k.hoop(s * 0.24, s * 0.07, { m: "timber", seg: 8, sides: 4 }));
  }));
}
/** Courses of shingles over a round roof given as [radius, height] from eaves to top. */
function thatch(k: Kit, profile: readonly V2[], m: string, tile = 0.026) {
  k.lathe(profile.map(([r, y]) => [Math.max(0, r - 0.006), y - 0.004] as const), 28, { m });
  for (let i = 0; i + 1 < profile.length; i++) {
    const [r, y] = profile[i]!, [r1, y1] = profile[i + 1]!, l = Math.hypot(r1 - r, y1 - y), rows = Math.max(1, Math.round(l / (tile * 0.7)));
    for (let j = 0; j < rows; j++) {
      const t = j / rows, R = r + (r1 - r) * t, n = Math.max(6, Math.round((R * 2 * Math.PI) / tile));
      k.around(n, R, () => k.at(0, y + (y1 - y) * t, 0, () => k.turn(Math.atan2(y1 - y, r - r1) * DEG - 5 + k.jitter(3), 0, k.jitter(3), () => k.box(((R * 2 * Math.PI) / n) * 0.95, 0.007, (l / rows) * 1.5, { m, b: 0 }))), ((i + j) % 2) * (180 / n));
    }
  }
}

// ---- wind ----

/** Boss of a rotor facing +z: iron cross-head, bolts and a copper nose. */
function boss(k: Kit, r: number, nose = "verdigris") {
  k.turn(90, 0, 0, () => {
    k.at(0, -r * 0.7, 0, () => k.drum(r, r * 1.3, 16, { m: "trim" }));
    k.at(0, r * 0.6, 0, () => k.lathe([[r * 0.82, 0], [r * 0.78, r * 0.25], [r * 0.5, r * 0.62], [r * 0.16, r * 0.8], [r * 0.12, r * 1.1], [0, r * 1.2]], 16, { m: nose }));
    k.around(6, r * 0.9, () => k.at(0, r * 0.6, 0, () => k.drum(r * 0.12, r * 0.14, 6, { m: "brass", b: 0 })));
  });
}
/** One lattice sail reaching up from the hub: stock, twisted laths, and canvas over the middle bays. */
function vane(k: Kit, R: number, w: number, bays: number) {
  const from = R * 0.2, step = (R - from) / bays;
  k.at(0, 0, -0.006, () => k.prism([[-R * 0.024, 0], [R * 0.024, 0], [R * 0.011, R], [-R * 0.011, R]], 0.014, { m: "timber", b: 0.002 }));
  for (let i = 0; i <= bays; i++) k.at(0, from + i * step - (i === bays ? 0.004 : 0), 0.006, () => k.turn(0, 22 - (i / bays) * 17, 0, () => {
    k.at(w * 0.29, 0, 0, () => k.box(w * 1.1, 0.0056, 0.0055, { m: "timber", b: 0 }));
    if (i === bays) return;
    for (const x of [-0.24, 0.12, 0.35, 0.58, 0.82]) k.at(x * w, 0, 0, () => k.box(x < 0 || x > 0.8 ? 0.0056 : 0.0032, step * 1.02, 0.0045, { m: "timber", b: 0 }));
    k.at(-w * 0.12, 0.002, -0.002, () => k.box(w * 0.2, step * 0.94, 0.003, { m: "board", b: 0 }));
    // Canvas is laced behind the laths and bellies a little between them.
    if (i > 0 && i < bays - 1) for (const [x, s, t] of [[0.21, 0.4, -7], [0.6, 0.42, 7]] as const) k.at(x * w, 0.001, -0.006, () => k.turn(0, t, 0, () => k.box(s * w, step * 1.01, 0.0028, { m: (i * 5) % 7 === 3 ? "patch" : "canvas", b: 0 })));
  }));
}
/** Blades of a wind pump, `n` of them between two radii, each turned by `pitch`. */
function blades(k: Kit, n: number, r0: number, r1: number, pitch: number, m: (i: number) => string, fill = 0.86) {
  const w0 = ((2 * Math.PI * r0) / n) * fill, w1 = ((2 * Math.PI * r1) / n) * fill;
  for (let i = 0; i < n; i++) k.turn(0, 0, (i / n) * 360, () => k.at(0, r0, 0, () => k.turn(0, pitch, 0, () => k.prism([[-w0 / 2, 0], [w0 / 2, 0], [w1 / 2, (r1 - r0) * 0.93], [w1 * 0.34, r1 - r0], [-w1 * 0.34, r1 - r0], [-w1 / 2, (r1 - r0) * 0.93]], 0.003, { m: m(i), b: 0 }))));
}
/** Upright ring in the x, y plane. */
const rim = (k: Kit, R: number, r: number, m: string, seg = 36) => k.turn(90, 0, 0, () => k.hoop(R, r, { m, seg, sides: 5 }));

/**
 * Bellied three-cornered sail in the x, y plane, foot from `b` to `c` (anticlockwise with the head `a`), filling
 * towards +z by `depth`. A quarter of a cone gives the belly; two turns and a stretch bring its corners into place.
 */
function jib(k: Kit, a: V2, b: V2, c: V2, depth: number, o: { gores?: number; edge?: string } = {}) {
  const mx = (b[0] + c[0]) / 2, my = (b[1] + c[1]) / 2, ux = (c[0] - b[0]) / Math.SQRT2, uy = (c[1] - b[1]) / Math.SQRT2, tall = Math.sqrt(1.5), vx = (a[0] - mx) / tall, vy = (a[1] - my) / tall;
  const E = (ux + vy) / 2, F = (ux - vy) / 2, G = (uy + vx) / 2, H = (uy - vx) / 2, Q = Math.hypot(E, H), P = Math.hypot(F, G), a1 = Math.atan2(G, F), a2 = Math.atan2(H, E), n = o.gores ?? 5;
  k.at(mx, my, 0, () => k.turn(0, 0, ((a2 + a1) / 2) * DEG, () => k.scale(Q + P, Q - P, depth / 0.239, () => k.turn(0, 0, ((a2 - a1) / 2) * DEG, () => k.turn(Math.atan(Math.SQRT1_2) * DEG, 0, 0, () => k.at(0, 0, -Math.SQRT1_2, () => {
    for (let i = 0; i < n; i++) for (const cloth of [[[1, 0], [0.5, 0.5], [0, 1]], [[0, 1], [0.5, 0.5], [1, 0]]] as const) k.lathe(cloth, 3, { m: i % 2 ? "patch" : "canvas", from: -45 + (i * 90) / n, span: 90 / n });
  }))))));
  const rope = o.edge ?? "timber";
  for (const p of [b, c]) k.tube([[a[0], a[1], 0], [p[0], p[1], 0]], 0.0028, { m: rope, sides: 4 });
}

// ---- 1 ----

/** The cockerel, one unit from breast to tail, looking left, his feet on the origin. */
function cockerel(k: Kit) {
  for (const x of [-0.06, 0.1]) k.tube([[x, 0, 0], [x + 0.02, 0.2, 0], [x, 0.34, 0]], 0.022, { m: "brass", sides: 5, r2: 0.05 });
  k.at(0, 0.28, 0, () => k.turn(0, 0, -14, () => k.scale(1.45, 1, 0.62, () => k.ball(0.21, 18, { m: "verdigris" }))));
  k.tube([[-0.14, 0.5, 0], [-0.25, 0.66, 0], [-0.27, 0.84, 0], [-0.31, 0.95, 0]], 0.17, { m: "verdigris", sides: 10, r2: 0.075 });
  for (let i = 0; i < 7; i++) k.at(-0.17 - i * 0.022, 0.5 + i * 0.05, 0, () => k.around(2, 0.09 - i * 0.004, () => k.prism([[-0.05, 0.05], [0, -0.09], [0.05, 0.05]], 0.03, { m: "brass", b: 0 })));
  k.at(-0.32, 0.88, 0, () => k.ball(0.085, 12, { m: "verdigris" }));
  k.prism([[-0.52, 0.95], [-0.39, 0.92], [-0.39, 1.0]], 0.05, { m: "brass", b: 0.008 });
  for (const [x, y, a] of [[-0.39, 1.02, 22], [-0.32, 1.05, 4], [-0.25, 1.02, -18]] as const) k.at(x, y, 0, () => k.turn(0, 0, a, () => k.prism([[-0.045, -0.03], [0.045, -0.03], [0.03, 0.09], [0, 0.13], [-0.03, 0.09]], 0.03, { m: "brass", b: 0 })));
  k.at(-0.37, 0.8, 0, () => k.prism([[0, 0], [0.04, 0.1], [-0.03, 0.11]], 0.04, { m: "brass", b: 0 }));
  for (const z of [0.13, -0.13]) for (let i = 0; i < 4; i++) k.at(-0.02 + i * 0.05, 0.5 - i * 0.02, z, () => k.turn(0, 0, -72 - i * 8, () => k.prism([[-0.05, -0.08], [0.05, -0.08], [0.045, 0.14], [0, 0.22], [-0.045, 0.14]], 0.03, { m: i % 2 ? "brass" : "verdigris", b: 0 })));
  // Sickle feathers.
  for (let i = 0; i < 8; i++) {
    const q = i / 7, h = 1.12 - q * 0.72, out = 0.46 + Math.sin(q * 2.4) * 0.22, z = i % 2 ? 0.03 : -0.03;
    k.scale(1, 1, 0.55, () => k.tube([[0.2, 0.46, z], [0.25 + q * 0.06, 0.46 + (h - 0.46) * 0.6, z], [0.2 + out * 0.45, h, z], [0.2 + out * 0.82, h - 0.1 - q * 0.02, z], [0.2 + out, h - 0.32, z]], 0.062, { m: i % 3 === 1 ? "brass" : "verdigris", sides: 7, r2: 0.014 }));
  }
}
const pump: Model = {
  mats: { ...winds(1, "timber", "wood", "pane", "frame", "moss"), shingle, water: { c: "#2f5a60", t: T.marble, r: 0.06 } },
  parts: { fan: { at: [0, -0.035, 0.165], axis: [0, 0, 1], spin: -0.11 }, cock: { at: [0, 0.18, 0], axis: [0, 1, 0], swing: 0.5 } },
  build(k) {
    cage(k, 1);
    k.at(0, FLOOR, 0, () => {
      const top = 0.465, leg = (y: number, x: number, z: number): V3 => [x * (0.215 - (y / top) * 0.155), y, z * (0.2 - (y / top) * 0.14)];
      const face = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const, tiers = [0.02, 0.21, 0.33, 0.42];
      for (const [x, z] of face) (k.at(x * 0.215, 0, z * 0.2, () => k.box(0.055, 0.03, 0.055, { m: "stone" })), beam(k, leg(0.02, x, z), leg(top, x, z), 0.021, 0.021, "wood"));
      face.forEach(([x, z], i) => {
        const [u, v] = face[(i + 1) % 4]!;
        tiers.forEach((y, j) => {
          if (j) beam(k, leg(y, x, z), leg(y, u, v), 0.012, 0.014, "wood");
          const up = tiers[j + 1];
          if (up && (j || i !== 0)) (beam(k, leg(y, x, z), leg(up, u, v), 0.007, 0.011, "board"), beam(k, leg(y, u, v), leg(up, x, z), 0.007, 0.011, "board"));
        });
      });
      // Platform, gear case and shaft.
      k.at(0, 0.355, 0, () => {
        k.box(0.21, 0.01, 0.2, { m: "board" });
        k.sides(0.205, 0.195, (q, i) => i && k.at(0, 0.01, 0, () => k.rail(q, 0.045, { m: "wood", n: 6, top: 0.005 })));
      });
      k.at(0, top, 0, () => {
        k.box(0.14, 0.014, 0.14, { m: "wood" });
        k.at(0, 0.014, 0, () => k.hip(0.1, 0.05, 0.1, { roof: "verdigris", over: 0.016, tile: 0.024, top: 0.01 }));
      });
      k.at(0, 0.427, -0.05, () => k.turn(90, 0, 0, () => (k.drum(0.011, 0.2, 10, { m: "trim" }), k.at(0, 0.02, 0, () => k.drum(0.034, 0.06, 14, { m: "verdigris" })))));
      k.at(0, 0.2, 0, () => k.box(0.012, 0.22, 0.012, { m: "timber" }));
      // Mast with the four winds under the cockerel.
      k.at(0, 0.515, 0, () => {
        k.lathe([[0.012, 0], [0.007, 0.02], [0.0055, 0.125], [0, 0.13]], 8, { m: "brass" });
        k.at(0, 0.045, 0, () => k.ball(0.014, 12, { m: "verdigris" }));
        k.at(0, 0.09, 0, () => k.pair(() => (k.tube([[0, 0, 0], [0.095, 0, 0]], 0.0032, { m: "brass", sides: 5 }), k.at(0.095, 0, 0, () => k.prism([[0, -0.013], [0.028, 0], [0, 0.013]], 0.005, { m: "brass", b: 0 })), k.tube([[0.03, 0, 0], [0.045, 0.012, 0], [0.06, 0.012, 0], [0.066, 0.002, 0]], 0.0018, { m: "brass", sides: 4 }))));
      });
      // Pump house between the legs.
      k.at(0, 0, -0.01, () => {
        const w = 0.25, h = 0.15, d = 0.23;
        k.box(w + 0.02, 0.018, d + 0.02, { m: "stone" });
        k.box(w - 0.006, h, d - 0.006, { m: "timber", b: 0 });
        k.sides(w, d, (q, i) => (boards(k, q, h), i % 2 && k.at(0, 0.055, 0.006, () => k.window(0.06, 0.06, { bars: [2, 2], t: 0.006 }))));
        for (const x of [1, -1]) for (const z of [1, -1]) k.at((x * w) / 2, 0, (z * d) / 2, () => k.box(0.015, h, 0.015, { m: "wood", b: 0.003 }));
        k.at(0, 0, d / 2 + 0.005, () => {
          k.at(-0.055, 0.016, 0, () => k.door(0.06, 0.112, { m: "wood" }));
          k.at(0.055, 0.052, 0, () => k.window(0.066, 0.064, { bars: [3, 2], t: 0.006 }));
          k.at(0, 0.092, 0.006, () => k.lantern(0.01, { frame: "trim" }));
        });
        k.at(0, h - 0.004, 0, () => k.gable(w, 0.075, d, { roof: "shingle", wall: "board", over: 0.018, tile: 0.028, ridge: "verdigris" }));
      });
      k.at(0.24, 0, 0.31, () => {
        k.pair(() => k.at(0.08, 0, 0, () => k.box(0.016, 0.03, 0.09, { m: "timber" })));
        for (const z of [0.038, -0.038]) k.at(0, 0.024, z, () => k.box(0.23, 0.042, 0.009, { m: "wood" }));
        k.pair(() => k.at(0.105, 0.024, 0, () => k.box(0.009, 0.042, 0.076, { m: "wood" })));
        k.at(0, 0.024, 0, () => k.box(0.2, 0.03, 0.07, { m: "water", b: 0 }));
      });
      k.tube([[0.12, 0.05, 0.08], [0.2, 0.06, 0.14], [0.235, 0.1, 0.2], [0.24, 0.115, 0.255], [0.24, 0.1, 0.29], [0.24, 0.08, 0.296]], 0.0085, { m: "verdigris", sides: 8 });
      k.at(0.236, 0, 0.21, () => k.box(0.016, 0.1, 0.016, { m: "timber" }));
      k.at(-0.27, 0, 0.27, () => (k.drum(0.036, 0.075, 14, { m: "wood" }), [0.013, 0.055].forEach((y) => k.at(0, y, 0, () => k.hoop(0.037, 0.003, { m: "trim", seg: 14, sides: 4 })))));
      for (const [x, z, r] of [[-0.34, 0.2, 0.03], [-0.19, 0.26, 0.022], [0.37, 0.24, 0.026], [0.3, -0.24, 0.035], [-0.3, -0.22, 0.03]] as const) k.at(x, 0, z, () => k.leaves(r, 70, { m: "moss", size: 0.016, squash: 1.2 }));
      k.at(-0.26, 0, 0.385, () => k.rail(0.32, 0.07, { m: "board", n: 8, top: 0.009 }));
    });
    k.moving("cock", () => k.at(0, 0.181, 0, () => k.scale(0.145, 0.145, 0.145, () => cockerel(k))));
    k.moving("fan", () => k.at(0, -0.035, 0.165, () => {
      blades(k, 18, 0.07, 0.2, 24, (i) => (i % 6 === 0 ? "verdigris" : i % 5 === 2 ? "patch" : "canvas"), 0.8);
      for (const [R, z] of [[0.1, -0.012], [0.17, -0.014]] as const) k.at(0, 0, z, () => rim(k, R, 0.0038, "trim"));
      for (let i = 0; i < 6; i++) k.turn(0, 0, i * 60 + 10, () => k.at(0, 0, -0.012, () => k.box(0.007, 0.172, 0.006, { m: "trim", b: 0 })));
      boss(k, 0.03);
    }));
  },
};

// ---- 2 ----

const post: Model = {
  mats: { ...winds(2, "timber", "wood", "pane", "frame", "brick", "moss"), shingle },
  parts: { sails: { at: [0, 0.015, 0.215], axis: [0, 0, 1], spin: -0.07 } },
  build(k) {
    cage(k, 2);
    k.at(0, FLOOR, -0.05, () => {
      // Trestle: four brick piers, crossed sleepers, quarter bars, and the one great post.
      for (let i = 0; i < 4; i++) k.turn(0, i * 90 + 45, 0, () => {
        k.at(0, 0, 0.265, () => (k.box(0.075, 0.055, 0.075, { m: "brick", b: 0.003 }), k.at(0, 0.055, 0, () => k.box(0.085, 0.012, 0.085, { m: "stone" }))));
        beam(k, [0, 0.082, 0], [0, 0.082, 0.31], 0.026, 0.032, "wood");
        beam(k, [0, 0.092, 0.265], [0, 0.245, 0.03], 0.022, 0.026, "wood");
      });
      k.at(0, 0.06, 0, () => k.drum(0.032, 0.2, 12, { m: "timber" }));
      const w = 0.3, d = 0.33, h = 0.31;
      k.at(0, 0.235, 0, () => {
        k.pair(() => k.at(0.08, -0.026, 0, () => k.box(0.024, 0.028, d + 0.03, { m: "timber" })));
        for (const z of [0.1, -0.1]) k.at(0, -0.012, z, () => k.box(w + 0.03, 0.02, 0.024, { m: "timber" }));
        k.box(w - 0.006, h, d - 0.006, { m: "timber", b: 0 });
        k.sides(w, d, (q, i) => {
          boards(k, q, h);
          if (i % 2) k.at(0, 0, 0.006, () => { for (const y of [0.05, 0.18]) k.at(0, y, 0, () => k.row(2, 0.14, () => k.window(0.05, 0.075, { bars: [2, 3], t: 0.006 }))); });
        });
        for (const x of [1, -1]) for (const z of [1, -1]) k.at((x * w) / 2, 0, (z * d) / 2, () => k.box(0.018, h, 0.018, { m: "frame", b: 0.003 }));
        k.at(0, 0, d / 2 + 0.006, () => {
          k.pair(() => k.at(0.085, 0.06, 0, () => k.window(0.062, 0.085, { bars: [2, 3], t: 0.007 })));
          k.pair(() => k.at(0.1, 0.205, 0, () => k.window(0.046, 0.064, { bars: [2, 2], t: 0.006 })));
          k.at(0, 0.16, 0.003, () => k.box(w + 0.02, 0.013, 0.013, { m: "frame" }));
          k.at(0, 0.19, 0.008, () => k.box(0.085, 0.09, 0.03, { m: "verdigris" }));
        });
        // Curved roof: two pitches a side under a copper ridge.
        k.at(0, h, 0, () => {
          k.prism([[-w / 2, 0], [w / 2, 0], [w * 0.33, 0.095], [0, 0.16], [-w * 0.33, 0.095]], d - 0.004, { m: "board", b: 0 });
          const low = Math.hypot(w * 0.17, 0.095), high = Math.hypot(w * 0.33, 0.065);
          for (const s of [90, -90]) k.turn(0, s, 0, () => {
            k.at(0, 0.168, 0, () => k.slope(d + 0.05, high + 0.012, Math.atan2(0.065, w * 0.33) * DEG, { m: "shingle", tile: 0.03 }));
            k.at(0, 0.099, w * 0.33 + 0.005, () => k.slope(d + 0.05, low + 0.016, Math.atan2(0.095, w * 0.17) * DEG, { m: "shingle", tile: 0.03 }));
          });
          k.at(0, 0.172, 0, () => k.box(0.03, 0.012, d + 0.06, { m: "verdigris" }));
          for (const z of [1, -1]) k.at(0, 0, z * (d / 2 + 0.024), () => { k.pair(() => (beam(k, [w / 2 + 0.012, -0.012, 0], [w * 0.33 + 0.008, 0.1, 0], 0.01, 0.016, "frame"), beam(k, [w * 0.33 + 0.008, 0.1, 0], [0, 0.172, 0], 0.01, 0.016, "frame"))); });
          k.at(0, 0.18, d / 2 + 0.01, () => k.lathe([[0.012, 0], [0.005, 0.014], [0.012, 0.026], [0.004, 0.04], [0, 0.075]], 10, { m: "verdigris" }));
        });
        // Windshaft.
        k.at(0, 0.242, d / 2 - 0.02, () => k.turn(90, 0, 0, () => k.drum(0.021, 0.115, 12, { m: "timber" })));
      });
      // Steps and tail pole at the back.
      k.pair(() => beam(k, [0.05, 0.24, -0.17], [0.05, 0.0, -0.33], 0.01, 0.018, "wood"));
      for (let i = 1; i < 9; i++) k.at(0, 0.24 - i * 0.027, -0.17 - i * 0.018, () => k.box(0.1, 0.007, 0.02, { m: "board", b: 0 }));
      k.pair(() => k.at(0.24, 0, 0.36, () => k.rail(0.3, 0.06, { m: "board", n: 9, top: 0.008 })));
    });
    k.at(0.1, FLOOR, 0.3, () => (k.column(0.006, 0.15, { m: "trim", seg: 6 }), k.at(0, 0.15, 0, () => k.lantern(0.018, { frame: "trim" }))));
    for (const [x, z, s] of [[-0.3, 0.2, 0.034], [-0.24, 0.24, 0.031], [-0.35, 0.25, 0.028]] as const) k.at(x, FLOOR, z, () => sack(k, s));
    for (const [x, z, r] of [[0.33, 0.16, 0.04], [0.39, 0.22, 0.028], [-0.38, -0.05, 0.034], [0.36, -0.2, 0.045]] as const) k.at(x, FLOOR, z, () => k.leaves(r, 90, { m: "moss", size: 0.017, squash: 1.1 }));
    k.moving("sails", () => k.at(0, 0.015, 0.215, () => {
      for (let i = 0; i < 4; i++) k.turn(0, 0, i * 90 + 32, () => vane(k, 0.375, 0.082, 9));
      boss(k, 0.03, "brass");
    }));
  },
};

// ---- 3 ----

/** Two-wheeled cart, its shafts resting towards +x. */
function cart(k: Kit) {
  for (const z of [0.05, -0.05]) k.at(0, 0.042, z, () => {
    rim(k, 0.04, 0.0048, "timber", 18);
    k.turn(90, 0, 0, () => k.at(0, -0.008, 0, () => k.drum(0.01, 0.016, 8, { m: "trim" })));
    for (let i = 0; i < 4; i++) k.turn(0, 0, i * 45, () => k.at(0, -0.038, 0, () => k.box(0.0045, 0.076, 0.004, { m: "wood", b: 0 })));
  });
  k.at(0, 0.05, 0, () => {
    k.box(0.14, 0.008, 0.08, { m: "wood" });
    for (const z of [0.038, -0.038]) k.at(0, 0.008, z, () => k.box(0.14, 0.024, 0.005, { m: "board", b: 0 }));
    for (const z of [0.03, -0.03]) beam(k, [0.06, 0.002, z], [0.15, -0.046, z], 0.007, 0.007, "wood");
    k.at(-0.035, 0.008, 0.008, () => sack(k, 0.025));
    k.at(0.02, 0.008, -0.008, () => sack(k, 0.027));
  });
}
const tower: Model = {
  mats: { ...winds(3, "brick", "timber", "wood", "frame", "pane", "moss"), shingle },
  parts: {
    sails: { at: [0, 0.022, 0.3], axis: [0, 0, 1], spin: -0.055 },
    tail: { at: [0, 0.3, -0.335], axis: [1, 0, 0], spin: 0.2 },
  },
  build(k) {
    cage(k, 3);
    k.at(0, FLOOR, -0.09, () => {
      const h = 0.44, r = (y: number) => 0.262 - y * 0.16;
      k.lathe([[0.285, 0], [0.285, 0.02], [r(0.02), 0.03], [r(h), h]], 36, { m: "brick" });
      for (const y of [0.03, 0.185, 0.335, h - 0.02]) k.at(0, y, 0, () => k.lathe([[r(y), 0], [r(y) + 0.008, 0.002], [r(y) + 0.008, 0.014], [r(y), 0.017]], 36, { m: "stone" }));
      const lean = Math.atan(0.16) * DEG, on = (y: number, a: number, f: () => void) => k.turn(0, a, 0, () => k.at(0, y, r(y), () => k.turn(-lean, 0, 0, f)));
      for (const a of [-50, 50, -100, 100]) on(0.065, a, () => k.window(0.058, 0.095, { arch: true, bars: [2, 3], t: 0.007 }));
      for (const a of [-40, 40, -88, 88, 180]) on(0.235, a, () => k.window(0.048, 0.08, { arch: true, bars: [2, 3], t: 0.006 }));
      for (const a of [-24, 24, -70, 70]) on(0.362, a, () => k.window(0.036, 0.05, { bars: [2, 2], t: 0.005 }));
      on(0, 0, () => k.at(0, 0, 0.004, () => {
        k.door(0.09, 0.155, { arch: true, m: "timber", knob: "brass" });
        k.at(0, 0, 0.04, () => k.stairs(0.13, 0.02, 0.045, 2, { m: "stone" }));
        k.pair(() => k.at(0.078, 0.095, 0.008, () => k.lantern(0.013, { frame: "trim" })));
      }));
      on(0.215, 0, () => k.door(0.062, 0.115, { arch: true, m: "timber", knob: "brass" }));
      // The stage: braces, planks, balustrade, and a lamp at every sixth post.
      k.at(0, 0.202, 0, () => {
        const R = 0.325;
        k.around(16, 0, () => (beam(k, [0, -0.095, r(0.11) - 0.005], [0, -0.004, R - 0.02], 0.01, 0.013, "wood"), k.at(0, -0.012, 0.27, () => k.box(0.012, 0.012, 0.11, { m: "timber" }))));
        k.around(44, 0.27, () => k.box(0.0395, 0.007, 0.11, { m: "board", b: 0 }));
        k.at(0, -0.002, 0, () => k.hoop(R, 0.006, { m: "wood", seg: 44, sides: 5 }));
        k.at(0, 0.007, 0, () => ringRail(k, R - 0.004, 0.042, 48, "wood"));
        k.around(8, R - 0.004, () => k.at(0, 0.05, 0, () => k.lantern(0.0115, { frame: "trim" })), 22.5);
      });
      // Boat cap on its curb, turned into the wind, with a storm hood round the windshaft.
      k.at(0, h, 0, () => {
        k.lathe([[0.18, -0.006], [0.212, 0.004], [0.212, 0.018], [0.19, 0.024]], 36, { m: "frame" });
        k.around(28, 0.202, () => k.at(0, -0.014, 0, () => k.box(0.012, 0.014, 0.014, { m: "timber", b: 0 })));
        thatch(k, [[0.216, 0.016], [0.206, 0.062], [0.182, 0.108], [0.145, 0.15], [0.098, 0.185], [0.05, 0.215], [0.018, 0.25]], "shingle");
        k.at(0, 0.244, 0, () => k.lathe([[0.028, 0], [0.024, 0.012], [0.008, 0.018], [0.006, 0.032], [0.017, 0.044], [0.017, 0.052], [0.005, 0.064], [0, 0.095]], 14, { m: "verdigris" }));
        k.at(0, 0.004, 0.155, () => {
          k.box(0.15, 0.105, 0.15, { m: "timber", b: 0 });
          k.sides(0.15, 0.15, (q, i) => i !== 2 && boards(k, q, 0.105));
          k.at(0, 0, 0.082, () => k.pair(() => k.at(0.05, 0.05, 0, () => k.window(0.03, 0.042, { bars: [2, 2], t: 0.005 }))));
          k.at(0, 0.1, 0.004, () => k.gable(0.15, 0.065, 0.15, { roof: "shingle", wall: "board", along: true, over: 0.018, tile: 0.026, ridge: "verdigris" }));
        });
        k.pair(() => (beam(k, [0.05, 0.05, -0.17], [0.04, 0.24, -0.245], 0.01, 0.012, "wood"), beam(k, [0.05, 0.02, -0.18], [0.04, 0.04, -0.245], 0.01, 0.012, "wood"), beam(k, [0.04, 0.03, -0.245], [0.04, 0.335, -0.245], 0.01, 0.012, "wood")));
      });
      k.at(0, 0.484, 0.2, () => k.turn(90, 0, 0, () => k.drum(0.026, 0.18, 14, { m: "timber" })));
    });
    k.at(0.27, FLOOR, 0.315, () => k.turn(0, 14, 0, () => cart(k)));
    for (const [x, z, s] of [[-0.24, 0.29, 0.034], [-0.18, 0.33, 0.031], [-0.3, 0.33, 0.03], [-0.36, 0.28, 0.033]] as const) k.at(x, FLOOR, z, () => sack(k, s));
    for (const [x, z, r] of [[0.4, 0.05, 0.04], [-0.4, 0.05, 0.04], [0.39, -0.3, 0.05], [-0.38, -0.3, 0.05]] as const) k.at(x, FLOOR, z, () => k.leaves(r, 110, { m: "moss", size: 0.018, squash: 1.1 }));
    k.moving("sails", () => k.at(0, 0.022, 0.3, () => {
      for (let i = 0; i < 4; i++) k.turn(0, 0, i * 90 + 24, () => vane(k, 0.418, 0.104, 12));
      boss(k, 0.034, "brass");
    }));
    k.moving("tail", () => k.at(0, 0.3, -0.335, () => k.turn(0, 90, 0, () => (blades(k, 8, 0.022, 0.072, 48, (i) => (i % 2 ? "board" : "verdigris"), 0.8), k.turn(90, 0, 0, () => k.at(0, -0.045, 0, () => k.drum(0.009, 0.09, 8, { m: "trim" })))))));
  },
};

// ---- 4 ----

/** Ship's hull lying along x, `L` from the middle to the stem, planked, its keel on the origin. */
function hull(k: Kit, L: number, D: number, H: number) {
  const rows = 11, cols = 14, at = (x: number, t: number, z: number): V3 => {
    const u = x / cols - 0.5, a = Math.abs(u) * 2, len = L * (0.74 + 0.26 * t ** 0.8);
    return [u * 2 * len, H * t + 0.075 * a ** 2.6 * (0.3 + t * 0.7), z * D * (0.36 + 0.64 * Math.sin(t * 1.5) ** 0.8) * (1 - a ** 2.4) + z * 0.012];
  };
  for (const z of [1, -1]) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) beam(k, at(i, j / (rows - 1), z), at(i + 1, j / (rows - 1), z), 0.014, (H / (rows - 1)) * 1.12, j === rows - 1 ? "verdigris" : j === rows - 3 || !j ? "timber" : "board");
  // Deck, stem and stern post.
  for (let i = 0; i < cols; i++) {
    const a = at(i, 0.86, 1), b = at(i + 1, 0.86, 1);
    k.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.004, 0, () => k.box(b[0] - a[0] + 0.002, 0.008, a[2] + b[2], { m: "wood", b: 0 }));
  }
  k.pair(() => k.tube([[L * 0.7, 0, 0], [L * 0.8, H * 0.3, 0], [L * 0.94, H * 0.75, 0], [L * 1.01, H + 0.085, 0]], 0.012, { m: "timber", sides: 6 }));
}
const ship: Model = {
  mats: winds(4, "timber", "wood", "iron", "pane", "frame", "gold", "door"),
  parts: {
    main: { at: [0, 0.115, 0.245], axis: [0, 0, 1], spin: -0.08 },
    east: { at: [0.315, -0.075, 0.225], axis: [0, 0, 1], spin: 0.16 },
    west: { at: [-0.315, -0.075, 0.225], axis: [0, 0, 1], spin: -0.16 },
  },
  build(k) {
    cage(k, 4);
    k.at(0, FLOOR, -0.02, () => {
      // Slipway: the ship never left it.
      k.box(0.82, 0.018, 0.6, { m: "stone" });
      for (const x of [-0.2, 0, 0.2]) (k.at(x, 0.018, 0, () => k.box(0.045, 0.045, 0.5, { m: "timber" })), [1, -1].forEach((z) => beam(k, [x, 0.03, z * 0.27], [x * 1.12, 0.16, z * 0.19], 0.018, 0.02, "wood")));
      k.at(0, 0.055, 0, () => {
        hull(k, 0.405, 0.2, 0.175);
        k.at(0, 0.085, 0.196, () => k.row(7, 0.4, (i) => k.at(0, 0, -((i - 3) ** 2) * 0.0062, () => k.window(0.034, 0.036, { bars: [2, 2], t: 0.005 }))));
      });
      k.at(0, 0.2, 0, () => {
        // Tower of boards, eight-sided, with two decks round it.
        const tall = 0.42, r = 0.135, r1 = 0.098, t = 2 * Math.tan(Math.PI / 8);
        k.lathe([[r * 1.06, 0], [r1 * 1.06, tall]], 8, { m: "timber", from: 22.5 });
        k.around(8, r, (i) => {
          boards(k, r * t, tall, { top: r1 * t, inset: r - r1 });
          k.turn(-Math.atan2(r - r1, tall) * DEG, 0, 0, () => {
            if (i === 0) k.at(0, 0.03, 0.005, () => k.door(0.058, 0.1, { arch: true }));
            else k.at(0, 0.045, 0.005, () => k.window(0.044, 0.07, { arch: true, bars: [2, 3], t: 0.005 }));
            k.at(0, 0.185, 0.005, () => k.window(0.042, 0.068, { bars: [2, 3], t: 0.005 }));
            k.at(0, 0.3, 0.005, () => k.window(0.038, 0.06, { arch: true, bars: [2, 2], t: 0.005 }));
          });
        });
        for (let i = 0; i < 8; i++) k.turn(0, i * 45 + 22.5, 0, () => beam(k, [0, 0, r * 1.085], [0, tall, r1 * 1.085], 0.012, 0.012, "frame"));
        k.at(0, 0.145, 0, () => {
          k.around(24, 0.155, () => k.box(0.046, 0.008, 0.08, { m: "board", b: 0 }));
          k.around(12, 0, () => beam(k, [0, -0.05, 0.12], [0, 0, 0.18], 0.008, 0.01, "wood"));
          k.at(0, 0.008, 0, () => ringRail(k, 0.189, 0.036, 28, "wood"));
        });
        k.at(0, tall, 0, () => {
          k.lathe([[0.1, -0.01], [0.128, 0.004], [0.128, 0.014], [0.1, 0.02]], 24, { m: "gold" });
          k.at(0, 0.014, 0, () => k.spire(0.13, 0.13, { m: "verdigris", tile: 0.026, seg: 20, flare: 0.3 }));
        });
      });
      // Outriggers carry the two small wheels.
      k.pair(() => {
        for (const y of [0.35, 0.415]) beam(k, [0.1, y, 0.12], [0.36, y - 0.005, 0.12], 0.012, 0.014, "wood");
        beam(k, [0.16, 0.24, 0.1], [0.34, 0.405, 0.12], 0.011, 0.013, "timber");
        k.at(0.315, 0.387, 0.1, () => k.turn(90, 0, 0, () => (k.drum(0.026, 0.07, 12, { m: "verdigris" }), k.drum(0.01, 0.14, 10, { m: "iron" }))));
      });
    });
    // Masts, yards and canvas.
    const deck = FLOOR + 0.25;
    k.at(0, -0.2, -0.17, () => (k.lathe([[0.016, 0], [0.011, 0.45], [0.006, 0.645], [0, 0.65]], 10, { m: "timber" }), k.at(0, 0.57, 0, () => (k.lathe([[0.008, 0], [0.03, 0.012], [0.034, 0.045], [0.03, 0.045], [0.026, 0.016], [0, 0.014]], 12, { m: "wood" })))));
    k.pair(() => {
      k.at(0.262, deck, -0.03, () => (k.lathe([[0.013, 0], [0.009, 0.45], [0.005, 0.63], [0, 0.635]], 10, { m: "timber" }), k.at(0, 0.6, 0, () => k.lathe([[0.005, 0], [0.012, 0.01], [0.004, 0.022], [0, 0.04]], 8, { m: "gold" }))));
      k.at(0, 0, -0.03, () => {
        jib(k, [0.268, 0.4], [0.272, 0.03], [0.438, 0.055], 0.05);
        beam(k, [0.255, 0.026, 0], [0.445, 0.054, 0], 0.009, 0.009, "timber");
      });
      k.at(0, 0, -0.17, () => jib(k, [0.01, 0.44], [0.02, 0.03], [0.252, 0.05], 0.045, { gores: 7 }));
      // Bowsprit and the low sail before it.
      beam(k, [0.34, -0.2, -0.02], [0.445, -0.09, -0.02], 0.012, 0.012, "timber");
      k.at(0, 0, -0.1, () => jib(k, [0.268, 0.02], [0.24, -0.2], [0.44, -0.095], 0.04, { gores: 4 }));
      k.tube(Array.from({ length: 9 }, (_, i) => [0.262 - (0.257 * i) / 8, 0.4 + (0.03 * i) / 8 - Math.sin((i / 8) * Math.PI) * 0.016, -0.03 - (0.14 * i) / 8] as const), 0.0022, { m: "timber", sides: 4 });
      for (const [a, b] of [[[0.262, 0.4, -0.03], [0.445, -0.09, -0.02]], [[0.262, 0.4, -0.03], [0.2, -0.2, 0.14]], [[0.262, 0.4, -0.03], [0.3, -0.2, 0.11]], [[0.262, 0.4, -0.03], [0.25, -0.2, 0.13]]] as const) k.tube([a, b], 0.0022, { m: "timber", sides: 4 });
      for (let i = 1; i < 15; i++) { const q = i / 16, y = -0.2 + q * 0.6; k.tube([[0.2 + q * 0.062, y, 0.14 - q * 0.17], [0.3 - q * 0.038, y, 0.11 - q * 0.14]], 0.0014, { m: "timber", sides: 3 }); }
      for (let i = 1; i < 6; i++) k.at(0.262 - (0.257 * i) / 6, 0.4 + 0.005 * i - Math.sin((i / 6) * Math.PI) * 0.016 - 0.018, -0.03 - (0.14 * i) / 6, () => k.ball(0.0075, 8, { m: "glow" }));
      k.at(0.36, -0.165, 0.03, () => k.lantern(0.017, { frame: "gold" }));
      k.at(0.37, FLOOR + 0.018, 0.3, () => (k.column(0.006, 0.12, { m: "iron", seg: 6 }), k.at(0, 0.12, 0, () => k.lantern(0.017, { frame: "gold" }))));
    });
    k.at(0, 0.115, 0.06, () => k.turn(90, 0, 0, () => (k.drum(0.024, 0.17, 12, { m: "timber" }), k.at(0, 0.02, 0, () => k.drum(0.042, 0.05, 16, { m: "verdigris" })))));
    k.at(0, FLOOR + 0.018, 0.3, () => k.stairs(0.12, 0.05, 0.09, 4, { m: "stone" }));
    k.moving("main", () => k.at(0, 0.115, 0.245, () => {
      const n = 8, R = 0.245;
      for (let i = 0; i < n; i++) k.turn(0, 0, (i / n) * 360, () => {
        k.tube([[0, 0, 0], [0, R, 0]], 0.0058, { m: "wood", sides: 6, r2: 0.0035 });
        jib(k, [0, R * 0.16], [R * 0.56, R * 0.78], [0, R * 0.97], 0.02, { gores: 3, edge: "wood" });
        k.at(0, R, 0, () => k.ball(0.007, 8, { m: "gold" }));
        k.tube([[0, 0, 0.07], [0, R * 0.96, 0.002]], 0.0014, { m: "timber", sides: 3 });
        k.tube([[0, R, 0], [Math.sin(Math.PI / 4) * R, Math.cos(Math.PI / 4) * R, 0]], 0.0018, { m: "timber", sides: 3 });
      });
      k.turn(90, 0, 0, () => k.lathe([[0.01, 0], [0.006, 0.07], [0, 0.078]], 8, { m: "gold" }));
      boss(k, 0.03, "gold");
    }));
    k.pair((s) => k.moving(s > 0 ? "east" : "west", () => k.at(0.315, -0.075, 0.225, () => {
      blades(k, 14, 0.034, 0.108, 26, (i) => (i % 7 === 0 ? "verdigris" : "canvas"), 0.8);
      for (const R of [0.055, 0.1]) k.at(0, 0, -0.01, () => rim(k, R, 0.0028, "gold", 28));
      for (let i = 0; i < 7; i++) k.turn(0, 0, (i * 360) / 7, () => k.at(0, 0, -0.01, () => k.box(0.005, 0.1, 0.004, { m: "iron", b: 0 })));
      boss(k, 0.02, "gold");
    })));
  },
};

// ---- 5 ----

/**
 * One swept blade between two radii, `w` radians wide, curling by `curl` radians on the way out: narrow cloths, each
 * feathered by `pitch`, along a spar.
 */
function swept(k: Kit, r0: number, r1: number, w: number, curl: number, pitch: number, m: string, spar: string) {
  const n = 6, l = (r1 - r0) / n, at = (i: number) => curl * (i / n) ** 1.6;
  for (let i = 0; i < n; i++) {
    const r = r0 + l * i, a = at(i), dx = Math.tan(at(i + 1) - a) * (r + l), t = (i + 0.5) / n, wide = (q: number) => (w * (r0 + l * q) * (0.72 + 0.28 * Math.sin(((q / n) * 0.8 + 0.1) * Math.PI))) / 2;
    k.turn(0, 0, -a * DEG, () => k.at(0, r, 0, () => k.turn(0, pitch * (1.25 - t * 0.5), 0, () => k.prism([[-wide(i), 0], [wide(i), 0], [dx + wide(i + 1), l], [dx - wide(i + 1), l]], 0.0034, { m, b: 0 }))));
  }
  k.tube(Array.from({ length: n + 1 }, (_, i) => { const a = at(i), r = r0 + l * i; return [Math.sin(a) * r, Math.cos(a) * r, 0.005] as const; }), 0.0036, { m: spar, sides: 5, r2: 0.0024 });
}
/** Slim round tower with rings of windows, a copper spire and a lamp in its neck. */
function minaret(k: Kit, r: number, h: number, floors: number) {
  k.lathe([[r * 1.25, 0], [r * 1.25, 0.012], [r * 1.05, 0.022], [r, 0.03], [r * 0.92, h]], 18, { m: "stone" });
  for (let f = 0; f < floors; f++) k.at(0, 0.03 + ((h - 0.03) * f) / floors, 0, () => {
    k.hoop(r * 1.02, 0.0035, { m: "brass", seg: 18, sides: 5 });
    k.at(0, ((h - 0.03) / floors) * 0.22, 0, () => k.around(5, r * 0.985, () => k.window(r * 0.38, Math.min(0.062, ((h - 0.03) / floors) * 0.6), { arch: true, bars: [2, 2], t: 0.004 }), -90, 180));
  });
  k.at(0, h, 0, () => {
    k.lathe([[r * 0.92, -0.012], [r * 1.25, 0.002], [r * 1.25, 0.012], [0, 0.012]], 18, { m: "brass" });
    k.around(8, r * 0.82, () => k.at(0, 0.012, 0, () => k.column(r * 0.075, r * 0.75, { m: "brass", seg: 6 })));
    k.at(0, 0.012, 0, () => k.drum(r * 0.5, r * 0.75, 12, { m: "glow" }));
    k.at(0, 0.012 + r * 0.75, 0, () => {
      k.lathe([[0, 0], [r * 1.2, 0], [r * 1.2, 0.006], [r * 0.98, r * 0.3], [r * 0.6, r * 0.72], [r * 0.26, r * 1.15], [r * 0.12, r * 1.6], [0, r * 1.7]], 18, { m: "verdigris" });
      k.around(9, 0, () => k.tube([[0, 0.006, r * 1.2], [0, r * 0.3, r], [0, r * 0.72, r * 0.62], [0, r * 1.15, r * 0.28]], 0.002, { m: "brass", sides: 4 }));
      k.at(0, r * 1.6, 0, () => k.lathe([[0.004, 0], [0.007, 0.008], [0.002, 0.016], [0, 0.032]], 8, { m: "gold" }));
    });
  });
}
const storm: Model = {
  mats: { ...winds(5, "pane", "frame", "gold", "copper", "iron"), eye: { c: "#7fe6ff", t: T.glow, r: 0.2, g: 7 } },
  parts: {
    wheel: { at: [0, 0.02, 0.2], axis: [0, 0, 1], spin: -0.06 },
    inner: { at: [0, 0.02, 0.2], axis: [0, 0, 1], spin: 0.1 },
    halo: { at: [0, 0.02, 0.215], axis: [0, 1, 0], spin: 0.08 },
  },
  build(k) {
    cage(k, 5);
    const Y = 0.02, foot = Y - 0.425;
    k.at(0, FLOOR, 0, () => {
      k.at(0, 0, -0.02, () => k.box(0.88, 0.022, 0.76, { m: "stone", b: 0.004 }));
      k.at(0, 0.022, -0.05, () => k.box(0.84, foot - FLOOR - 0.018, 0.62, { m: "stone", b: 0.004 }));
      k.at(0, 0.022, 0.29, () => k.stairs(0.2, foot - FLOOR - 0.018, 0.08, 4, { m: "stone" }));
    });
    // Stepped buttresses follow the ring up from the ground.
    k.pair(() => { for (let i = 0; i < 7; i++) {
      const x = 0.15 + i * 0.044, top = Y - Math.sqrt(Math.max(0, 0.425 ** 2 - x ** 2)) + 0.012, h = top - foot;
      k.at(x, foot, -0.06, () => {
        k.box(0.043, h, 0.33 - i * 0.004, { m: "stone", b: 0.003 });
        k.at(0, h - 0.004, 0, () => k.box(0.05, 0.012, 0.345 - i * 0.004, { m: "verdigris", b: 0.003 }));
        if (h > 0.075) k.at(0, 0.02, 0.165 - i * 0.002, () => { for (let y = 0; y + 0.07 < h; y += 0.062) k.at(0, y, 0, () => k.window(0.018, 0.04, { arch: true, bars: [1, 2], t: 0.004 })); });
      });
    } });
    // The ring is a building of its own: copper outside, lit rooms facing the wheel.
    k.at(0, Y, 0, () => {
      k.turn(90, 0, 0, () => k.lathe([[0.335, 0.09], [0.335, -0.22], [0.425, -0.22], [0.425, 0.09], [0.335, 0.09]], 64, { m: "verdigris" }));
      for (const [R, z, r] of [[0.424, 0.09, 0.008], [0.337, 0.09, 0.007], [0.426, -0.065, 0.005], [0.424, -0.22, 0.008]] as const) k.at(0, 0, z, () => rim(k, R, r, "gold", 64));
      for (let i = 0; i < 24; i++) k.turn(0, 0, i * 15 + 7.5, () => {
        k.at(0, 0.336, 0.092, () => k.box(0.008, 0.088, 0.008, { m: "brass", b: 0 }));
        k.at(0, 0.421, -0.065, () => k.box(0.012, 0.009, 0.3, { m: "brass", b: 0 }));
      });
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; k.at(Math.sin(a) * 0.38, Math.cos(a) * 0.38 - 0.024, 0.09, () => k.window(0.034, 0.046, { arch: true, bars: [2, 2], t: 0.004 })); }
      // Rollers carry the wheel by its rim; curved arms carry the eye.
      for (let i = 0; i < 8; i++) k.turn(0, 0, i * 45 + 22.5, () => k.at(0, 0.41, 0.09, () => k.turn(90, 0, 0, () => (k.drum(0.02, 0.085, 14, { m: "brass" }), k.drum(0.009, 0.125, 8, { m: "iron" })))));
      for (let i = 0; i < 6; i++) k.turn(0, 0, i * 60, () => {
        k.tube([[0.02, 0.09, 0.13], [0.055, 0.17, 0.1], [0.06, 0.26, 0.07], [0.02, 0.345, 0.05]], 0.0115, { m: "copper", sides: 8, r2: 0.016 });
        k.at(0.02, 0.33, 0.05, () => k.ball(0.021, 10, { m: "gold" }));
      });
      // The eye.
      k.at(0, 0, 0.12, () => k.turn(90, 0, 0, () => {
        k.lathe([[0, 0], [0.09, 0], [0.125, 0.02], [0.135, 0.045], [0.135, 0.075], [0.124, 0.09], [0.112, 0.092], [0.104, 0.07], [0.06, 0.05], [0, 0.05]], 40, { m: "gold" });
        k.at(0, 0.034, 0, () => k.hoop(0.134, 0.006, { m: "verdigris", seg: 40, sides: 6 }));
        k.around(20, 0.118, () => k.at(0, 0.09, 0, () => k.drum(0.005, 0.006, 6, { m: "iron", b: 0 })));
        k.at(0, 0.03, 0, () => k.ball(0.066, 24, { m: "eye" }));
      }));
      for (let i = 0; i < 12; i++) k.turn(0, 0, i * 30, () => k.at(0, 0.104, 0.214, () => k.turn(-32, 0, 34, () => k.prism([[-0.03, 0.004], [-0.012, -0.046], [0.006, -0.066], [0.02, -0.03], [0.026, 0.004]], 0.003, { m: i % 2 ? "brass" : "copper", b: 0 }))));
    });
    k.pair(() => {
      k.at(0.387, FLOOR + 0.022, -0.32, () => minaret(k, 0.05, 0.72, 6));
      k.at(0.4, FLOOR + 0.022, 0.31, () => minaret(k, 0.04, 0.15, 2));
      k.at(0.25, FLOOR + 0.022, 0.335, () => k.rail(0.2, 0.034, { m: "brass", n: 16, top: 0.0045 }));
      k.at(0.13, FLOOR + 0.022, 0.335, () => (k.column(0.006, 0.05, { m: "gold", seg: 6 }), k.at(0, 0.05, 0, () => k.lantern(0.013, { frame: "gold" }))));
    });
    k.moving("wheel", () => k.at(0, Y, 0.2, () => {
      const n = 20;
      for (let i = 0; i < n; i++) k.turn(0, 0, (i / n) * 360, () => {
        swept(k, 0.272, 0.408, ((Math.PI * 2) / n) * 0.8, 0.3, 26, i % 5 ? "canvas" : "patch", "brass");
        k.at(0, 0.41, 0, () => k.ball(0.0085, 8, { m: i % 2 ? "glow" : "eye" }));
      });
      for (const [R, r, m] of [[0.412, 0.008, "gold"], [0.268, 0.0085, "gold"], [0.258, 0.004, "verdigris"]] as const) k.at(0, 0, -0.004, () => rim(k, R, r, m, 72));
    }));
    k.moving("inner", () => k.at(0, Y, 0.2, () => {
      const n = 16;
      for (let i = 0; i < n; i++) k.turn(0, 0, (i / n) * 360, () => k.scale(-1, 1, 1, () => swept(k, 0.158, 0.244, ((Math.PI * 2) / n) * 0.7, 0.42, 30, i % 4 ? "copper" : "verdigris", "gold")));
      for (const [R, r] of [[0.247, 0.005], [0.154, 0.006]] as const) rim(k, R, r, "brass", 56);
    }));
    k.moving("halo", () => k.at(0, Y, 0.215, () => { for (const [x, z] of [[90, 0], [62, 30], [118, 30]] as const) k.turn(x, 0, z, () => k.hoop(0.09, 0.0026, { m: "gold", seg: 36, sides: 5 })); }));
  },
};

export const MILL: Model[] = [pump, post, tower, ship, storm];
