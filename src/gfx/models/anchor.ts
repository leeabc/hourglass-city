/** 錨塔: riveted iron, stone and heavy chain; bolted down where it is built and holding on to its neighbours. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model, V2, V3 } from "@leeabc/engine/kit";
import { cage, cornice, FLOOR, paints, quoins } from "./parts.ts";
import type { Paint } from "./parts.ts";

const IRON = {
  plate: { c: "#4f6076", t: T.metal, r: 0.55, m: 0.72 },
  granite: { c: "#77797a", t: T.stone, r: 0.88, s: 2.2 },
  steel: { c: "#8796a6", t: T.metal, r: 0.4, m: 0.92 },
  blue: { c: "#58a8ff", t: T.glow, r: 0.3, g: 8 },
} satisfies Record<string, Mat>;
const irons = (lv: number, ...names: Paint[]): Record<string, Mat> => ({ ...paints(lv, ...names), ...IRON });

// ---- smith's work ----

/** Round rivet head on a surface looking up; `rivet` is the same on a wall facing +z. */
const stud = (k: Kit, r = 0.005, m = "steel") => k.lathe([[r, 0], [r * 0.74, r * 0.55], [0, r * 0.78]], 6, { m });
const rivet = (k: Kit, r = 0.005, m = "steel") => k.turn(90, 0, 0, () => stud(k, r, m));

/** Flat bar with rivets along it, lying on a wall facing +z. */
function strap(k: Kit, a: V2, b: V2, w = 0.022, o: { m?: string; gap?: number; t?: number } = {}) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / (o.gap ?? 0.035))), t = o.t ?? 0.012;
  k.at(a[0], a[1], 0, () => k.turn(0, 0, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI - 90, () => {
    k.box(w, l, t, { m: o.m ?? "iron", b: 0.003 });
    for (let i = 0; i < n; i++) k.at(0, ((i + 0.5) * l) / n, t / 2, () => rivet(k, w * 0.24));
  }));
}
/** Skin of riveted plates on a wall facing +z, `w` wide at the foot and `top` at the head. */
function skin(k: Kit, w: number, top: number, h: number, nx: number, ny: number, o: { m?: string; r?: number; bare?: boolean } = {}) {
  const r = o.r ?? 0.0042;
  for (let j = 0; j < ny; j++) {
    const q = (w + ((top - w) * (j + 1)) / ny) / nx, p = h / ny;
    k.at(0, j * p, 0, () => k.row(nx, q * (nx - 1), () => {
      k.box(q - 0.003, p - 0.003, 0.008, { m: o.m ?? "plate", b: 0 });
      if (o.bare) return;
      const n = Math.max(2, Math.round(q / 0.032)), v = Math.max(1, Math.round(p / 0.04));
      for (const y of [0.009, p - 0.012]) k.at(0, y, 0.004, () => k.row(n, q - 0.02, () => rivet(k, r)));
      for (let i = 1; i < v; i++) k.at(0, 0.009 + ((p - 0.021) * i) / v, 0.004, () => k.row(2, q - 0.02, () => rivet(k, r)));
    }));
  }
}
/** One leaning wall of a battered block: `q` wide at the foot, `top` at the head, set back by `inset` over `h`. */
function lean(k: Kit, q: number, top: number, h: number, inset: number, m: string, f?: (length: number) => void) {
  const l = Math.hypot(h, inset);
  k.turn((-Math.atan2(inset, h) * 180) / Math.PI, 0, 0, () => {
    k.at(0, 0, -0.012, () => k.prism([[-q / 2, 0], [q / 2, 0], [top / 2, l], [-top / 2, l]], 0.024, { m, b: 0 }));
    f?.(l);
  });
}
/** Block with sloping walls; `f` dresses each wall. */
function batter(k: Kit, [w, d]: V2, [w1, d1]: V2, h: number, m: string, f?: (q: number, top: number, length: number, side: number) => void) {
  k.sides(w, d, (q, i) => {
    const top = i % 2 ? d1 : w1;
    lean(k, q, top, h, (i % 2 ? w - w1 : d - d1) / 2, m, (l) => f?.(q, top, l, i));
  });
}
/** Tower of `n` flat walls, `r` from the middle to a wall. */
function facets(k: Kit, n: number, r: number, r1: number, h: number, m: string, f?: (q: number, top: number, length: number, side: number) => void) {
  const t = 2 * Math.tan(Math.PI / n);
  k.around(n, r, (i) => lean(k, r * t, r1 * t, h, r - r1, m, (l) => f?.(r * t, r1 * t, l, i)));
}
/** Square bar between two points anywhere. */
function beam(k: Kit, a: V3, b: V3, w: number, h: number, m = "plate") {
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(x, y, z), deg = 180 / Math.PI;
  k.at(...a, () => k.turn(-Math.asin(y / l) * deg, Math.atan2(x, z) * deg, 0, () => k.at(0, -h / 2, l / 2, () => k.box(w, h, l, { m, b: 0.003 }))));
}
/** Admiralty anchor in the x, y plane, `h` tall, its crown on the origin. */
function anchor(k: Kit, h: number, m = "iron", o: { ring?: string; t?: number } = {}) {
  const t = o.t ?? h * 0.075, ring = o.ring ?? m, R = h * 0.4, end = 62, rad = Math.PI / 180;
  k.at(0, h * 0.02, 0, () => k.prism([[-h * 0.042, 0], [h * 0.042, 0], [h * 0.026, h * 0.8], [-h * 0.026, h * 0.8]], t, { m, b: h * 0.012 }));
  k.prism([[0, -h * 0.012], [h * 0.085, h * 0.05], [h * 0.04, h * 0.13], [-h * 0.04, h * 0.13], [-h * 0.085, h * 0.05]], t * 1.35, { m, b: h * 0.012 });
  k.pair(() => {
    const arm = Array.from({ length: 10 }, (_, i) => ((i / 9) * end * rad)).map((a) => [Math.sin(a) * R, h * 0.045 + R - Math.cos(a) * R, 0] as const);
    k.tube(arm, h * 0.05, { m, sides: 8, r2: h * 0.026 });
    k.at(...arm[9]!, () => k.turn(0, 0, end - 90, () => {
      k.prism([[-h * 0.088, -h * 0.085], [0, -h * 0.045], [h * 0.088, -h * 0.085], [h * 0.03, h * 0.05], [0, h * 0.125], [-h * 0.03, h * 0.05]], t * 0.8, { m, b: h * 0.01 });
      k.at(-h * 0.02, -h * 0.07, 0, () => k.box(h * 0.018, h * 0.13, t * 2.1, { m, b: 0.002 }));
    }));
    k.at(0, h * 0.72, 0, () => {
      k.tube([[0, 0, 0], [h * 0.26, 0, 0]], h * 0.03, { m, sides: 8, r2: h * 0.02 });
      k.at(h * 0.265, -h * 0.036, 0, () => k.ball(h * 0.036, 10, { m: ring }));
    });
  });
  k.at(0, h * 0.68, 0, () => k.box(h * 0.1, h * 0.08, t * 1.3, { m: ring, b: h * 0.01 }));
  k.at(0, h * 0.885, 0, () => k.turn(90, 0, 0, () => k.hoop(h * 0.075, h * 0.018, { m: ring, seg: 18, sides: 6 })));
}
/** Plate bolted to the floor with an eye for a chain. */
function ringbolt(k: Kit, r = 0.024) {
  k.box(r * 3, 0.014, r * 3, { m: "iron", b: 0.003 });
  for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * r * 1.1, 0.014, z * r * 1.1, () => stud(k, r * 0.26));
  k.at(0, 0.012 + r * 0.9, 0, () => k.turn(90, 0, 0, () => k.hoop(r, r * 0.27, { m: "iron", seg: 14, sides: 6 })));
}
/** Wall W by H facing +z with an arched gateway w by h through it, and its voussoirs. */
function gateway(k: Kit, [w, h]: V2, [W, H]: V2, d: number, m: string, ring = "granite", rim = 0.026) {
  const r = w / 2, body = h - r, n = 10, at = (i: number) => [Math.cos((i / n) * Math.PI) * r, body + Math.sin((i / n) * Math.PI) * r] as const;
  k.pair(() => k.at((W + w) / 4, 0, 0, () => k.box((W - w) / 2, H, d, { m, b: 0 })));
  for (let i = 0; i < n; i++) {
    const [x, y] = at(i), [u, v] = at(i + 1);
    k.prism([[u, v], [x, y], [x, H], [u, H]], d, { m, b: 0 });
  }
  for (let i = 0; i < 9; i++) k.at(0, body, d / 2, () => k.turn(0, 0, ((i + 0.5) / 9) * 180 - 90, () => k.at(0, r, 0, () => k.box(((r + rim * 0.7) * Math.PI) / 9, i === 4 ? rim * 1.35 : rim, 0.018, { m: ring, b: 0.003 }))));
  k.pair(() => { for (let i = 0; i < 4; i++) k.at(r + rim / 2, (i * body) / 4, d / 2, () => k.box(i % 2 ? rim : rim * 1.3, body / 4 - 0.002, 0.018, { m: ring, b: 0.003 })); });
}
/** Battlements along x. */
const merlons = (k: Kit, n: number, w: number, h: number, m = "plate", d = 0.026) => k.row(n, w - w / (n * 1.6), () => (k.box(w / (n * 1.6), h, d, { m, b: 0.003 }), k.at(0, h, 0, () => k.box(w / (n * 1.6) + 0.006, 0.007, d + 0.007, { m: "steel", b: 0.002 }))));
/** Narrow loophole with an iron hood. */
const slit = (k: Kit, w: number, h: number) => (k.window(w, h, { frame: "iron", bars: [1, 3], t: 0.005 }), k.at(0, h + 0.004, 0.008, () => k.box(w * 2, 0.008, 0.018, { m: "steel", b: 0.002 })));
/** Lamp of blue light under a ribbed iron cap, `r` wide. */
function beacon(k: Kit, r: number, h: number) {
  k.drum(r * 1.15, h * 0.12, 12, { m: "iron" });
  k.at(0, h * 0.12, 0, () => (k.drum(r * 0.72, h * 0.46, 12, { m: "blue" }), k.around(6, r * 0.92, () => k.box(r * 0.13, h * 0.46, r * 0.13, { m: "iron", b: 0 }))));
  k.at(0, h * 0.58, 0, () => k.lathe([[0, 0], [r * 1.25, 0], [r * 1.25, h * 0.05], [r * 0.95, h * 0.15], [r * 0.45, h * 0.24], [r * 0.12, h * 0.28], [r * 0.2, h * 0.33], [r * 0.05, h * 0.38], [0, h * 0.42]], 12, { m: "steel" }));
}

