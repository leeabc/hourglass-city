/** 民居: homes, from a cottage to a whole town in a box. */
import type { Kit, Model } from "@leeabc/engine/kit";
import { awning, balcony, cage, chimney, cornice, dormer, FLOOR, flowerbox, ivy, paints, pot, quoins, timbers, tree } from "./parts.ts";

const cottage: Model = {
  mats: paints(1, "plaster", "timber", "roof", "frame", "door", "shutter", "pane", "leaf", "moss", "bloom"),
  build(k) {
    cage(k, 1);
    const w = 0.6, d = 0.5, low = 0.25, up = 0.21;
    k.at(-0.08, FLOOR, -0.06, () => {
      k.box(w + 0.02, 0.018, d + 0.02, { m: "stone" });
      k.box(w, low, d, { m: "stone" });
      quoins(k, w, d, low);
      k.at(0, 0, d / 2, () => {
        k.at(0.14, 0, 0, () => {
          k.door(0.095, 0.185, { arch: true });
          k.at(0, 0, 0.035, () => k.stairs(0.14, 0.022, 0.05, 2, { m: "stone" }));
          k.at(0.085, 0.14, 0.012, () => k.lantern(0.012, { frame: "trim" }));
        });
        k.at(-0.12, 0.075, 0, () => (k.window(0.13, 0.115, { bars: [3, 2], t: 0.008, shutters: "shutter" }), flowerbox(k, 0.13, "leaf", "bloom")));
        k.at(0.265, 0, 0, () => ivy(k, 0.09, 0.42, 190));
      });
      k.sides(w, d, (_, s) => s > 0 && k.at(0, 0.08, 0, () => k.row(s === 2 ? 2 : 1, 0.26, () => k.window(0.085, 0.105, { bars: [2, 3], t: 0.007 }))));
      // The upper floor leans out over the lower one on carved beam ends.
      k.at(0, low, 0.012, () => {
        const W = w + 0.05, D = d + 0.07;
        k.sides(w, d, (q) => k.row(Math.round(q / 0.06), q, () => k.at(0, -0.016, 0.018, () => k.box(0.014, 0.018, 0.05, { m: "timber", b: 0.003 }))));
        k.box(W, up, D, { m: "plaster" });
        k.sides(W, D, (q, s) => {
          timbers(k, q, up, s % 2 ? 4 : 5);
          if (s === 0) k.row(2, 0.26, () => k.at(0, 0.05, 0, () => (k.window(0.092, 0.115, { bars: [2, 3], t: 0.007 }), flowerbox(k, 0.1, "leaf", "bloom"))));
          else k.at(0, 0.055, 0, () => k.window(0.08, 0.1, { bars: [2, 3], t: 0.007 }));
        });
        k.at(0, up, 0, () => {
          k.gable(W, 0.3, D, { roof: "roof", wall: "plaster", ridge: "timber", over: 0.035, tile: 0.034 });
          k.pair((side) => k.at(W / 2, 0, 0, () => k.turn(0, 90, 0, () => k.at(0, 0.055, 0, () => (k.window(0.065, 0.085, { arch: true, bars: [2, 2], t: 0.006 }), side > 0 && k.at(0, 0.13, 0, () => k.box(0.012, 0.05, 0.01, { m: "timber" })))))));
          k.at(-0.09, 0.09, 0.185, () => dormer(k, 0.105, "plaster", "roof", 0.085));
          k.at(0.17, 0.1, -0.1, () => chimney(k, 0.245, "stone", 0.062));
        });
      });
      k.at(0.05, 0, d / 2 + 0.115, () => k.rail(0.56, 0.055, { m: "timber", n: 18, top: 0.007 }));
      k.at(-0.26, 0, d / 2 + 0.07, () => k.leaves(0.04, 150, { m: "leaf", size: 0.017 }));
      k.at(-0.18, 0, d / 2 + 0.075, () => k.leaves(0.03, 90, { m: "bloom", size: 0.014 }));
    });
    k.at(0.34, FLOOR, 0.05, () => tree(k, 0.4));
    k.at(0.38, FLOOR, 0.3, () => (k.drum(0.034, 0.07, 14, { m: "timber" }), [0.014, 0.05].forEach((y) => k.at(0, y, 0, () => k.hoop(0.035, 0.0025, { m: "trim", seg: 14, sides: 4 })))));
    k.at(0.34, FLOOR, -0.28, () => k.row(4, 0.12, () => k.turn(90, 0, 0, () => k.drum(0.019, 0.16, 8, { m: "timber" }))));
  },
};

