/** 鐘樓: bells and the clocks that ring them, from a village bell to the great astronomical clock. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model, Part, V2, V3 } from "@leeabc/engine/kit";
import { cage, cornice, FLOOR, paints, pot, quoins } from "./parts.ts";

const BRONZE: Mat = { c: "#c4862f", t: T.metal, r: 0.24, m: 1 };
/** Shingles of old copper, green all over. */
const PATINA: Mat = { c: "#566f60", t: T.tile, r: 0.6, s: 1.4 };
/** White enamel with lamps behind it. */
const DIAL: Mat = { c: "#ecd9b0", t: T.glow, r: 0.3, g: 1 };
const ENAMEL: Mat = { c: "#1d3c5c", t: T.marble, r: 0.22, s: 2 };

/** Half an arch, from its springing at x = a to its crown, round or pointed. */
const haunch = (a: number, sharp: boolean): V2[] => Array.from({ length: 7 }, (_, i) => {
  const t = (i / 6) * (sharp ? Math.PI / 3 : Math.PI / 2);
  return sharp ? [a * (2 * Math.cos(t) - 1), 2 * a * Math.sin(t)] : [a * Math.cos(t), a * Math.sin(t)];
});
interface Arch { m: string; trim?: string; sharp?: boolean; r?: number }
/** Wall w by h by d with an arched opening one can see and build through; stands on the origin, d centred on z = 0. */
export function arch(k: Kit, w: number, h: number, d: number, open: number, spring: number, o: Arch) {
  const half = haunch(open / 2, !!o.sharp), r = o.r ?? 0.005;
  k.pair(() => {
    k.at((w + open) / 4, 0, 0, () => k.box((w - open) / 2, h, d, { m: o.m, b: 0.001 }));
    for (let i = 0; i < 6; i++) {
      const [x0, y0] = half[i]!, [x1, y1] = half[i + 1]!;
      k.prism([[x1, spring + y1], [x0, spring + y0], [x0, h], [x1, h]], d, { m: o.m, b: 0 });
    }
    if (o.trim) k.at(open / 2 + r, spring - r, 0, () => k.box(r * 3.4, r * 2, d + r * 2.4, { m: o.trim, b: 0.001 }));
  });
  if (!o.trim) return;
  for (const z of [d / 2, -d / 2]) k.tube([...half, ...half.slice(0, 6).reverse().map(([x, y]) => [-x, y] as const)].map(([x, y]) => [x * (1 + r / open), spring + y + r * 0.4, z] as const), r, { m: o.trim, sides: 5 });
  k.at(0, spring + half[6]![1] - r * 0.6, 0, () => k.box(r * 2.4, r * 3.4, d + r * 3, { m: o.trim, b: 0.001 }));
}
/** Four walls of arches round a w by w floor, open to the wind. */
function belfry(k: Kit, w: number, h: number, t: number, n: number, open: number, spring: number, o: Arch) {
  k.sides(w, w, (_, i) => k.at(0, 0, -t / 2, () => {
    const q = i % 2 ? w - 2 * t : w;
    k.row(n, q - q / n, () => arch(k, q / n, h, t, open, spring, o));
  }));
}
/** Turned finial of height h. */
export function finial(k: Kit, h: number, m = "brass") {
  k.lathe([[h * 0.2, 0], [h * 0.09, h * 0.14], [h * 0.07, h * 0.24], [h * 0.19, h * 0.36], [h * 0.2, h * 0.42], [h * 0.09, h * 0.54], [h * 0.03, h * 0.62], [0, h]], 8, { m });
}

/** Octagonal spire of sheet copper with rolled seams, hollowed by `flare`. */
export function needle(k: Kit, r: number, h: number, flare: number, o: { m: string; rib: string }) {
  const at = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [r * (1 - t * 0.97) * (1 - flare * Math.sin(t * Math.PI) * 0.55), t * h] as const; });
  k.lathe([[0, 0], [r * 1.04, 0], [r * 1.04, 0.004], ...at.slice(1)], 8, { m: o.m, from: 22.5 });
  k.around(8, 0, () => k.tube(at.map(([x, y]) => [0, y + 0.002, x] as const), r * 0.028, { m: o.rib, sides: 4, r2: r * 0.012 }), 22.5);
  for (const i of [1, 2, 3, 4, 6]) k.at(0, at[i]![1], 0, () => k.lathe([[at[i]![0] + 0.0012, 0], [at[i]![0] * 0.99 + 0.0012, 0.003]], 8, { m: o.rib, from: 22.5 }));
}

/** Bell with its headstock, hung to swing about an axle through the origin along x. */
function hung(k: Kit, r: number, seg: number) {
  k.at(0, -r * 0.12, 0, () => k.box(r * 1.5, r * 0.24, r * 0.26, { m: "timber", b: 0.003 }));
  k.pair(() => k.at(r * 0.36, -r * 0.24, 0, () => k.box(r * 0.09, r * 0.4, r * 0.3, { m: "trim", b: 0.001 })));
  k.at(0, -r * 1.85, 0, () => {
    k.lathe([[r * 0.88, 0], [r, r * 0.03], [r * 0.98, r * 0.12], [r * 0.88, r * 0.26], [r * 0.77, r * 0.46], [r * 0.68, r * 0.72], [r * 0.62, r], [r * 0.59, r * 1.2], [r * 0.54, r * 1.36], [r * 0.42, r * 1.47], [r * 0.2, r * 1.53], [r * 0.16, r * 1.7], [0, r * 1.7]], seg, { m: "bronze" });
    k.lathe([[0, r * 1.36], [r * 0.46, r * 1.2], [r * 0.6, r * 0.7], [r * 0.88, 0]], seg, { m: "bronze" });
    for (const [q, y] of [[0.93, 0.2], [0.72, 0.62], [0.615, 1.1]] as const) k.at(0, r * y, 0, () => k.hoop(r * q, r * 0.028, { m: "gold", seg, sides: 4 }));
    k.at(0, -r * 0.16, 0, () => (k.ball(r * 0.17, 8, { m: "trim" }), k.tube([[0, r * 0.2, 0], [0, r * 1.5, 0]], r * 0.045, { m: "trim", sides: 5 })));
  });
}

const HOURS = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
/** Raised Roman numeral, h tall, its foot at the origin. */
function numeral(k: Kit, text: string, h: number, m: string) {
  const wide = (c: string) => (c === "I" ? 0.26 : 0.6) * h, t = h * 0.13;
  let x = -[...text].reduce((s, c) => s + wide(c), 0) / 2;
  for (const c of text) {
    const w = wide(c);
    k.at(x + w / 2, 0, 0, () => {
      if (c === "I") k.box(t, h, t, { m, b: 0 });
      else for (const s of [1, -1]) k.at(0, c === "X" ? h / 2 : 0, 0, () => k.turn(0, 0, s * (c === "X" ? 24 : 13), () => k.at(0, c === "X" ? -h / 2 : 0, 0, () => k.box(s > 0 ? t : t * 0.6, h, t, { m, b: 0 }))));
    });
    x += w;
  }
}
/** Flat ring standing in the x, y plane, from radius a out to b, with its face at z. */
const annulus = (k: Kit, a: number, b: number, z: number, m: string, seg = 48) => k.turn(90, 0, 0, () => k.lathe([[b, 0], [b, z], [a, z], [a, 0]], seg, { m }));
const disc = (k: Kit, r: number, z: number, m: string, seg = 48) => k.turn(90, 0, 0, () => k.lathe([[r, 0], [r, z], [0, z]], seg, { m }));
/** `n` copies round a dial, clockwise from twelve, each with its own up pointing outward. */
const clockwise = (k: Kit, n: number, r: number, f: (i: number) => void) => {
  for (let i = 0; i < n; i++) k.turn(0, 0, (-360 * i) / n, () => k.at(0, r, 0, () => f(i)));
};
/** Clock face of radius R looking along +z: moulded bezel, minute track, numerals and a pierced rosette. */
function dial(k: Kit, R: number, marks: string) {
  k.turn(90, 0, 0, () => k.lathe([[R * 1.13, 0], [R * 1.13, 0.01], [R * 1.1, 0.018], [R * 1.05, 0.02], [R * 1.03, 0.014], [R, 0.012], [R, 0.004]], 56, { m: "brass" }));
  disc(k, R, 0.006, "dial", 56);
  annulus(k, R * 0.955, R * 0.968, 0.009, marks, 56);
  annulus(k, R * 0.89, R * 0.903, 0.009, marks, 56);
  annulus(k, R * 0.57, R * 0.59, 0.009, marks, 48);
  clockwise(k, 60, R * 0.9, (i) => k.at(0, 0, 0.007, () => k.box(i % 5 ? R * 0.012 : R * 0.035, R * 0.06, 0.003, { m: marks, b: 0 })));
  clockwise(k, 12, R * 0.64, (i) => k.at(0, 0, 0.008, () => numeral(k, HOURS[i]!, R * 0.21, marks)));
  // Pierced gilt petals fill the middle.
  clockwise(k, 12, 0, () => {
    k.tube([[0, R * 0.1, 0.008], [R * 0.05, R * 0.2, 0.008], [R * 0.072, R * 0.36, 0.008], [0, R * 0.55, 0.008], [-R * 0.072, R * 0.36, 0.008], [-R * 0.05, R * 0.2, 0.008]], R * 0.013, { m: "bronze", sides: 4, closed: true });
    k.at(0, R * 0.36, 0.006, () => k.prism([[-R * 0.028, 0], [0, -R * 0.07], [R * 0.028, 0], [0, R * 0.07]], 0.004, { m: "gold", b: 0 }));
  });
}
/** Clock hand from the hub to L, pointing at `deg` clockwise from twelve. */
function hand(k: Kit, L: number, deg: number, z: number, m = "iron") {
  k.at(0, 0, z, () => k.turn(0, 0, -deg, () => {
    k.prism([[-L * 0.035, -L * 0.2], [L * 0.035, -L * 0.2], [L * 0.028, L * 0.62], [-L * 0.028, L * 0.62]], 0.004, { m, b: 0 });
    k.at(0, L * 0.7, 0, () => k.turn(90, 0, 0, () => k.hoop(L * 0.085, L * 0.024, { m, seg: 14, sides: 4 })));
    k.prism([[-L * 0.05, L * 0.77], [L * 0.05, L * 0.77], [0, L]], 0.004, { m, b: 0 });
    k.at(0, -L * 0.2, 0, () => k.turn(90, 0, 0, () => k.at(0, -0.002, 0, () => k.drum(L * 0.07, 0.004, 10, { m, b: 0 }))));
    k.turn(90, 0, 0, () => k.at(0, -0.002, 0, () => k.drum(L * 0.09, 0.007, 12, { m: "gold", b: 0.001 })));
  }));
}