// ---- 1 ----

/** Iron nail as thick as a man, driven through a flange into the slab. */
function nail(k: Kit, h: number, r: number) {
  k.prism([[-r * 0.5, 0], [r * 0.5, 0], [r, h * 0.94], [-r, h * 0.94]], r * 1.7, { m: "plate" });
  k.at(0, h * 0.93, 0, () => (k.box(r * 4, r * 0.7, r * 4, { m: "steel", b: 0.004 }), k.at(0, r * 0.68, 0, () => batter(k, [r * 3.7, r * 3.7], [r * 1.5, r * 1.5], r * 0.95, "steel")), k.at(0, r * 1.45, 0, () => k.box(r * 1.6, r * 0.2, r * 1.6, { m: "steel" }))));
}
const smithy: Model = {
  mats: irons(1, "iron", "brick", "timber", "pane", "dark", "wood"),
  build(k) {
    cage(k, 1);
    const w = 0.5, d = 0.46, h = 0.27, peak = 0.235;
    k.at(0, FLOOR, -0.04, () => {
      k.box(w + 0.04, 0.02, d + 0.04, { m: "granite" });
      k.at(0, 0, -0.09, () => k.box(w, h, d - 0.18, { m: "granite", b: 0 }));
      k.pair(() => k.at(w / 2 - 0.02, 0, 0.09, () => k.box(0.04, h, 0.18, { m: "granite", b: 0 })));
      quoins(k, w, d, h);
      k.at(0, 0, d / 2 - 0.02, () => gateway(k, [0.19, 0.21], [w, h], 0.04, "granite", "brick"));
      // The forge, at the back of the open shop.
      k.at(0, 0.02, 0.05, () => {
        k.at(0, 0, 0.015, () => k.box(0.19, 0.055, 0.07, { m: "brick" }));
        k.at(0, 0, -0.015, () => k.box(0.21, 0.24, 0.012, { m: "dark" }));
        for (let i = 0; i < 26; i++) k.at(k.jitter(0.07), 0.05 + k.rand() * 0.016 + (i % 3) * 0.006, 0.02 + k.jitter(0.022), () => k.turn(k.jitter(40), k.jitter(80), 0, () => k.box(0.018, 0.014, 0.016, { m: i % 4 ? "glow" : "dark", b: 0 })));
        for (let i = 0; i < 9; i++) k.at(-0.06 + i * 0.015, 0.062, 0.012 + k.jitter(0.012), () => k.lathe([[0.007, 0], [0.01, 0.012], [0.004, 0.034 + k.rand() * 0.02], [0, 0.05 + k.rand() * 0.02]], 5, { m: "glow" }));
        k.at(0, 0.145, 0.015, () => k.lathe([[0.11, 0], [0.11, 0.012], [0.05, 0.07]], 4, { m: "iron", from: 45 }));
      });
      k.at(0, 0, d / 2, () => {
        k.pair(() => k.at(0.17, 0.085, 0, () => {
          k.window(0.07, 0.105, { bars: [2, 3], t: 0.007, frame: "iron", sill: "granite" });
          k.at(0, 0.118, 0.006, () => k.box(0.1, 0.018, 0.014, { m: "granite" }));
        }));
        k.at(0, h - 0.008, 0.004, () => strap(k, [-w / 2 - 0.01, 0], [w / 2 + 0.01, 0], 0.024, { m: "plate" }));
        k.at(0, h + 0.012, 0.018, () => anchor(k, 0.2, "iron", { ring: "steel", t: 0.02 }));
      });
      k.sides(w, d, (_, s) => s % 2 && k.at(0, 0.09, 0, () => k.row(2, 0.2, () => k.window(0.07, 0.1, { bars: [2, 3], t: 0.007, frame: "iron", sill: "granite" }))));
      // Roof of boiler plate: sheets, standing seams, rivets.
      k.at(0, h, 0, () => {
        k.prism([[-w / 2, 0], [w / 2, 0], [0, peak]], d - 0.004, { m: "granite", b: 0 });
        const run = Math.hypot(w / 2, peak) + 0.045, deep = d + 0.05;
        k.pair(() => k.at(0, peak + 0.008, 0, () => k.turn(0, 0, (-Math.atan2(peak, w / 2) * 180) / Math.PI, () => {
          for (const [a, y] of [[0, 0.004], [0.5, 0]] as const) for (let i = 0; i < 5; i++) k.at(run * (a + 0.25), y, -deep / 2 + ((i + 0.5) * deep) / 5, () => k.box(run * 0.52, 0.009, deep / 5 - 0.003, { m: "plate", b: 0 }));
          for (let i = 0; i <= 5; i++) k.at(run / 2, 0.006, -deep / 2 + (i * deep) / 5, () => (k.box(run + 0.004, 0.013, 0.013, { m: "iron", b: 0.003 }), k.at(0, 0.013, 0, () => k.row(8, run * 0.9, () => stud(k, 0.0045)))));
          for (const x of [0.5, 0.965]) k.at(run * x, 0.009, 0, () => k.turn(0, 90, 0, () => (k.box(deep, 0.006, 0.02, { m: "iron", b: 0 }), k.at(0, 0.006, 0, () => k.row(15, deep * 0.94, () => stud(k, 0.0045))))));
        })));
        k.at(0, peak + 0.012, -deep / 2, () => k.tube([[0, 0, 0], [0, 0, deep]], 0.016, { m: "iron", sides: 8 }));
        k.pair(() => k.at(0, 0, deep / 2 + 0.004, () => strap(k, [w / 2 + 0.028, -0.026], [0, peak - 0.004], 0.026, { m: "plate" })));
        k.at(0, peak - 0.022, deep / 2 + 0.006, () => (k.box(0.05, 0.05, 0.014, { m: "steel" }), k.at(0, 0.025, 0.007, () => rivet(k, 0.012, "iron"))));
      });
      k.at(0.15, 0, -0.11, () => {
        k.box(0.115, 0.6, 0.115, { m: "brick" });
        for (const y of [0.45, 0.545]) k.at(0, y, 0, () => k.sides(0.115, 0.115, (q) => strap(k, [-q / 2 - 0.004, 0], [q / 2 + 0.004, 0], 0.017, { gap: 0.03 })));
        k.at(0, 0.6, 0, () => (k.box(0.145, 0.018, 0.145, { m: "granite" }), k.around(4, 0.052, () => k.box(0.014, 0.045, 0.014, { m: "iron", b: 0 }), 45), k.at(0, 0.018, 0, () => k.drum(0.036, 0.022, 10, { m: "glow" })), k.at(0, 0.062, 0, () => k.lathe([[0, 0], [0.1, 0], [0.1, 0.007], [0.02, 0.036], [0, 0.038]], 4, { m: "plate", from: 45 }))));
      });
      // Four nails hold it down: a flange on the slab, a clamp on the wall.
      k.pair(() => { for (const z of [0.265, -0.235]) k.at(0.385, 0, z, () => {
        k.box(0.105, 0.016, 0.105, { m: "iron" });
        for (const x of [1, -1]) for (const y of [1, -1]) k.at(x * 0.038, 0.016, y * 0.038, () => stud(k, 0.008));
        k.at(0, 0.012, 0, () => k.lathe([[0.042, 0], [0.036, 0.018], [0.026, 0.024]], 8, { m: "plate" }));
        k.turn(0, 0, 9, () => {
          nail(k, 0.42, 0.027);
          for (const y of [0.13, 0.235]) k.at(0, y, 0, () => k.box(0.062, 0.022, 0.062, { m: "iron", b: 0.004 }));
        });
        for (const y of [0.14, 0.245]) beam(k, [-0.03, y, 0], [-0.155, y - 0.01, z > 0 ? -0.05 : 0.03], 0.016, 0.022, "iron");
      }); });
    });
    k.pair(() => k.at(0.42, FLOOR, 0.35, () => ringbolt(k, 0.017)));
    k.pair(() => k.chain([0.345, -0.215, 0.255], [0.42, FLOOR + 0.035, 0.35], { m: "iron", link: 0.036, sag: 0.02 }));
    k.at(0.15, FLOOR, 0.3, () => {
      k.drum(0.032, 0.05, 10, { m: "timber" });
      k.at(0, 0.05, 0, () => (k.box(0.04, 0.012, 0.026, { m: "iron" }), k.at(0, 0.01, 0, () => k.box(0.022, 0.014, 0.018, { m: "iron" })), k.at(0, 0.022, 0, () => k.prism([[-0.03, 0], [0.026, 0], [0.03, 0.018], [-0.03, 0.018], [-0.056, 0.015]], 0.024, { m: "steel" }))));
    });
    k.at(-0.2, FLOOR, 0.3, () => (k.drum(0.034, 0.07, 14, { m: "wood" }), [0.012, 0.052].forEach((y) => k.at(0, y, 0, () => k.hoop(0.035, 0.003, { m: "iron", seg: 14, sides: 4 })))));
    for (let i = 0; i < 40; i++) k.at(-0.12 + k.jitter(0.035), FLOOR + k.rand() * 0.014, 0.31 + k.jitter(0.03), () => k.turn(k.jitter(40), k.jitter(80), 0, () => k.box(0.018, 0.014, 0.016, { m: "dark", b: 0 })));
    k.at(-0.12, -0.24, 0.205, () => k.lantern(0.012, { frame: "iron" }));
  },
};

