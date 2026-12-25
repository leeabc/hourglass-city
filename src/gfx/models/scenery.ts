/** Everything that is not a building: the plates, the ledges, the brass around the glass, the great clock and the people. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model } from "@leeabc/engine/kit";
import { waist } from "../glass.ts";

const BRASS: Mat = { c: "#a87a36", t: T.metal, r: 0.34, m: 1, s: 0.7 }, DARK: Mat = { c: "#5a4326", t: T.metal, r: 0.48, m: 1, s: 0.7 }, IRON: Mat = { c: "#43474d", t: T.metal, r: 0.52, m: 0.9, s: 0.7 };
const STONE: Mat = { c: "#a99a83", t: T.stone, r: 0.86, s: 0.8 }, LAMP: Mat = { c: "#ffbf66", t: T.glow, r: 0.3, g: 9 };

/** Oval outline of the glass at the plate, scaled. */
const oval = (n: number, s: number, extra = 0) => {
  const [x, z] = waist(4.5);
  return Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * (x * s + extra), Math.sin((i / n) * Math.PI * 2) * (z * s + extra)] as const);
};
/** Slab with an oval outline lying flat, its top at y. */
const disc = (k: Kit, s: number, extra: number, y: number, h: number, m: string, n = 72) => k.at(0, y - h / 2, 0, () => k.turn(-90, 0, 0, () => k.prism(oval(n, s, extra), h, { m, b: Math.min(0.03, h * 0.3) })));

function streetlamp(k: Kit, h = 0.42) {
  k.lathe([[0.035, 0], [0.035, 0.012], [0.018, 0.03], [0.012, 0.06], [0.009, h * 0.6], [0.007, h]], 8, { m: "iron" });
  k.at(0, h * 0.72, 0, () => k.pair(() => k.tube([[0, 0, 0], [0.03, 0.02, 0], [0.045, 0.045, 0]], 0.004, { m: "iron", sides: 5 })));
  k.at(0, h, 0, () => k.lantern(0.03, { frame: "iron", glass: "lamp" }));
}
function tree(k: Kit, s = 1) {
  k.scale(s, s, s, () => {
    k.box(0.2, 0.02, 0.2, { m: "stone", b: 0.006 });
    k.tube([[0, 0.02, 0], [0.012, 0.14, 0.006], [-0.008, 0.26, 0], [0.006, 0.36, 0.01]], 0.024, { m: "wood", r2: 0.012, sides: 8 });
    for (const [x, y, z] of [[0.09, 0.32, 0.02], [-0.08, 0.34, -0.03], [0.01, 0.33, -0.09]] as const) k.tube([[0, 0.22, 0], [x * 0.6, y - 0.03, z * 0.6], [x, y, z]], 0.01, { m: "wood", r2: 0.005, sides: 6 });
    k.at(0, 0.27, 0, () => k.leaves(0.135, 420, { m: "leaf", size: 0.042 }));
    k.at(0.09, 0.27, 0.03, () => k.leaves(0.09, 220, { m: "leaf", size: 0.04 }));
    k.at(-0.08, 0.3, -0.03, () => k.leaves(0.095, 220, { m: "leaf", size: 0.04 }));
  });
}
function bench(k: Kit) {
  for (let i = 0; i < 3; i++) k.at(0, 0.045, -0.016 + i * 0.016, () => k.box(0.16, 0.007, 0.013, { m: "wood", b: 0.002 }));
  for (let i = 0; i < 2; i++) k.at(0, 0.066 + i * 0.018, -0.03, () => k.box(0.16, 0.013, 0.006, { m: "wood", b: 0.002 }));
  k.pair(() => k.at(0.066, 0, -0.01, () => k.box(0.008, 0.1, 0.04, { m: "iron", b: 0.002 })));
}
function fountain(k: Kit) {
  k.lathe([[0, 0], [0.24, 0], [0.24, 0.06], [0.255, 0.07], [0.255, 0.085], [0.215, 0.085], [0.205, 0.04], [0, 0.04]], 32, { m: "stone" });
  k.drum(0.2, 0.062, 32, { m: "water", b: 0 });
  k.column(0.028, 0.2, { m: "stone", seg: 12 });
  k.at(0, 0.2, 0, () => k.lathe([[0, 0], [0.03, 0], [0.11, 0.035], [0.115, 0.045], [0.1, 0.045], [0, 0.03]], 24, { m: "stone" }));
  k.at(0, 0.24, 0, () => (k.lathe([[0.022, 0], [0.01, 0.04], [0.018, 0.07], [0, 0.09]], 10, { m: "brass" }), k.at(0, 0.085, 0, () => k.ball(0.018, 10, { m: "brass" }))));
}
function cart(k: Kit) {
  k.at(0, 0.07, 0, () => (k.box(0.2, 0.05, 0.11, { m: "wood" }), k.at(0, 0.05, 0, () => k.row(3, 0.11, (i) => k.leaves(0.032, 40, { m: i === 1 ? "cloth" : "leaf", size: 0.02 })))));
  for (const z of [0.065, -0.065]) k.at(-0.02, 0.05, z, () => k.gear(0.05, 24, 0.01, { m: "wood", spokes: 8 }));
  k.pair(() => k.at(0.09, 0.07, 0.05, () => k.box(0.006, 0.19, 0.006, { m: "wood" })));
  for (let i = 0; i < 5; i++) k.at(-0.084 + i * 0.042, 0.25, 0, () => k.turn(14, 0, 0, () => k.box(0.042, 0.006, 0.17, { m: i % 2 ? "cloth" : "plain", b: 0.002 })));
}