/** Clipped evergreen, h tall. */
function cypress(k: Kit, h: number) {
  k.drum(h * 0.04, h * 0.16, 6, { m: "timber" });
  for (const [y, r] of [[0.08, 0.115], [0.24, 0.125], [0.42, 0.108], [0.6, 0.08], [0.76, 0.05]] as const) k.at(0, h * y, 0, () => k.leaves(h * r, 80, { m: "leaf", size: h * 0.05, squash: 1.3 }));
}
/** Rounded shrub, starred with small blossoms if asked. */
function shrub(k: Kit, r: number, blooms = 0) {
  k.leaves(r, 100, { m: "leaf", size: r * 0.42 });
  for (let i = 0; i < blooms; i++) k.at(0, r, 0, () => k.turn(25 + (i / blooms) * 65, i * 137.5, 0, () => k.at(0, r * 0.92, 0, () => k.ball(r * 0.13, 4, { m: "bloom" }))));
}
/** Steep square roof of patina shingles over a w by w tower, breaking to a shallow skirt at the eaves. */
function helm(k: Kit, w: number, h: number, tile: number, over: number) {
  const waist = w * 0.7, skirt = h * 0.2;
  k.hip(w, skirt, w, { roof: "patina", ridge: "copper", over, tile, top: waist });
  k.at(0, skirt - 0.003, 0, () => k.hip(waist, h - skirt, waist, { roof: "patina", ridge: "copper", over: 0.004, tile }));
}

const pavilion: Model = {
  mats: { ...paints(1, "timber", "wood", "frame", "copper", "gold", "pane", "leaf", "bloom"), bronze: BRONZE, patina: PATINA },
  parts: { bell: { at: [0, FLOOR + 0.425, -0.04], axis: [0, 0, 1], swing: 0.9 } },
  build(k) {
    cage(k, 1);
    k.at(0, FLOOR, -0.04, () => {
      const p = 0.215, base = 0.085, eave = 0.455;
      k.box(0.6, 0.026, 0.58, { m: "stone", b: 0.006 });
      k.at(0, 0.026, 0, () => k.box(0.55, 0.046, 0.53, { m: "stone", b: 0.004 }));
      k.at(0, 0.069, 0, () => k.box(0.575, 0.016, 0.555, { m: "stone", b: 0.005 }));
      // Steps between two cheek walls.
      k.at(0, 0, 0.33, () => {
        k.stairs(0.2, base, 0.13, 5, { m: "stone" });
        k.pair(() => k.at(0.122, 0, 0, () => (k.box(0.034, 0.1, 0.13, { m: "stone" }), k.at(0, 0.1, 0.035, () => (k.box(0.044, 0.01, 0.05, { m: "stone", b: 0.003 }), k.at(0, 0.01, 0, () => k.ball(0.017, 12, { m: "stone" })))))));
      });
      k.at(0, base, 0, () => {
        for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * p, 0, z * p, () => {
          k.box(0.078, 0.016, 0.078, { m: "stone" });
          k.box(0.064, 0.096, 0.064, { m: "stone" });
          k.at(0, 0.096, 0, () => k.box(0.076, 0.014, 0.076, { m: "stone" }));
          k.at(0, 0.11, 0, () => {
            k.box(0.05, 0.022, 0.05, { m: "timber" });
            k.box(0.036, 0.26, 0.036, { m: "timber", b: 0.006 });
            for (const y of [0.06, 0.068, 0.17]) k.at(0, y, 0, () => k.box(0.043, 0.006, 0.043, { m: "wood", b: 0.002 }));
            k.at(0, 0.215, 0, () => k.box(0.05, 0.016, 0.05, { m: "timber", b: 0.004 }));
          });
        });
        // Low walls on three sides, an open front.
        k.sides(p * 2, p * 2, (q, i) => i && (k.at(0, 0, 0, () => k.box(q - 0.05, 0.012, 0.03, { m: "stone", b: 0.003 })), k.row(9, q - 0.11, () => k.lathe([[0.009, 0.01], [0.005, 0.02], [0.011, 0.04], [0.005, 0.066], [0.009, 0.076]], 6, { m: "stone" })), k.at(0, 0.075, 0, () => k.box(q - 0.05, 0.014, 0.034, { m: "stone", b: 0.004 }))));
      });
      // Carved frame: braces that meet in an arch, a fretted frieze and the ring beam.
      k.sides(p * 2, p * 2, (q) => {
        k.pair(() => k.tube(Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * Math.PI * 0.5; return [q / 2 - 0.012 - 0.12 * (1 - Math.cos(a)), eave - 0.17 + 0.12 * Math.sin(a), 0] as const; }), 0.009, { m: "timber", sides: 6 }));
        k.at(0, eave - 0.052, 0, () => k.box(q, 0.011, 0.02, { m: "timber", b: 0.002 }));
        k.at(0, eave - 0.043, 0, () => k.row(15, q - 0.05, () => k.box(0.008, 0.024, 0.01, { m: "wood", b: 0 })));
        k.at(0, eave - 0.022, 0, () => (k.box(q + 0.1, 0.03, 0.04, { m: "timber", b: 0.005 }), k.at(0, 0.03, 0, () => k.row(13, q + 0.05, () => k.at(0, 0, 0.03, () => k.box(0.012, 0.014, 0.075, { m: "timber", b: 0.002 }))))));
      });
      k.at(0, eave - 0.004, 0, () => (k.box(0.47, 0.034, 0.05, { m: "timber" }), k.pair(() => k.at(0.105, -0.05, 0, () => k.box(0.018, 0.06, 0.04, { m: "trim", b: 0.003 })))));
      k.at(0, eave + 0.012, 0, () => {
        k.box(0.49, 0.008, 0.49, { m: "timber", b: 0.002 });
        k.hip(0.5, 0.065, 0.5, { roof: "patina", ridge: "copper", over: 0.045, tile: 0.034, top: 0.3 });
        k.at(0, 0.062, 0, () => k.hip(0.3, 0.215, 0.3, { roof: "patina", ridge: "copper", over: 0.006, tile: 0.036 }));
        k.at(0, 0.272, 0, () => finial(k, 0.085, "gold"));
        // Gablets with a lit loft window break the slopes front and back.
        for (const y of [0, 180]) k.turn(0, y, 0, () => k.at(0, 0.012, 0.165, () => {
          k.box(0.15, 0.05, 0.15, { m: "timber" });
          k.at(0, 0.05, 0, () => k.gable(0.15, 0.115, 0.15, { roof: "patina", wall: "timber", ridge: "copper", over: 0.014, tile: 0.024, along: true }));
          k.at(0, 0.018, 0.075, () => k.window(0.055, 0.078, { arch: true, bars: [2, 3], t: 0.006 }));
          k.pair(() => k.at(0.084, 0.042, 0.085, () => k.turn(0, 0, 33.1, () => k.box(0.011, 0.15, 0.012, { m: "wood", b: 0.003 }))));
          k.at(0, 0.165, 0.08, () => finial(k, 0.04, "gold"));
        }));
      });
      // The rope runs over the wheel's rim, through a ring on the post and lies coiled on the floor.
      k.tube([[0.142, 0.4, -0.02], [0.144, 0.3, -0.02], [0.158, 0.2, -0.015], [0.15, 0.1, 0], [0.13, 0.09, 0.02]], 0.0045, { m: "frame", sides: 6 });
      for (let i = 0; i < 3; i++) k.at(0.13, 0.09 + i * 0.007, 0.03, () => k.hoop(0.026 - i * 0.004, 0.0045, { m: "frame", seg: 12, sides: 4 }));
      for (const y of [0, 180]) k.turn(0, y, 0, () => k.pair(() => k.at(p, 0.305, p + 0.018, () => {
        k.tube([[0, 0.028, 0], [0, 0.04, 0.02], [0, 0.026, 0.036]], 0.003, { m: "trim", sides: 5 });
        k.at(0, -0.028, 0.036, () => k.lantern(0.03, { frame: "trim" }));
      })));
      k.pair((side) => k.at(0.335, 0, 0.23, () => (shrub(k, 0.04, side > 0 ? 9 : 0), k.at(-0.035, 0, 0.07, () => shrub(k, 0.024)))));
      k.at(0.34, 0, -0.1, () => (k.drum(0.036, 0.05, 14, { m: "stone", top: 0.044 }), k.at(0, 0.035, 0, () => shrub(k, 0.038, 9))));
    });
    k.moving("bell", () => k.at(0, FLOOR + 0.425, -0.04, () => {
      hung(k, 0.128, 26);
      k.at(0.13, -0.01, 0, () => k.turn(0, 0, 90, () => (k.hoop(0.058, 0.005, { m: "wood", seg: 24, sides: 5 }), k.around(6, 0, () => k.at(0, -0.002, 0.028, () => k.box(0.005, 0.005, 0.056, { m: "wood", b: 0 }))))));
    }));
  },
};