// ---- 2 ----

const mooring: Model = {
  mats: irons(2, "iron", "timber", "pane", "door", "cobble"),
  build(k) {
    cage(k, 2);
    k.at(0, FLOOR, -0.05, () => {
      k.box(0.7, 0.02, 0.62, { m: "cobble" });
      batter(k, [0.58, 0.52], [0.47, 0.42], 0.15, "granite", (q, top, l) => {
        k.pair(() => strap(k, [q / 2 - 0.01, 0], [top / 2 - 0.01, l], 0.03, { m: "plate" }));
        k.at(0, l - 0.012, 0.004, () => strap(k, [-top / 2, 0], [top / 2, 0], 0.026, { m: "plate" }));
      });
      k.at(0, 0, 0.235, () => {
        k.at(0, 0, 0.0, () => k.box(0.15, 0.15, 0.07, { m: "granite" }));
        k.at(0, 0, 0.036, () => (k.door(0.075, 0.12, { arch: true, frame: "iron", knob: "brass" }), k.at(0, 0, 0.03, () => k.box(0.12, 0.012, 0.05, { m: "granite" }))));
        k.at(0, 0.15, 0, () => k.box(0.17, 0.014, 0.09, { m: "granite" }));
        k.pair(() => k.at(0.062, 0.075, 0.036, () => k.lantern(0.011, { frame: "iron" })));
      });
      k.at(0, 0.148, 0, () => batter(k, [0.45, 0.4], [0.4, 0.36], 0.4, "granite", (q, top, l, i) => {
        k.pair(() => strap(k, [q / 2 - 0.012, 0], [top / 2 - 0.012, l], 0.032, { m: "plate" }));
        for (const y of [0.13, 0.27]) k.at(0, y * (l / 0.4), 0, () => strap(k, [-q / 2 + 0.012, 0], [q / 2 - 0.012, 0], 0.024, { m: "plate" }));
        if (i) for (const y of [0.03, 0.165]) k.at(0, y, 0, () => k.row(2, 0.17, () => slit(k, 0.036, 0.075)));
        else k.at(0, 0.3, 0, () => k.pair(() => k.at(0.125, 0, 0, () => slit(k, 0.034, 0.07))));
      }));
      // The anchor it is named for hangs from a hawsehole in the gallery.
      k.at(0, 0.165, 0.222, () => anchor(k, 0.35, "iron", { ring: "steel", t: 0.03 }));
      k.at(0, 0.548, 0, () => {
        k.sides(0.4, 0.36, (q) => k.row(5, q - 0.04, () => {
          k.at(0, -0.045, 0.012, () => k.box(0.018, 0.045, 0.026, { m: "iron" }));
          k.at(0, -0.02, 0.026, () => k.box(0.018, 0.02, 0.05, { m: "iron" }));
        }));
        k.box(0.52, 0.018, 0.48, { m: "iron" });
        k.at(0, 0.018, 0, () => {
          k.box(0.48, 0.13, 0.44, { m: "plate", b: 0 });
          k.sides(0.48, 0.44, (q, i) => {
            skin(k, q, q, 0.13, 4, 1, { bare: i === 2 });
            k.at(0, 0.036, 0.004, () => k.row(4, (q * 3) / 4, (j) => (i || j === 0 || j === 3) && k.window(0.055, 0.06, { bars: [3, 1], t: 0.006, frame: "iron" })));
          });
          k.at(0, 0.02, 0.222, () => {
            k.box(0.13, 0.09, 0.03, { m: "iron" });
            k.at(0, 0.045, 0.016, () => k.turn(90, 0, 0, () => (k.hoop(0.026, 0.009, { m: "steel", seg: 18 }), k.at(0, -0.002, 0, () => k.drum(0.025, 0.004, 14, { m: "blue" })))));
            for (const x of [1, -1]) for (const y of [0.012, 0.078]) k.at(x * 0.053, y, 0.015, () => rivet(k, 0.007));
          });
          k.at(0, 0.13, 0, () => {
            cornice(k, 0.48, 0.44, { m: "iron", h: 0.018 });
            k.at(0, 0.018, 0, () => {
              k.hip(0.48, 0.085, 0.44, { roof: "plate", ridge: "iron", top: 0.13, tile: 0.06, over: 0.012 });
              k.at(0, 0.08, 0, () => (k.box(0.14, 0.012, 0.14, { m: "iron" }), k.sides(0.13, 0.13, (q) => k.at(0, 0.012, 0, () => k.rail(q, 0.022, { m: "iron", n: 9, top: 0.004 })))));
              k.at(0, 0.09, 0, () => beacon(k, 0.034, 0.105));
            });
          });
        });
      });
      // Chains to both sides, from the gallery's corners to the edge of the slab.
      k.pair(() => { for (const z of [0.21, -0.19]) {
        k.at(0.232, 0.585, z, () => (k.box(0.05, 0.05, 0.05, { m: "iron" }), k.at(0.028, 0.02, 0, () => k.turn(90, 0, 0, () => k.hoop(0.018, 0.006, { m: "steel", seg: 12 })))));
        k.chain([0.27, 0.59, z], [0.41, 0.05, z + 0.06], { m: "iron", link: 0.062, sag: 0.05 });
        k.at(0.41, 0, z + 0.06, () => ringbolt(k, 0.026));
      } });
    });
    k.at(-0.29, FLOOR, 0.31, () => {
      k.drum(0.062, 0.018, 16, { m: "iron" });
      k.at(0, 0.018, 0, () => k.lathe([[0.046, 0], [0.034, 0.016], [0.03, 0.04], [0.036, 0.058], [0.05, 0.064], [0.05, 0.08], [0.02, 0.09], [0, 0.09]], 12, { m: "timber" }));
      k.around(8, 0.036, () => k.at(0, 0.02, 0, () => k.box(0.008, 0.044, 0.012, { m: "steel", b: 0.002 })));
      k.at(0, 0.09, 0, () => k.around(6, 0.055, () => k.turn(90, 0, 0, () => k.at(0, -0.03, 0, () => k.drum(0.0048, 0.06, 6, { m: "timber" })))));
      for (const y of [0.034, 0.046]) k.at(0, y, 0, () => k.hoop(0.043, 0.006, { m: "iron", seg: 16, sides: 5 }));
    });
    k.at(0.27, FLOOR, 0.32, () => (k.lathe([[0, 0], [0.036, 0], [0.036, 0.008], [0.02, 0.014], [0.02, 0.045], [0.034, 0.055], [0.034, 0.066], [0, 0.074]], 14, { m: "iron" }), k.at(0, 0.03, 0, () => k.hoop(0.026, 0.007, { m: "steel", seg: 14 }))));
    k.at(0.17, FLOOR, 0.35, () => (k.column(0.006, 0.19, { m: "iron", seg: 6 }), k.at(0, 0.19, 0, () => k.lantern(0.019, { frame: "iron", glass: "blue" }))));
  },
};