/** One narrow house of a row, its front on z = d/2. */
function narrow(k: Kit, w: number, h: number, d: number, wall: string, roof: string, o: { stepped?: boolean; bay?: boolean; peak?: number }) {
  const peak = o.peak ?? 0.2, floors = Math.round(h / 0.165), fh = h / floors;
  k.box(w, h, d, { m: wall });
  k.box(w + 0.008, 0.02, d + 0.008, { m: "stone" });
  k.at(0, h, 0, () => k.gable(w, peak, d, { roof, wall, over: 0.01, along: true, ridge: roof, tile: 0.03 }));
  if (o.stepped) for (const z of [d / 2 - 0.006, -d / 2 + 0.006]) for (let i = 0; i < 6; i++) k.pair(() => k.at((w / 2) * (1 - i / 6) - w / 24, h - 0.004, z, () => (k.box(w / 12 + 0.006, 0.028 + (i * peak) / 6, 0.026, { m: wall }), k.at(0, 0.028 + (i * peak) / 6, 0, () => k.box(w / 12 + 0.012, 0.008, 0.034, { m: "stone", b: 0.002 })))));
  k.at(0, 0, d / 2, () => {
    for (let f = 0; f < floors; f++) k.at(0, f * fh, 0, () => {
      if (!f) {
        k.at(-w * 0.22, 0, 0, () => (k.door(0.062, 0.13, { arch: true }), k.at(0, 0, 0.018, () => k.box(0.09, 0.01, 0.03, { m: "stone" }))));
        k.at(w * 0.2, 0.04, 0, () => k.window(0.085, 0.09, { bars: [3, 2], t: 0.006 }));
        return void k.at(w * 0.2, 0.142, 0, () => awning(k, 0.11, 0.05, "door", "frame"));
      }
      k.at(0, -0.006, 0.002, () => k.box(w, 0.009, 0.012, { m: "stone", b: 0.002 }));
      if (o.bay) return void k.at(0, 0.022, 0, () => {
        k.at(0, -0.014, 0.018, () => k.box(w * 0.66, fh * 0.88, 0.042, { m: "frame" }));
        k.at(0, 0.006, 0.04, () => k.window(w * 0.54, fh * 0.62, { bars: [4, 3], t: 0.005 }));
        k.at(0, fh * 0.8, 0.018, () => k.box(w * 0.72, 0.012, 0.054, { m: roof, b: 0.003 }));
      });
      k.row(2, w * 0.46, () => k.at(0, 0.034, 0, () => (k.window(w * 0.24, fh * 0.62, { bars: [2, 3], t: 0.006, arch: f === floors - 1 }), flowerbox(k, w * 0.26, "leaf", "bloom"))));
    });
    k.at(0, h + 0.045, 0, () => k.window(0.045, 0.06, { arch: true, bars: [2, 2], t: 0.005 }));
    // Hoisting beam under the gable.
    k.at(0, h + peak * 0.72, 0.022, () => (k.box(0.01, 0.01, 0.06, { m: "timber", b: 0.002 }), k.at(0, -0.02, 0.024, () => k.hoop(0.006, 0.0018, { m: "trim", seg: 8, sides: 4 }))));
  });
  k.at(0, 0, -d / 2, () => k.turn(0, 180, 0, () => { for (let f = 0; f < floors; f++) k.at(0, f * fh + 0.04, 0, () => k.row(2, w * 0.46, () => k.window(w * 0.22, fh * 0.55, { bars: [2, 3], t: 0.006 }))); }));
}
const terrace: Model = {
  mats: paints(2, "brick", "plaster", "ochre", "timber", "roof", "slate", "frame", "door", "pane", "leaf", "bloom"),
  build(k) {
    cage(k, 2);
    k.at(0, FLOOR, -0.08, () => {
      k.at(-0.29, 0, 0, () => narrow(k, 0.27, 0.5, 0.52, "brick", "slate", { stepped: true, peak: 0.22 }));
      k.at(-0.015, 0, 0.025, () => narrow(k, 0.275, 0.62, 0.52, "plaster", "roof", { bay: true, peak: 0.21 }));
      k.at(0.275, 0, -0.012, () => narrow(k, 0.295, 0.47, 0.52, "ochre", "slate", { stepped: true, peak: 0.24 }));
      k.at(-0.36, 0.56, -0.1, () => chimney(k, 0.19));
      k.at(0.07, 0.68, -0.12, () => chimney(k, 0.17));
      k.at(0.35, 0.54, -0.12, () => chimney(k, 0.19));
    });
    // Washing hung over the pavement between two poles.
    const line = (t: number) => [-0.42 + t * 0.56, -0.18 - Math.sin(t * Math.PI) * 0.03, 0.34] as const;
    k.tube(Array.from({ length: 9 }, (_, i) => line(i / 8)), 0.0025, { m: "trim", sides: 4 });
    for (const t of [0, 1]) k.at(line(t)[0], FLOOR, 0.34, () => k.box(0.009, 0.29, 0.009, { m: "timber" }));
    for (let i = 0; i < 7; i++) k.at(line((i + 1) / 8)[0], line((i + 1) / 8)[1] - 0.06, 0.34, () => k.box(0.044, 0.058, 0.003, { m: i % 3 ? "frame" : "door", b: 0.001 }));
    k.at(0.39, FLOOR, 0.33, () => pot(k, 0.024));
    k.at(0.33, FLOOR, 0.35, () => pot(k, 0.018, "bloom"));
    k.at(0.22, FLOOR, 0.35, () => (k.column(0.006, 0.23, { m: "trim", seg: 6 }), k.at(0, 0.23, 0, () => k.lantern(0.02, { frame: "trim" }))));
    k.at(-0.4, FLOOR, 0.27, () => (k.box(0.05, 0.04, 0.05, { m: "timber" }), k.at(0.015, 0.04, 0, () => k.turn(0, 20, 0, () => k.box(0.036, 0.032, 0.036, { m: "timber" })))));
  },
};