const BELL2: V3[] = [[-0.158, FLOOR + 0.594, 0.056], [-0.002, FLOOR + 0.594, 0.056], [-0.08, FLOOR + 0.718, -0.03]];
const campanile: Model = {
  mats: { ...paints(2, "plaster", "timber", "frame", "door", "copper", "gold", "pane", "leaf"), bronze: BRONZE, patina: PATINA },
  parts: { left: { at: BELL2[0]!, axis: [0, 0, 1], swing: 0.9 }, right: { at: BELL2[1]!, axis: [0, 0, 1], swing: 0.8 }, small: { at: BELL2[2]!, axis: [0, 0, 1], swing: 1 } },
  build(k) {
    cage(k, 2);
    k.at(-0.08, FLOOR, -0.03, () => {
      const w = 0.25;
      k.box(0.4, 0.02, 0.4, { m: "stone", b: 0.006 });
      k.lathe([[0.225, 0.02], [0.195, 0.075], [0, 0.075]], 4, { m: "stone", from: 45 });
      k.at(0, 0.075, 0, () => (k.box(0.282, 0.012, 0.282, { m: "stone", b: 0.004 }), k.box(w, 0.33, w, { m: "plaster" }), quoins(k, w, w, 0.3, "stone", 0.03)));
      k.sides(w, w, (q, i) => {
        k.at(0, 0.215, 0.002, () => k.box(q - 0.03, 0.011, 0.014, { m: "stone", b: 0.003 }));
        // Tall blind arches, a slit of light in each.
        k.at(0, 0.226, 0, () => k.row(2, 0.096, () => {
          k.pair(() => k.at(0.037, 0, 0.003, () => k.box(0.008, 0.105, 0.01, { m: "stone", b: 0.002 })));
          k.tube(Array.from({ length: 9 }, (_, j) => [Math.cos((j / 8) * Math.PI) * 0.037, 0.105 + Math.sin((j / 8) * Math.PI) * 0.03, 0.004] as const), 0.0045, { m: "stone", sides: 5 });
          k.at(0, 0.014, 0, () => k.window(0.032, 0.1, { arch: true, bars: [2, 4], t: 0.005 }));
        }));
        if (i === 0) {
          k.at(0, 0.02, 0.03, () => (k.box(0.16, 0.05, 0.05, { m: "stone" }), k.at(0, 0.05, -0.012, () => k.door(0.08, 0.125, { arch: true, frame: "stone" })), k.at(0, 0, 0.05, () => k.stairs(0.13, 0.05, 0.06, 4, { m: "stone" }))));
          k.pair(() => k.at(0.07, 0.135, 0.012, () => k.lantern(0.014, { frame: "trim" })));
        } else k.at(0, 0.1, 0, () => k.window(0.05, 0.085, { arch: true, bars: [2, 3], t: 0.006 }));
      });
      // The bell chamber leans out on corbels.
      k.at(0, 0.4, 0, () => {
        k.sides(w, w, (q) => k.row(7, q - 0.02, () => k.at(0, -0.034, 0.016, () => (k.box(0.016, 0.034, 0.032, { m: "stone", b: 0.003 }), k.at(0, -0.014, -0.008, () => k.box(0.012, 0.016, 0.016, { m: "stone", b: 0 }))))));
        const W = 0.318;
        cornice(k, w + 0.05, w + 0.05, { h: 0.02 });
        k.at(0, 0.02, 0, () => {
          belfry(k, W, 0.195, 0.03, 2, 0.12, 0.108, { m: "plaster", trim: "stone", r: 0.0045 });
          k.sides(W, W, () => k.row(2, W / 2, () => k.at(0, 0, -0.012, () => k.rail(0.118, 0.032, { m: "trim", n: 9, top: 0.0045 }))));
          for (const z of [0.086, -0.086]) k.at(0, 0.173, z, () => k.box(W - 0.04, 0.022, 0.026, { m: "timber" }));
          k.at(0, 0.194, 0, () => (k.box(W, 0.006, W, { m: "stone", b: 0 }), cornice(k, W, W, { h: 0.022, dentils: true })));
        });
        k.at(0, 0.236, 0, () => {
          k.sides(W, W, (q) => k.at(0, 0, -0.004, () => k.rail(q - 0.03, 0.026, { m: "stone", n: 13, top: 0.006 })));
          for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.154, 0, z * 0.154, () => (k.box(0.026, 0.038, 0.026, { m: "stone" }), k.at(0, 0.038, 0, () => (k.lathe([[0.021, 0], [0.015, 0.012], [0.003, 0.056], [0, 0.056]], 4, { m: "patina", from: 45 }), k.at(0, 0.05, 0, () => k.ball(0.006, 6, { m: "gold" }))))));
          k.pair(() => k.at(0.078, -0.212, 0.112, () => k.lantern(0.017, { frame: "trim" })));
          k.drum(0.05, 0.012, 8, { m: "glow" });
          k.around(8, 0.09, () => k.at(0, 0, -0.006, () => arch(k, 0.0755, 0.09, 0.012, 0.052, 0.05, { m: "plaster", trim: "stone", r: 0.003 })));
          k.around(8, 0.096, () => k.column(0.005, 0.09, { m: "stone", seg: 6 }), 22.5);
          k.at(0, 0.09, 0, () => {
            k.lathe([[0.098, 0], [0.114, 0.006], [0.114, 0.012], [0, 0.012]], 8, { m: "stone", from: 22.5 });
            k.at(0, 0.011, 0, () => (needle(k, 0.122, 0.155, 0.42, { m: "patina", rib: "copper" }), k.at(0, 0.142, 0, () => finial(k, 0.036, "gold"))));
          });
        });
      });
    });
    // A sacristy leans on the tower, its loggia open to the square.
    k.at(0.275, FLOOR, -0.03, () => {
      k.box(0.34, 0.018, 0.34, { m: "stone", b: 0.005 });
      k.at(0.0, 0.018, 0, () => {
        k.at(0, 0, -0.05, () => k.box(0.29, 0.15, 0.2, { m: "plaster" }));
        k.at(0, 0, 0.05, () => k.row(2, 0.13, () => k.at(0, 0, 0, () => (k.window(0.06, 0.11, { arch: true, bars: [2, 3], t: 0.006 })))));
        k.at(0, 0, 0.125, () => k.row(3, 0.264, (i) => i < 2 ? k.at(0.066, 0, 0, () => arch(k, 0.132, 0.15, 0.022, 0.1, 0.072, { m: "stone", trim: "stone", r: 0.004 })) : k.at(0, 0, 0, () => k.box(0.014, 0.15, 0.026, { m: "stone" }))));
        k.at(0.138, 0, 0.055, () => k.turn(0, 90, 0, () => arch(k, 0.15, 0.15, 0.014, 0.1, 0.072, { m: "stone", trim: "stone", r: 0.004 })));
        k.at(0, 0.15, -0.01, () => (cornice(k, 0.285, 0.285), k.at(0, 0.014, 0, () => k.hip(0.29, 0.1, 0.29, { roof: "patina", ridge: "copper", over: 0.016, tile: 0.031, top: 0.04 })), k.at(0, 0.112, 0, () => (k.box(0.05, 0.008, 0.05, { m: "copper", b: 0.002 }), k.at(0, 0.006, 0, () => finial(k, 0.05))))));
      });
    });
    k.at(-0.36, FLOOR, 0.17, () => cypress(k, 0.42));
    k.at(-0.26, FLOOR, 0.27, () => pot(k, 0.026));
    k.at(0.1, FLOOR, 0.27, () => pot(k, 0.026));
    for (const [name, i, r] of [["left", 0, 0.052], ["right", 1, 0.052], ["small", 2, 0.036]] as const) k.moving(name, () => k.at(...BELL2[i]!, () => hung(k, r, 22)));
  },
};