/** One end of the glass: a cobbled square on a drum of brass machinery. The city's floor is y = 0. */
const plate: Model = {
  mats: {
    cobble: { c: "#b7a588", t: T.cobble, r: 0.8, s: 0.55 }, stone: STONE, brass: BRASS, dark: DARK, iron: IRON, lamp: LAMP,
    wood: { c: "#6a472c", t: T.wood, r: 0.75 }, leaf: { c: "#46632b", t: T.leaf, r: 0.74 }, water: { c: "#2f6f78", t: T.crystal, r: 0.05 }, cloth: { c: "#b8442f", t: T.canvas, r: 0.9 }, plain: { c: "#e6d7b8", t: T.canvas, r: 0.9 },
    pane: { c: "#ffb35c", t: T.pane, r: 0.08 }, frame: BRASS,
  },
  build(k) {
    disc(k, 1, -0.02, 0, 0.09, "cobble");
    // A paved strip under the houses, a kerb where the glass meets the stone.
    k.at(0, -0.02, 0, () => k.box(7.06, 0.024, 1.0, { m: "stone", b: 0.006 }));
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2, [x, z] = waist(4.5);
      k.at(Math.cos(a) * (x - 0.09), -0.02, Math.sin(a) * (z - 0.09), () => k.turn(0, -(a * 180) / Math.PI - 90, 0, () => k.box(0.3, 0.075, 0.1, { m: "stone", b: 0.012 })));
    }
    // Drum: rim, frieze of arches with light behind, teeth, foot.
    disc(k, 1, 0.16, 0.05, 0.12, "brass");
    disc(k, 1, 0.1, -0.07, 0.3, "dark");
    disc(k, 1, 0.22, -0.34, 0.1, "brass");
    disc(k, 1, 0.05, -0.44, 0.16, "dark");
    disc(k, 1, 0.34, -0.58, 0.16, "brass");
    const rim = (n: number, extra: number, y: number, f: (i: number) => void) => {
      const pts = oval(n, 1, extra);
      pts.forEach(([x, z], i) => {
        const [x1, z1] = pts[(i + 1) % n]!;
        k.at(x, y, z, () => k.turn(0, (Math.atan2(z1 - z, -(x1 - x)) * 180) / Math.PI, 0, () => f(i)));
      });
    };
    rim(56, 0.105, -0.33, (i) => (i % 2 ? k.window(0.15, 0.19, { arch: true, bars: [2, 2], t: 0.016 }) : k.at(0, 0, 0.02, () => k.column(0.016, 0.24, { m: "brass", seg: 8 }))));
    rim(120, 0.23, -0.42, () => k.box(0.055, 0.075, 0.06, { m: "brass", b: 0.008 }));
    rim(84, 0.17, 0.035, () => k.ball(0.022, 8, { m: "brass" }));
    // The square itself.
    for (const x of [-3.05, -1.5, 1.5, 3.05]) k.at(x, 0, 1.0 - Math.abs(x) * 0.05, () => streetlamp(k));
    k.at(0, 0, 1.25, () => fountain(k));
    k.at(-2.3, 0, 1.05, () => tree(k, 1.1));
    k.at(2.25, 0, 1.12, () => tree(k, 0.95));
    k.at(-3.5, 0, 0.72, () => tree(k, 0.8));
    k.at(-0.8, 0, 1.55, () => k.turn(0, 160, 0, () => bench(k)));
    k.at(0.78, 0, 1.55, () => k.turn(0, 200, 0, () => bench(k)));
    k.at(3.4, 0, 0.78, () => k.turn(0, -25, 0, () => cart(k)));
    k.at(1.9, 0, 0.72, () => k.turn(0, 12, 0, () => bench(k)));
    // Bollards with chain along the front edge.
    for (let i = 0; i < 9; i++) {
      const at = (j: number) => {
        const a = Math.PI * (0.22 + (0.56 * j) / 9), [x, z] = waist(4.5);
        return [Math.cos(a) * (x - 0.3), Math.sin(a) * (z - 0.26)] as const;
      }, [x, z] = at(i), [x1, z1] = at(i + 1);
      k.at(x, 0, z, () => k.lathe([[0.024, 0], [0.024, 0.015], [0.014, 0.03], [0.013, 0.1], [0.02, 0.11], [0.018, 0.13], [0, 0.14]], 8, { m: "iron" }));
      k.chain([x, 0.1, z], [x1, 0.1, z1], { m: "iron", link: 0.05, sag: 0.045 });
    }
  },
};

