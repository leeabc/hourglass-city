/** 石碑: memorials that keep the names of everyone who was smashed. Pale marble, black basalt, and writing that still burns. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model, V2, V3 } from "@leeabc/engine/kit";
import { blade, creeper, crown, grass, smooth } from "./garden.ts";
import { cage, cornice, FLOOR, paints } from "./parts.ts";

const HEWN = {
  marble: { c: "#968e7f", t: T.marble, r: 0.6, s: 2 },
  slab: { c: "#7c7a74", t: T.stone, r: 0.88, s: 1.3 },
  basalt: { c: "#3c3f47", t: T.marble, r: 0.44, s: 1.5 },
  ember: { c: "#ff6526", t: T.glow, r: 0.4, g: 4.5 },
  gold: { c: "#d6a443", t: T.metal, r: 0.4, m: 1 },
  bronze: { c: "#8f6138", t: T.copper, r: 0.48, m: 1, s: 1.4 },
  yew: { c: "#2d4127", t: T.leaf, r: 0.78 },
  sprig: { c: "#53683a", t: T.leaf, r: 0.74 },
  ribbon: { c: "#8e2f28", t: T.canvas, r: 0.9 },
  wax: { c: "#cbbf9f", t: T.plaster, r: 0.6, s: 1 },
} satisfies Record<string, Mat>;
const hewn = (...names: (keyof typeof HEWN)[]): Record<string, Mat> => Object.fromEntries(names.map((n) => [n, HEWN[n]]));

// ---- writing ----

/** One flat stroke on a face looking along +z, standing on (x, y). */
const stroke = (k: Kit, x: number, y: number, w: number, h: number) => k.at(x, y, 0.0014 - w / 2, () => k.lathe([[w * 0.7071, 0], [w * 0.7071, h]], 1, { from: -45, span: 90 }));
/** Lines of carved text, the first one at the origin and the rest below it. */
function text(k: Kit, w: number, rows: number, gap: number, m = "ember") {
  k.m(m);
  for (let i = 0; i < rows; i++) {
    const full = w * (i === rows - 1 && rows > 1 ? 0.55 : 0.84 + k.rand() * 0.16);
    for (let x = -full / 2; x < full / 2 - gap * 0.4; ) {
      const l = Math.min(full / 2 - x, gap * (0.35 + k.rand() * 1.1));
      stroke(k, x + l / 2, -i * gap, l, gap * 0.21);
      x += l + gap * 0.3;
    }
  }
}
/** Strokes of each rune in a box one wide (centred) and one tall: x, y to x, y. */
const RUNES: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[-0.4, 0, -0.4, 1], [-0.4, 0.62, 0.45, 0.95], [-0.4, 0.3, 0.45, 0.63]],
  [[0, 0, 0, 1], [0, 1, -0.5, 0.62], [0, 1, 0.5, 0.62]],
  [[0, 0, 0, 1], [0, 0.48, -0.5, 0.95], [0, 0.48, 0.5, 0.95]],
  [[-0.4, 0, -0.4, 1], [-0.4, 1, 0.4, 0.76], [0.4, 0.76, -0.4, 0.5], [-0.4, 0.5, 0.45, 0]],
  [[-0.5, 0, 0.5, 1], [0.5, 0, -0.5, 1]],
  [[-0.45, 0, -0.45, 1], [0.45, 0, 0.45, 1], [-0.45, 0.66, 0.45, 0.36]],
  [[0, 0, 0.5, 0.5], [0.5, 0.5, 0, 1], [0, 1, -0.5, 0.5], [-0.5, 0.5, 0, 0]],
  [[0, 0, 0, 1], [-0.42, 0.68, 0.42, 0.4]],
];
/** A column of runes rising from the origin. */
function runes(k: Kit, w: number, h: number, n: number, m = "ember") {
  const s = h / n, tall = s * 0.74, t = Math.max(0.0011, w * 0.13);
  k.m(m);
  for (let i = 0; i < n; i++) for (const [x0, y0, x1, y1] of RUNES[Math.floor(k.rand() * RUNES.length)]!) {
    const dx = (x1 - x0) * w, dy = (y1 - y0) * tall;
    k.at(x0 * w, i * s + y0 * tall, 0, () => k.turn(0, 0, (-Math.atan2(dx, dy) * 180) / Math.PI, () => stroke(k, 0, -t * 0.3, t, Math.hypot(dx, dy) + t * 0.6)));
  }
}

// ---- masonry ----

/** Square shaft narrowing from `w` to `w2`, open on top. `face` decorates each side from its foot, leaning with it. */
function taper(k: Kit, w: number, w2: number, h: number, m: string, face?: (side: number) => void) {
  const lean = Math.atan2((w - w2) / 2, h), l = Math.hypot((w - w2) / 2, h), t = Math.min(0.02, w2 * 0.4);
  k.sides(w, w, (_, i) => k.turn((-lean * 180) / Math.PI, 0, 0, () => {
    k.at(0, 0, -t / 2, () => k.prism([[-w / 2, 0], [w / 2, 0], [w2 / 2, l], [-w2 / 2, l]], t, { m, b: 0 }));
    face?.(i);
  }));
}
/** A flight of `n` platforms, each a tread smaller than the last. Returns the height of the top. */
function steps(k: Kit, w: number, d: number, n: number, rise: number, tread: number, m: string) {
  for (let i = 0; i < n; i++) k.at(0, i * rise, 0, () => k.box(w - i * tread * 2, rise, d - i * tread * 2, { m, b: 0.0035 }));
  return n * rise;
}
/** Raised frame round a w by h panel on a face, standing on the origin. */
function frame(k: Kit, w: number, h: number, t: number, m: string) {
  for (const y of [0, h - t]) k.at(0, y, 0, () => k.box(w, t, t * 1.2, { m, b: 0 }));
  k.pair(() => k.at((w - t) / 2, 0, 0, () => k.box(t, h, t * 1.2, { m, b: 0 })));
}
/** Column with flutes and a leafy capital. */
function order(k: Kit, r: number, h: number, m: string, flutes = 0) {
  k.column(r, h, { m, seg: 12 });
  if (flutes) k.around(flutes, 0, () => k.tube([[0, r * 1.7, r * 1.0], [0, h - r * 2.6, r * 0.9]], r * 0.13, { m, sides: 3, r2: r * 0.11 }));
  k.around(8, 0, () => k.at(0, h - r * 2.3, 0, () => k.lathe([[r * 0.95, 0], [r * 1.25, r * 0.9], [r * 1.75, r * 1.45]], 1, { m, from: -20, span: 40 })));
  for (const y of [0, h - r * 0.5]) k.at(0, y, 0, () => k.box(r * 3.6, r * 0.5, r * 3.6, { m, b: 0 }));
}

// ---- fire and offerings ----