const manor: Model = {
  mats: paints(3, "plaster", "timber", "slate", "frame", "door", "pane", "leaf", "bloom", "copper", "iron"),
  build(k) {
    cage(k, 3);
    k.at(0, FLOOR, 0, () => {
      const front = (n: number, w: number, y: number, arch: boolean, tall = 0.115) => k.at(0, y, 0, () => k.row(n, w, () => k.window(0.052, tall, { arch, bars: [2, 4], t: 0.0055 })));
      const wing = (w: number, h: number, d: number) => {
        k.box(w + 0.016, 0.03, d + 0.016, { m: "stone" });
        k.box(w, h, d, { m: "plaster" });
        quoins(k, w, d, h);
        k.at(0, h * 0.5, 0, () => k.box(w + 0.014, 0.01, d + 0.014, { m: "stone", b: 0.002 }));
        k.at(0, h - 0.018, 0, () => cornice(k, w, d, { dentils: true }));
      };
      k.at(0, 0, -0.17, () => {
        wing(0.86, 0.53, 0.38);
        k.at(0, 0, 0.19, () => (front(5, 0.4, 0.33, true, 0.14), k.at(0, 0.32, 0, () => balcony(k, 0.12, 0.04))));
        k.sides(0.86, 0.38, (q, i) => i !== 0 && [0.09, 0.32].forEach((y) => front(i === 2 ? 8 : 3, q * 0.76, y, y > 0.2, 0.13)));
        k.at(0, 0.53, 0, () => k.hip(0.86, 0.24, 0.38, { roof: "slate", top: 0.06, tile: 0.032, over: 0.018 }));
        k.pair(() => k.at(0.16, 0.6, 0.12, () => dormer(k, 0.08, "plaster", "slate", 0.075)));
        k.at(0, 0.6, 0.12, () => dormer(k, 0.1, "plaster", "slate", 0.095));
        k.pair(() => k.at(0.33, 0.6, -0.04, () => chimney(k, 0.24, "plaster", 0.055)));
        k.at(0, 0.77, 0, () => k.pair(() => k.rail(0.4, 0.03, { m: "iron", n: 30, top: 0.004 })));
      });
      k.pair(() => k.at(0.315, 0, 0.19, () => {
        wing(0.23, 0.42, 0.36);
        k.at(0, 0, 0.18, () => (front(2, 0.1, 0.25, true, 0.125), front(2, 0.1, 0.07, false)));
        k.sides(0.23, 0.36, (_, i) => i % 2 && (front(3, 0.24, 0.25, true, 0.125), front(3, 0.24, 0.07, false)));
        k.at(0, 0.42, 0, () => (k.hip(0.23, 0.17, 0.36, { roof: "slate", top: 0.02, tile: 0.032, over: 0.016 }), k.at(0, 0.165, 0, () => k.lathe([[0.012, 0], [0.006, 0.012], [0.01, 0.022], [0.002, 0.05], [0, 0.052]], 8, { m: "brass" }))));
      }));
      // Arcade and terrace along the back of the courtyard.
      k.at(0, 0, 0.065, () => {
        k.row(5, 0.36, () => k.column(0.011, 0.225, { m: "stone" }));
        k.at(0, 0.225, 0, () => (cornice(k, 0.4, 0.08), k.at(0, 0.016, 0.038, () => k.rail(0.4, 0.042, { m: "stone", n: 17, top: 0.008 }))));
      });
      k.at(0, 0, 0.02, () => k.door(0.085, 0.17, { arch: true }));
      k.at(0, 0, 0.23, () => {
        k.lathe([[0, 0], [0.085, 0], [0.085, 0.024], [0.092, 0.028], [0.092, 0.034], [0.074, 0.034], [0.07, 0.018], [0, 0.018]], 24, { m: "stone" });
        k.column(0.011, 0.085, { m: "stone" });
        k.at(0, 0.085, 0, () => k.lathe([[0, 0], [0.012, 0], [0.042, 0.016], [0.044, 0.02], [0.036, 0.02], [0, 0.012]], 16, { m: "copper" }));
        k.at(0, 0.095, 0, () => k.lathe([[0.01, 0], [0.005, 0.016], [0.009, 0.026], [0, 0.036]], 8, { m: "brass" }));
      });
      k.pair(() => k.at(0.135, 0, 0.34, () => (k.box(0.05, 0.034, 0.05, { m: "stone" }), k.at(0, 0.03, 0, () => k.leaves(0.032, 150, { m: "leaf", size: 0.015, squash: 1.9 })))));
      k.pair(() => k.at(0.135, 0, 0.14, () => k.leaves(0.028, 90, { m: "bloom", size: 0.013 })));
      k.at(0, 0, 0.395, () => k.pair(() => k.at(0.3, 0, 0, () => k.rail(0.3, 0.05, { m: "brass", n: 24, top: 0.005 }))));
      k.pair(() => k.at(0.12, 0, 0.395, () => (k.box(0.024, 0.075, 0.024, { m: "stone" }), k.at(0, 0.075, 0, () => k.lantern(0.012)))));
    });
  },
};