/** A shelf on the slope of the glass: it stops whatever falls against it. Its face is y = 0, the glass is above. */
const ledge: Model = {
  mats: { stone: STONE, brass: BRASS, dark: DARK, iron: IRON, lamp: LAMP },
  build(k) {
    k.box(0.98, 0.05, 0.9, { m: "stone", b: 0.01 });
    k.at(0, 0.05, 0, () => k.box(0.94, 0.02, 0.86, { m: "brass", b: 0.006 }));
    k.at(0, 0.006, 0.455, () => k.box(0.98, 0.038, 0.012, { m: "brass", b: 0.003 }));
    for (let i = 0; i < 9; i++) k.at(-0.44 + i * 0.11, 0.016, 0.463, () => k.ball(0.008, 6, { m: "dark" }));
    for (const x of [-0.32, 0.32]) for (const z of [0.3, -0.3]) k.tube([[x, 0.07, z], [x * 1.05, 0.16, z * 1.08], [x * 1.3, 0.2, z * 1.12]], 0.013, { m: "dark", sides: 6 });
    k.tube([[-0.42, 0.11, 0.34], [0.42, 0.11, 0.34]], 0.012, { m: "brass", sides: 8 });
  },
};

/** The brass that carries the glass, with its bearings halfway up. */
const frame: Model = {
  mats: { brass: BRASS, dark: DARK, iron: IRON, lamp: LAMP },
  parts: { left: { at: [-4.62, 0, 0.75], axis: [0, 0, 1] }, right: { at: [4.62, 0, 0.75], axis: [0, 0, 1] } },
  build(k) {
    k.pair((side) => {
      for (const z of [0.55, -0.75]) k.at(4.36, -4.46, z, () => {
        k.lathe([[0, 0], [0.14, 0], [0.14, 0.08], [0.1, 0.14], [0.085, 0.3], [0.06, 0.42], [0.052, 0.6], [0.05, 4.0], [0.075, 4.1], [0.075, 4.82], [0.05, 4.92], [0.052, 8.3], [0.06, 8.5], [0.085, 8.62], [0.1, 8.78], [0.14, 8.84], [0.14, 8.92], [0, 8.92]], 20, { m: "brass" });
        // A ribbon of darker metal winds up the shaft.
        for (const [a, b] of [[0.7, 3.95], [4.98, 8.2]] as const) k.tube(Array.from({ length: 90 }, (_, i) => [Math.cos(i * 0.42) * 0.054, a + ((b - a) * i) / 89, Math.sin(i * 0.42) * 0.054] as const), 0.012, { m: "dark", sides: 5 });
        for (const y of [0.6, 4.1, 4.82, 8.3]) k.at(0, y, 0, () => k.hoop(0.078, 0.02, { m: "brass", seg: 20 }));
        for (const y of [2.3, 6.6]) k.at(0, y, 0, () => (k.hoop(0.07, 0.026, { m: "brass", seg: 20 }), k.at(0.09, -0.02, 0.06, () => k.lantern(0.05, { glass: "lamp" }))));
      });
      // Bearing block and a train of gears.
      k.at(4.4, -0.42, -0.08, () => k.box(0.3, 0.84, 1.1, { m: "dark", b: 0.03 }));
      k.at(4.4, -0.3, 0.49, () => k.box(0.22, 0.6, 0.05, { m: "brass", b: 0.015 }));
      k.moving(side > 0 ? "right" : "left", () => k.at(4.62, 0, 0.75, () => k.gear(0.46, 22, 0.07, { m: "brass", spokes: 6 })));
      k.at(4.62, 0, 0.7, () => k.turn(90, 0, 0, () => k.drum(0.07, 0.16, 14, { m: "dark" })));
      for (const y of [1, -1]) k.tube([[4.4, y * 0.35, -0.3], [3.9, y * 0.62, -0.25], [3.1, y * 1.05, -0.15], [waist(1.5)[0] + 0.03, y * 1.5, 0]], 0.04, { m: "brass", sides: 8 });
    });
    // Bands round the glass at every shelf.
    // The middle ones stop at the sides, or they would cross in front of the houses.
    for (const [y, r, whole] of [[0.5, 0.045, true], [1.5, 0.036, false], [2.5, 0.036, false], [4.36, 0.05, true]] as const) for (const s of [1, -1]) {
      const [x, z] = waist(y), on = (i: number, out: number) => {
        const a = whole ? (i / 72) * Math.PI * 2 : Math.PI * (0.92 + (i / 71) * 1.16);
        return [Math.cos(a) * (x + out), y * s, Math.sin(a) * (z + out)] as const;
      };
      k.tube(Array.from({ length: 72 }, (_, i) => on(i, 0.02)), r, { m: "brass", sides: 8, closed: whole });
      for (let i = 0; i < 72; i += 3) k.at(...on(i, 0.05), () => k.at(0, -r * 0.5, 0, () => k.ball(r * 0.5, 6, { m: "dark" })));
    }
  },
};