function flame(k: Kit, h: number) {
  const tongue = (s: number, m: string) => k.lathe([[0, 0], [s * 0.2, s * 0.14], [s * 0.21, s * 0.32], [s * 0.12, s * 0.62], [s * 0.035, s * 0.88], [0, s]], 7, { m });
  tongue(h, "glow");
  k.around(5, h * 0.1, (i) => k.turn(11, 0, 0, () => tongue(h * (0.5 + (i % 3) * 0.13), "ember")));
}
/** Standing fire bowl, about `h` to the rim. */
function brazier(k: Kit, h: number, r: number, m = "bronze") {
  k.lathe([[0, 0], [r * 0.75, 0], [r * 0.75, h * 0.06], [r * 0.35, h * 0.16], [r * 0.2, h * 0.3], [r * 0.3, h * 0.42], [r * 0.18, h * 0.5], [r * 0.26, h * 0.6], [r * 0.8, h * 0.78], [r, h * 0.95], [r * 1.08, h], [r * 0.9, h], [r * 0.7, h * 0.88], [0, h * 0.86]], 14, { m });
  k.around(3, r * 0.9, () => k.at(0, h * 0.82, 0, () => k.turn(90, 0, 0, () => k.hoop(r * 0.24, r * 0.05, { m: "brass", seg: 8, sides: 3 }))), 30);
  k.at(0, h * 0.88, 0, () => flame(k, r * 2.3));
}
function candle(k: Kit, h: number) {
  k.lathe([[0.0052, 0], [0.0048, h * 0.94], [0.0036, h], [0, h * 0.95]], 6, { m: "wax" });
  k.at(0, h, 0, () => k.lathe([[0, 0], [0.003, 0.004], [0, 0.013]], 5, { m: "glow" }));
}
/** A huddle of candles of different heights. */
const candles = (k: Kit, n: number, r: number) => {
  for (let i = 0; i < n; i++) k.at(Math.sin(i * 2.4) * r * Math.sqrt(i / n), 0, Math.cos(i * 2.4) * r * 0.7 * Math.sqrt(i / n), () => candle(k, 0.012 + k.rand() * 0.018));
};
/** Laurel wreath with a ribbon, hanging flat against a face from the origin (its centre). */
function wreath(k: Kit, r: number, leaf = "sprig") {
  k.turn(90, 0, 0, () => k.hoop(r, r * 0.09, { m: leaf, seg: 14, sides: 4 }));
  k.m(leaf);
  for (const s of [1, -1]) for (let i = 0; i < 26; i++) {
    const a = Math.PI + s * (i / 26) * Math.PI * 0.97;
    k.at(Math.sin(a) * r, Math.cos(a) * r, 0.004, () => k.turn(16 + k.jitter(18), 0, (-a * 180) / Math.PI - s * 90 + (i % 3 - 1) * 42, () => blade(k, r * 0.42, r * 0.22)));
  }
  k.at(0, -r, 0.007, () => {
    for (const s of [1, -1]) {
      k.at(s * r * 0.16, 0, 0, () => k.turn(0, 0, s * 24, () => k.at(0, -r * 0.95, 0, () => k.box(r * 0.17, r * 0.95, 0.002, { m: "ribbon", b: 0 }))));
      k.turn(0, 0, s * -62, () => k.box(r * 0.2, r * 0.42, 0.004, { m: "ribbon", b: 0.001 }));
    }
  });
}
/** Low railing with ball-topped posts. */
function railing(k: Kit, w: number, h: number, n: number) {
  k.at(0, h * 0.2, 0, () => k.box(w, 0.004, 0.005, { m: "trim", b: 0 }));
  k.at(0, h * 0.8, 0, () => k.box(w, 0.004, 0.005, { m: "trim", b: 0 }));
  k.row(n, w - 0.01, (i) => (k.box(0.0034, h * (i % 2 ? 0.86 : 0.98), 0.0034, { m: "trim", b: 0 }), k.at(0, h * (i % 2 ? 0.84 : 0.96), 0, () => k.lathe([[0.002, 0], [0.0045, h * 0.07], [0, h * 0.22]], 4, { m: "trim" }))));
}

/** A robed figure, `h` tall to the crown, standing on the origin. */
function figure(k: Kit, h: number, m: string, o: { wings?: boolean; torch?: boolean } = {}) {
  k.scale(h, h, h, () => {
    k.lathe([[0, 0], [0.17, 0], [0.165, 0.03], [0.13, 0.2], [0.115, 0.38], [0.095, 0.5], [0.082, 0.56], [0.1, 0.66], [0.112, 0.74], [0.095, 0.8], [0.04, 0.83], [0.034, 0.87], [0, 0.87]], 14, { m });
    // Folds of the robe, falling from the girdle and blown a little to one side.
    k.around(13, 0, (i) => k.tube([[0, 0.55, 0.08], [0.012, 0.36, 0.114], [0.03 + (i % 3) * 0.008, 0.16, 0.138], [0.04, 0.005, 0.168]], 0.011, { m, sides: 4, r2: 0.02 }));
    k.at(0, 0.545, 0, () => k.hoop(0.088, 0.014, { m, seg: 12, sides: 4 }));
    k.tube([[-0.1, 0.77, 0.02], [0, 0.66, 0.105], [0.09, 0.56, 0.05]], 0.02, { m, sides: 5 });
    k.at(0, 0.855, 0.008, () => k.ball(0.055, 12, { m, squash: 1.22 }));
    k.at(0, 0.905, -0.03, () => k.ball(0.04, 8, { m }));
    k.at(0, 0.93, 0.005, () => k.turn(14, 0, 0, () => k.hoop(0.054, 0.009, { m, seg: 12, sides: 4 })));
    const sleeve = (p: readonly V3[]) => k.tube(smooth(p, 3), 0.036, { m, sides: 7, r2: 0.018 });
    if (o.torch) {
      sleeve([[0.09, 0.75, 0], [0.17, 0.78, 0.03], [0.215, 0.9, 0.05], [0.225, 1.02, 0.05]]);
      k.at(0.226, 0.99, 0.052, () => (k.lathe([[0.012, 0], [0.018, 0.1], [0.045, 0.14], [0.04, 0.15], [0, 0.145]], 8, { m }), k.at(0, 0.14, 0, () => flame(k, 0.17))));
      sleeve([[-0.09, 0.75, 0], [-0.15, 0.66, 0.05], [-0.16, 0.57, 0.12], [-0.12, 0.58, 0.17]]);
    } else {
      // Both hands rest on the pommel of a lowered sword.
      for (const s of [1, -1]) sleeve([[s * 0.09, 0.75, 0], [s * 0.15, 0.64, 0.05], [s * 0.1, 0.56, 0.14], [s * 0.01, 0.54, 0.18]]);
      k.at(0, 0, 0.19, () => (k.box(0.03, 0.44, 0.012, { m, b: 0 }), k.at(0, 0.44, 0, () => k.box(0.13, 0.022, 0.024, { m, b: 0 })), k.at(0, 0.46, 0, () => k.drum(0.014, 0.1, 6, { m }))));
    }
    if (o.wings) k.pair(() => k.at(0.045, 0.7, -0.085, () => k.turn(0, 22, 0, () => {
      k.tube(smooth([[0, 0, 0], [0.12, 0.13, 0], [0.24, 0.16, -0.01], [0.36, 0.25, -0.02]], 3), 0.03, { m, sides: 6, r2: 0.014 });
      for (const [n, long, z, w] of [[11, 0.6, -0.012, 0.062], [9, 0.34, 0.006, 0.056]] as const) for (let i = 0; i < n; i++) {
        const t = i / (n - 1), a = -34 - t * 104;
        k.at(0.36 - t * 0.34, 0.25 - t * 0.24 + Math.sin(t * Math.PI) * 0.02, z + t * 0.012, () => k.turn(0, 0, a, () => k.prism([[-w / 2, 0], [w / 2, 0], [w * 0.55, long * (1 - t * 0.42) * 0.8], [0, long * (1 - t * 0.42)], [-w * 0.45, long * (1 - t * 0.42) * 0.82]], 0.012, { m, b: 0 })));
      }
    })));
  });
}
/** An hourglass in relief, the badge of this city. */
function badge(k: Kit, s: number, m: string) {
  for (const q of [1, -1]) k.prism([[0, 0], [(s * 0.32) * q, s * 0.42 * q], [(-s * 0.32) * q, s * 0.42 * q]], 0.006, { m, b: 0.001 });
  for (const y of [0.42, -0.5]) k.at(0, y * s, 0, () => k.box(s * 0.8, s * 0.08, 0.009, { m, b: 0 }));
}

// ---- 1 墓碑 ----

const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): V2[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
});
/** Outline of a headstone, counter-clockwise from the lower right corner. */
const TOPS: Record<"round" | "shoulder" | "gothic", (w: number, h: number) => V2[]> = {
  round: (w, h) => [[-w / 2, 0], [w / 2, 0], ...arc(0, h - w / 2, w / 2, 0, 180, 12)],
  shoulder: (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h - w * 0.42], [w * 0.38, h - w * 0.36], ...arc(0, h - w * 0.32, w * 0.32, 0, 180, 10), [-w * 0.38, h - w * 0.36], [-w / 2, h - w * 0.42]],
  gothic: (w, h) => [[-w / 2, 0], [w / 2, 0], ...arc(-w / 2, h - w * 0.86, w, 0, 58, 6), ...arc(w / 2, h - w * 0.86, w, 122, 180, 6)],
};
function headstone(k: Kit, kind: keyof typeof TOPS, w: number, h: number, m: string, rows: number, sign: "badge" | "cross") {
  k.box(w * 1.28, h * 0.09, 0.066, { m: "slab", b: 0.004 });
  k.at(0, h * 0.09, 0, () => {
    k.prism(TOPS[kind](w, h * 0.91), 0.036, { m, b: 0.005 });
    // A sunken panel is drawn by its raised edge.
    const edge = TOPS[kind](w * 0.8, h * 0.76).map(([x, y]): V3 => [x, y + h * 0.055, 0.0185]);
    for (const z of [0, -0.037]) k.at(0, 0, z, () => k.tube(edge, 0.0024, { m, sides: 4, closed: true }));
    k.at(0, h * 0.62, 0.02, () => {
      if (sign === "badge") return void badge(k, w * 0.34, "bronze");
      k.box(w * 0.05, w * 0.36, 0.006, { m: "bronze", b: 0 });
      k.at(0, w * 0.2, 0, () => k.box(w * 0.22, w * 0.05, 0.006, { m: "bronze", b: 0 }));
    });
    const gap = h * 0.05, deep = (rows + 1) * gap + h * 0.03;
    k.at(0, h * 0.53 - deep, 0.0175, () => k.box(w * 0.68, deep, 0.004, { m: "basalt", b: 0 }));
    k.at(0, h * 0.48, 0.02, () => text(k, w * 0.54, rows + 1, gap));
  });
}