const CHIME: V3[] = Array.from({ length: 5 }, (_, i) => [(i - 2) * 0.092, FLOOR + 0.678, 0.152]);
const CLOCK3: V3 = [0, FLOOR + 0.359, 0.206];
const clocktower: Model = {
  mats: { ...paints(3, "plaster", "timber", "frame", "door", "copper", "gold", "pane", "iron"), bronze: BRONZE, patina: PATINA, dial: DIAL },
  parts: {
    hour: { at: CLOCK3, axis: [0, 0, -1], spin: 0.004 }, minute: { at: CLOCK3, axis: [0, 0, -1], spin: 0.048 },
    ...Object.fromEntries(CHIME.map((at, i) => ["chime" + i, { at, axis: [0, 0, 1], swing: 0.85 + (i % 3) * 0.07 } satisfies Part])),
  },
  build(k) {
    cage(k, 3);
    k.at(0, FLOOR, -0.03, () => {
      const w = 0.48, d = 0.46;
      k.box(0.88, 0.018, 0.6, { m: "stone", b: 0.005 });
      k.at(0, 0.018, 0, () => {
        k.box(w + 0.03, 0.03, d + 0.03, { m: "stone", b: 0.005 });
        k.box(w, 0.145, d, { m: "stone" });
        quoins(k, w, d, 0.14, "stone", 0.027);
        k.at(0, 0, d / 2, () => {
          k.at(0, 0, 0.012, () => (k.pair(() => k.at(0.074, 0, 0.008, () => k.column(0.0095, 0.108, { m: "stone" }))), k.door(0.085, 0.11, { arch: true, frame: "stone" }), k.at(0, 0.108, 0, () => (k.pair(() => k.at(0.074, 0, 0.004, () => k.box(0.03, 0.022, 0.034, { m: "stone", b: 0.003 }))), k.at(0, 0.022, 0, () => k.box(0.19, 0.01, 0.044, { m: "stone", b: 0.003 }))))));
          k.at(0, 0, 0.055, () => k.stairs(0.15, 0.022, 0.05, 3, { m: "stone" }));
          k.pair(() => k.at(0.165, 0.042, 0, () => (k.window(0.06, 0.08, { arch: true, bars: [2, 3], t: 0.006 }), k.at(-0.048, 0.03, 0.01, () => k.lantern(0.012)))));
        });
        k.at(0, 0.14, 0, () => cornice(k, w, d, { h: 0.02 }));
        // Clock stage.
        k.at(0, 0.158, 0, () => {
          const h = 0.37, W = w - 0.02, D = d - 0.02;
          k.box(W, h, D, { m: "plaster" });
          k.sides(W, D, (q, i) => {
            k.pair(() => k.at(q / 2 - 0.014, 0, 0.004, () => (k.box(0.036, h, 0.016, { m: "stone", b: 0.003 }), [0.03, 0.18, 0.34].forEach((y) => k.at(0, y, 0.004, () => k.box(0.042, 0.012, 0.018, { m: "stone", b: 0.002 }))))));
            if (i) return void [0.04, 0.205].forEach((y) => k.at(0, y, 0, () => k.row(3, 0.24, () => k.window(0.05, 0.13, { arch: true, bars: [2, 4], t: 0.006 }))));
            // The dial sits in a square of mouldings, gilded scrolls filling its corners.
            k.at(0, 0.183, 0, () => {
              for (const [s, t] of [[0.368, 0.01], [0.35, 0.006]] as const) for (let j = 0; j < 4; j++) k.turn(0, 0, j * 90, () => k.at(0, s / 2 - t, 0.006, () => k.box(s, t, t * 1.7, { m: t > 0.008 ? "stone" : "gold", b: 0.002 })));
              for (const x of [1, -1]) for (const y of [1, -1]) k.at(x * 0.144, y * 0.144, 0.006, () => k.turn(0, 0, Math.atan2(y, x) * 57.3, () => {
                k.tube(Array.from({ length: 13 }, (_, j) => { const a = j * 0.55, r = 0.021 * (1 - j / 16); return [0.004 + Math.cos(a) * r, 0.018 + Math.sin(a) * r, 0] as const; }), 0.0026, { m: "gold", sides: 4 });
                k.tube(Array.from({ length: 13 }, (_, j) => { const a = -j * 0.55, r = 0.021 * (1 - j / 16); return [0.004 + Math.cos(a) * r, -0.018 + Math.sin(a) * r, 0] as const; }), 0.0026, { m: "gold", sides: 4 });
                k.at(0.022, 0, 0, () => k.turn(90, 0, 0, () => k.ball(0.007, 8, { m: "gold" })));
              }));
              k.at(0, 0, 0.004, () => dial(k, 0.154, "iron"));
            });
          });
          k.at(0, h, 0, () => {
            cornice(k, W + 0.01, D + 0.01, { h: 0.026, dentils: true });
            // The carillon hangs in an open gallery.
            k.at(0, 0.026, 0, () => {
              k.box(W, 0.012, D, { m: "stone", b: 0.003 });
              k.sides(W, D, (q, i) => k.row(6, q - 0.02, (j) => i % 2 && (j === 0 || j === 5) ? undefined : k.at(0, 0.01, -0.01, () => k.column(0.0075, 0.104, { m: "stone", seg: 8 }))));
              k.sides(W, D, (q) => k.at(0, 0.01, -0.008, () => k.rail(q - 0.02, 0.022, { m: "gold", n: 20, top: 0.0035 })));
              k.drum(0.1, 0.112, 12, { m: "timber" });
              k.at(0, 0.1, 0.155, () => k.box(W - 0.03, 0.012, 0.016, { m: "timber", b: 0.003 }));
              k.around(8, 0.1, () => k.at(0, 0.018, 0, () => k.window(0.045, 0.08, { arch: true, bars: [2, 2], t: 0.004 })));
              k.at(0, 0.112, 0, () => {
                cornice(k, W, D, { h: 0.02 });
                k.at(0, 0.018, 0, () => {
                  k.hip(W, 0.088, D, { roof: "patina", ridge: "copper", over: 0.016, tile: 0.031, top: 0.2 });
                  k.pair(() => k.at(0.105, 0.012, 0.176, () => (k.box(0.052, 0.04, 0.06, { m: "stone" }), k.at(0, 0.006, 0.03, () => k.window(0.028, 0.036, { arch: true, bars: [2, 1], t: 0.004 })), k.at(0, 0.04, 0, () => k.gable(0.052, 0.034, 0.07, { roof: "patina", wall: "stone", ridge: "copper", over: 0.006, tile: 0.018, along: true })))));
                  for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * (W / 2 + 0.002), 0, z * (D / 2 + 0.002), () => (k.box(0.026, 0.022, 0.026, { m: "stone" }), k.at(0, 0.022, 0, () => finial(k, 0.07, "gold"))));
                  // The cupola: a lit octagon under a copper needle.
                  k.at(0, 0.086, 0, () => {
                    k.box(0.21, 0.008, 0.21, { m: "copper", b: 0.002 });
                    k.sides(0.2, 0.2, (q) => k.at(0, 0.006, 0, () => k.rail(q, 0.014, { m: "gold", n: 14, top: 0.003 })));
                    k.at(0, 0.008, 0, () => (k.drum(0.04, 0.034, 8, { m: "glow" }), k.around(8, 0.047, () => k.column(0.0042, 0.034, { m: "stone", seg: 6 }), 22.5)));
                    k.at(0, 0.042, 0, () => (needle(k, 0.06, 0.066, 0.4, { m: "patina", rib: "copper" }), k.at(0, 0.058, 0, () => finial(k, 0.028, "gold"))));
                  });
                });
              });
            });
          });
        });
        // Low wings steady the tower.
        k.pair(() => k.at(0.327, 0, -0.02, () => {
          k.box(0.19, 0.2, 0.38, { m: "plaster" });
          quoins(k, 0.19, 0.38, 0.195, "stone", 0.028);
          k.sides(0.19, 0.38, (_, i) => i !== 3 && k.at(0, 0.03, 0, () => k.row(i === 1 ? 3 : 1, 0.24, () => k.window(0.075, 0.125, { arch: true, bars: [3, 4], t: 0.006 }))));
          k.at(0, 0.2, 0, () => (cornice(k, 0.19, 0.38, { h: 0.016 }), k.at(0, 0.014, 0, () => k.hip(0.19, 0.075, 0.38, { roof: "patina", ridge: "copper", over: 0.014, tile: 0.032, top: 0.05 })), k.at(0, 0.1, 0, () => (k.box(0.06, 0.008, 0.06, { m: "copper", b: 0.002 }), k.at(0, 0.006, 0, () => finial(k, 0.04, "gold"))))));
        }));
      });
      k.pair(() => k.at(0.2, 0, 0.35, () => (k.box(0.09, 0.03, 0.04, { m: "stone" }), k.at(0, 0.03, 0, () => k.lantern(0.018)))));
    });
    k.moving("hour", () => k.at(...CLOCK3, () => hand(k, 0.098, 305, 0.01)));
    k.moving("minute", () => k.at(...CLOCK3, () => hand(k, 0.142, 50, 0.017)));
    CHIME.forEach((at, i) => k.moving("chime" + i, () => k.at(...at, () => hung(k, 0.036 - Math.abs(i - 2) * 0.0025, 16))));
  },
};