/** The great clock the glass hangs in front of. It belongs to the sky and turns with it. */
const clock: Model = {
  mats: { brass: { ...BRASS, r: 0.42 }, dark: DARK, lamp: LAMP, lit: { c: "#dba850", t: T.metal, r: 0.3, m: 1, s: 0.7 } },
  build(k) {
    k.turn(90, 0, 0, () => {
      for (const [R, r] of [[7.3, 0.07], [6.9, 0.03], [8.5, 0.09], [8.72, 0.03]] as const) k.hoop(R, r, { m: "brass", seg: 160, sides: 8 });
    });
    const strokes: Record<string, [number, number, number][]> = { I: [[0, 0, 0]], V: [[-0.09, 0, 13], [0.09, 0, -13]], X: [[0, 0, 22], [0, 0, -22]] };
    ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"].forEach((n, i) => k.turn(0, 0, -i * 30, () => k.at(0, 7.9, 0, () => {
      const wide = { I: 0.19, V: 0.4, X: 0.4 } as Record<string, number>, total = [...n].reduce((s, c) => s + wide[c]!, 0);
      let x = -total / 2;
      for (const c of n) {
        x += wide[c]! / 2;
        for (const [dx, dy, a] of strokes[c]!) k.at(x + dx, dy, 0, () => k.turn(0, 0, a, () => k.at(0, -0.31, 0, () => k.box(0.1, 0.66, 0.09, { m: "lit", b: 0.02 }))));
        x += wide[c]! / 2;
      }
    })));
    for (let i = 0; i < 60; i++) k.turn(0, 0, i * 6, () => k.at(0, 7.05, 0, () => k.box(i % 5 ? 0.025 : 0.07, i % 5 ? 0.12 : 0.17, 0.05, { m: "dark", b: 0.006 })));
    for (let i = 0; i < 24; i++) k.turn(0, 0, i * 15, () => k.at(0, 8.62, 0, () => k.ball(0.05, 10, { m: i % 2 ? "dark" : "lamp" })));
  },
};