const graves: Model = {
  mats: { ...paints(1, "moss", "cobble"), ...hewn("marble", "slab", "basalt", "ember", "bronze", "yew", "sprig", "ribbon", "wax") },
  build(k) {
    cage(k, 1);
    k.at(0, FLOOR, 0, () => {
      k.box(0.88, 0.008, 0.78, { m: "cobble", b: 0.002 });
      for (const [x, z, r] of [[-0.29, -0.12, 0.12], [0.29, -0.1, 0.12], [-0.27, 0.17, 0.1], [0.28, 0.18, 0.1], [0, -0.24, 0.14], [-0.08, 0.1, 0.05], [0.1, 0.24, 0.05]] as const) k.at(x, 0.001, z, () => k.leaves(r, Math.round(r * 700), { m: "moss", size: 0.024, squash: 0.11 }));
      // The great cross on its steps.
      k.at(0, 0.006, -0.1, () => k.scale(1.1, 1.06, 1.1, () => {
        const top = steps(k, 0.36, 0.3, 3, 0.024, 0.032, "slab");
        k.at(0, top, 0, () => {
          k.box(0.17, 0.014, 0.13, { m: "marble", b: 0.004 });
          k.at(0, 0.014, 0, () => k.scale(1, 1, 0.76, () => taper(k, 0.15, 0.112, 0.105, "marble", (s) => !s && k.at(0, 0.02, 0, () => (frame(k, 0.108, 0.068, 0.004, "marble"), k.at(0, 0.004, -0.001, () => k.box(0.1, 0.06, 0.004, { m: "basalt", b: 0 })), k.at(0, 0.049, 0.001, () => text(k, 0.084, 4, 0.0125)))))));
          k.at(0, 0.117, 0, () => k.box(0.124, 0.012, 0.096, { m: "marble", b: 0.004 }));
          k.at(0, 0.129, 0, () => k.scale(1, 1, 0.74, () => taper(k, 0.074, 0.056, 0.235, "marble", (s) => {
            // Two strands plaited up the shaft.
            if (s % 2) return;
            for (const q of [1, -1]) k.tube(Array.from({ length: 21 }, (_, i): V3 => [q * Math.sin((i / 20) * Math.PI * 4) * 0.0185 * (1 - i * 0.008), 0.012 + i * 0.0104, 0.001 + 0.0028 * Math.cos((i / 20) * Math.PI * 8 + (q > 0 ? 0 : Math.PI))]), 0.0038, { m: "marble", sides: 4 });
            k.pair(() => k.at(0.028, 0, 0, () => k.box(0.004, 0.225, 0.003, { m: "marble", b: 0 })));
          })));
          k.at(0, 0.43, 0, () => {
            const n = 0.042, a = 0.026, e = 0.037, L = 0.128;
            k.prism([[n, -a], [L, -e], [L, e], [n, a], [a, n], [e, L], [-e, L], [-a, n], [-n, a], [-L, e], [-L, -e], [-n, -a], [-a, -n], [-e, -L * 0.8], [e, -L * 0.8], [a, -n]], 0.044, { m: "marble", b: 0.005 });
            k.at(0, 0, -0.015, () => k.turn(90, 0, 0, () => k.lathe([[0.08, 0], [0.1, 0], [0.1, 0.03], [0.08, 0.03], [0.08, 0]], 32, { m: "marble" })));
            for (const z of [0.0225, -0.0225]) k.at(0, 0, z, () => {
              k.turn(90, 0, 0, () => { for (const R of [0.02, 0.031]) k.hoop(R, 0.0028, { m: "marble", seg: 18, sides: 4 }); });
              for (let i = 0; i < 4; i++) k.turn(0, 0, i * 90, () => k.at(0, 0.083, 0, () => {
                for (const s of [45, -45]) k.turn(90, 0, 0, () => k.turn(0, s, 0, () => k.scale(0.62, 1, 1.35, () => k.hoop(0.0185, 0.0028, { m: "marble", seg: 12, sides: 4 }))));
              }));
            });
            k.at(0, -0.0105, 0.0245, () => k.ball(0.0105, 10, { m: "ember" }));
            for (let i = 0; i < 4; i++) k.turn(0, 0, 45 + i * 90, () => k.at(0, 0.09, 0.0155, () => k.m("ember") && stroke(k, 0, -0.0015, 0.05, 0.003)));
            k.at(0, L, 0, () => k.prism([[-0.044, 0], [0.044, 0], [0, 0.03]], 0.052, { m: "marble", b: 0.003 }));
          });
        });
        k.at(0.055, 0.072, 0.075, () => creeper(k, 0.05, 0.2, 62, ["yew", "sprig"], 0.012, "yew"));
        k.at(-0.04, 0.095, 0.082, () => k.turn(-14, 0, 0, () => wreath(k, 0.033)));
        for (const [x, y, z, n] of [[0.09, 0.048, 0.1, 5], [-0.12, 0.024, 0.13, 6], [0.14, 0.024, 0.12, 4]] as const) k.at(x, y, z, () => candles(k, n, 0.024));
      }));
      // Older stones around it, none of them quite upright any more.
      const stone = (x: number, z: number, yaw: number, lean: number, f: () => void) => k.at(x, 0.004, z, () => k.turn(lean * 0.6, yaw, lean, f));
      stone(-0.245, 0.09, 9, 1.5, () => headstone(k, "round", 0.155, 0.27, "marble", 4, "badge"));
      stone(0.25, 0.1, -8, -2.5, () => headstone(k, "shoulder", 0.16, 0.25, "marble", 4, "cross"));
      stone(-0.33, -0.17, 12, -3, () => headstone(k, "gothic", 0.14, 0.34, "basalt", 4, "badge"));
      stone(0.31, -0.18, -10, 2, () => headstone(k, "gothic", 0.15, 0.37, "basalt", 5, "badge"));
      stone(-0.115, 0.215, 4, 3, () => headstone(k, "shoulder", 0.1, 0.135, "marble", 2, "cross"));
      stone(0.12, 0.22, -6, -4, () => headstone(k, "round", 0.095, 0.125, "basalt", 2, "badge"));
      for (const [x, z, n] of [[-0.25, 0.155, 5], [0.24, 0.165, 6], [-0.12, 0.27, 3], [0.33, -0.12, 3]] as const) k.at(x, 0.01, z, () => candles(k, n, 0.026));
      k.at(-0.31, 0.02, 0.065, () => creeper(k, 0.05, 0.15, 36, ["sprig", "yew"], 0.012, "yew"));
      // Yews.
      k.pair((s) => k.at(0.374, 0.004, -0.31, () => {
        k.tube([[0, 0, 0], [0, 0.07, 0]], 0.012, { m: "bronze", sides: 5 });
        crown(k, [[0, 0.1, 0, 0.055, 1.2], [0, 0.2, 0, 0.056, 1.3], [0, 0.3, 0, 0.044, 1.4], [0, s > 0 ? 0.385 : 0.4, 0, 0.026, 1.8]], "yew", "sprig", 0.0165, 1.35);
      }));
      crown(k, [[-0.385, 0.04, 0.27, 0.04, 0.95], [0.385, 0.045, 0.25, 0.042, 0.95]], "yew", "sprig", 0.0145, 0.9);
      for (const [x, z] of [[-0.18, 0.02], [0.19, 0.0], [0.03, 0.25], [-0.35, 0.02], [0.37, 0.08], [-0.03, 0.3]] as const) k.at(x, 0.006, z, () => grass(k, 11, 0.04, "sprig"));
      // Railing, open in the middle.
      k.pair(() => {
        k.at(0.255, 0.006, 0.365, () => railing(k, 0.32, 0.075, 18));
        for (const x of [0.092, 0.418]) k.at(x, 0.006, 0.365, () => (k.box(0.03, 0.09, 0.03, { m: "slab", b: 0.003 }), k.at(0, 0.09, 0, () => (k.box(0.038, 0.009, 0.038, { m: "slab", b: 0.002 }), k.at(0, 0.009, 0, () => (x < 0.2 ? k.lantern(0.014, { frame: "trim" }) : k.ball(0.0125, 8, { m: "slab" })))))));
      });
    });
  },
};