interface Wheel { x: number; y: number; R: number; teeth: number; rot: number; turn: number }
const MODULE = 0.0048;
/** A wheel driven by `by`, sitting at `deg` round it, with its teeth in the other's gaps. */
function driven(by: Wheel, deg: number, teeth: number): Wheel {
  const R = teeth * MODULE, a = (deg * Math.PI) / 180, l = by.R + R - MODULE * 1.8, pitch = 360 / by.teeth;
  // `gear` counts its angles from straight up.
  const dir = deg - 90, phase = (dir - by.rot) / pitch - 0.3;
  return { x: by.x + Math.cos(a) * l, y: by.y + Math.sin(a) * l, R, teeth, rot: dir + 180 - (360 / teeth) * (0.8 - (phase - Math.floor(phase))), turn: (-by.turn * by.teeth) / teeth };
}
const G0: Wheel = { x: -0.062, y: 0.158, R: 25 * MODULE, teeth: 25, rot: 0, turn: 0.03 };
const G1 = driven(G0, -28, 14), G2 = driven(G1, 84, 13);
const spinning = (w: Wheel, z: number): Part => ({ at: [w.x, FLOOR + w.y, z], axis: [0, 0, 1], spin: w.turn });
const DIAL4 = 0.522, CLOCK4: V3 = [0, FLOOR + DIAL4, 0.225];
const SIDE4 = 0.318;
const keep: Model = {
  mats: { ...paints(4, "plaster", "timber", "frame", "copper", "gold", "pane", "iron"), bronze: BRONZE, patina: PATINA, dial: DIAL },
  parts: {
    hour: { at: CLOCK4, axis: [0, 0, -1], spin: 0.004 }, minute: { at: CLOCK4, axis: [0, 0, -1], spin: 0.048 }, ring: { at: CLOCK4, axis: [0, 0, 1], spin: 0.012 },
    g0: spinning(G0, 0.13), g1: spinning(G1, 0.13), g2: spinning(G2, 0.13),
    gl: { at: [-SIDE4, FLOOR + 0.125, 0.2], axis: [0, 0, 1], spin: 0.05 }, gr: { at: [SIDE4, FLOOR + 0.125, 0.2], axis: [0, 0, 1], spin: -0.05 },
    bl: { at: [-SIDE4, FLOOR + 0.672, 0.12], axis: [0, 0, 1], swing: 0.85 }, br: { at: [SIDE4, FLOOR + 0.672, 0.12], axis: [0, 0, 1], swing: 0.95 }, top: { at: [0, FLOOR + 0.814, 0.13], axis: [0, 0, 1], swing: 1 },
  },
  build(k) {
    cage(k, 4);
    k.at(0, FLOOR, 0, () => {
      k.box(0.9, 0.022, 0.78, { m: "stone", b: 0.006 });
      // The hall, hollow behind its great arch.
      k.at(0, 0, -0.16, () => {
        k.box(0.84, 0.6, 0.4, { m: "plaster" });
        quoins(k, 0.84, 0.4, 0.6, "stone", 0.033);
        k.sides(0.84, 0.4, (q, i) => i && [0.08, 0.25, 0.42].forEach((y) => {
          k.at(0, y - 0.02, 0, () => k.box(q, 0.009, 0.016, { m: "stone", b: 0.002 }));
          k.at(0, y, 0, () => k.row(i === 2 ? 4 : 3, q - 0.13, () => k.window(0.06, 0.115, { arch: true, bars: [2, 4], t: 0.006 })));
        }));
        k.at(0, 0.6, 0, () => (cornice(k, 0.84, 0.4, { h: 0.024, dentils: true }), k.at(0, 0.024, 0, () => k.hip(0.84, 0.15, 0.4, { roof: "patina", ridge: "copper", over: 0.012, tile: 0.044, top: 0.08 })), k.at(0, 0.174, 0, () => k.box(0.1, 0.008, 0.1, { m: "copper", b: 0.002 }))));
      });
      // Lit glazing behind the wheels turns them to silhouettes at night.
      k.at(0, 0.022, 0.04, () => k.window(0.36, 0.32, { arch: true, bars: [6, 5], t: 0.007, frame: "iron" }));
      k.at(0, 0, 0.18, () => {
        arch(k, 0.42, 0.345, 0.06, 0.336, 0.15, { m: "stone", trim: "stone", r: 0.009 });
        k.at(0, 0.022, 0.02, () => k.rail(0.335, 0.034, { m: "brass", n: 18, top: 0.005 }));
        k.pair(() => k.at(0.19, 0.29, 0.03, () => k.turn(90, 0, 0, () => k.lathe([[0.017, 0], [0.017, 0.006], [0.011, 0.01], [0, 0.01]], 14, { m: "gold" }))));
      });
      // Bearings carry the axles from the back wall.
      for (const g of [G0, G1, G2]) k.at(g.x, g.y, 0.04, () => k.turn(90, 0, 0, () => (k.drum(0.02, 0.03, 12, { m: "iron" }), k.drum(0.007, 0.125, 8, { m: "iron" }))));
      for (const [x, y] of [[-0.112, 0.205], [0.022, 0.225], [0.142, 0.115]] as const) k.at(x, y, 0.062, () => (k.lantern(0.016), k.at(0, 0.018, -0.012, () => k.box(0.006, 0.006, 0.026, { m: "iron", b: 0 }))));
      // Clock stage.
      k.at(0, 0.345, 0, () => {
        k.at(0, 0, 0.115, () => (cornice(k, 0.42, 0.19, { h: 0.018 }), k.box(0.42, 0.36, 0.19, { m: "stone" })));
        k.at(0, 0.36, 0.115, () => {
          cornice(k, 0.42, 0.19, { h: 0.022, dentils: true });
          k.at(0, 0.022, 0, () => {
            k.at(0, 0, 0.088, () => k.pair(() => k.at(0.15, 0, 0, () => k.rail(0.12, 0.034, { m: "brass", n: 10, top: 0.005 }))));
            k.at(0, 0, 0.015, () => {
              k.box(0.19, 0.012, 0.14, { m: "stone" });
              for (const z of [0.05, -0.05]) k.at(0, 0.01, z, () => arch(k, 0.17, 0.108, 0.022, 0.108, 0.044, { m: "stone", trim: "stone", r: 0.004 }));
              k.at(0, 0.088, 0, () => k.box(0.15, 0.014, 0.022, { m: "timber" }));
              k.at(0, 0.117, 0, () => k.gable(0.17, 0.048, 0.13, { roof: "patina", wall: "stone", ridge: "copper", over: 0.012, tile: 0.02, along: true }));
              k.at(0, 0.135, 0.066, () => k.turn(90, 0, 0, () => k.lathe([[0.014, 0], [0.014, 0.004], [0, 0.006]], 12, { m: "gold" })));
            });
            // Scrolls ease the bellcote down to the cornice.
            k.pair(() => k.tube(Array.from({ length: 16 }, (_, i) => { const a = i * 0.42, r = 0.034 * (1 - i / 22); return [0.128 + Math.sin(a) * r * 0.8, 0.036 - Math.cos(a) * r, 0.04] as const; }), 0.006, { m: "stone", sides: 6 }));
          });
        });
        k.at(0, DIAL4 - 0.345, 0.21, () => {
          for (const x of [1, -1]) for (const y of [1, -1]) k.at(x * 0.176, y * 0.143, 0, () => (k.turn(90, 0, 0, () => k.lathe([[0.02, 0], [0.02, 0.005], [0.012, 0.012], [0, 0.013]], 14, { m: "gold" }))));
          k.at(0, 0, 0.012, () => dial(k, 0.126, "iron"));
        });
      });
      // Flanking belfries.
      k.pair(() => k.at(SIDE4, 0, 0.12, () => {
        const w = 0.222;
        k.box(w + 0.03, 0.05, w + 0.03, { m: "stone", b: 0.006 });
        k.at(0, 0, -0.045, () => k.box(w, 0.27, w - 0.09, { m: "stone" }));
        k.at(0, 0, w / 2 - 0.02, () => arch(k, w, 0.27, 0.04, 0.158, 0.13, { m: "stone", trim: "stone", r: 0.006 }));
        k.at(0, 0.05, 0.021, () => k.window(0.15, 0.165, { arch: true, bars: [4, 3], t: 0.005, frame: "iron" }));
        k.pair(() => k.at(w / 2 - 0.004, 0, 0.055, () => k.box(0.012, 0.27, 0.07, { m: "stone", b: 0 })));
        k.at(0, 0.125, 0.02, () => k.turn(90, 0, 0, () => k.drum(0.006, 0.08, 8, { m: "iron" })));
        k.at(0, 0.27, 0, () => {
          cornice(k, w, w, { h: 0.018 });
          k.box(w - 0.016, 0.215, w - 0.016, { m: "plaster" });
          quoins(k, w - 0.016, w - 0.016, 0.21, "stone", 0.03);
          k.sides(w - 0.016, w - 0.016, () => k.at(0, 0.042, 0, () => k.row(2, 0.084, () => k.window(0.044, 0.14, { arch: true, bars: [2, 5], t: 0.006 }))));
        });
        k.at(0, 0.482, 0, () => {
          k.sides(w - 0.02, w - 0.02, (q) => k.row(6, q - 0.016, () => k.at(0, -0.018, 0.012, () => k.box(0.014, 0.02, 0.026, { m: "stone", b: 0.002 }))));
          cornice(k, w, w, { h: 0.02 });
          k.at(0, 0.02, 0, () => (belfry(k, w, 0.19, 0.024, 1, 0.154, 0.095, { m: "stone", trim: "stone", r: 0.005 }), k.sides(w, w, () => k.at(0, 0, -0.006, () => k.rail(0.152, 0.028, { m: "brass", n: 12, top: 0.004 })))));
          k.at(0, 0.184, 0, () => k.box(0.19, 0.014, 0.024, { m: "timber" }));
          k.pair(() => k.at(0.058, 0.02, 0.07, () => k.lantern(0.016)));
          k.at(0, 0.21, 0, () => (cornice(k, w, w, { h: 0.02, dentils: true }), k.at(0, 0.02, 0, () => (helm(k, w, 0.175, 0.026, 0.008), k.at(0, 0.166, 0, () => finial(k, 0.038, "gold"))))));
          k.at(0, 0.23, 0, () => { for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.112, -0.002, z * 0.112, () => finial(k, 0.055)); });
        });
      }));
      k.at(0, 0.022, 0.3, () => (k.stairs(0.3, 0.02, 0.05, 2, { m: "stone" }), k.pair(() => k.at(0.175, 0, 0.055, () => (k.box(0.03, 0.05, 0.03, { m: "stone" }), k.at(0, 0.05, 0, () => k.lantern(0.018)))))));
    });
    for (const [name, g, m, spokes] of [["g0", G0, "gold", 6], ["g1", G1, "brass", 5], ["g2", G2, "bronze", 5]] as const) k.moving(name, () => k.at(g.x, FLOOR + g.y, 0.13, () => k.turn(0, 0, g.rot, () => k.gear(g.R, g.teeth, 0.022, { m, spokes }))));
    for (const [name, x] of [["gl", -SIDE4], ["gr", SIDE4]] as const) k.moving(name, () => k.at(x, FLOOR + 0.125, 0.2, () => (k.gear(0.088, 18, 0.018, { m: "gold", spokes: 5 }), k.at(0, 0, 0.016, () => k.gear(0.046, 11, 0.012, { m: "bronze", spokes: 4 })))));
    k.moving("ring", () => k.at(CLOCK4[0], CLOCK4[1], 0.216, () => k.gear(0.172, 44, 0.012, { m: "gold", spokes: 0 })));
    k.moving("hour", () => k.at(...CLOCK4, () => hand(k, 0.08, 305, 0.008)));
    k.moving("minute", () => k.at(...CLOCK4, () => hand(k, 0.115, 50, 0.015)));
    k.moving("bl", () => k.at(-SIDE4, FLOOR + 0.672, 0.12, () => hung(k, 0.066, 24)));
    k.moving("br", () => k.at(SIDE4, FLOOR + 0.672, 0.12, () => hung(k, 0.066, 24)));
    k.moving("top", () => k.at(0, FLOOR + 0.814, 0.13, () => hung(k, 0.04, 18)));
  },
};