const tower: Model = {
  mats: paints(4, "plaster", "ochre", "copper", "frame", "door", "pane", "leaf", "iron", "bloom"),
  build(k) {
    cage(k, 4);
    k.at(0, FLOOR, 0, () => {
      const floors = 7, h = 0.68, fh = h / floors, w = 0.7, d = 0.62;
      k.box(0.8, 0.026, 0.72, { m: "stone", b: 0.006 });
      k.at(0, 0.026, 0, () => k.box(0.77, 0.022, 0.69, { m: "stone", b: 0.004 }));
      k.at(0, 0.048, 0, () => {
        k.box(w, h, d, { m: "plaster" });
        // Four round towers bind the corners of the block.
        for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.335, 0, z * 0.295, () => {
          k.drum(0.078, h + 0.02, 20, { m: "ochre" });
          for (let f = 0; f < floors; f++) k.at(0, f * fh, 0, () => {
            k.at(0, fh - 0.006, 0, () => k.hoop(0.0795, 0.004, { m: "stone", seg: 20, sides: 4 }));
            k.around(4, 0.0775, () => k.at(0, 0.02, 0, () => k.window(0.027, 0.06, { arch: true, bars: [2, 2], t: 0.004 })), x > 0 ? (z > 0 ? -30 : 60) : z > 0 ? -120 : 150, 150);
          });
          k.at(0, h + 0.02, 0, () => {
            k.lathe([[0.088, 0], [0.088, 0.008], [0.08, 0.012]], 20, { m: "stone" });
            k.spire(0.092, 0.135, { m: "copper", tile: 0.024, flare: 0.55 });
            k.at(0, 0.128, 0, () => k.lathe([[0.007, 0], [0.004, 0.01], [0.008, 0.018], [0.001, 0.042], [0, 0.043]], 8, { m: "brass" }));
          });
        });
        for (let f = 0; f < floors; f++) k.at(0, f * fh, 0, () => k.sides(w, d, (q, i) => {
          k.at(0, fh - 0.007, 0.003, () => k.box(q - 0.12, 0.008, 0.012, { m: "stone", b: 0.0015 }));
          if (!f && i === 0) {
            k.door(0.085, 0.09, { arch: true });
            k.at(0, 0.088, 0, () => awning(k, 0.13, 0.05, "door", "frame"));
            return void k.pair(() => k.at(0.135, 0.016, 0, () => k.window(0.1, 0.066, { bars: [4, 1], t: 0.005 })));
          }
          const bay = i % 2 === 0 && f % 2 === 1;
          k.row(i % 2 ? 5 : 6, q - 0.24, (j) => {
            if (bay && (j === 2 || j === 3)) return;
            k.at(0, 0.02, 0, () => k.window(0.04, 0.064, { bars: [2, 3], t: 0.0045, arch: f === floors - 1 }));
            if (!bay && f && f < 6 && (j + f) % 3 === 0) k.at(0, 0.018, 0, () => balcony(k, 0.055, 0.026));
          });
          if (bay) k.at(0, 0.008, 0.018, () => {
            k.at(0, 0, 0.002, () => k.box(0.15, 0.01, 0.05, { m: "stone", b: 0.002 }));
            k.at(0, 0.01, -0.002, () => (k.box(0.125, 0.074, 0.036, { m: "frame" }), k.at(0, 0.005, 0.018, () => k.window(0.11, 0.06, { bars: [5, 2], t: 0.004 }))));
            k.at(0, 0.01, 0.025, () => k.rail(0.15, 0.024, { m: "iron", n: 14, top: 0.0035 }));
          });
        }));
        k.at(0, h, 0, () => {
          cornice(k, w, d, { h: 0.02, dentils: true });
          k.at(0, 0.02, 0, () => {
            k.sides(0.52, 0.56, (q) => k.rail(q, 0.028, { m: "stone", n: 15, top: 0.005 }));
            // A garden on the roof, round a copper dome.
            k.drum(0.135, 0.026, 24, { m: "stone" });
            k.at(0, 0.026, 0, () => {
              k.around(10, 0.108, () => k.column(0.0055, 0.056, { m: "frame", seg: 6 }));
              k.drum(0.06, 0.05, 12, { m: "glow" });
              k.at(0, 0.056, 0, () => (k.lathe([[0.128, 0], [0.126, 0.01], [0.12, 0.012], [0.108, 0.034], [0.08, 0.054], [0.04, 0.066], [0.012, 0.07], [0.01, 0.08], [0.003, 0.086], [0, 0.112]], 24, { m: "copper" }), k.around(12, 0.0, () => k.tube([[0, 0.012, 0.121], [0, 0.035, 0.109], [0, 0.055, 0.081], [0, 0.068, 0.04]], 0.0022, { m: "brass", sides: 4 }))));
            });
            for (const x of [1, -1]) for (const z of [0.17, -0.17]) k.at(x * 0.17, 0, z, () => k.leaves(0.03, 90, { m: x * z > 0 ? "leaf" : "bloom", size: 0.014 }));
          });
        });
      });
      k.pair(() => k.at(0.08, 0.048, 0.335, () => k.lantern(0.013)));
      k.pair(() => k.at(0.21, 0.048, 0.345, () => k.leaves(0.022, 60, { m: "leaf", size: 0.012 })));
    });
  },
};