// ---- 2 紀念碑 ----

const victory: Model = {
  mats: { ...paints(2), ...hewn("marble", "slab", "basalt", "ember", "bronze", "yew", "sprig", "ribbon", "wax") },
  build(k) {
    cage(k, 2);
    k.at(0, FLOOR, 0, () => {
      k.box(0.89, 0.01, 0.79, { m: "basalt", b: 0.003 });
      k.at(0, 0.01, -0.02, () => {
        const top = steps(k, 0.72, 0.64, 4, 0.021, 0.036, "slab");
        k.at(0, top, 0, () => {
          // Pedestal with bronze plaques.
          k.box(0.31, 0.022, 0.31, { m: "marble", b: 0.004 });
          k.at(0, 0.022, 0, () => k.box(0.282, 0.012, 0.282, { m: "marble", b: 0.004 }));
          k.at(0, 0.034, 0, () => {
            k.box(0.245, 0.13, 0.245, { m: "marble", b: 0.003 });
            k.sides(0.245, 0.245, (_, s) => {
              k.pair(() => k.at(0.107, 0, 0, () => k.box(0.03, 0.13, 0.012, { m: "marble", b: 0.002 })));
              k.at(0, 0.018, 0.002, () => {
                k.box(0.158, 0.094, 0.005, { m: "bronze", b: 0 });
                k.at(0, 0, 0.003, () => frame(k, 0.158, 0.094, 0.0055, "bronze"));
                for (const x of [1, -1]) for (const y of [0.012, 0.082]) k.at(x * 0.068, y, 0.004, () => k.ball(0.0035, 5, { m: "brass" }));
                k.at(0, 0.071, 0.0028, () => text(k, 0.116, s ? 4 : 5, 0.0128));
              });
            });
            k.at(0, 0.13, 0, () => cornice(k, 0.245, 0.245, { m: "marble", h: 0.024, dentils: true }));
          });
          // Four who fell keep watch on the corners.
          for (let i = 0; i < 4; i++) k.turn(0, 45 + i * 90, 0, () => k.at(0, 0, 0.212, () => {
            k.box(0.064, 0.044, 0.064, { m: "slab", b: 0.004 });
            k.at(0, 0.044, 0, () => (k.box(0.054, 0.008, 0.054, { m: "marble", b: 0.002 }), k.at(0, 0.008, 0, () => figure(k, 0.125, "bronze"))));
          }));
          // Column: base, reeded shaft with a bronze band of names winding up it, capital.
          k.at(0, 0.188, 0, () => {
            k.box(0.176, 0.016, 0.176, { m: "marble", b: 0.004 });
            const r = 0.057, h = 0.254;
            k.at(0, 0.016, 0, () => {
              k.lathe([[0, 0], [0.083, 0], [0.087, 0.008], [0.083, 0.017], [0.072, 0.02], [0.069, 0.026], [0.075, 0.032], [0.071, 0.039], [r, 0.042], [r * 0.9, h], [0, h]], 28, { m: "marble" });
              k.around(20, 0, () => k.tube([[0, 0.044, r], [0, h - 0.004, r * 0.9]], 0.0042, { m: "marble", sides: 4 }));
              const turns = 3.25, wind = (t: number, out: number): V3 => {
                const a = t * turns * Math.PI * 2 - 0.6, R = (r + 0.0052) * (1 - t * 0.1) + out;
                return [Math.sin(a) * R, 0.056 + t * (h - 0.085), Math.cos(a) * R];
              };
              for (const up of [-0.0098, 0.0098]) k.tube(Array.from({ length: 66 }, (_, i): V3 => { const p = wind(i / 65, 0); return [p[0], p[1] + up, p[2]]; }), 0.0018, { m: "bronze", sides: 4 });
              for (let i = 0; i < 64; i++) {
                const [x, y, z] = wind((i + 0.5) / 64, -0.0015), a = (Math.atan2(x, z) * 180) / Math.PI;
                k.at(x, y - 0.009, z, () => k.turn(0, a, -5.5, () => (k.box(0.0195, 0.018, 0.003, { m: "marble", b: 0 }), k.at(0, 0.0065, 0.0016, () => k.m("ember") && stroke(k, 0, 0, 0.007 + k.rand() * 0.007, 0.0042)))));
              }
              k.at(0, h, 0, () => {
                k.lathe([[0.052, 0], [0.06, 0.004], [0.052, 0.009], [0.055, 0.03], [0.074, 0.048], [0, 0.048]], 24, { m: "marble" });
                for (const [n, y, l, from] of [[8, 0.008, 0.03, 0], [8, 0.02, 0.034, 22.5]] as const) k.around(n, 0, () => k.at(0, y, 0, () => k.lathe([[0.053, 0], [0.058, l * 0.6], [0.075, l * 0.95], [0.082, l * 0.8]], 2, { m: "marble", from: -17, span: 34 })), from);
                k.at(0, 0.048, 0, () => {
                  k.box(0.156, 0.013, 0.156, { m: "marble", b: 0.004 });
                  for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.069, -0.01, z * 0.069, () => k.turn(0, x * z * 45, 0, () => k.turn(0, 0, 90, () => k.at(0, -0.006, 0, () => k.drum(0.012, 0.012, 8, { m: "marble" })))));
                  // Victory on her globe.
                  k.at(0, 0.013, 0, () => {
                    k.drum(0.05, 0.012, 20, { m: "bronze" });
                    k.at(0, 0.01, 0, () => k.ball(0.036, 16, { m: "bronze", squash: 0.7 }));
                    k.at(0, 0.034, 0, () => k.hoop(0.0365, 0.0024, { m: "brass", seg: 18, sides: 4 }));
                    k.at(0, 0.054, 0, () => figure(k, 0.172, "bronze", { wings: true, torch: true }));
                  });
                });
              });
            });
          });
          // Wreaths leaning on the pedestal, and candles that someone keeps lighting.
          k.at(0, 0.052, 0.176, () => k.turn(-13, 0, 0, () => wreath(k, 0.046)));
        });
        k.at(0, 0, 0.32, () => k.pair(() => {
          for (const [x, y, z, n] of [[0.1, 0.063, -0.09, 6], [0.2, 0.042, -0.055, 5], [0.05, 0.042, -0.05, 4], [0.27, 0.021, -0.02, 4]] as const) k.at(x, y, z, () => candles(k, n, 0.026));
        }));
      });
      // Four posts of basalt with chains between them.
      const post: readonly (readonly [number, number])[] = [[0.385, 0.335], [0.385, -0.335], [-0.385, -0.335], [-0.385, 0.335]];
      post.forEach(([x, z], i) => {
        k.at(x, 0.01, z, () => {
          k.box(0.066, 0.02, 0.066, { m: "slab", b: 0.003 });
          k.at(0, 0.02, 0, () => taper(k, 0.05, 0.038, 0.12, "basalt", (s) => !s && k.at(0, 0.016, 0, () => runes(k, 0.014, 0.085, 4))));
          k.at(0, 0.14, 0, () => (k.box(0.05, 0.009, 0.05, { m: "slab", b: 0.002 }), k.at(0, 0.009, 0, () => k.lantern(0.018, { frame: "bronze" }))));
        });
        const [x1, z1] = post[(i + 1) % 4]!, mid = i === 3 ? 0.13 : 0;
        const run = (a: V3, b: V3) => k.chain(a, b, { m: "trim", link: 0.034, sag: 0.035 });
        const l = Math.hypot(x1 - x, z1 - z), at = (t: number): V3 => [x + ((x1 - x) * t) / l, 0.118, z + ((z1 - z) * t) / l];
        // The chain in front leaves a way in.
        if (mid) {
          for (const s of [1, -1]) k.at(s * mid, 0.01, z, () => (k.lathe([[0.016, 0], [0.016, 0.008], [0.007, 0.016], [0.006, 0.1], [0.011, 0.106], [0.009, 0.118], [0, 0.124]], 8, { m: "bronze" })));
          run(at(0.025), [-mid - 0.006, 0.114, z]);
          run([mid + 0.006, 0.114, z], at(l - 0.025));
        } else run(at(0.025), at(l - 0.025));
      });
      k.pair(() => crown(k, [[0.385, 0.045, 0.18, 0.036, 0.95], [0.385, 0.045, -0.02, 0.036, 0.95], [0.385, 0.045, -0.2, 0.036, 0.95]], "yew", "sprig", 0.0135, 0.8));
    });
  },
};

