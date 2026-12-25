/** What all buildings share: the frame they stand in, the palette, and the carpentry of an old city. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model } from "@leeabc/engine/kit";

/** Top of the floor slab: everything stands on this height. Roofs may reach 0.45. */
export const FLOOR = -0.462;

const PALETTE = {
  brick: { c: "#94583e", t: T.brick, r: 0.88, s: 1.9 },
  stone: { c: "#8f836f", t: T.stone, r: 0.88, s: 2.4 },
  plaster: { c: "#bfab8b", t: T.plaster, r: 0.9, s: 1.6 },
  rose: { c: "#a56c55", t: T.plaster, r: 0.9, s: 1.6 },
  ochre: { c: "#a3814e", t: T.plaster, r: 0.9, s: 1.6 },
  sage: { c: "#7f8d78", t: T.plaster, r: 0.9, s: 1.6 },
  marble: { c: "#cfc6b6", t: T.marble, r: 0.4, s: 2 },
  timber: { c: "#46301f", t: T.wood, r: 0.78, s: 1.6 },
  wood: { c: "#7a5434", t: T.wood, r: 0.76, s: 1.6 },
  roof: { c: "#7d4433", t: T.tile, r: 0.7, s: 1.4 },
  slate: { c: "#4c5866", t: T.tile, r: 0.55, s: 1.4 },
  copper: { c: "#a9603a", t: T.copper, r: 0.46, m: 1, s: 1.4 },
  brass: { c: "#c0903f", t: T.metal, r: 0.32, m: 1 },
  gold: { c: "#e2b04c", t: T.metal, r: 0.22, m: 1 },
  iron: { c: "#3d4147", t: T.metal, r: 0.5, m: 0.9 },
  dark: { c: "#2a2320", t: T.dark, r: 0.9 },
  frame: { c: "#d3c6ad", t: T.wood, r: 0.66, s: 1.6 },
  door: { c: "#22474a", t: T.wood, r: 0.58, s: 1.6 },
  shutter: { c: "#3c5a4c", t: T.wood, r: 0.62, s: 1.6 },
  pane: { c: "#ffb35c", t: T.pane, r: 0.08 },
  glow: { c: "#ffc36b", t: T.glow, r: 0.3, g: 8 },
  leaf: { c: "#50702f", t: T.leaf, r: 0.72 },
  moss: { c: "#3d5527", t: T.leaf, r: 0.78 },
  bloom: { c: "#b8433c", t: T.leaf, r: 0.66 },
  cloth: { c: "#a43c2c", t: T.canvas, r: 0.92 },
  linen: { c: "#d9ccb0", t: T.canvas, r: 0.92 },
  cobble: { c: "#85796a", t: T.cobble, r: 0.82, s: 2.2 },
  crystal: { c: "#7fd0ff", t: T.crystal, r: 0.05, g: 5 },
} satisfies Record<string, Mat>;
export type Paint = keyof typeof PALETTE;

/**
 * Materials for a building of this size: `cage`, `panel`, `pip`, `trim`, `gem` and `glow` for the case, plus any names asked for.
 * The case is grey here; `dressed` paints it. The wall's `g` says how rich its pattern is.
 */
export const paints = (lv: number, ...names: Paint[]): Record<string, Mat> => ({
  cage: { c: "#808080", t: T.metal, r: 0.42, m: 0.55, s: 1.5 }, panel: { c: "#808080", t: T.wall, r: 0.9, g: Math.max(0, lv - 2) }, pip: { c: "#ffe2a0", t: T.glow, r: 0.3, g: 6 },
  gem: { c: "#808080", t: T.crystal, r: 0.05, g: 6 }, trim: lv < 3 ? PALETTE.brass : PALETTE.gold, stone: PALETTE.stone, brass: PALETTE.brass, glow: PALETTE.glow,
  ...Object.fromEntries(names.map((n) => [n, PALETTE[n]])),
});
/** The same models with their cases painted: `frame` on posts and rails, `board` on the wall behind, `gem` for the stones set in the richest. */
export const dressed = (list: Model[], frame: string, board: string, gem: string): Model[] => list.map((m) => ({ ...m, mats: { ...m.mats, cage: { ...m.mats.cage!, c: frame }, panel: { ...m.mats.panel!, c: board }, gem: { ...m.mats.gem!, c: gem } } }));