/** Who walks the streets. The last three go on four legs. */
export const JOBS = ["towner", "baker", "gardener", "watchman", "wizard", "bard", "child", "pedlar", "cat", "dog", "rabbit"] as const;
export type Job = (typeof JOBS)[number];
const ALL = JOBS.map((_, i) => i), PEOPLE = ALL.slice(0, 8), only = (...jobs: Job[]) => jobs.map((j) => JOBS.indexOf(j));
const EYES: Mat = { c: "#0c0b0c", t: T.crystal, r: 0.1 }, COLLAR: Mat = { c: "#c03028", t: T.canvas, r: 0.8 };
/**
 * Everything anyone could wear or be is in one model, and each trade is drawn with its share of it. Each stuff therefore says who has it.
 */
const STUFF: Record<string, [Mat, number[]]> = {
  coat: [{ c: "#7a2b1c", t: T.canvas, r: 0.9 }, PEOPLE], trousers: [{ c: "#2b2a33", t: T.canvas, r: 0.9 }, PEOPLE], skin: [{ c: "#c98f68", t: T.plaster, r: 0.7 }, PEOPLE],
  paper: [{ c: "#d8502f", t: T.canvas, r: 0.8 }, ALL], wood: [{ c: "#4a3020", t: T.wood, r: 0.7 }, PEOPLE], lamp: [{ ...LAMP, g: 14 }, PEOPLE],
  hat: [{ c: "#2b2a33", t: T.canvas, r: 0.9 }, only("towner")],
  toque: [{ c: "#cbc1ac", t: T.canvas, r: 0.9 }, only("baker")], loaf: [{ c: "#c07a35", t: T.plaster, r: 0.7 }, only("baker")],
  straw: [{ c: "#d3ab5c", t: T.canvas, r: 0.9 }, only("gardener")], bloom: [{ c: "#d0476a", t: T.leaf, r: 0.7 }, only("gardener")],
  steel: [{ c: "#8d969e", t: T.metal, r: 0.35, m: 1 }, only("watchman")],
  velvet: [{ c: "#2b2459", t: T.canvas, r: 0.8 }, only("wizard")], orb: [{ c: "#8fd0ff", t: T.glow, r: 0.2, g: 5 }, only("wizard")],
  beret: [{ c: "#a02638", t: T.canvas, r: 0.9 }, only("bard")], lute: [{ c: "#b5722e", t: T.wood, r: 0.5 }, only("bard")],
  balloon: [{ c: "#d83a34", t: T.canvas, r: 0.4 }, only("child")], sack: [{ c: "#8a6a42", t: T.canvas, r: 0.95 }, only("pedlar")],
  cat: [{ c: "#b0662a", t: T.canvas, r: 0.95 }, only("cat")], dog: [{ c: "#9a6a34", t: T.canvas, r: 0.95 }, only("dog")], rabbit: [{ c: "#d8cfc0", t: T.canvas, r: 0.95 }, only("rabbit")],
  catEyes: [EYES, only("cat")], dogEyes: [EYES, only("dog")], rabbitEyes: [EYES, only("rabbit")], catCollar: [COLLAR, only("cat")], dogCollar: [COLLAR, only("dog")],
};
const NAMES = Object.keys(STUFF);
/** Number of a stuff, and for every stuff a bit for each trade that has it. */
export const stuff = (name: string) => NAMES.indexOf(name);
export const WEARERS = Object.values(STUFF).map(([, who]) => who.reduce((bits, i) => bits | (1 << i), 0));
/** Height of the hips of the four-legged, which the shader swings the legs from. */
export const HIPS = { cat: 0.2, dog: 0.28, rabbit: 0.09 };