/** Gothic pinnacle: a square shaft with gablets and a crocketed needle, h tall over all. */
function pinnacle(k: Kit, h: number, w: number) {
  k.box(w, h * 0.45, w, { m: "stone", b: 0.002 });
  k.at(0, h * 0.45, 0, () => {
    k.sides(w, w, () => k.at(0, -h * 0.02, 0, () => k.prism([[-w * 0.62, 0], [w * 0.62, 0], [0, w * 1.25]], 0.005, { m: "stone", b: 0 })));
    k.lathe([[w * 0.62, 0], [w * 0.1, h * 0.48], [0, h * 0.48]], 4, { m: "stone", from: 45 });
    for (let j = 1; j < 4; j++) k.at(0, h * 0.48 * (j / 4), 0, () => k.around(4, w * 0.62 * (1 - j / 4.6), () => k.box(w * 0.16, w * 0.22, w * 0.24, { m: "gold", b: 0 }), 45));
    k.at(0, h * 0.44, 0, () => k.ball(w * 0.2, 6, { m: "gold" }));
  });
}
/** Robed figure with staff and halo, h tall. */
function saint(k: Kit, h: number) {
  k.lathe([[h * 0.17, 0], [h * 0.14, h * 0.08], [h * 0.1, h * 0.42], [h * 0.12, h * 0.6], [h * 0.15, h * 0.7], [h * 0.11, h * 0.78], [h * 0.04, h * 0.81], [0, h * 0.81]], 10, { m: "marble" });
  k.at(0, h * 0.79, 0, () => k.ball(h * 0.075, 8, { m: "marble", squash: 1.2 }));
  k.pair(() => k.tube([[h * 0.13, h * 0.69, 0], [h * 0.17, h * 0.5, h * 0.05], [h * 0.06, h * 0.44, h * 0.13]], h * 0.04, { m: "marble", sides: 5 }));
  k.at(h * 0.2, 0, h * 0.06, () => k.box(h * 0.03, h * 0.98, h * 0.03, { m: "gold", b: 0 }));
  k.at(0, h * 0.88, -h * 0.06, () => k.turn(90, 0, 0, () => k.hoop(h * 0.12, h * 0.018, { m: "gold", seg: 12, sides: 4 })));
}