/** A gilt scroll in the plane of the front, curling inwards from the origin along +x and -y. */
function scroll(k: Kit, size: number, r: number) {
  for (const way of [0, 1]) k.tube(Array.from({ length: 17 }, (_, i) => {
    const t = i / 16, a = t * 5.2, q = size * 0.3 * (1 - t * 0.82), u = size * 0.62 + Math.sin(a) * q - (1 - t) ** 3 * size * 0.62, v = -size * 0.06 - (1 - Math.cos(a)) * q * 0.9;
    return way ? ([-v, -u, 0] as const) : ([u, v, 0] as const);
  }), r, { m: "trim", sides: 5, r2: r * 0.45 });
}
/** What sets a great house's case apart: lace at size three, scrolls and gems at four, a crown and twisted gold at five. Everything keeps to the front plane, clear of the building. */
function regalia(k: Kit, lv: number, x: number, z: number) {
  const front = z + 0.012, top = 0.455;
  // Lace along the upper rail.
  const n = lv > 3 ? 11 : 9, w = (2 * x - 0.06) / n;
  for (let i = 0; i < n; i++) k.at(-x + 0.03 + (i + 0.5) * w, top, front, () => {
    k.tube(Array.from({ length: 7 }, (_, j) => [Math.cos((j / 6) * Math.PI) * w * 0.48, -Math.sin((j / 6) * Math.PI) * w * 0.42, 0] as const), 0.0032, { m: "trim", sides: 4 });
    if (lv > 3 && i % 2) k.at(0, -w * 0.52, 0, () => k.ball(0.0085, 6, { m: lv > 4 ? "gem" : "trim" }));
  });
  if (lv < 4) return;
  const size = lv > 4 ? 0.27 : 0.21;
  for (const sx of [1, -1]) for (const sy of [1, -1]) k.at(-sx * (x - 0.012), sy * 0.452, front + 0.004, () => k.scale(sx, sy, 1, () => {
    scroll(k, size, lv > 4 ? 0.011 : 0.009);
    k.at(0.012, -0.012, 0.006, () => k.turn(0, 0, 45, () => k.box(lv > 4 ? 0.05 : 0.038, lv > 4 ? 0.05 : 0.038, 0.014, { m: "gem", b: 0.006 })));
  }));
  // Gold wound around the front posts.
  for (const sx of [1, -1]) k.tube(Array.from({ length: lv > 4 ? 61 : 37 }, (_, i, { length } = { length: lv > 4 ? 61 : 37 }) => {
    const t = i / (length - 1), a = t * Math.PI * 2 * (lv > 4 ? 10 : 6);
    return [sx * x + Math.cos(a) * 0.022, -0.46 + t * 0.92, z + Math.sin(a) * 0.022] as const;
  }), lv > 4 ? 0.0058 : 0.0045, { m: "trim", sides: 4 });
  if (lv < 5) return;
  // A crown over the middle, and a row of stones along the sill's edge.
  k.at(0, top - 0.018, front + 0.006, () => {
    k.prism([[-0.13, 0.05], [-0.13, 0.012], [0, -0.012], [0.13, 0.012], [0.13, 0.05]], 0.012, { m: "trim", b: 0.003 });
    for (const [i, h] of [[-2, 0.026], [-1, 0.036], [0, 0.048], [1, 0.036], [2, 0.026]] as const) k.at(i * 0.05, 0.004, 0.008, () => k.turn(0, 0, 45, () => k.box(h, h, 0.012, { m: i % 2 ? "pip" : "gem", b: 0.005 })));
  });
  for (let i = 0; i < 12; i++) if (Math.abs(i - 5.5) > 2.6) k.at(-0.4 + i * 0.0727, -0.468, z + 0.03, () => k.turn(0, 0, 45, () => k.box(0.018, 0.018, 0.008, { m: "gem", b: 0.003 })));
}

/**
 * The case: floor slab, four posts, a ring on top, a boarded wall behind, and a sill in front with one light per size.
 * Its paint tells the families apart at any distance, its ornament the sizes. It carries whatever lands on it, whichever way up.
 * Clear space inside: x ±0.45, z ±0.40, y -0.462..0.46.
 */