/** What the trades wear and carry, on a figure one unit tall. */
function trades(k: Kit) {
  const head = (y: number, f: () => void) => k.at(0, y, 0, f);
  head(0.89, () => k.lathe([[0.14, 0], [0.14, 0.012], [0.08, 0.02], [0.07, 0.085], [0, 0.095]], 10, { m: "hat" }));
  // Baker: tall hat, apron, a tray of loaves.
  head(0.85, () => k.lathe([[0.088, 0], [0.085, 0.07], [0.13, 0.11], [0.135, 0.17], [0.08, 0.215], [0, 0.22]], 9, { m: "toque" }));
  k.at(0, 0.34, 0.125, () => k.box(0.15, 0.3, 0.02, { m: "toque", b: 0.006 }));
  k.at(0, 0.55, 0.27, () => (k.box(0.3, 0.018, 0.17, { m: "toque", b: 0.004 }), k.row(3, 0.2, () => k.scale(0.8, 0.75, 1.5, () => k.ball(0.045, 6, { m: "loaf" })))));
  // Gardener: a wide straw hat and an armful of flowers.
  head(0.87, () => k.lathe([[0.235, -0.015], [0.225, 0.006], [0.1, 0.03], [0.085, 0.1], [0, 0.11]], 11, { m: "straw" }));
  k.at(-0.06, 0.6, 0.18, () => k.leaves(0.1, 34, { m: "bloom", size: 0.06 }));
  // Watchman: helmet with a comb, halberd.
  head(0.86, () => (k.lathe([[0.115, 0], [0.108, 0.02], [0.09, 0.07], [0.05, 0.11], [0, 0.12]], 10, { m: "steel" }), k.at(0, 0.03, -0.01, () => k.box(0.018, 0.13, 0.17, { m: "steel", b: 0.005 }))));
  k.at(0.215, 0, 0.12, () => {
    k.tube([[0, 0.02, 0], [0, 1.4, 0]], 0.014, { m: "steel", sides: 5 });
    k.at(0, 1.16, 0, () => k.prism([[0, 0], [0.13, -0.04], [0.15, 0.06], [0.13, 0.16], [0, 0.11]], 0.012, { m: "steel", b: 0 }));
    k.at(0, 1.38, 0, () => k.lathe([[0.024, 0], [0, 0.15]], 5, { m: "steel" }));
  });
  // Wizard: a pointed hat, a robe to the ground, a staff with a light in it.
  head(0.86, () => k.lathe([[0.21, 0], [0.2, 0.014], [0.095, 0.03], [0.07, 0.14], [0.035, 0.28], [0, 0.42]], 11, { m: "velvet" }));
  k.at(0, 0.03, 0, () => k.lathe([[0.2, 0], [0.165, 0.2], [0.135, 0.38], [0.12, 0.42]], 11, { m: "velvet" }));
  k.at(0.215, 0, 0.12, () => (k.tube([[0, 0, 0], [0.01, 0.6, 0], [-0.005, 1.1, 0]], 0.016, { m: "velvet", sides: 5 }), k.at(0, 1.16, 0, () => k.ball(0.06, 8, { m: "orb" }))));
  // Bard: a beret with a feather, a lute across the chest.
  k.at(0.02, 0.88, 0, () => (k.scale(1, 0.38, 1, () => k.ball(0.125, 9, { m: "beret" })), k.tube([[0.08, 0.02, 0], [0.12, 0.12, -0.05], [0.08, 0.2, -0.13]], 0.018, { m: "toque", sides: 4, r2: 0.004 }), k.tube([[0.08, 0.02, 0], [0.13, 0.12, -0.05], [0.09, 0.21, -0.13]], 0.018, { m: "lute", sides: 4, r2: 0.004 })));
  k.at(-0.04, 0.55, 0.15, () => k.turn(0, 0, -62, () => (k.scale(0.85, 1.15, 0.45, () => k.ball(0.105, 9, { m: "lute" })), k.at(0, 0.08, 0.01, () => k.box(0.035, 0.27, 0.022, { m: "lute", b: 0.004 })))));
  // Child: a balloon on a string.
  k.tube([[0.17, 1.02, 0.03], [0.19, 1.3, 0.02], [0.17, 1.52, 0]], 0.007, { m: "balloon", sides: 4 });
  k.at(0.17, 1.68, 0, () => k.scale(1, 1.18, 1, () => k.ball(0.15, 10, { m: "balloon" })));
  // Pedlar: a turban, a sack on the back.
  k.at(0, 0.88, 0, () => (k.scale(1, 0.72, 1, () => k.ball(0.115, 9, { m: "sack" })), k.at(0, -0.02, 0, () => k.hoop(0.085, 0.032, { m: "sack", seg: 10, sides: 5 }))));
  k.at(0.03, 0.55, -0.21, () => k.scale(1, 1.2, 0.85, () => k.ball(0.17, 9, { m: "sack" })));
}
/** The four-legged, noses towards +z, on the same scale as the people but a little large for their kind, or nobody would see them. */
function beasts(k: Kit) {
  // Legs run up into the body, so that a stride opens no gap.
  const legs = (m: string, h: number, x: number, z: number, t: number) => {
    for (const [part, s] of [["pawsA", 1], ["pawsB", -1]] as const) k.moving(part, () => {
      k.at(s * x, 0, z, () => k.box(t, h * 1.38, t * 1.15, { m, b: 0.006 }));
      k.at(-s * x, 0, -z, () => k.box(t, h * 1.38, t * 1.15, { m, b: 0.006 }));
    });
  };
  k.at(0, 0.27, -0.01, () => k.scale(0.8, 0.88, 1.75, () => k.ball(0.105, 9, { m: "cat" })));
  legs("cat", HIPS.cat, 0.048, 0.12, 0.04);
  k.moving("tail", () => k.tube([[0, 0.3, -0.16], [0, 0.4, -0.25], [0, 0.54, -0.26], [0.02, 0.64, -0.2]], 0.023, { m: "cat", sides: 6, r2: 0.015 }));
  k.moving("head", () => {
    k.at(0, 0.38, 0.18, () => (k.ball(0.09, 9, { m: "cat" }), k.pair(() => k.at(0.05, 0.05, 0, () => k.prism([[-0.035, 0], [0.035, 0], [0.012, 0.075]], 0.026, { m: "cat", b: 0 }))), k.pair(() => k.at(0.034, 0.012, 0.078, () => k.ball(0.015, 5, { m: "catEyes" })))));
    k.at(0, 0.32, 0.14, () => k.turn(60, 0, 0, () => k.hoop(0.07, 0.013, { m: "catCollar", seg: 9, sides: 4 })));
  });

  k.at(0, 0.36, -0.01, () => k.scale(0.85, 0.92, 1.75, () => k.ball(0.125, 9, { m: "dog" })));
  legs("dog", HIPS.dog, 0.06, 0.145, 0.054);
  k.moving("tail", () => k.tube([[0, 0.41, -0.2], [0, 0.52, -0.29], [0, 0.63, -0.28]], 0.027, { m: "dog", sides: 6, r2: 0.016 }));
  k.moving("head", () => {
    k.at(0, 0.52, 0.23, () => {
      k.ball(0.102, 9, { m: "dog" });
      k.at(0, -0.055, 0.1, () => k.box(0.075, 0.06, 0.1, { m: "dog", b: 0.014 }));
      k.at(0, 0.004, 0.152, () => k.ball(0.021, 5, { m: "dogEyes" }));
      k.pair(() => (k.at(0.042, 0.03, 0.084, () => k.ball(0.016, 5, { m: "dogEyes" })), k.at(0.1, -0.075, -0.01, () => k.turn(0, 0, 10, () => k.box(0.026, 0.125, 0.07, { m: "dog", b: 0.009 })))));
    });
    k.at(0, 0.44, 0.17, () => k.turn(55, 0, 0, () => k.hoop(0.088, 0.017, { m: "dogCollar", seg: 9, sides: 4 })));
  });

  k.at(0, 0.15, -0.02, () => k.scale(0.95, 1, 1.35, () => k.ball(0.12, 9, { m: "rabbit" })));
  k.moving("pawsA", () => k.pair(() => k.at(0.045, 0, 0.11, () => k.box(0.036, 0.1, 0.05, { m: "rabbit", b: 0.006 }))));
  k.moving("pawsB", () => k.pair(() => k.at(0.08, 0, -0.07, () => k.box(0.045, 0.06, 0.15, { m: "rabbit", b: 0.01 }))));
  k.moving("tail", () => k.at(0, 0.19, -0.18, () => k.ball(0.045, 6, { m: "rabbit" })));
  k.moving("head", () => k.at(0, 0.29, 0.13, () => {
    k.ball(0.085, 9, { m: "rabbit" });
    k.pair(() => (k.at(0.04, 0.17, -0.03, () => k.turn(-12, 0, -9, () => k.scale(0.3, 1.3, 0.42, () => k.ball(0.105, 7, { m: "rabbit" })))), k.at(0.045, 0.015, 0.068, () => k.ball(0.015, 5, { m: "rabbitEyes" }))));
  }));
}