// ---- 3 方尖碑 ----

const obelisk: Model = {
  mats: { ...paints(3, "cobble"), ...hewn("gold", "marble", "slab", "basalt", "ember", "bronze", "wax") },
  parts: { star: { at: [0, 0.438, 0], axis: [0, 1, 0], spin: 0.12 } },
  build(k) {
    cage(k, 3);
    /** Needle of black stone with burning script on all four sides and a gilded tip. */
    const needle = (w: number, h: number, n: number) => {
      const w2 = w * 0.68;
      taper(k, w, w2, h, "basalt", () => {
        // Hairlines follow the edges, runes climb between them.
        k.m("ember");
        k.pair(() => k.at(w * 0.41, h * 0.03, 0, () => k.turn(0, 0, (Math.atan2(w * 0.41 - w2 * 0.41, h * 0.94) * 180) / Math.PI, () => stroke(k, 0, 0, w * 0.013, h * 0.94))));
        for (const y of [0.03, 0.965]) k.at(0, h * y, 0, () => k.m("ember") && stroke(k, 0, 0, (y < 0.5 ? w : w2) * 0.82, w * 0.016));
        k.at(0, h * 0.065, 0, () => runes(k, w * 0.23, h * 0.87, n));
      });
      k.at(0, h - 0.004, 0, () => {
        k.box(w2 * 1.1, w * 0.055, w2 * 1.1, { m: "gold", b: 0.002 });
        k.at(0, w * 0.055, 0, () => (k.box(w2 * 0.98, w * 0.04, w2 * 0.98, { m: "bronze", b: 0 }), k.at(0, w * 0.04, 0, () => taper(k, w2, 0.002, w * 0.58, "gold"))));
      });
    };
    k.at(0, FLOOR, 0, () => {
      k.box(0.89, 0.01, 0.79, { m: "cobble", b: 0.002 });
      // Lines of light in the paving, running to the foot.
      k.at(0, 0.0095, 0, () => k.sides(0.72, 0.66, (_, s) => k.row(3, 0.18, () => k.turn(-90, 0, 0, () => k.m("ember") && stroke(k, 0, s % 2 ? -0.05 : -0.04, 0.0045, 0.09)))));
      const base = 0.01 + steps(k, 0.54, 0.54, 5, 0.021, 0.026, "slab");
      // A processional stair cuts through the steps.
      k.at(0, 0.01, 0.232, () => {
        k.stairs(0.17, 0.1, 0.17, 9, { m: "marble" });
        k.pair(() => k.at(0.099, 0, 0, () => {
          k.box(0.026, 0.108, 0.176, { m: "marble", b: 0.004 });
          k.at(0, 0.108, 0, () => k.box(0.034, 0.01, 0.186, { m: "marble", b: 0.003 }));
          k.at(0, 0.118, 0.066, () => k.lantern(0.0155, { frame: "bronze" }));
          k.at(0, 0.052, 0.0885, () => badge(k, 0.03, "bronze"));
        }));
      });
      k.at(0, base - 0.004, 0, () => {
        k.box(0.32, 0.018, 0.32, { m: "marble", b: 0.004 });
        k.at(0, 0.018, 0, () => {
          k.box(0.26, 0.1, 0.26, { m: "basalt", b: 0.004 });
          k.sides(0.26, 0.26, () => {
            k.pair(() => k.at(0.116, 0, 0.001, () => k.box(0.032, 0.1, 0.012, { m: "marble", b: 0.003 })));
            k.at(0, 0.012, 0.002, () => (frame(k, 0.186, 0.076, 0.005, "gold"), k.at(0, 0.059, 0, () => text(k, 0.156, 4, 0.0145))));
          });
          k.at(0, 0.1, 0, () => (cornice(k, 0.26, 0.26, { m: "marble", h: 0.024, dentils: true }), k.at(0, 0.024, 0, () => {
            k.box(0.236, 0.014, 0.236, { m: "gold", b: 0.003 });
            // Bronze rests hold the needle clear of its base.
            k.at(0, 0.014, 0, () => { for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.064, 0, z * 0.064, () => k.ball(0.014, 10, { m: "bronze" })); });
            k.at(0, 0.014, 0, () => k.box(0.108, 0.024, 0.108, { m: "ember", b: 0 }));
            k.at(0, 0.036, 0, () => needle(0.158, 0.47, 14));
          })));
        });
      });
      // A curved colonnade embraces the needle from behind and ends in two smaller ones.
      const R = 0.333, from = 72, span = 216, curve = (p: readonly V2[], m: string) => k.lathe(p, 40, { m, from, span });
      k.at(0, 0.01, 0, () => {
        curve([[R - 0.046, 0], [R + 0.052, 0], [R + 0.052, 0.018], [R + 0.04, 0.02], [R + 0.04, 0.036], [R - 0.034, 0.036], [R - 0.034, 0.018], [R - 0.046, 0.018], [R - 0.046, 0]], "slab");
        const n = 17;
        k.at(0, 0.036, 0, () => {
          k.around(n, R, () => order(k, 0.0118, 0.235, "marble", 9), from + 9, span - 18);
          k.around(n - 1, R + 0.016, (i) => i % 2 === 0 && k.at(0, 0, 0, () => (k.box(0.05, 0.12, 0.012, { m: "basalt", b: 0.002 }), k.turn(0, 180, 0, () => k.at(0, 0.103, 0.006, () => text(k, 0.036, 7, 0.0125))))), from + 9 + (span - 18) / (n - 1) / 2, span - 18 - (span - 18) / (n - 1));
          k.at(0, 0.235, 0, () => {
            curve([[R - 0.017, 0], [R + 0.017, 0], [R + 0.017, 0.012], [R + 0.02, 0.014], [R + 0.02, 0.032], [R + 0.03, 0.036], [R + 0.032, 0.046], [R - 0.032, 0.046], [R - 0.03, 0.036], [R - 0.02, 0.032], [R - 0.02, 0.014], [R - 0.017, 0.012], [R - 0.017, 0]], "marble");
            k.around(52, R - 0.0235, () => k.at(0, 0.028, 0, () => k.box(0.0085, 0.0065, 0.007, { m: "marble", b: 0 })), from + 3, span - 6);
            k.around(24, R - 0.0205, (i) => i % 4 && k.turn(0, 180, 0, () => k.at(0, 0.02, 0, () => k.m("ember") && stroke(k, 0, 0, 0.022, 0.0045))), from + 5, span - 10);
            k.around(9, R, (i) => i % 4 ? k.at(0, 0.046, 0, () => k.lathe([[0.012, 0], [0.006, 0.006], [0.016, 0.022], [0.012, 0.028], [0.004, 0.032], [0, 0.044]], 8, { m: "bronze" })) : undefined, from + 14, span - 28);
          });
        });
      });
      k.pair(() => k.at(0.36, 0.01, 0.115, () => {
        k.box(0.13, 0.036, 0.13, { m: "slab", b: 0.004 });
        k.at(0, 0.036, 0, () => k.box(0.106, 0.06, 0.106, { m: "marble", b: 0.004 }));
        k.at(0, 0.052, 0.054, () => badge(k, 0.034, "bronze"));
        k.at(0, 0.096, 0, () => (cornice(k, 0.106, 0.106, { m: "marble", h: 0.012 }), k.at(0, 0.012, 0, () => needle(0.074, 0.3, 11))));
      }));
      const fire = () => {
        k.box(0.1, 0.018, 0.1, { m: "slab", b: 0.003 });
        k.at(0, 0.018, 0, () => taper(k, 0.08, 0.066, 0.075, "marble", () => k.at(0, 0.04, 0.001, () => badge(k, 0.034, "bronze"))));
        k.at(0, 0.093, 0, () => (k.box(0.084, 0.01, 0.084, { m: "marble", b: 0.003 }), k.at(0, 0.01, 0, () => brazier(k, 0.075, 0.04))));
      };
      k.pair(() => k.at(0.375, 0.01, 0.325, fire));
      // Tablets of names between the fires.
      k.pair(() => k.at(0.25, 0.01, 0.325, () => k.turn(-7, 0, 0, () => {
        k.prism([[-0.042, 0], [0.042, 0], [0.042, 0.09], [0.03, 0.105], [-0.03, 0.105], [-0.042, 0.09]], 0.016, { m: "basalt", b: 0.003 });
        k.at(0, 0.085, 0.008, () => text(k, 0.064, 6, 0.0118));
      })));
      for (const [x, z, n] of [[0.165, 0.35, 6], [-0.165, 0.355, 6], [0.3, 0.23, 5], [-0.3, 0.225, 5]] as const) k.at(x, 0.01, z, () => candles(k, n, 0.024));
    });
    k.moving("star", () => k.at(0, 0.431, 0, () => (k.ball(0.007, 8, { m: "glow" }), k.at(0, 0.007, 0, () => k.around(4, 0.013, () => k.lathe([[0, -0.004], [0.0035, 0], [0, 0.004]], 4, { m: "gold" }))))));
  },
};