// ---- 3 ----

/** Hand winch facing the player: a frame, a drum of chain. Its wheels are moving parts and built elsewhere. */
function winch(k: Kit) {
  k.box(0.16, 0.014, 0.1, { m: "iron" });
  for (const z of [0.03, -0.035]) k.at(0, 0.012, z, () => k.pair(() => beam(k, [0.06, 0, 0], [0.008, 0.1, 0], 0.012, 0.014, "plate")));
  k.at(0, 0.1, -0.05, () => k.turn(90, 0, 0, () => (k.drum(0.011, 0.105, 10, { m: "steel" }), k.at(0, 0.024, 0, () => k.drum(0.032, 0.05, 14, { m: "timber" })))));
  for (const z of [-0.02, -0.008, 0.004]) k.at(0, 0.1, z, () => k.turn(90, 0, 0, () => k.hoop(0.036, 0.0055, { m: "iron", seg: 14, sides: 5 })));
}
const fort: Model = {
  mats: irons(3, "iron", "timber", "pane", "dark"),
  parts: {
    left: { at: [-0.3, -0.352, 0.385], axis: [0, 0, 1], spin: 0.05 },
    right: { at: [0.3, -0.352, 0.385], axis: [0, 0, 1], spin: -0.05 },
    hook: { at: [-0.385, 0.4, 0.01], axis: [1, 0, 0], swing: 0.7 },
  },
  build(k) {
    cage(k, 3);
    k.at(0, FLOOR, -0.05, () => {
      batter(k, [0.76, 0.6], [0.68, 0.53], 0.22, "granite", (_, top, l) => k.at(0, l - 0.014, 0.004, () => strap(k, [-top / 2, 0], [top / 2, 0], 0.03, { m: "plate" })));
      k.at(0, 0.21, 0, () => {
        k.box(0.66, 0.24, 0.51, { m: "plate", b: 0 });
        k.sides(0.66, 0.51, (q, i) => {
          skin(k, q, q, 0.22, i % 2 ? 4 : 5, 2, { bare: i === 2, r: 0.0046 });
          if (i) k.at(0, 0.07, 0.004, () => k.row(4, q * 0.7, () => slit(k, 0.03, 0.09)));
          k.at(0, 0.24, 0.002, () => merlons(k, 8, q, 0.045));
        });
        k.at(0, 0.225, 0, () => cornice(k, 0.66, 0.51, { m: "iron", h: 0.018 }));
      });
      // Keep on the roof, off to one side to leave room for the crane.
      k.at(0.1, 0.44, -0.07, () => {
        batter(k, [0.34, 0.3], [0.32, 0.28], 0.21, "granite", (q, top, l, i) => {
          k.pair(() => strap(k, [q / 2 - 0.012, 0], [top / 2 - 0.012, l], 0.028, { m: "plate" }));
          k.at(0, 0.1, 0, () => k.row(3, q * 0.58, () => k.window(0.04, 0.075, { arch: true, bars: [2, 2], t: 0.006, frame: "iron", sill: "granite" })));
          if (!i) k.at(0, 0.075, 0, () => strap(k, [-q / 2, 0], [q / 2, 0], 0.02, { m: "plate" }));
        });
        k.at(0, 0.208, 0, () => {
          cornice(k, 0.32, 0.28, { m: "iron", h: 0.02 });
          k.at(0, 0.02, 0, () => k.hip(0.32, 0.11, 0.28, { roof: "plate", ridge: "iron", top: 0.07, tile: 0.05, over: 0.018 }));
          k.at(0, 0.124, 0, () => beacon(k, 0.028, 0.085));
        });
      });
      // Gatehouse with its portcullis half drawn.
      k.at(0, 0, 0.3, () => {
        k.at(0, 0, -0.04, () => k.box(0.27, 0.5, 0.05, { m: "granite", b: 0 }));
        k.at(0, 0, 0.03, () => gateway(k, [0.15, 0.23], [0.27, 0.5], 0.1, "granite", "steel", 0.022));
        k.at(0, 0, -0.012, () => k.window(0.15, 0.24, { bars: [1, 1], t: 0.002, frame: "dark" }));
        k.at(0, 0, 0.05, () => {
          for (let i = 0; i < 6; i++) k.at(-0.0625 + i * 0.025, 0.055, 0, () => (k.box(0.0075, 0.17, 0.009, { m: "iron", b: 0 }), k.turn(180, 0, 0, () => k.lathe([[0.007, 0], [0, 0.02]], 4, { m: "steel" }))));
          for (let i = 0; i < 5; i++) k.at(0, 0.07 + i * 0.032, 0.002, () => k.box(0.148, 0.0075, 0.009, { m: "iron", b: 0 }));
        });
        k.at(0, 0, 0.08, () => {
          k.pair(() => strap(k, [0.12, 0], [0.12, 0.5], 0.028, { m: "plate" }));
          k.at(0, 0.268, 0.004, () => strap(k, [-0.135, 0], [0.135, 0], 0.024, { m: "plate" }));
          k.at(0, 0.285, 0.016, () => anchor(k, 0.21, "iron", { ring: "steel", t: 0.022 }));
        });
        k.at(0, 0.5, 0.02, () => (cornice(k, 0.27, 0.13, { m: "iron", h: 0.02 }), k.at(0, 0.02, 0, () => k.sides(0.26, 0.12, (q, i) => i !== 2 && merlons(k, i ? 2 : 4, q, 0.045)))));
      });
      // Drum towers either side of it.
      k.pair(() => k.at(0.27, 0, 0.2, () => {
        k.lathe([[0.122, 0], [0.105, 0.2], [0.105, 0.21]], 20, { m: "granite" });
        k.at(0, 0.21, 0, () => {
          facets(k, 12, 0.1, 0.1, 0.27, "plate", (q, top, l, i) => (i < 3 || i > 9) && (skin(k, q, top, l, 1, 2), k.at(0, 0.09, 0.004, () => i % 2 === 0 && slit(k, 0.024, 0.085))));
          for (const y of [0, 0.134, 0.268]) k.at(0, y, 0, () => k.hoop(0.107, 0.0065, { m: "iron", seg: 24 }));
          k.at(0, 0.268, 0, () => (k.lathe([[0.1, 0], [0.125, 0.022], [0.125, 0.034], [0, 0.034]], 20, { m: "iron" }), k.around(10, 0.114, () => k.at(0, 0.034, 0, () => (k.box(0.042, 0.04, 0.02, { m: "plate" }), k.at(0, 0.04, 0, () => k.box(0.047, 0.007, 0.026, { m: "steel", b: 0 })))))));
        });
      }));
      // Crane.
      k.at(-0.205, 0.45, 0.06, () => {
        k.drum(0.05, 0.03, 14, { m: "iron" });
        k.at(0, 0.02, 0, () => k.box(0.03, 0.3, 0.03, { m: "timber" }));
        const foot: V3 = [-0.012, 0.08, 0.09], tip: V3 = [-0.18, 0.42, 0.09];
        for (const z of [-0.014, 0.014]) k.at(0, 0, z - 0.09, () => beam(k, foot, tip, 0.009, 0.014, "plate"));
        for (let i = 1; i < 9; i++) k.at(foot[0] + ((tip[0] - foot[0]) * i) / 9, foot[1] + ((tip[1] - foot[1]) * i) / 9, 0, () => k.turn(0, 0, 26, () => k.box(0.007, 0.007, 0.034, { m: "steel", b: 0 })));
        k.tube([[0, 0.315, 0], [-0.18, 0.415, 0]], 0.0045, { m: "steel", sides: 5 });
        k.tube([[0, 0.315, 0], [0.09, 0.02, 0]], 0.0045, { m: "steel", sides: 5 });
        k.at(-0.18, 0.412, 0, () => k.turn(90, 0, 0, () => k.at(0, -0.009, 0, () => k.drum(0.02, 0.018, 14, { m: "steel" }))));
        k.at(0.03, 0.05, 0, () => k.turn(90, 0, 0, () => k.at(0, -0.022, 0, () => k.drum(0.024, 0.044, 12, { m: "timber" }))));
      });
      // Girders lean out and take hold of the frame's posts.
      k.pair(() => { for (const [z, wall, post] of [[1, 0.24, 0.468], [-1, -0.2, -0.368]] as const) {
        for (const [y, foot] of [[0.42, 0.24], [0.26, 0.075]] as const) {
          const a: V3 = [0.325, y, wall], b: V3 = [0.452, foot, post - z * 0.016];
          beam(k, a, b, 0.014, 0.04);
          for (const s of [1, -1]) beam(k, [a[0], y + s * 0.02, a[2]], [b[0], foot + s * 0.02, b[2]], 0.034, 0.008, "iron");
          k.at(0.468, foot - 0.032, post, () => (k.drum(0.022, 0.064, 12, { m: "iron" }), [0.008, 0.05].forEach((h) => k.at(0, h, 0, () => k.hoop(0.0215, 0.003, { m: "steel", seg: 12, sides: 4 })))));
        }
      } });
    });
    k.pair((s) => {
      k.at(0.3, FLOOR, 0.345, () => winch(k));
      k.moving(s > 0 ? "right" : "left", () => k.at(0.3, -0.352, 0.385, () => (k.gear(0.082, 22, 0.014, { m: "steel", spokes: 6 }), k.turn(90, 0, 0, () => k.drum(0.012, 0.014, 8, { m: "brass" })))));
      k.chain([0.325, -0.33, 0.335], [0.438, -0.205, 0.385], { m: "iron", link: 0.042, sag: 0.015 });
    });
    k.moving("hook", () => {
      k.chain([-0.385, 0.4, 0.01], [-0.385, 0.215, 0.01], { m: "iron", link: 0.028 });
      k.at(-0.385, 0.072, 0.01, () => anchor(k, 0.15, "steel", { ring: "iron", t: 0.014 }));
    });
    k.pair(() => k.at(0.155, FLOOR, 0.36, () => (k.column(0.007, 0.12, { m: "iron", seg: 6 }), k.at(0, 0.12, 0, () => k.lantern(0.016, { frame: "iron", glass: "blue" })))));
  },
};