/** Everyone at once, people one unit tall. Coats, trousers and fur are dyed one by one in the shader. */
const folk: Model = {
  mats: Object.fromEntries(Object.entries(STUFF).map(([name, [mat]]) => [name, mat])),
  // Nobody is taller than this, not even in the air, and up there they turn head over heels.
  scale: 0.32,
  loose: true,
  // The shader knows these by their order.
  parts: Object.fromEntries(["legL", "legR", "armL", "armR", "umbrella", "lantern", "pawsA", "pawsB", "tail", "head"].map((name) => [name, { at: [0, 0, 0] as const }])),
  build(k) {
    trades(k);
    beasts(k);
    k.at(0, 0.32, 0, () => k.lathe([[0.15, 0], [0.13, 0.2], [0.115, 0.36], [0.12, 0.42], [0.06, 0.48], [0, 0.48]], 10, { m: "coat" }));
    k.at(0, 0.79, 0, () => k.ball(0.085, 10, { m: "skin" }));
    k.moving("legL", () => k.at(0.06, 0, 0, () => (k.box(0.075, 0.42, 0.085, { m: "trousers", b: 0.01 }), k.at(0, 0, 0.02, () => k.box(0.08, 0.05, 0.13, { m: "wood", b: 0.01 })))));
    k.moving("legR", () => k.at(-0.06, 0, 0, () => (k.box(0.075, 0.42, 0.085, { m: "trousers", b: 0.01 }), k.at(0, 0, 0.02, () => k.box(0.08, 0.05, 0.13, { m: "wood", b: 0.01 })))));
    k.moving("armL", () => k.at(-0.145, 0.42, 0, () => (k.box(0.055, 0.33, 0.065, { m: "coat", b: 0.01 }), k.at(0, -0.04, 0, () => k.ball(0.03, 6, { m: "skin" })))));
    k.moving("armR", () => k.at(0.145, 0.42, 0, () => (k.box(0.055, 0.33, 0.065, { m: "coat", b: 0.01 }), k.at(0, -0.04, 0, () => k.ball(0.03, 6, { m: "skin" })))));
    k.moving("umbrella", () => k.at(0.13, 1.02, 0.06, () => {
      k.tube([[0, 0, 0], [0, 0.4, 0]], 0.011, { m: "paper", sides: 5 });
      k.at(0, 0.18, 0, () => k.lathe([[0.42, 0], [0.33, 0.09], [0.18, 0.165], [0.02, 0.2]], 10, { m: "paper" }));
    }));
    k.moving("lantern", () => k.at(0.17, 0.34, 0.12, () => (k.ball(0.055, 8, { m: "lamp" }), k.at(0, 0.11, 0, () => k.drum(0.03, 0.015, 8, { m: "wood" })))));
  },
};

export const SCENERY: Record<string, Model> = { plate, ledge, frame, clock, folk };