// ---- 4 英靈殿 ----

const pantheon: Model = {
  mats: { ...paints(4, "pane"), ...hewn("gold", "marble", "slab", "basalt", "ember", "bronze", "wax") },
  parts: { flame: { at: [0, -0.3, 0.325], axis: [0, 1, 0], spin: 0.35 }, soul: { at: [0, 0.42, -0.12], axis: [0, 1, 0], spin: 0.08, bob: 0.006 } },
  build(k) {
    cage(k, 4);
    const W = 0.8, floor = 0.075, tall = 0.315;
    k.at(0, FLOOR, 0, () => {
      k.box(0.9, 0.012, 0.8, { m: "basalt", b: 0.003 });
      // Podium and the steps across the whole front.
      k.at(0, 0.012, -0.075, () => k.box(0.88, floor - 0.012, 0.63, { m: "slab", b: 0.004 }));
      k.at(0, 0.012, 0.305, () => k.stairs(0.72, floor - 0.012, 0.13, 6, { m: "marble" }));
      k.at(0, floor, 0, () => {
        // Hall behind the portico.
        k.at(0, 0, -0.13, () => {
          const w = 0.76, d = 0.48;
          k.box(w, tall, d, { m: "marble", b: 0.003 });
          k.box(w + 0.018, 0.026, d + 0.018, { m: "marble", b: 0.004 });
          k.sides(w, d, (q, s) => {
            if (!s) return;
            const n = s === 2 ? 5 : 3, bay = (q - 0.05) / n;
            k.row(n + 1, q - 0.04, () => (k.box(0.036, tall, 0.018, { m: "marble", b: 0.002 }), k.at(0, tall - 0.03, 0.003, () => k.box(0.044, 0.02, 0.022, { m: "marble", b: 0.002 }))));
            k.row(n, q - 0.04 - bay, () => k.at(0, 0.075, 0, () => (k.window(bay * 0.44, 0.165, { frame: "bronze", arch: true, bars: [3, 4], t: 0.006, sill: "marble" }), k.at(0, 0.186, 0, () => k.box(bay * 0.6, 0.009, 0.014, { m: "marble", b: 0 })))));
          });
          k.at(0, tall, 0, () => cornice(k, w, d, { m: "marble", h: 0.026, dentils: true }));
          k.at(0, tall + 0.026, 0, () => k.box(w - 0.02, 0.022, d - 0.02, { m: "marble", b: 0.004 }));
        });
        // Wall inside the portico: bronze doors standing open on light, and lit niches.
        k.at(0, 0, 0.11, () => {
          k.at(0, 0, 0.002, () => {
            k.window(0.112, 0.225, { frame: "bronze", bars: [2, 5], t: 0.008, sill: "marble" });
            k.pair(() => k.at(0.071, 0, 0.004, () => {
              k.box(0.02, 0.24, 0.022, { m: "marble", b: 0.003 });
              k.at(0.012, 0, 0.012, () => k.turn(0, -62, 0, () => k.at(0.026, 0, 0, () => {
                k.box(0.054, 0.222, 0.008, { m: "bronze", b: 0.002 });
                for (const y of [0.02, 0.09, 0.16]) k.at(0, y, 0.004, () => frame(k, 0.04, 0.05, 0.004, "gold"));
              })));
            }));
            k.at(0, 0.24, 0.006, () => cornice(k, 0.16, 0.022, { m: "marble", h: 0.016 }));
          });
          k.pair(() => { for (const x of [0.185, 0.315]) k.at(x, 0.055, 0, () => (k.window(0.066, 0.165, { frame: "bronze", arch: true, bars: [2, 4], t: 0.006, sill: "marble" }))); });
        });
        // Portico: eight columns in front, four behind.
        k.at(0, 0, 0.215, () => k.row(8, W - 0.066, () => order(k, 0.0168, tall, "marble", 10)));
        k.at(0, 0, 0.145, () => k.pair(() => { for (const x of [0.105, 0.367]) k.at(x, 0, 0, () => order(k, 0.0155, tall, "marble")); }));
        k.at(0, tall, 0.172, () => {
          k.box(W, 0.022, 0.135, { m: "marble", b: 0.003 });
          k.at(0, 0.022, 0, () => k.box(W - 0.008, 0.032, 0.127, { m: "marble", b: 0.002 }));
          k.at(0, 0.045, 0.064, () => text(k, W * 0.82, 1, 0.026));
          k.at(0, 0.054, 0, () => {
            cornice(k, W, 0.132, { m: "marble", h: 0.02, dentils: true });
            // Pediment, its field sunk behind the raking mouldings and filled with figures.
            k.at(0, 0.02, 0, () => {
              const half = W / 2 + 0.014, rise = 0.118, pitch = (Math.atan2(rise, half) * 180) / Math.PI, run = Math.hypot(half, rise);
              k.at(0, 0, -0.012, () => k.prism([[-half + 0.02, 0], [half - 0.02, 0], [0, rise - 0.006]], 0.12, { m: "marble", b: 0 }));
              k.at(0, 0, -0.19, () => k.prism([[-half + 0.02, -0.032], [half - 0.02, -0.032], [0, rise]], 0.24, { m: "marble", b: 0 }));
              k.pair(() => k.at(half, 0, 0, () => k.turn(0, 0, 90 - pitch, () => k.at(0.004, -0.004, 0, () => {
                k.box(0.014, run + 0.006, 0.152, { m: "marble", b: 0.003 });
                k.at(-0.012, 0.03, 0.062, () => k.box(0.009, run - 0.06, 0.016, { m: "marble", b: 0 }));
                k.at(0.011, 0, 0, () => k.box(0.007, run + 0.01, 0.166, { m: "marble", b: 0.002 }));
                // Ribs between the roof tiles.
                for (let i = 0; i < 9; i++) k.at(0.017, 0.004, -0.074 + i * 0.0185, () => k.box(0.006, run - 0.004, 0.0055, { m: "marble", b: 0 }));
              }))));
              k.at(0, 0, 0.05, () => {
                k.at(0, 0.052, 0.004, () => {
                  k.turn(90, 0, 0, () => (k.hoop(0.028, 0.0034, { m: "gold", seg: 22, sides: 5 }), k.at(0, -0.001, 0, () => k.drum(0.026, 0.004, 20, { m: "basalt" }))));
                  k.at(0, 0, 0.006, () => badge(k, 0.036, "ember"));
                  for (let i = 0; i < 9; i++) k.turn(0, 0, -78 + i * 19.5, () => k.at(0, 0.034, 0, () => k.box(0.0028, i % 2 ? 0.01 : 0.016, 0.004, { m: "gold", b: 0 })));
                });
                // Mourners kneel lower and lower towards the corners.
                k.pair(() => [[0.062, 0.074], [0.1, 0.066], [0.138, 0.058], [0.178, 0.048], [0.222, 0.037], [0.262, 0.026]].forEach(([x, h], i) => k.at(x!, 0.001, 0.004, () => {
                  k.turn(0, 0, 6 + i * 5, () => (k.lathe([[0, 0], [h! * 0.24, 0], [h! * 0.17, h! * 0.4], [h! * 0.19, h! * 0.62], [h! * 0.08, h! * 0.76], [0, h! * 0.77]], 7, { m: "marble" }), k.at(0, h! * 0.74, 0.001, () => k.ball(h! * 0.105, 6, { m: "marble" }))));
                  k.tube([[0, h! * 0.56, h! * 0.12], [-h! * 0.3, h! * 0.5, h! * 0.16], [-h! * 0.42, h! * 0.66, h! * 0.12]], h! * 0.05, { m: "marble", sides: 4 });
                })));
              });
              // Ornaments on the ridge and corners.
              k.at(0, rise + 0.004, 0.045, () => (k.box(0.05, 0.016, 0.036, { m: "marble", b: 0.003 }), k.at(0, 0.016, 0, () => figure(k, 0.092, "gold", { wings: true, torch: true }))));
              k.pair(() => k.at(half - 0.012, 0.016, 0.055, () => { for (let i = -2; i <= 2; i++) k.turn(0, 0, i * 24, () => k.box(0.007, 0.034 - Math.abs(i) * 0.005, 0.004, { m: "gold", b: 0 })); }));
              // Tiled roof running back to the drum.
              k.pair(() => k.at(0, rise + 0.004, -0.17, () => k.turn(0, 0, -pitch, () => k.row(9, run * 2 - 0.05, (i) => i > 4 && k.box(run / 4.6, 0.007, 0.22, { m: "slab", b: 0.002 })))));
            });
          });
        });
        // Rotunda.
        k.at(0, tall + 0.03, -0.12, () => {
          const R = 0.262;
          k.lathe([[R, 0], [R, 0.014], [R - 0.008, 0.018], [R - 0.008, 0.108], [R + 0.004, 0.114], [R + 0.006, 0.124], [R - 0.004, 0.128], [R - 0.012, 0.128], [R - 0.012, 0.14], [R - 0.028, 0.14], [R - 0.028, 0.152], [R - 0.044, 0.152], [R - 0.044, 0.164], [R - 0.06, 0.164]], 44, { m: "marble" });
          k.around(24, R - 0.008, (i) => (i % 2 ? k.at(0, 0.034, 0, () => k.window(0.034, 0.06, { frame: "bronze", arch: true, bars: [2, 2], t: 0.0045, sill: "marble" })) : k.at(0, 0.018, 0, () => k.box(0.016, 0.092, 0.01, { m: "marble", b: 0.002 }))));
          k.at(0, 0.16, 0, () => {
            const r = R - 0.05, up = 0.205, at = (t: number): V2 => [Math.cos(t) * r, Math.sin(t) * up], eye = 1.24;
            k.lathe(Array.from({ length: 9 }, (_, i) => at((i / 8) * eye)), 44, { m: "bronze" });
            k.around(22, 0, () => k.tube(Array.from({ length: 6 }, (_, i): V3 => { const p = at((i / 5) * eye); return [0, p[1], p[0]]; }), 0.0032, { m: "bronze", sides: 4, r2: 0.0018 }));
            for (const t of [0.3, 0.6, 0.9]) k.at(0, at(t)[1], 0, () => k.hoop(at(t)[0] + 0.001, 0.0026, { m: "bronze", seg: 44, sides: 3 }));
            // The eye of the dome, open to the sky and full of light.
            const [q, y] = at(eye);
            k.at(0, y - 0.004, 0, () => (k.lathe([[q + 0.004, 0], [q + 0.006, 0.01], [q - 0.004, 0.014], [q - 0.008, 0.006]], 28, { m: "gold" }), k.at(0, 0.002, 0, () => k.drum(q - 0.006, 0.004, 24, { m: "glow" })), k.around(12, q + 0.001, () => k.at(0, 0.012, 0, () => k.ball(0.0034, 5, { m: "ember" })))));
          });
        });
      });
      // Two of the fallen stand guard beside the steps.
      k.pair(() => k.at(0.4, 0.012, 0.335, () => {
        k.box(0.078, 0.014, 0.1, { m: "basalt", b: 0.003 });
        k.at(0, 0.014, 0, () => (k.box(0.064, 0.075, 0.075, { m: "marble", b: 0.003 }), k.at(0, 0.06, 0.0375, () => text(k, 0.046, 4, 0.0115)), k.at(0, 0.075, 0, () => (k.box(0.074, 0.01, 0.085, { m: "marble", b: 0.003 }), k.at(0, 0.01, 0, () => figure(k, 0.16, "bronze"))))));
      }));
      k.pair(() => { for (let i = 0; i < 5; i++) k.at(0.1 + i * 0.056, 0.012, 0.378, () => candles(k, 2, 0.01)); });
      // Altar of the eternal flame.
      k.at(0, 0.012, 0.325, () => (k.lathe([[0, 0], [0.06, 0], [0.06, 0.012], [0.05, 0.016], [0.05, 0.026], [0.038, 0.032], [0.034, 0.066], [0.04, 0.074], [0, 0.074]], 8, { m: "basalt" }), k.around(8, 0.0345, () => k.at(0, 0.036, 0, () => k.m("ember") && stroke(k, 0, 0, 0.0035, 0.026)), 22.5), k.at(0, 0.074, 0, () => k.lathe([[0.014, 0], [0.02, 0.008], [0.05, 0.02], [0.062, 0.036], [0.056, 0.036], [0.04, 0.024], [0, 0.022]], 20, { m: "bronze" }))));
    });
    k.moving("flame", () => k.at(0, FLOOR + 0.106, 0.325, () => (flame(k, 0.115), k.around(6, 0.034, (i) => k.turn(16, 0, 0, () => k.lathe([[0, 0], [0.009, 0.009], [0.005, 0.03], [0, 0.044 + (i % 2) * 0.014]], 6, { m: "ember" }))))));
    k.moving("soul", () => k.at(0, 0.4, -0.12, () => (k.ball(0.013, 10, { m: "glow" }), k.at(0, 0.013, 0, () => (k.hoop(0.032, 0.0018, { m: "gold", seg: 24, sides: 4 }), k.around(8, 0.032, () => k.lathe([[0, -0.007], [0.0036, 0], [0, 0.007]], 4, { m: "gold" })))))));
  },
};