// ---- 4 ----

const citadel: Model = {
  mats: irons(4, "iron", "pane", "gold", "dark"),
  parts: {
    left: { at: [-0.335, -0.36, 0.37], axis: [0, 0, 1], spin: 0.04 },
    right: { at: [0.335, -0.36, 0.37], axis: [0, 0, 1], spin: -0.04 },
  },
  build(k) {
    cage(k, 4);
    k.at(0, FLOOR, -0.05, () => {
      k.scale(1.14, 1, 1, () => {
        facets(k, 8, 0.365, 0.315, 0.2, "plate", (q, top, l, i) => {
          skin(k, q, top, l, 3, 2, { bare: i > 2 && i < 6 });
          k.pair(() => strap(k, [q / 2 - 0.004, 0], [top / 2 - 0.004, l], 0.026));
          if (i) k.at(0, 0.075, 0.005, () => k.row(2, q * 0.5, () => slit(k, 0.022, 0.07)));
        });
        k.at(0, 0.198, 0, () => {
          k.lathe([[0, 0], [0.352, 0], [0.352, 0.014], [0, 0.014]], 8, { m: "iron", from: 22.5 });
          k.around(8, 0.312, () => k.at(0, 0.014, 0, () => merlons(k, 5, 0.255, 0.034, "plate", 0.018)));
        });
        k.at(0, 0.2, 0, () => {
          facets(k, 8, 0.24, 0.215, 0.27, "plate", (q, top, l, i) => {
            skin(k, q, top, l, 2, 2, { bare: i > 2 && i < 6 });
            k.pair(() => strap(k, [q / 2 - 0.004, 0], [top / 2 - 0.004, l], 0.022));
            if (i) for (const y of [0.05, 0.165]) k.at(0, y, 0.005, () => k.row(2, q * 0.5, () => slit(k, 0.024, 0.07)));
          });
          k.at(0, 0.268, 0, () => {
            k.lathe([[0.2, 0], [0.245, 0.018], [0.245, 0.03], [0, 0.03]], 8, { m: "iron", from: 22.5 });
            k.around(8, 0.212, () => k.at(0, 0.03, 0, () => merlons(k, 4, 0.17, 0.03, "plate", 0.016)));
          });
        });
      });
      k.at(0, 0.49, 0, () => {
        facets(k, 8, 0.15, 0.14, 0.17, "plate", (q, top, l, i) => {
          k.pair(() => strap(k, [q / 2 - 0.003, 0], [top / 2 - 0.003, l], 0.018));
          k.at(0, 0.05, 0, () => k.row(2, q * 0.42, () => k.window(0.032, 0.085, { arch: true, frame: "iron", bars: [2, 3], t: 0.005 })));
          if (i < 3 || i > 5) k.at(0, 0.02, 0, () => k.row(4, q * 0.7, () => rivet(k, 0.004)));
        });
        k.at(0, 0.168, 0, () => {
          k.lathe([[0.14, 0], [0.18, 0.016], [0.18, 0.026], [0.168, 0.03], [0, 0.03]], 24, { m: "gold" });
          k.at(0, 0.03, 0, () => {
            k.lathe([[0.158, 0], [0.152, 0.03], [0.13, 0.058], [0.095, 0.082], [0.05, 0.096], [0.045, 0.1]], 24, { m: "plate" });
            k.around(12, 0, (i) => k.tube([[0, 0.001, 0.16], [0, 0.03, 0.154], [0, 0.058, 0.132], [0, 0.082, 0.097], [0, 0.097, 0.05]], 0.0042, { m: i % 3 ? "iron" : "gold", sides: 5 }));
            k.at(0, 0.096, 0, () => beacon(k, 0.042, 0.108));
          });
        });
      });
      // Corner turrets.
      k.pair(() => { for (const z of [0.2, -0.2]) k.at(0.315, 0, z, () => {
        k.lathe([[0.095, 0], [0.078, 0.12], [0.074, 0.46]], 18, { m: "plate" });
        for (const y of [0.115, 0.235, 0.345]) k.at(0, y, 0, () => (k.hoop(0.0775, 0.0055, { m: "iron", seg: 20, sides: 5 }), z > 0 && k.around(7, 0.083, () => rivet(k, 0.0045), -90, 180)));
        for (const y of [0.145, 0.262]) k.at(0, y, 0, () => k.around(z > 0 ? 5 : 3, 0.0762, () => slit(k, 0.02, 0.062), -72, 144));
        k.at(0, 0.45, 0, () => {
          k.lathe([[0.074, -0.03], [0.096, 0], [0.096, 0.014], [0, 0.014]], 18, { m: "iron" });
          k.around(9, 0.087, () => k.at(0, 0.014, 0, () => k.box(0.036, 0.026, 0.014, { m: "plate" })));
          k.at(0, 0.014, 0, () => k.lathe([[0.07, 0], [0.068, 0.03], [0.056, 0.052], [0.034, 0.066]], 18, { m: "plate" }));
          k.at(0, 0.074, 0, () => beacon(k, 0.03, 0.095));
        });
      }); });
      // Gate under the crown of the anchor.
      k.at(0, 0, 0.36, () => {
        k.at(0, 0, 0.012, () => gateway(k, [0.1, 0.115], [0.19, 0.155], 0.05, "iron", "steel", 0.016));
        k.at(0, 0, 0.003, () => k.window(0.1, 0.12, { bars: [4, 4], t: 0.004, frame: "dark" }));
        k.at(0, 0.155, 0.012, () => k.box(0.21, 0.014, 0.065, { m: "steel" }));
      });
      k.at(0, 0.165, 0.355, () => anchor(k, 0.5, "steel", { ring: "gold", t: 0.045 }));
      k.at(0, 0.6, 0.15, () => k.box(0.075, 0.05, 0.4, { m: "iron" }));
      // Great chains to every corner of the frame.
      k.pair(() => { for (const s of [1, -1]) {
        const z = s > 0 ? 0.435 : -0.335;
        k.chain(s > 0 ? [0.07, 0.6, 0.33] : [0.1, 0.56, -0.17], [0.44, 0.895, z], { m: "iron", link: 0.075 });
        k.chain(s > 0 ? [0.12, 0.33, 0.33] : [0.2, 0.33, -0.22], [0.44, 0.03, z], { m: "iron", link: 0.075 });
        for (const y of [0.008, 0.876]) k.at(0.446, y, z, () => (k.box(0.05, 0.035, 0.05, { m: "iron" }), k.at(-0.015, 0.017, 0.026, () => rivet(k, 0.009))));
      } });
    });
    k.pair((s) => k.moving(s > 0 ? "right" : "left", () => k.at(0.335, -0.36, 0.37, () => k.gear(0.075, 20, 0.016, { m: "gold", spokes: 6 }))));
    k.pair(() => k.at(0.335, FLOOR, 0.355, () => { for (const x of [0.03, -0.03]) beam(k, [x, 0, 0], [x * 0.2, 0.105, 0], 0.012, 0.012, "iron"); k.at(0, 0.102, -0.06, () => k.turn(90, 0, 0, () => k.drum(0.01, 0.09, 8, { m: "steel" }))); }));
  },
};