const lights: Model = {
  mats: paints(5, "plaster", "ochre", "brick", "copper", "roof", "slate", "frame", "pane", "leaf", "gold"),
  parts: { star: { at: [0, 0.36, 0], axis: [0, 1, 0], spin: 0.06, bob: 0.008 } },
  build(k) {
    cage(k, 5);
    // A hill of houses climbing over one another towards a lantern dome.
    const walls = ["plaster", "ochre", "brick", "plaster"], roofs = ["roof", "slate", "roof", "copper"];
    const home = (w: number, h: number, d: number, i: number) => {
      const wall = walls[i % 4]!, roof = roofs[(i * 7) % 4]!;
      k.box(w, h, d, { m: wall });
      k.at(0, h - 0.004, 0, () => (i % 3 ? k.gable(w, w * 0.62, d, { roof, wall, over: 0.008, tile: 0.02, along: i % 2 > 0 }) : k.hip(w, w * 0.55, d, { roof, over: 0.008, tile: 0.02 })));
      const floors = Math.max(1, Math.round(h / 0.07));
      for (let f = 0; f < floors; f++) k.at(0, 0, d / 2, () => {
        const n = Math.max(2, Math.round(w / 0.045));
        k.at(0, 0.014 + f * (h / floors), 0, () => k.row(n, w - 0.042, () => k.window(0.02, 0.038, { bars: [2, 2], t: 0.003, arch: (i + f) % 3 === 0 })));
        if (f && (i + f) % 2) k.at(0, 0.012 + f * (h / floors), 0, () => k.at(0, -0.006, 0.008, () => k.box(w * 0.9, 0.006, 0.016, { m: "stone", b: 0.001 })));
      });
      if (i % 2) k.at(w * 0.28, h + w * 0.2, 0, () => k.box(0.014, w * 0.45, 0.014, { m: "brick" }));
    };
    k.at(0, FLOOR, 0, () => {
      let i = 0;
      for (const t of [{ y: 0, r: 0.345, n: 13, h: 0.17 }, { y: 0.13, r: 0.255, n: 10, h: 0.2 }, { y: 0.3, r: 0.155, n: 7, h: 0.17 }]) {
        k.at(0, t.y - 0.02, 0, () => k.lathe([[0, 0], [t.r + 0.05, 0], [t.r + 0.03, t.h * 0.8], [0, t.h * 0.8]], 24, { m: "stone" }));
        for (let j = 0; j < t.n; j++) k.turn(0, (j / t.n) * 360 + t.y * 200, 0, () => k.at(0, t.y, t.r * (0.95 + k.jitter(0.04)), () => home(0.11 + k.rand() * 0.035, t.h * (0.8 + k.rand() * 0.5), 0.11, i++)));
        k.around(t.n, t.r + 0.045, () => k.at(0, t.y, 0, () => k.leaves(0.012, 16, { m: "leaf", size: 0.011 })), 12);
      }
      k.at(0, 0.44, 0, () => {
        k.drum(0.105, 0.125, 28, { m: "plaster" });
        k.around(12, 0.1045, () => (k.at(0, 0.026, 0, () => k.window(0.032, 0.08, { arch: true, bars: [2, 3], t: 0.004 })), k.at(0.0275, 0, 0, () => k.column(0.0045, 0.12, { m: "frame", seg: 6 }))));
        k.at(0, 0.125, 0, () => {
          k.lathe([[0.112, 0], [0.114, 0.008], [0.106, 0.012]], 28, { m: "gold" });
          k.lathe([[0.106, 0.01], [0.104, 0.034], [0.09, 0.06], [0.062, 0.082], [0.026, 0.094], [0, 0.096]], 28, { m: "copper" });
          k.around(12, 0, () => k.tube([[0, 0.012, 0.106], [0, 0.036, 0.104], [0, 0.061, 0.09], [0, 0.083, 0.062], [0, 0.095, 0.026]], 0.0024, { m: "gold", sides: 4 }));
        });
      });
      for (let j = 0; j < 10; j++) k.turn(0, j * 36 + 12, 0, () => k.at(0, 0, 0.415, () => (k.column(0.004, 0.05, { m: "trim", seg: 5 }), k.at(0, 0.05, 0, () => k.lantern(0.011)))));
    });
    k.moving("star", () => k.at(0, 0.315, 0, () => {
      k.ball(0.03, 14, { m: "glow" });
      k.at(0, 0.03, 0, () => {
        for (const [x, z] of [[24, 0], [-30, 40]] as const) k.turn(x, 0, z, () => k.hoop(0.058, 0.003, { m: "gold", seg: 28, sides: 5 }));
        k.around(6, 0.07, () => k.ball(0.005, 6, { m: "glow" }));
      });
    }));
  },
};

export const HOUSE: Model[] = [cottage, terrace, manor, tower, lights];