// ---- 5 永恆碑 ----

/** Where the names circle: centre, tilt about x and z in degrees, radius and speed. */
const RINGS = {
  low: { y: 0.0, x: 9, z: -7, r: 0.335, spin: 0.022 },
  mid: { y: 0.17, x: -8, z: 9, r: 0.262, spin: -0.034 },
  high: { y: 0.32, x: 12, z: 5, r: 0.198, spin: 0.05 },
} as const;
const ringPart = ({ y, x, z, spin }: (typeof RINGS)[keyof typeof RINGS]) => {
  const a = (x * Math.PI) / 180, b = (z * Math.PI) / 180;
  return { at: [0, y, 0] as const, axis: [-Math.sin(b), Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a)] as const, spin };
};

const eternal: Model = {
  mats: { ...paints(5, "pane"), ...hewn("gold", "marble", "slab", "basalt", "ember", "bronze", "wax") },
  parts: { low: ringPart(RINGS.low), mid: ringPart(RINGS.mid), high: ringPart(RINGS.high) },
  build(k) {
    cage(k, 5);
    k.at(0, FLOOR, 0, () => {
      k.box(0.9, 0.01, 0.8, { m: "basalt", b: 0.003 });
      // Three terraces with flights on every side; every edge carries a row of lights.
      const tiers = [{ w: 0.8, d: 0.7, h: 0.05 }, { w: 0.62, d: 0.53, h: 0.05 }, { w: 0.45, d: 0.37, h: 0.05 }] as const;
      let y = 0.01;
      tiers.forEach(({ w, d, h }, i) => {
        const flight = 0.15 - i * 0.02;
        k.at(0, y, 0, () => {
          k.box(w, h, d, { m: "slab", b: 0.004 });
          k.at(0, h - 0.007, 0, () => k.box(w + 0.01, 0.009, d + 0.01, { m: "marble", b: 0.003 }));
          k.sides(w, d, (q, s) => {
            const n = Math.round(q / 0.034);
            k.at(0, h * 0.42, 0.001, () => k.row(n, q - 0.03, (j) => Math.abs(j - (n - 1) / 2) * (q / n) > flight * 0.62 && k.box(0.006, 0.011, 0.004, { m: "ember", b: 0 })));
            if (s === 2) return;
            k.at(0, 0, 0.018, () => {
              k.stairs(flight, h + 0.002, 0.052, 5, { m: "marble" });
              k.pair(() => k.at(flight / 2 + 0.008, 0, 0, () => (k.box(0.015, h + 0.008, 0.054, { m: "marble", b: 0.002 }), k.at(0, h + 0.008, 0.016, () => k.lantern(0.0095)))));
            });
          });
        });
        y += h;
        // The names: ranks of small stones, a light before many of them.
        k.at(0, y + 0.002, 0, () => k.sides(w - 0.085, d - 0.085, (q, s) => {
          if (i === 2) return;
          const n = Math.round(q / 0.037);
          k.row(n, q, (j) => {
            if (Math.abs(j - (n - 1) / 2) * (q / n) < flight * 0.66) return;
            const hgt = 0.03 + k.rand() * 0.017;
            k.turn(k.jitter(4), k.jitter(7), k.jitter(3), () => (j % 4 === 1 ? k.prism([[-0.011, 0], [0.011, 0], [0.011, hgt * 0.72], [0, hgt], [-0.011, hgt * 0.72]], 0.008, { m: "basalt", b: 0 }) : k.box(0.022, hgt, 0.008, { m: j % 3 ? "marble" : "basalt", b: 0.0029 })));
            if (s !== 2 && (j + s) % 2) k.at(0.004, 0, 0.012, () => candle(k, 0.01 + k.rand() * 0.007));
          });
        }));
      });
      // Pylons with fires on the corners.
      for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.4, 0.01, z * 0.35, () => {
        k.box(0.074, 0.056, 0.074, { m: "slab", b: 0.004 });
        k.at(0, 0.056, 0, () => (taper(k, 0.056, 0.042, 0.13, "basalt", (s) => (s === 0 || s === (x > 0 ? 1 : 3)) && k.at(0, 0.014, 0, () => runes(k, 0.017, 0.105, 5))), k.at(0, 0.13, 0, () => (k.box(0.056, 0.009, 0.056, { m: "marble", b: 0.002 }), k.at(0, 0.009, 0, () => brazier(k, 0.04, 0.027))))));
      });
      // Guardians of black stone on the upper terrace.
      for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.262, 0.11, z * 0.215, () => k.turn(0, x * (z > 0 ? 24 : 156), 0, () => {
        k.box(0.058, 0.03, 0.058, { m: "marble", b: 0.004 });
        k.at(0, 0.03, 0, () => figure(k, 0.155, "bronze"));
      }));
      // ---- the monolith ----
      k.at(0, y, 0, () => {
        k.box(0.35, 0.02, 0.25, { m: "marble", b: 0.004 });
        k.at(0, 0.02, 0, () => k.box(0.32, 0.016, 0.22, { m: "basalt", b: 0.004 }));
        k.at(0, 0.036, 0, () => {
          const H = 0.69, rows = 9, crack = [0.004, -0.012, 0.01, -0.006, 0.016, -0.004, 0.012, -0.01, 0.006, 0.016];
          const gap = (j: number) => 0.0055 + 0.0085 * (j / rows), outer = (t: number) => 0.142 - 0.046 * t;
          for (const s of [1, -1]) {
            const top = s > 0 ? 0.9 : 1, height = (j: number) => (j / rows) * H * top;
            for (let j = 0; j < rows; j++) {
              const last = j === rows - 1, a = height(j), b = height(j + 1), i0 = crack[j]! + s * gap(j), i1 = crack[j + 1]! + s * gap(j + 1);
              // Each half is a bundle of three shafts of different depth and height, like basalt itself.
              for (const [from, to, deep, cut] of [[0, 0.5, 0.168, 0], [0.5, 0.82, 0.132, 0.035], [0.82, 1, 0.09, 0.085]] as const) {
                const x = (t: number, inner: number, f: number) => inner + (s * outer(t) - inner) * f, t0 = j / rows, t1 = (j + 1) / rows, end = last ? b - cut * H : b, slope = last ? 0.022 : 0;
                if (last && end - slope <= a) continue;
                const p: V2[] = [[x(t0, i0, from), a], [x(t0, i0, to), a], [x(t1, i1, to), end - slope], [x(t1, i1, from), end]];
                k.prism(s > 0 ? p : p.reverse(), deep, { m: "basalt", b: 0 });
              }
            }
          }
          // The seam: fire all the way through.
          for (let j = 0; j < rows; j++) {
            const a = (j / rows) * H * 0.9, b = ((j + 1) / rows) * H * 0.9, g0 = gap(j) + 0.002, g1 = gap(j + 1) + 0.002;
            k.prism([[crack[j]! - g0, a], [crack[j]! + g0, a], [crack[j + 1]! + g1, b], [crack[j + 1]! - g1, b]], 0.12, { m: j % 3 === 1 ? "glow" : "ember", b: 0 });
          }
          // Script burns brightest beside the seam and thins out away from it.
          for (const turn of [0, 180]) k.turn(0, turn, 0, () => {
            k.at(0, 0, 0.084, () => k.pair(() => (k.at(0.042, 0.05, 0, () => runes(k, 0.017, H * 0.76, 21)), k.at(0.066, 0.09, 0, () => runes(k, 0.0095, H * 0.56, 24)))));
            k.at(0, 0, 0.066, () => k.pair(() => k.at(0.091, 0.05, 0, () => runes(k, 0.013, H * 0.5, 15))));
          });
          // Bands of gold hold the two halves together.
          for (const [t, h] of [[0.02, 0.016], [0.34, 0.012], [0.66, 0.012]] as const) k.at(0, t * H, 0, () => {
            const w = outer(t);
            for (const z of [1, -1]) k.at(0, 0, z * 0.086, () => k.pair(() => (k.at(w * 0.3 + 0.012, 0, 0, () => k.box(w * 0.5, h, 0.006, { m: "gold", b: 0.001 })), k.at(w * 0.3 + 0.012 - w * 0.2, h / 2 - 0.006, z * 0.002, () => k.ball(0.006, 8, { m: "gold" })), k.at(w * 0.3 + 0.012 + w * 0.2, h / 2 - 0.006, z * 0.002, () => k.ball(0.006, 8, { m: "gold" })))));
          });
        });
      });
    });
    // Rings of tablets, one for every age of the city.
    const ring = (name: keyof typeof RINGS, tablets: number, w = 0, h = 0) => k.moving(name, () => {
      const { y, x, z, r } = RINGS[name];
      k.at(0, y, 0, () => k.turn(x, 0, z, () => {
        // A marble hoop between two gold rims, written on all the way round.
        const tall = name === "low" ? 0.012 : 0.026;
        k.at(0, -tall / 2, 0, () => {
          k.lathe([[r - 0.005, 0], [r + 0.004, 0], [r + 0.004, tall], [r - 0.005, tall], [r - 0.005, 0]], 64, { m: name === "low" ? "gold" : "marble" });
          for (const e of [0, tall]) k.at(0, e, 0, () => k.hoop(r, 0.0048, { m: "gold", seg: 64, sides: 5 }));
          if (name !== "low") k.around(Math.round(r * 150), r + 0.0042, (i) => i % 5 && k.at(0, tall * 0.26, 0, () => runes(k, 0.0125, tall * 0.62, 1)));
        });
        k.around(tablets * 2, r, (i) => {
          if (i % 2) return void k.at(0, name === "low" ? -0.0075 : tall / 2 + 0.002, 0, () => k.ball(0.0075, 8, { m: name === "low" ? "ember" : "gold" }));
          if (name !== "low") return;
          k.at(0, -h * 0.5, 0, () => {
            k.prism([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.86], [w * 0.3, h], [-w * 0.3, h], [-w / 2, h * 0.86]], 0.017, { m: "marble", b: 0.003 });
            for (const face of [0, 180]) k.turn(0, face, 0, () => (k.at(0, h * 0.14, 0.0085, () => k.box(w * 0.76, h * 0.64, 0.002, { m: "basalt", b: 0 })), k.at(0, h * 0.68, 0.0097, () => text(k, w * 0.62, 5, h * 0.118))));
          });
        });
      }));
    });
    ring("low", 11, 0.062, 0.096);
    ring("mid", 9);
    ring("high", 7);
  },
};

export const STONE: Model[] = [graves, victory, obelisk, pantheon, eternal];