// ---- 5 ----

/** Letters nobody can read any more: strokes on a 2 by 4 grid. */
const RUNES: readonly (readonly [number, number, number, number])[][] = [
  [[0, 0, 0, 4], [0, 4, 2, 3], [0, 2, 2, 1]], [[1, 0, 1, 4], [0, 3, 2, 3], [0, 1, 2, 2]], [[0, 0, 2, 4], [2, 0, 0, 4], [0, 2, 2, 2]],
  [[0, 0, 0, 4], [2, 0, 2, 4], [0, 3, 2, 1]], [[1, 0, 1, 4], [1, 4, 2, 3], [1, 2, 0, 1]], [[0, 0, 0, 3], [0, 3, 2, 4], [2, 4, 2, 1], [0, 1, 2, 1]],
];
function rune(k: Kit, i: number, u: number) {
  for (const [a, b, c, d] of RUNES[i % RUNES.length]!) {
    const l = Math.hypot(c - a, d - b) * u;
    k.at((a - 1) * u, b * u, 0, () => k.turn(0, 0, (Math.atan2(d - b, c - a) * 180) / Math.PI - 90, () => k.box(u * 0.36, l, 0.006, { m: "rune", b: 0 })));
  }
}
/** Runs of wall climbing round the needle's foot, a turret at every fourth step. */
function winding(k: Kit) {
  const n = 25;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), out = 0.325 - t * 0.115, h = 0.085 + t * 0.21, w = 0.1 - t * 0.012;
    k.turn(0, 38 + t * 560, 0, () => k.at(0, 0, out, () => {
      if (i % 4 === 0) {
        k.lathe([[0.05, 0], [0.042, 0.05], [0.04, h + 0.05]], 14, { m: "plate" });
        for (const y of [h * 0.5, h]) k.at(0, y, 0, () => (k.hoop(0.042, 0.004, { m: "gold", seg: 14, sides: 5 }), k.at(0, 0.012, 0, () => k.around(3, 0.0405, () => slit(k, 0.013, 0.032), -60, 120))));
        k.at(0, h + 0.05, 0, () => {
          k.lathe([[0.04, 0], [0.052, 0.01], [0.052, 0.016], [0, 0.016]], 14, { m: "iron" });
          k.at(0, 0.016, 0, () => k.spire(0.05, 0.075, { m: "plate", tile: 0.019, seg: 14, flare: 0.4 }));
          k.at(0, 0.086, 0, () => k.lathe([[0.006, 0], [0.004, 0.008], [0.008, 0.015], [0, 0.036]], 8, { m: "gold" }));
        });
        return;
      }
      k.box(w, h, 0.08, { m: "granite", b: 0 });
      k.at(0, h - 0.05, 0.041, () => {
        k.box(w, 0.05, 0.008, { m: "plate", b: 0 });
        for (const y of [0.007, 0.043]) k.at(0, y, 0.004, () => k.row(4, w * 0.84, () => rivet(k, 0.0036)));
        k.at(0, 0.011, 0.004, () => k.row(2, w * 0.45, () => slit(k, 0.013, 0.026)));
      });
      if (h > 0.13) k.at(0, h - 0.105, 0.04, () => k.row(3, w * 0.62, () => k.window(0.017, 0.038, { arch: true, frame: "iron", bars: [2, 2], t: 0.0035 })));
      k.at(0, h, 0, () => (k.box(w + 0.006, 0.01, 0.098, { m: "iron", b: 0.002 }), k.at(0, 0.01, 0.038, () => k.row(3, w * 0.68, () => k.box(w * 0.2, 0.017, 0.014, { m: "plate", b: 0 })))));
    }));
  }
}
const needle: Model = {
  mats: { ...irons(5, "iron", "pane", "gold", "dark"), rune: { ...IRON.blue, g: 3.2 } },
  parts: {
    low: { at: [0, -0.02, 0], axis: [0, 1, 0], spin: 0.03 },
    high: { at: [0, 0.27, 0], axis: [0, 1, 0], spin: 0.03 },
    east: { at: [0.31, 0, 0], axis: [0, 1, 0], spin: -0.096 },
    west: { at: [-0.31, 0, 0], axis: [0, 1, 0], spin: -0.096 },
  },
  build(k) {
    cage(k, 5);
    const r = 0.142;
    k.at(0, FLOOR, 0, () => {
      k.lathe([[r, 0], [r, 0.915]], 36, { m: "plate" });
      for (const [y, s] of [[0, 1], [0.916, -1]] as const) k.at(0, y, 0, () => k.scale(1, s, 1, () => {
        k.lathe([[0, 0], [0.235, 0], [0.235, 0.014], [0.2, 0.02], [0.178, 0.03], [0.172, 0.05], [0.18, 0.055], [0.18, 0.066], [0.165, 0.072], [0.156, 0.092], [0.164, 0.096], [0.164, 0.104], [r, 0.112]], 36, { m: "gold" });
        k.around(16, 0.216, () => k.at(0, 0.014, 0, () => stud(k, 0.012)));
      }));
      // Gold wound round it, and the writing between.
      for (const s of [0, 180]) k.tube(Array.from({ length: 73 }, (_, i) => { const a = (i / 72) * Math.PI * 3 + (s * Math.PI) / 180; return [Math.sin(a) * r, 0.12 + (i / 72) * 0.68, Math.cos(a) * r] as const; }), 0.0065, { m: "gold", sides: 5 });
      for (let j = 0; j < 7; j++) k.at(0, 0.3 + j * 0.0745, 0, () => k.around(10, r + 0.001, (i) => rune(k, i * 5 + j * 7, 0.0145), j % 2 ? 18 : 0));
      k.scale(1.12, 1, 1, () => winding(k));
      // Gatehouse, with the anchor in gold.
      k.at(0, 0, 0.33, () => {
        k.at(0, 0, -0.03, () => k.box(0.17, 0.28, 0.06, { m: "granite", b: 0 }));
        k.at(0, 0, 0.02, () => gateway(k, [0.075, 0.1], [0.17, 0.28], 0.04, "granite", "steel", 0.014));
        k.at(0, 0, 0.003, () => k.window(0.075, 0.105, { bars: [4, 5], t: 0.003, frame: "dark" }));
        k.at(0, 0, 0.04, () => {
          k.pair(() => strap(k, [0.075, 0], [0.075, 0.28], 0.02, { m: "plate", gap: 0.025 }));
          k.at(0, 0.122, 0.008, () => anchor(k, 0.15, "gold", { t: 0.014 }));
        });
        k.at(0, 0.28, 0, () => (cornice(k, 0.17, 0.08, { m: "iron", h: 0.014 }), k.at(0, 0.014, 0.036, () => merlons(k, 5, 0.18, 0.026, "plate", 0.014))));
        k.pair(() => k.at(0.105, 0, 0.045, () => (k.column(0.005, 0.07, { m: "gold", seg: 6 }), k.at(0, 0.07, 0, () => k.lantern(0.012, { frame: "gold", glass: "blue" })))));
      });
    });
    // Collars that turn, each over a clamp that does not.
    for (const [name, y, R] of [["low", -0.02, 0.24], ["high", 0.27, 0.24]] as const) {
      k.at(0, y - 0.05, 0, () => {
        k.lathe([[r, 0], [0.162, 0.004], [0.169, 0.01], [0.169, 0.03], [0.155, 0.036], [r, 0.036]], 36, { m: "iron" });
        k.around(10, 0.167, () => (k.box(0.032, 0.04, 0.026, { m: "steel", b: 0.004 }), k.at(0, 0.02, 0.013, () => rivet(k, 0.007, "gold"))), 18);
      });
      k.moving(name, () => k.at(0, y, 0, () => {
        k.turn(90, 0, 0, () => k.gear(R, 32, 0.028, { m: "gold", spokes: 8 }));
        k.at(0, 0.012, 0, () => k.lathe([[0.168, 0], [0.162, 0.014], [r, 0.017]], 36, { m: "iron" }));
        k.around(16, R * 0.87, (i) => k.at(0, 0.013, 0, () => (i % 2 ? k.lantern(0.013, { frame: "gold", glass: "blue" }) : stud(k, 0.0065))));
      }));
    }
    for (const [name, x] of [["east", 0.31], ["west", -0.31]] as const) k.moving(name, () => k.at(x, 0, 0, () => {
      k.at(0, FLOOR, 0, () => k.drum(0.011, 0.91, 10, { m: "steel" }));
      for (const y of [-0.02, 0.27]) k.at(0, y, 0, () => k.turn(90, 0, 0, () => k.gear(0.078, 10, 0.034, { m: "steel", spokes: 5 })));
      for (const y of [0.06, 0.12, 0.18, 0.38]) k.at(0, y, 0, () => k.lathe([[0.011, 0], [0.018, 0.004], [0.018, 0.014], [0.011, 0.018]], 10, { m: "gold" }));
    }));
    k.pair(() => k.at(0, 0.405, 0, () => {
      beam(k, [0.15, 0, 0], [0.305, 0, 0], 0.03, 0.018, "gold");
      k.at(0.31, -0.012, 0, () => k.drum(0.024, 0.024, 12, { m: "gold" }));
    }));
    // Chains hold the needle to all eight corners.
    k.pair(() => { for (const z of [1, -1]) {
      k.chain([0.12, 0.215, z * 0.13], [0.44, 0.43, z * 0.385], { m: "iron", link: 0.06 });
      k.chain([0.12, -0.07, z * 0.13], [0.44, -0.425, z * 0.385], { m: "iron", link: 0.06, sag: -0.015 });
      for (const y of [-0.452, 0.415]) k.at(0.444, y, z * 0.388, () => (k.box(0.044, 0.034, 0.04, { m: "iron" }), k.at(-0.012, 0.017, 0.02, () => rivet(k, 0.008))));
    } });
  },
};

export const ANCHOR: Model[] = [smithy, mooring, fort, citadel, needle];