/** The great dial is drawn a little large and set into its square. */
const SCALE5 = 0.92;
const SKY: V3 = [0, FLOOR + 0.385, 0.222];
const PEAL: { name: string; at: V3; r: number }[] = [
  { name: "b0", at: [-0.337, FLOOR + 0.63, 0.13], r: 0.053 }, { name: "b1", at: [-0.142, FLOOR + 0.722, 0.145], r: 0.042 }, { name: "b2", at: [0, FLOOR + 0.73, 0.145], r: 0.048 },
  { name: "b3", at: [0.142, FLOOR + 0.722, 0.145], r: 0.042 }, { name: "b4", at: [0.337, FLOOR + 0.63, 0.13], r: 0.053 },
];
const orloj: Model = {
  mats: { ...paints(5, "timber", "frame", "copper", "gold", "pane", "iron", "marble"), bronze: BRONZE, patina: PATINA, dial: DIAL, enamel: ENAMEL },
  parts: {
    calendar: { at: SKY, axis: [0, 0, 1], spin: 0.01 }, zodiac: { at: SKY, axis: [0, 0, -1], spin: 0.022 },
    sun: { at: SKY, axis: [0, 0, -1], spin: 0.03 }, moon: { at: SKY, axis: [0, 0, -1], spin: 0.026 }, hand: { at: SKY, axis: [0, 0, -1], spin: 0.045 },
    ...Object.fromEntries(PEAL.map((b, i) => [b.name, { at: b.at, axis: [0, 0, 1], swing: 0.8 + (i % 3) * 0.08 } satisfies Part])),
  },
  build(k) {
    cage(k, 5);
    k.at(0, FLOOR, 0, () => {
      k.box(0.9, 0.018, 0.78, { m: "stone", b: 0.006 });
      // The nave runs back from the front.
      k.at(0, 0, -0.145, () => {
        k.box(0.4, 0.43, 0.43, { m: "stone" });
        k.sides(0.4, 0.43, (q, i) => i && (k.row(3, q - 0.13, () => k.at(0, 0.1, 0, () => k.window(0.07, 0.27, { arch: true, bars: [3, 6], t: 0.007 }))), i % 2 && k.row(4, q - 0.01, () => k.at(0, 0, 0.03, () => (k.box(0.026, 0.33, 0.06, { m: "stone" }), k.at(0, 0.33, 0.01, () => pinnacle(k, 0.14, 0.024)))))));
        k.at(0, 0.43, 0, () => (cornice(k, 0.4, 0.43, { h: 0.018 }), k.at(0, 0.016, 0, () => k.gable(0.4, 0.17, 0.43, { roof: "patina", wall: "stone", ridge: "copper", over: 0.008, tile: 0.042, along: true }))));
      });
      // The front, with the clock for its rose window.
      k.at(0, 0, 0.14, () => (k.box(0.47, 0.575, 0.15, { m: "stone" }), k.at(0, 0.575, 0, () => cornice(k, 0.47, 0.15, { h: 0.02, dentils: true }))));
      k.at(0, 0.018, 0.255, () => {
        k.row(3, 0.288, () => {
          k.at(0, 0, 0.028, () => arch(k, 0.144, 0.15, 0.024, 0.104, 0.048, { m: "stone", trim: "marble", sharp: true, r: 0.004 }));
          k.at(0, 0, -0.012, () => arch(k, 0.144, 0.15, 0.056, 0.084, 0.05, { m: "stone", trim: "stone", sharp: true, r: 0.004 }));
          k.at(0, 0, -0.038, () => k.window(0.088, 0.13, { arch: true, bars: [2, 4], t: 0.005, frame: "gold" }));
          k.at(0, 0.142, 0.03, () => (k.prism([[-0.066, 0], [0.066, 0], [0, 0.062]], 0.016, { m: "stone", b: 0.003 }), k.pair(() => k.at(0.068, -0.002, 0.008, () => k.turn(0, 0, 47, () => k.box(0.006, 0.094, 0.01, { m: "gold", b: 0 })))), k.at(0, 0.024, 0.008, () => k.turn(90, 0, 0, () => k.lathe([[0.011, 0], [0.011, 0.003], [0, 0.005]], 10, { m: "gold" }))), k.at(0, 0.06, 0, () => finial(k, 0.026, "gold"))));
        });
        k.at(0, 0.15, 0, () => k.box(0.45, 0.01, 0.086, { m: "stone", b: 0.003 }));
        k.row(4, 0.432, () => k.at(0, 0, 0.044, () => pinnacle(k, 0.235, 0.019)));
        k.at(0, -0.002, 0.075, () => k.stairs(0.42, 0.012, 0.05, 2, { m: "stone" }));
      });
      k.at(SKY[0], SKY[1] - FLOOR, SKY[2] - 0.007, () => k.scale(SCALE5, SCALE5, 1, () => {
        // Fixed plates: gold bezel, the blue ring of twenty-four hours, the lit sky with its horizon.
        k.turn(90, 0, 0, () => k.lathe([[0.219, 0], [0.219, 0.01], [0.214, 0.018], [0.207, 0.02], [0.203, 0.014], [0.2, 0.008]], 64, { m: "gold" }));
        annulus(k, 0.158, 0.202, 0.011, "enamel", 64);
        for (const r of [0.1975, 0.164]) annulus(k, r - 0.0012, r + 0.0012, 0.0135, "gold", 64);
        clockwise(k, 24, 0.169, (i) => k.at(0, 0, 0.0125, () => numeral(k, HOURS[i % 12]!, 0.023, "gold")));
        clockwise(k, 24, 0.1645, () => k.turn(0, 0, 7.5, () => k.at(0, 0, 0.0115, () => k.box(0.0018, 0.032, 0.0025, { m: "gold", b: 0 }))));
        disc(k, 0.124, 0.012, "dial", 56);
        k.at(0, -0.062, 0.0002, () => (disc(k, 0.054, 0.0135, "enamel", 36), annulus(k, 0.053, 0.0562, 0.015, "gold", 36)));
        for (const r of [0.115, 0.07]) annulus(k, r - 0.001, r + 0.001, 0.0135, "iron", 48);
        clockwise(k, 12, 0, (i) => i % 6 && k.tube(Array.from({ length: 7 }, (_, j) => { const y = -0.006 + (j / 6) * 0.118, bend = Math.sin((j / 6) * Math.PI) * 0.012; return [bend, y, 0.013] as const; }), 0.0009, { m: "iron", sides: 3 }));
        // Gilded cusps and little roses in the corners of the great square.
        k.pair(() => {
          for (const y of [1, -1]) k.at(0.196, y * 0.172, 0.004, () => {
            if (y > 0) k.turn(90, 0, 0, () => { for (let j = 0; j < 4; j++) k.at(Math.sin(j * 1.571) * 0.011, 0, Math.cos(j * 1.571) * 0.011, () => k.hoop(0.0095, 0.002, { m: "gold", seg: 12, sides: 4 })); k.hoop(0.024, 0.0025, { m: "gold", seg: 18, sides: 4 }); });
            else k.at(0.002, -0.042, 0.012, () => (k.at(0, -0.014, 0, () => k.lathe([[0.004, 0], [0.018, 0.012], [0.018, 0.016], [0, 0.016]], 10, { m: "stone" })), saint(k, 0.07)));
          });
          k.tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * (Math.PI / 2), r = 0.232 + Math.max(0, i - 8) ** 2 * 0.0014; return [Math.cos(a) * r, Math.sin(a) * r, 0.01] as const; }), 0.0055, { m: "marble", sides: 5 });
          for (let i = 1; i < 6; i++) k.turn(0, 0, i * 14, () => k.at(0.241, 0, 0.012, () => k.ball(0.006, 6, { m: "gold" })));
        });
      }));
      // Bells ring behind a screen of pointed arches.
      k.at(0, 0.595, 0.14, () => {
        for (const z of [0.062, -0.062]) k.at(0, 0, z, () => k.row(3, 0.284, () => (arch(k, 0.142, 0.153, 0.02, 0.112, 0.053, { m: "stone", trim: "marble", sharp: true, r: 0.004 }), z > 0 && k.at(0, 0, 0.002, () => k.rail(0.11, 0.024, { m: "gold", n: 10, top: 0.0035 })))));
        k.pair(() => k.at(0.206, 0, 0, () => k.box(0.014, 0.153, 0.13, { m: "stone", b: 0.002 })));
        k.at(0, 0.137, 0.006, () => k.box(0.41, 0.012, 0.02, { m: "timber", b: 0.003 }));
        k.row(3, 0.284, () => k.pair(() => k.at(0.043, 0, 0.042, () => k.lantern(0.011))));
        k.at(0, 0.152, 0, () => {
          cornice(k, 0.426, 0.144, { h: 0.018, dentils: true });
          k.at(0, 0.016, 0, () => {
            const w = 0.3, h = 0.125;
            k.gable(w, h, 0.13, { roof: "patina", wall: "stone", ridge: "copper", over: 0.006, tile: 0.026, along: true });
            k.at(0, 0.044, 0.068, () => k.turn(90, 0, 0, () => (k.hoop(0.031, 0.0035, { m: "gold", seg: 24, sides: 5 }), k.lathe([[0.03, 0], [0.03, 0.001], [0, 0.001]], 24, { m: "glow" }), k.around(8, 0.019, () => k.at(0, 0.002, 0, () => k.hoop(0.009, 0.0016, { m: "gold", seg: 10, sides: 3 }))))));
            k.pair(() => {
              const run = Math.hypot(w / 2 + 0.006, h);
              k.at(w / 2 + 0.006, 0.002, 0.074, () => k.turn(0, 0, (Math.atan2(w / 2 + 0.006, h) * 180) / Math.PI, () => {
                k.box(0.01, run, 0.014, { m: "marble", b: 0.002 });
                // Crockets climb the slope.
                for (let i = 1; i < 8; i++) k.at(0.007, (run * i) / 8, 0, () => (k.ball(0.0055, 6, { m: "gold" }), k.box(0.008, 0.004, 0.006, { m: "gold", b: 0 })));
              }));
              k.at(0.196, 0, 0.055, () => pinnacle(k, 0.115, 0.022));
              k.at(0.076, 0.03, 0.068, () => k.turn(90, 0, 0, () => k.hoop(0.013, 0.002, { m: "gold", seg: 14, sides: 4 })));
            });
            k.at(0, h + 0.002, 0.068, () => finial(k, 0.026, "gold"));
          });
        });
      });
      // Twin towers.
      k.pair(() => k.at(0.337, 0.018, 0.13, () => {
        const w = 0.174;
        k.box(w + 0.03, 0.03, w + 0.03, { m: "stone", b: 0.006 });
        k.box(w, 0.42, w, { m: "stone" });
        for (const x of [1, -1]) for (const z of [1, -1]) k.at((x * w) / 2, 0, (z * w) / 2, () => (k.box(0.034, 0.24, 0.034, { m: "stone", b: 0.004 }), k.at(0, 0.24, 0, () => k.box(0.026, 0.18, 0.026, { m: "stone", b: 0.003 }))));
        k.sides(w, w, () => {
          [0.055, 0.255].forEach((y, j) => k.at(0, y, 0, () => (k.row(2, 0.062, () => k.window(0.04, j ? 0.135 : 0.15, { arch: true, bars: [2, 6], t: 0.006, frame: "marble" })), k.at(0, -0.018, 0.003, () => k.box(w - 0.02, 0.009, 0.014, { m: "stone", b: 0.002 })))));
          k.at(0, 0.224, 0.006, () => k.turn(90, 0, 0, () => k.hoop(0.011, 0.0022, { m: "gold", seg: 12, sides: 4 })));
        });
        k.at(0, 0.42, 0, () => {
          cornice(k, w + 0.006, w + 0.006, { h: 0.02, dentils: true });
          k.at(0, 0.02, 0, () => {
            belfry(k, w, 0.2, 0.022, 1, 0.12, 0.084, { m: "stone", trim: "marble", sharp: true, r: 0.0045 });
            k.sides(w, w, () => k.at(0, 0, -0.004, () => k.rail(0.118, 0.026, { m: "gold", n: 10, top: 0.0035 })));
            k.at(0, 0.17, 0, () => k.box(w - 0.04, 0.012, 0.022, { m: "timber" }));
            k.pair(() => k.at(0.043, 0, 0.055, () => k.lantern(0.015)));
            k.at(0, 0.2, 0, () => {
              cornice(k, w, w, { h: 0.016 });
              for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.082, 0.014, z * 0.082, () => pinnacle(k, 0.125, 0.021));
              k.at(0, 0.014, 0, () => {
                needle(k, 0.09, 0.222, 0.2, { m: "patina", rib: "gold" });
                k.sides(0.12, 0.12, () => k.at(0, 0.002, -0.006, () => (k.window(0.022, 0.034, { arch: true, bars: [2, 1], t: 0.003 }), k.at(0, 0.036, 0.004, () => k.prism([[-0.02, 0], [0.02, 0], [0, 0.026]], 0.012, { m: "stone", b: 0 })))));
                k.at(0, 0.212, 0, () => finial(k, 0.033, "gold"));
              });
            });
          });
        });
      }));
      k.pair(() => k.at(0.3, 0.018, 0.35, () => (k.box(0.028, 0.045, 0.028, { m: "stone" }), k.at(0, 0.045, 0, () => k.lantern(0.017)))));
    });
    const onDial = (f: () => void) => k.at(...SKY, () => k.scale(SCALE5, SCALE5, 1, f));
    k.moving("calendar", () => onDial(() => {
      annulus(k, 0.126, 0.156, 0.007, "bronze", 56);
      for (const r of [0.127, 0.155]) annulus(k, r - 0.001, r + 0.001, 0.009, "gold", 56);
      // Twelve medallions, a sign's stars in each.
      clockwise(k, 12, 0.141, (i) => {
        k.turn(90, 0, 0, () => k.lathe([[0.0125, 0.006], [0.0125, 0.009], [0, 0.009]], 14, { m: "enamel" }));
        k.at(0, 0, 0.009, () => k.turn(90, 0, 0, () => k.hoop(0.0125, 0.0014, { m: "gold", seg: 14, sides: 3 })));
        const stars = Array.from({ length: 4 }, (_, j) => [(j - 1.5) * 0.005, ((i * (j + 3) * 7) % 11) * 0.0011 - 0.0055, 0.0095] as const);
        k.tube(stars, 0.0009, { m: "gold", sides: 3 });
        for (const p of stars) k.at(p[0], p[1] - 0.0016, p[2], () => k.box(0.0032, 0.0032, 0.0016, { m: "gold", b: 0 }));
        k.turn(0, 0, -15, () => k.at(0.0365, -0.014, 0.007, () => k.box(0.0022, 0.026, 0.002, { m: "gold", b: 0 })));
      });
    }));
    k.moving("zodiac", () => onDial(() => {
      k.at(0, 0.036, 0.004, () => {
        annulus(k, 0.058, 0.074, 0.01, "gold", 44);
        annulus(k, 0.0605, 0.0715, 0.0112, "enamel", 44);
        clockwise(k, 12, 0.06, () => k.at(0, 0, 0.011, () => k.box(0.002, 0.013, 0.002, { m: "gold", b: 0 })));
        clockwise(k, 12, 0.066, () => k.turn(0, 0, 0, () => k.at(0.017, -0.003, 0.011, () => k.box(0.004, 0.004, 0.002, { m: "gold", b: 0 }))));
      });
      k.at(0, -0.022, 0.007, () => k.box(0.0035, 0.118, 0.004, { m: "gold", b: 0 }));
      k.pair(() => k.at(0, 0, 0.009, () => k.turn(0, 0, -62, () => k.box(0.0035, 0.078, 0.004, { m: "gold", b: 0 }))));
    }));
    k.moving("sun", () => onDial(() => k.turn(0, 0, 58, () => {
      k.at(0, -0.03, 0.018, () => k.box(0.004, 0.125, 0.003, { m: "gold", b: 0 }));
      k.at(0, 0.108, 0.018, () => {
        clockwise(k, 16, 0.014, (i) => k.prism([[-0.0032, 0], [0.0032, 0], [0, i % 2 ? 0.011 : 0.017]], 0.003, { m: "gold", b: 0 }));
        k.turn(90, 0, 0, () => k.lathe([[0.0165, -0.002], [0.0165, 0.003], [0.011, 0.007], [0, 0.009]], 18, { m: "glow" }));
      });
    })));
    k.moving("moon", () => onDial(() => k.turn(0, 0, -112, () => {
      k.at(0, -0.026, 0.024, () => k.box(0.0035, 0.115, 0.003, { m: "iron", b: 0 }));
      k.at(0, 0.099, 0.024, () => (k.turn(0, 0, 0, () => k.lathe([[0, -0.015], [0.0106, -0.0106], [0.015, 0], [0.0106, 0.0106], [0, 0.015]], 9, { m: "marble", from: -90 + 15, span: 180 })), k.lathe([[0, -0.015], [0.0106, -0.0106], [0.015, 0], [0.0106, 0.0106], [0, 0.015]], 9, { m: "enamel", from: 105, span: 180 }), k.turn(90, 0, 0, () => k.hoop(0.0165, 0.0015, { m: "gold", seg: 18, sides: 4 }))));
    })));
    k.moving("hand", () => onDial(() => {
      hand(k, 0.158, -28, 0.031, "gold");
      k.at(0, 0, 0.036, () => clockwise(k, 8, 0.006, (i) => k.prism([[-0.004, 0], [0.004, 0], [0, i % 2 ? 0.012 : 0.02]], 0.004, { m: "gold", b: 0 })));
    }));
    for (const b of PEAL) k.moving(b.name, () => k.at(...b.at, () => hung(k, b.r, 20)));
  },
};

export const BELL: Model[] = [pavilion, campanile, clocktower, keep, orloj];