export function cage(k: Kit, lv: number) {
  const x = 0.468, z = 0.418, post = 0.016, frame = lv > 4 ? "trim" : "cage";
  if (lv > 2) regalia(k, lv, x, z);
  k.at(0, -0.465, -0.424, () => k.box(0.924, 0.935, 0.008, { m: "panel", b: 0 }));
  // A gilt line inside the edge of the wall, as on a good box.
  k.tube([[-0.415, -0.42, -0.419], [0.415, -0.42, -0.419], [0.415, 0.42, -0.419], [-0.415, 0.42, -0.419]], 0.004, { m: "trim", sides: 4, closed: true });
  k.at(0, -0.5, z + 0.012, () => {
    k.box(0.9, 0.062, 0.03, { m: "cage", b: 0.006 });
    k.row(lv, 0.1 * (lv - 1), () => k.at(0, 0.005, 0.016, () => k.turn(0, 0, 45, () => k.box(0.037, 0.037, 0.01, { m: "pip", b: 0.004 }))));
  });
  k.at(0, -0.5, 0, () => k.box(0.985, 0.03, 0.885, { m: "stone", b: 0.008 }));
  k.at(0, -0.47, 0, () => k.box(0.955, 0.008, 0.855, { m: "cage", b: 0.003 }));
  for (const y of [-0.5, 0.462]) k.sides(2 * x, 2 * z, (w) => k.at(0, y, 0, () => {
    k.box(w + post * 2, 0.034, post * 2, { m: frame, b: 0.005 });
    // The greatest are gold all over, with the family's colour let in.
    if (lv > 4) k.at(0, 0.011, post, () => k.box(w - 0.04, 0.012, 0.003, { m: "cage", b: 0 }));
  }));
  for (const sx of [1, -1]) for (const sz of [1, -1]) k.at(sx * x, -0.5, sz * z, () => {
    k.box(post * 2, 1, post * 2, { m: frame, b: 0.006 });
    // Feet and caps take the blow when the whole thing lands.
    for (const y of [0, 0.964]) k.at(0, y, 0, () => k.box(post * 3, 0.036, post * 3, { m: "trim", b: 0.006 }));
    // Quarter arcs brace every corner, from the post to the rail.
    const r = lv < 3 ? 0.07 : 0.11, n = lv < 3 ? 2 : 9;
    for (const [y, up] of [[0.965, -1], [0.035, 1]] as const) for (const front of [true, false]) k.tube(Array.from({ length: n }, (_, i) => {
      const a = (i / (n - 1)) * Math.PI * 0.5, out = r * (Math.cos(a) - 1), h = y + up * r * (1 - Math.sin(a));
      return front ? ([sx * out, h, 0] as const) : ([0, h, sz * out] as const);
    }), 0.006, { m: "trim", sides: 5 });
  });
  if (lv === 5) k.sides(2 * x, 2 * z, (w) => k.at(0, -0.476, post + 0.001, () => k.box(w - 0.08, 0.006, 0.004, { m: "glow", b: 0 })));
}

/** Chimney stack with pots, its foot at the origin. */
export function chimney(k: Kit, h: number, m = "brick", w = 0.05) {
  k.box(w, h, w, { m });
  k.at(0, h - 0.02, 0, () => k.box(w * 1.25, 0.012, w * 1.25, { m: "stone", b: 0.003 }));
  k.at(0, h, 0, () => {
    k.box(w * 1.35, 0.01, w * 1.35, { m: "stone", b: 0.003 });
    for (const x of [-0.27, 0.27]) k.at(x * w, 0.01, 0, () => k.drum(w * 0.19, w * 0.55, 8, { m, top: w * 0.15 }));
  });
}
/** Alternating corner stones up the edges of a w by d block. */
export function quoins(k: Kit, w: number, d: number, h: number, m = "stone", tall = 0.034) {
  const n = Math.max(2, Math.round(h / tall));
  for (const x of [1, -1]) for (const z of [1, -1]) for (let i = 0; i < n; i++) k.at((x * w) / 2, (i * h) / n, (z * d) / 2, () => k.box(i % 2 ? 0.026 : 0.016, h / n - 0.002, i % 2 ? 0.016 : 0.026, { m, b: 0.002 }));
}
/** A moulded band round a w by d block, its underside at the origin. `dentils` hangs small teeth under it. */
export function cornice(k: Kit, w: number, d: number, o: { m?: string; h?: number; dentils?: boolean } = {}) {
  const h = o.h ?? 0.016, m = o.m ?? "stone";
  k.box(w + h * 0.9, h * 0.45, d + h * 0.9, { m, b: h * 0.1 });
  k.at(0, h * 0.42, 0, () => k.box(w + h * 1.8, h * 0.58, d + h * 1.8, { m, b: h * 0.15 }));
  if (o.dentils) k.sides(w, d, (q) => k.row(Math.max(3, Math.round(q / 0.022)), q - 0.01, () => k.at(0, -h * 0.55, h * 0.2, () => k.box(0.009, h * 0.55, h * 0.7, { m, b: 0.001 }))));
}
/** Half-timbering on one face, w by h, standing on the origin and facing +z: posts, rails and braces. */
export function timbers(k: Kit, w: number, h: number, bays: number, m = "timber") {
  const t = 0.014, beam = (x0: number, y0: number, x1: number, y1: number, s = t) => {
    const l = Math.hypot(x1 - x0, y1 - y0), a = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
    k.at(x0, y0, 0.002, () => k.turn(0, 0, a - 90, () => k.box(s, l, 0.012, { m, b: 0.002 })));
  };
  for (const y of [t / 2, h - t / 2]) beam(-w / 2, y, w / 2, y, t * 1.3);
  for (let i = 0; i <= bays; i++) beam(-w / 2 + (w * i) / bays, 0, -w / 2 + (w * i) / bays, h);
  const q = w / bays;
  for (const s of [1, -1]) beam(s * (w / 2 - q * 0.94), 0.01, s * (w / 2 - 0.004), h * 0.52, t * 0.8);
}
/** Trough of flowers hung under a window, from the window's foot. */
export function flowerbox(k: Kit, w: number, m = "leaf", bloom?: string) {
  k.at(0, -0.024, 0.018, () => {
    k.box(w, 0.016, 0.02, { m: "timber", b: 0.002 });
    k.row(Math.max(3, Math.round(w / 0.025)), w * 0.8, (i) => k.at(0, 0.01, 0, () => k.leaves(0.012, 12, { m: bloom && i % 2 ? bloom : m, size: 0.011 })));
  });
}
/** Dormer window standing on a roof, facing +z. */
export function dormer(k: Kit, w: number, m = "plaster", roof = "roof", h = 0.08) {
  k.at(0, 0, 0.04, () => {
    k.at(0, -0.04, -0.035, () => k.box(w, h + 0.04, 0.09, { m }));
    k.at(0, h * 0.12, 0.011, () => k.window(w * 0.56, h * 0.7, { bars: [2, 2], t: 0.006 }));
    k.at(0, h, -0.035, () => k.gable(w, w * 0.45, 0.1, { roof, wall: m, over: 0.01, tile: 0.02, along: true }));
  });
}
/** Balcony slab with brackets and a balustrade, its door sill at the origin, reaching out along +z. */
export function balcony(k: Kit, w: number, d = 0.045, m = "iron", slab = "stone") {
  k.at(0, -0.01, d / 2, () => k.box(w, 0.01, d, { m: slab, b: 0.002 }));
  k.pair(() => k.at(w * 0.38, -0.035, 0.008, () => k.box(0.009, 0.027, 0.018, { m: slab, b: 0.002 })));
  k.at(0, 0, d - 0.003, () => k.rail(w, 0.034, { m, top: 0.0045, n: Math.max(5, Math.round(w / 0.011)) }));
  k.pair(() => k.at(w / 2 - 0.002, 0, d / 2, () => k.turn(0, 90, 0, () => k.rail(d, 0.034, { m, top: 0.0045, n: 4 }))));
}
/** Striped awning hinged at the origin, falling towards +z. */
export function awning(k: Kit, w: number, d = 0.06, a = "cloth", b = "linen") {
  const n = Math.max(3, Math.round(w / 0.02)) | 1;
  k.turn(26, 0, 0, () => k.row(n, w - w / n, (i) => {
    k.at(0, 0, d / 2, () => k.box(w / n, 0.003, d, { m: i % 2 ? b : a, b: 0 }));
    k.at(0, -0.011, d, () => k.box((w / n) * 0.9, 0.013, 0.002, { m: i % 2 ? b : a, b: 0 }));
  }));
}
/** Creeper on a wall facing +z: a stem from the origin with leaves thinning out over w by h. */
export function ivy(k: Kit, w: number, h: number, n = 160, m = "moss") {
  k.m(m);
  for (let i = 0; i < n; i++) {
    const y = h * k.rand() ** 1.3, x = k.jitter(w / 2) * (1 - (y / h) * 0.55);
    k.at(x, y, 0.004 + k.rand() * 0.006, () => k.turn(k.jitter(35), k.jitter(35), k.jitter(180), () => k.box(0.012 + k.rand() * 0.008, 0.012, 0.0015, { b: 0 })));
  }
}
/** Pot plant standing on the origin. */
export function pot(k: Kit, r = 0.02, m = "leaf") {
  k.drum(r * 0.7, r * 1.3, 8, { m: "stone", top: r * 0.95 });
  k.at(0, r * 1.1, 0, () => k.leaves(r * 1.35, 46, { m, size: r * 0.8 }));
}
/** Young tree on the origin, about h tall. */
export function tree(k: Kit, h = 0.3, m = "leaf") {
  k.tube([[0, 0, 0], [h * 0.03, h * 0.3, 0], [-h * 0.02, h * 0.62, h * 0.02]], h * 0.045, { m: "timber", r2: h * 0.022 });
  for (const [x, y, z, r] of [[0, 0.44, 0, 0.27], [0.17, 0.42, 0.06, 0.19], [-0.16, 0.48, -0.05, 0.2], [0.02, 0.62, -0.06, 0.18]] as const) k.at(x * h, y * h, z * h, () => k.leaves(r * h, 150, { m, size: h * 0.062 }));
}
