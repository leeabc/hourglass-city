/** 燈塔: keepers of the light, from a street lamp to a sun made by hand. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Mat, Model, V2, V3 } from "@leeabc/engine/kit";
import { arch, finial, needle } from "./bell.ts";
import { cage, chimney, cornice, FLOOR, paints, quoins } from "./parts.ts";

/** Lamplight, whiter than a window's. */
const LIGHT: Mat = { c: "#ffd89c", t: T.glow, r: 0.3, g: 5 };
const LENS: Mat = { c: "#d8efe2", t: T.crystal, r: 0.05, g: 5 };
/** Limewash over ashlar, and the red-lead bands painted on it. */
const LIME: Mat = { c: "#ab9f88", t: T.stone, r: 0.86, s: 2.6 };
const OXIDE: Mat = { c: "#5c2f22", t: T.stone, r: 0.8, s: 2.6 };
const RENDER: Mat = { c: "#a89678", t: T.plaster, r: 0.88, s: 1.6 };
const MARBLE: Mat = { c: "#ab9e88", t: T.marble, r: 0.4, s: 2 };
/** Dome copper gone brown, green where the rain runs. */
const WEATHERED: Mat = { c: "#9c7650", t: T.copper, r: 0.46, m: 1, s: 3 };
/** Cast iron under many coats of green paint. */
const CAST: Mat = { c: "#2f4039", t: T.metal, r: 0.46, m: 0.55 };

const RAD = Math.PI / 180;
/** Points of a spiral in the x, y plane, winding in from radius r. */
const curl = (x: number, y: number, r: number, from: number, turns: number, n = 14): V3[] => Array.from({ length: n }, (_, i) => {
  const t = i / (n - 1), a = from + turns * t * Math.PI * 2, q = r * (1 - t * 0.8);
  return [x + Math.cos(a) * q, y + Math.sin(a) * q, 0];
});
/** Smooth path through a few points. */
function sweep(p: readonly V3[], n: number): V3[] {
  const at = (i: number) => p[Math.min(p.length - 1, Math.max(0, i))]!;
  return Array.from({ length: n + 1 }, (_, j) => {
    const s = (j / n) * (p.length - 1), i = Math.min(p.length - 2, Math.floor(s)), t = s - i;
    const f = (k: 0 | 1 | 2) => { const a = at(i - 1)[k], b = at(i)[k], c = at(i + 1)[k], d = at(i + 2)[k]; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
    return [f(0), f(1), f(2)];
  });
}
/** Ribbed dome of radius r and height h, closed by a ball and spike. */
function dome(k: Kit, r: number, h: number, o: { m: string; rib: string; ribs?: number; seg?: number; spike?: number }) {
  const line: V2[] = Array.from({ length: 9 }, (_, i) => [r * Math.cos((i / 8) * 86 * RAD), h * Math.sin((i / 8) * 86 * RAD)]);
  k.lathe([[0, -0.004], [r * 1.08, -0.004], [r * 1.08, 0.004], ...line], o.seg ?? 28, { m: o.m });
  k.around(o.ribs ?? 12, 0, () => k.tube(line.map(([x, y]) => [0, y, x] as const), r * 0.024, { m: o.rib, sides: 4, r2: r * 0.012 }));
  if (o.spike) k.at(0, h - 0.002, 0, () => (k.lathe([[r * 0.2, 0], [r * 0.18, h * 0.08], [r * 0.09, h * 0.14], [0, h * 0.14]], 12, { m: o.rib }), k.at(0, h * 0.1, 0, () => finial(k, o.spike!, o.rib))));
}
/** Glazed cage of a lantern room: sill, mullions and crossing astragals, open so that the light inside shows. */
function glazing(k: Kit, r: number, h: number, n: number) {
  const m = "brass";
  const on = (i: number, y: number): V3 => [Math.sin((i / n) * Math.PI * 2) * r, y, Math.cos((i / n) * Math.PI * 2) * r];
  for (const y of [0, h]) k.at(0, y, 0, () => k.hoop(r, 0.0042, { m, seg: n * 2, sides: 5 }));
  k.at(0, h / 2, 0, () => k.hoop(r, 0.0018, { m, seg: n * 2, sides: 4 }));
  for (let i = 0; i < n; i++) {
    k.tube([on(i, 0), on(i, h)], 0.0032, { m, sides: 5 });
    k.tube([on(i, 0), on(i + 1, h)], 0.0014, { m, sides: 3 });
    k.tube([on(i + 1, 0), on(i, h)], 0.0014, { m, sides: 3 });
  }
}
/** Fresnel lens standing on the origin: a burning core behind stacked prisms, with `n` bull's eyes that sweep as it turns. */
function fresnel(k: Kit, r: number, h: number, n = 4) {
  k.drum(r * 0.8, h * 0.07, 20, { m: "brass" });
  k.at(0, h * 0.07, 0, () => k.lathe([[r * 0.56, 0], [r * 0.8, h * 0.2], [r * 0.86, h * 0.43], [r * 0.8, h * 0.66], [r * 0.56, h * 0.86], [0, h * 0.86]], 20, { m: "light" }));
  for (const y of [0.13, 0.22, 0.31, 0.69, 0.78, 0.87]) {
    const R = r * (0.64 + 0.32 * Math.sin(y * Math.PI));
    k.at(0, h * y, 0, () => k.lathe([[R * 0.93, -h * 0.014], [R, 0], [R * 0.93, h * 0.016]], 20, { m: "lens" }));
  }
  k.around(n, r * 0.92, () => k.at(0, h * 0.5, 0, () => k.turn(90, 0, 0, () => {
    k.lathe([[r * 0.24, 0], [r * 0.2, r * 0.1], [0, r * 0.17]], 14, { m: "light" });
    for (const q of [0.3, 0.41]) k.hoop(r * q, r * 0.035, { m: "lens", seg: 16, sides: 4 });
    k.hoop(r * 0.5, r * 0.03, { m: "brass", seg: 18, sides: 4 });
  })));
  k.around(n, r * 0.86, () => k.box(r * 0.07, h, r * 0.07, { m: "brass", b: 0 }), 180 / n);
  k.at(0, h * 0.94, 0, () => k.lathe([[r * 0.88, 0], [r * 0.88, h * 0.05], [r * 0.4, h * 0.13], [0, h * 0.14]], 20, { m: "brass" }));
}

/** Six-sided street lantern of glass radius r, about 3.6 r tall, its foot at the origin. */
function lamp(k: Kit, r: number) {
  k.lathe([[0, 0], [r * 0.1, r * 0.08], [r * 0.16, r * 0.2], [r * 0.08, r * 0.28], [r * 0.34, r * 0.42], [r * 0.66, r * 0.5], [r * 0.66, r * 0.58], [0, r * 0.58]], 12, { m: "cast" });
  k.at(0, r * 0.58, 0, () => {
    k.lathe([[r * 0.58, 0], [r * 0.92, r * 1.5], [0, r * 1.5]], 6, { m: "light" });
    k.around(6, 0, () => {
      k.tube([[0, 0, r * 0.62], [0, r * 1.52, r * 0.97]], r * 0.05, { m: "cast", sides: 4 });
      k.at(0, r * 1.52, r, () => k.lathe([[r * 0.07, 0], [r * 0.09, r * 0.09], [r * 0.03, r * 0.17], [0, r * 0.28]], 6, { m: "gold" }));
    });
    // Glazing bars bent across each pane.
    k.at(0, r * 1.08, 0, () => k.hoop(r * 0.84, r * 0.028, { m: "cast", seg: 6, sides: 4 }));
    k.at(0, r * 1.5, 0, () => {
      k.lathe([[r * 1.04, 0], [r * 1.08, r * 0.08], [r * 0.98, r * 0.12], [r * 0.7, r * 0.3], [r * 0.44, r * 0.55], [r * 0.36, r * 0.7], [r * 0.4, r * 0.76], [r * 0.4, r * 0.9], [r * 0.22, r * 1.04], [0, r * 1.06]], 12, { m: "cast" });
      k.at(0, r * 1.02, 0, () => finial(k, r * 0.55, "gold"));
    });
  });
}

const street: Model = {
  mats: { ...paints(1, "gold", "timber", "leaf", "bloom", "cobble"), cast: CAST, light: LIGHT },
  build(k) {
    cage(k, 1);
    k.at(0, FLOOR, 0, () => {
      k.drum(0.385, 0.012, 48, { m: "cobble" });
      k.at(0, 0.012, 0, () => k.drum(0.3, 0.022, 8, { m: "stone", b: 0.006 }));
      k.at(0, 0.034, 0, () => {
        // Bench of slats bent round a flower bed.
        k.lathe([[0.17, 0], [0.17, 0.05], [0.178, 0.054], [0.178, 0.06], [0.15, 0.06], [0.15, 0.04], [0, 0.04]], 32, { m: "stone" });
        k.around(8, 0.215, () => (k.tube([[0, 0, 0.022], [0, 0.03, 0.03], [0, 0.052, 0.026], [0, 0.052, -0.03]], 0.0042, { m: "cast", sides: 5 }), k.tube([[0, 0, -0.02], [0, 0.052, -0.026]], 0.0042, { m: "cast", sides: 5 })), 22.5);
        for (const r of [0.187, 0.202, 0.217, 0.232, 0.246]) k.at(0, 0.054, 0, () => k.lathe([[r + 0.006, 0], [r + 0.006, 0.006], [r - 0.006, 0.006], [r - 0.006, 0]], 32, { m: "timber" }));
        for (const [n, r, h] of [[17, 0.13, 0.7], [11, 0.1, 1.1]] as const) k.around(n, r, (i) => k.at(0, 0.036, 0, () => (k.leaves(0.018, 27, { m: "leaf", size: 0.013, squash: h }), i % 2 === 0 && [0.006, -0.008].forEach((x) => k.at(x, 0.018 * h * 1.7, x * 0.9, () => k.ball(0.0055, 4, { m: "bloom" }))))));
        // Pedestal with gilded panels.
        k.box(0.15, 0.06, 0.15, { m: "stone" });
        k.at(0, 0.06, 0, () => {
          k.box(0.116, 0.085, 0.116, { m: "stone" });
          k.sides(0.116, 0.116, () => k.at(0, 0.042, 0, () => k.turn(90, 0, 0, () => (k.hoop(0.026, 0.003, { m: "gold", seg: 16, sides: 4 }), k.around(6, 0.011, () => k.hoop(0.007, 0.0016, { m: "gold", seg: 8, sides: 3 }))))));
          k.at(0, 0.085, 0, () => (k.box(0.136, 0.012, 0.136, { m: "stone" }), k.at(0, 0.012, 0, () => k.box(0.108, 0.01, 0.108, { m: "cast", b: 0.003 }))));
        });
      });
      // The standard: a leafy urn, a fluted shaft and gilded collars.
      k.at(0, 0.2, 0, () => {
        k.lathe([[0.05, 0], [0.05, 0.008], [0.036, 0.016], [0.032, 0.03], [0.048, 0.056], [0.05, 0.07], [0.034, 0.094], [0.026, 0.104], [0.032, 0.112], [0.022, 0.124], [0.019, 0.24], [0.026, 0.25], [0.026, 0.262], [0.0165, 0.275], [0.0145, 0.366], [0.026, 0.376], [0.016, 0.386]], 16, { m: "cast" });
        k.around(8, 0.0205, () => k.at(0, 0.126, 0, () => k.box(0.0035, 0.114, 0.004, { m: "cast", b: 0 })));
        for (const [y, r, m] of [[0.016, 0.038, 0.04], [0.1, 0.024, 0.03], [0.245, 0.018, 0.028]] as const) k.around(8, r, () => k.at(0, y, 0, () => k.turn(24, 0, 0, () => k.prism([[-m * 0.24, 0], [m * 0.24, 0], [m * 0.3, m * 0.5], [0, m * 1.15], [-m * 0.3, m * 0.5]], 0.004, { m: "gold", b: 0 }))), 22.5);
        for (const [y, r] of [[0.115, 0.0315], [0.256, 0.0275], [0.376, 0.027]] as const) k.at(0, y, 0, () => k.hoop(r, 0.0035, { m: "gold", seg: 16, sides: 5 }));
      });
      // Whiplash arms: two lanterns hang from the long ones, two stand on the short.
      const bar = (p: readonly V3[], r: number, m = "cast", n = 14, r2 = r) => k.tube(sweep(p, n), r, { m, sides: 6, r2 });
      k.pair(() => {
        bar([[0.012, 0.36, 0], [0.07, 0.335, 0], [0.15, 0.39, 0], [0.2, 0.5, 0], [0.265, 0.54, 0], [0.295, 0.5, 0], [0.29, 0.478, 0]], 0.0115, "cast", 24, 0.0085);
        k.tube(curl(0.255, 0.503, 0.034, 1.3, -1.1), 0.0062, { m: "cast", sides: 5, r2: 0.004 });
        bar([[0.012, 0.44, 0], [0.05, 0.4, 0], [0.105, 0.395, 0], [0.155, 0.41, 0]], 0.0068, "cast", 12);
        k.tube(curl(0.108, 0.338, 0.036, 2.1, 1.3, 18), 0.0056, { m: "cast", sides: 5, r2: 0.0032 });
        bar([[0.193, 0.475, 0], [0.225, 0.44, 0], [0.222, 0.4, 0], [0.205, 0.405, 0]], 0.0058, "cast", 10, 0.003);
        bar([[0.012, 0.47, 0], [0.06, 0.455, 0], [0.115, 0.47, 0], [0.14, 0.51, 0]], 0.0088, "cast", 12);
        k.tube(curl(0.085, 0.497, 0.026, -1.4, 1.2), 0.0036, { m: "cast", sides: 5, r2: 0.002 });
        for (const [x, y, a] of [[0.1, 0.35, 30], [0.182, 0.45, 65], [0.235, 0.53, 25], [0.13, 0.49, 60]] as const) k.at(x, y, 0, () => k.turn(0, 0, a, () => k.prism([[-0.002, -0.006], [0.03, -0.002], [0.012, 0.012]], 0.005, { m: "gold", b: 0 })));
        k.at(0.29, 0.478 - 0.06 * 3.6, 0, () => lamp(k, 0.06));
        k.at(0.14, 0.506, 0, () => lamp(k, 0.046));
      });
      // Short scrolls fore and aft give the arms their depth.
      for (const y of [90, -90]) k.turn(0, y, 0, () => (bar([[0.012, 0.36, 0], [0.05, 0.345, 0], [0.09, 0.375, 0], [0.085, 0.41, 0]], 0.0055, "cast", 12, 0.003), k.tube(curl(0.062, 0.41, 0.024, 0, 1.2), 0.0036, { m: "cast", sides: 5, r2: 0.002 })));
      k.at(0, 0.582, 0, () => lamp(k, 0.074));
      // Bollards and chains keep the carriages off.
      for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.35, 0, z * 0.3, () => (k.lathe([[0.022, 0], [0.022, 0.01], [0.014, 0.018], [0.012, 0.075], [0.018, 0.082], [0.018, 0.09], [0, 0.112]], 10, { m: "cast" }), k.at(0, 0.106, 0, () => k.ball(0.007, 8, { m: "gold" }))));
      k.pair(() => k.chain([0.35, 0.08, -0.29], [0.35, 0.08, 0.29], { m: "trim", link: 0.04, sag: 0.045 }));
      k.chain([-0.34, 0.08, -0.3], [0.34, 0.08, -0.3], { m: "trim", link: 0.04, sag: 0.04 });
    });
  },
};

/** Eight-sided skirt of slates falling from radius a at height h to radius b at the origin, ribbed at its corners. */
function skirt(k: Kit, a: number, b: number, h: number, tile: number) {
  const c = Math.cos(22.5 * RAD), run = (b - a) * c, side = 2 * b * Math.sin(22.5 * RAD);
  k.lathe([[b * 0.96, 0], [a, h - 0.006], [0, h - 0.006]], 8, { m: "slate", from: 22.5 });
  k.lathe([[0, -0.006], [b, -0.006], [b, 0.002], [b * 0.9, 0.006]], 8, { m: "wood", from: 22.5 });
  k.around(8, 0, () => k.at(0, h, a * c, () => k.slope(side, Math.hypot(h, run), Math.atan2(h, run) / RAD, { m: "slate", tile, taper: 1 - a / b })));
  k.around(8, 0, () => (k.tube([[0, h + 0.006, a], [0, h * 0.3 + 0.006, a + (b - a) * 0.6], [0, 0.007, b]], 0.0052, { m: "brass", sides: 5 }), k.at(0, 0.002, b, () => k.ball(0.0066, 6, { m: "gold" }))), 22.5);
}
const lanterns: Model = {
  mats: { ...paints(2, "slate", "wood", "door", "gold", "pane", "leaf", "cobble"), light: LIGHT },
  build(k) {
    cage(k, 2);
    k.at(0, FLOOR, 0, () => {
      k.box(0.86, 0.014, 0.74, { m: "cobble", b: 0.004 });
      // A walled terrace with a stone lantern on every corner.
      k.sides(0.74, 0.62, (q, i) => (i ? k.at(0, 0.014, 0, () => (k.box(q - 0.06, 0.012, 0.03, { m: "stone", b: 0.003 }), k.at(0, 0.012, 0, () => k.rail(q - 0.06, 0.042, { m: "stone", n: Math.round(q / 0.05), top: 0.011 })))) : k.pair(() => k.at(0.24, 0.014, 0, () => (k.box(0.21, 0.012, 0.03, { m: "stone", b: 0.003 }), k.at(0, 0.012, 0, () => k.rail(0.21, 0.042, { m: "stone", n: 6, top: 0.011 })))))));
      const toro = (h: number) => {
        k.box(0.05, h * 0.45, 0.05, { m: "stone" });
        k.at(0, h * 0.45, 0, () => (k.box(0.064, 0.01, 0.064, { m: "stone", b: 0.003 }), k.at(0, 0.01, 0, () => {
          k.box(0.03, 0.04, 0.03, { m: "light", b: 0 });
          for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.018, 0, z * 0.018, () => k.box(0.007, 0.04, 0.007, { m: "stone", b: 0 }));
          k.at(0, 0.04, 0, () => (k.lathe([[0, 0], [0.05, 0], [0.052, 0.006], [0.026, 0.02], [0.008, 0.034], [0, 0.034]], 4, { m: "stone", from: 45 }), k.at(0, 0.03, 0, () => k.ball(0.008, 8, { m: "gold" }))));
        })));
      };
      for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.37, 0.014, z * 0.31, () => toro(0.15));
      k.pair(() => k.at(0.12, 0.014, 0.31, () => toro(0.11)));
      for (const z of [0.2, -0.2]) k.pair(() => k.at(0.285, 0.014, z, () => (k.box(0.08, 0.03, 0.08, { m: "stone" }), k.at(0, 0.024, 0, () => k.leaves(0.034, 170, { m: "leaf", size: 0.015, squash: 1.25 })))));
      const turn = 22.5;
      for (const [r, y, h] of [[0.235, 0.014, 0.022], [0.207, 0.036, 0.02], [0.18, 0.056, 0.02]] as const) k.at(0, y, 0, () => k.turn(0, turn, 0, () => k.drum(r, h, 8, { m: "stone", b: 0.005 })));
      k.at(0, 0.014, 0.225, () => k.stairs(0.13, 0.062, 0.1, 5, { m: "stone" }));
      // The shaft tapers in battered stone, ribbed at its corners.
      k.at(0, 0.076, 0, () => {
        const c = Math.cos(22.5 * RAD);
        k.lathe([[0.148, 0], [0.148, 0.016], [0.138, 0.024], [0.116, 0.245], [0, 0.245]], 8, { m: "stone", from: turn });
        k.around(8, 0, () => k.tube([[0, 0.02, 0.138], [0, 0.245, 0.116]], 0.0078, { m: "stone", sides: 6 }), turn);
        k.at(0, 0.142, 0, () => k.lathe([[0.124, 0], [0.135, 0.003], [0.135, 0.012], [0.124, 0.014]], 8, { m: "stone", from: turn }));
        k.around(8, 0, (i) => k.at(0, 0, 0.1402 * c, () => k.turn(-5.25, 0, 0, () => {
          if (i === 0) k.at(0, 0, 0.005, () => (k.door(0.062, 0.12, { arch: true, frame: "stone" }), k.pair(() => k.at(0.047, 0.078, 0.005, () => k.lantern(0.01)))));
          else if (i % 2 === 0) k.at(0, 0.045, 0, () => k.window(0.034, 0.08, { arch: true, bars: [2, 3], t: 0.005, frame: "stone" }));
          k.at(0, 0.168, 0, () => k.window(0.026, 0.056, { arch: true, bars: [2, 2], t: 0.005, frame: "stone" }));
        })));
        // Three lantern rooms, each smaller than the one below.
        let y = 0.245;
        const tier = (r: number, h: number, eave: number, rise: number, next: number, tile: number) => k.at(0, y, 0, () => {
          const w = 2 * r * Math.sin(22.5 * RAD), a = r * c;
          k.lathe([[r * 0.97, 0], [r * 1.16, 0.012], [r * 1.16, 0.02], [0, 0.02]], 8, { m: "stone", from: turn });
          k.around(8, r * 1.09 * c, () => k.at(0, 0.02, 0, () => k.rail(w * 1.08, 0.02, { m: "trim", n: 6, top: 0.0034 })));
          k.at(0, 0.02, 0, () => {
            k.lathe([[r * 0.7, 0], [r * 0.7, h], [0, h]], 8, { m: "light", from: turn });
            k.around(8, a - 0.006, () => arch(k, w, h, 0.012, w * 0.72, h * 0.93 - w * 0.36 - 0.008, { m: "stone" }));
            // A lattice stands between lamp and night.
            k.around(8, a - 0.012, () => (k.at(0, 0, 0, () => k.box(0.0026, h * 0.92, 0.0026, { m: "trim", b: 0 })), [0.5].forEach((q) => k.at(0, h * q, 0, () => k.box(w * 0.72, 0.0024, 0.0024, { m: "trim", b: 0 })))));
            k.around(8, r, () => k.column(0.0062, h, { m: "stone", seg: 6 }), turn);
            k.at(0, h, 0, () => (skirt(k, next, eave, rise, tile), k.around(8, eave * 0.985, () => k.at(0, -0.02, 0, () => (k.lathe([[0, 0], [0.006, 0.003], [0.0072, 0.015], [0.003, 0.018]], 6, { m: "light" }), k.lathe([[0.0095, 0.015], [0.002, 0.024], [0.002, 0.036]], 6, { m: "gold" }))), turn)));
          });
          y += h + 0.02 + rise - 0.008;
        });
        tier(0.118, 0.104, 0.166, 0.07, 0.094, 0.025);
        tier(0.09, 0.088, 0.132, 0.058, 0.07, 0.022);
        tier(0.066, 0.072, 0.1, 0.032, 0.05, 0.019);
        k.at(0, y, 0, () => (needle(k, 0.054, 0.1, 0.25, { m: "slate", rib: "brass" }), k.at(0, 0.092, 0, () => finial(k, 0.042, "gold"))));
      });
    });
  },
};

const LENS3: V3 = [-0.13, FLOOR + 0.662, 0];
const lighthouse: Model = {
  mats: { ...paints(3, "slate", "frame", "door", "pane", "iron", "timber"), lime: LIME, oxide: OXIDE, dome: WEATHERED, light: LIGHT, lens: LENS },
  parts: { lens: { at: LENS3, axis: [0, 1, 0], spin: 0.08 } },
  build(k) {
    cage(k, 3);
    k.at(0, FLOOR, 0, () => {
      // Quarried blocks tipped against the sea wall.
      const heap = (x: number, z: number, y: number, r: number) => k.at(x, y, z, () => k.turn(k.jitter(24), k.rand() * 360, k.jitter(24), () => k.box(r * (1.2 + k.rand() * 0.8), r * (0.9 + k.rand() * 0.5), r * 1.3, { m: "stone", b: r * 0.18 })));
      for (let i = 0; i < 66; i++) {
        const t = i / 66, side = Math.floor(t * 4), u = (t * 4 - side) * 2 - 1, out = k.rand() * 0.02;
        if (side === 0 && Math.abs(u - 0.05) < 0.22) continue;
        const [x, z] = side % 2 ? [(side - 2) * (0.388 + out), u * 0.34] : [u * 0.4, (1 - side) * (0.328 + out)];
        heap(x, z, 0.004, 0.03 + k.rand() * 0.012);
        if (i % 2) heap(x * 0.985, z * 0.985, 0.026, 0.024 + k.rand() * 0.01);
      }
      k.box(0.74, 0.05, 0.6, { m: "stone", b: 0.006 });
      k.at(0, 0.05, 0, () => k.box(0.76, 0.014, 0.62, { m: "stone", b: 0.005 }));
      k.at(0.02, 0, 0.325, () => k.stairs(0.13, 0.062, 0.08, 5, { m: "stone" }));
    });
    k.at(LENS3[0], FLOOR + 0.064, 0, () => {
      const wide = (y: number) => 0.112 + 0.062 * (1 - y / 0.52) ** 1.35, bands = 7;
      k.lathe([[0.19, 0], [0.19, 0.022], [0.178, 0.03]], 32, { m: "stone" });
      for (let b = 1; b < bands; b++) k.at(0, (0.52 * b) / bands, 0, () => k.hoop(wide((0.52 * b) / bands), 0.0032, { m: "stone", seg: 32, sides: 4 }));
      for (let b = 0; b < bands; b++) k.lathe(Array.from({ length: 4 }, (_, i) => { const y = 0.52 * ((b + i / 3) / bands); return [wide(y), y] as const; }), 32, { m: b % 2 ? "oxide" : "lime" });
      const wall = (deg: number, y: number, f: () => void) => k.turn(0, deg, 0, () => k.at(0, y, wide(y) - 0.001, () => k.turn(-Math.atan2(wide(y) - wide(y + 0.05), 0.05) / RAD, 0, 0, f)));
      for (const [deg, y] of [[0, 0.2], [0, 0.34], [90, 0.12], [90, 0.27], [90, 0.41], [-90, 0.12], [-90, 0.27], [-90, 0.41], [180, 0.2], [180, 0.34], [45, 0.43], [-45, 0.43]] as const) wall(deg, y, () => (k.window(0.036, 0.062, { arch: true, bars: [2, 3], t: 0.006 }), k.at(0, 0.066, 0.006, () => k.box(0.054, 0.007, 0.018, { m: "stone", b: 0.002 }))));
      k.at(0, 0, wide(0) - 0.012, () => (k.box(0.11, 0.13, 0.05, { m: "stone" }), k.at(0, 0, 0.025, () => k.door(0.062, 0.108, { arch: true })), k.at(0, 0.13, 0.003, () => k.gable(0.11, 0.034, 0.056, { roof: "slate", wall: "stone", ridge: "brass", over: 0.008, tile: 0.02, along: true })), k.pair(() => k.at(0.046, 0.078, 0.034, () => k.lantern(0.01)))));
      // Gallery on corbels, then the lantern room.
      k.at(0, 0.5, 0, () => {
        k.around(18, 0.118, () => (k.box(0.011, 0.03, 0.03, { m: "stone", b: 0.003 }), k.at(0, 0.014, 0.012, () => k.box(0.011, 0.018, 0.034, { m: "stone", b: 0.003 }))));
        k.at(0, 0.028, 0, () => (k.lathe([[0, 0], [0.158, 0], [0.166, 0.006], [0.166, 0.014], [0, 0.014]], 36, { m: "stone" }), k.at(0, 0.014, 0, () => {
          k.around(28, 0.158, () => k.box(0.0028, 0.042, 0.0028, { m: "iron", b: 0 }));
          k.around(7, 0.158, () => (k.box(0.006, 0.048, 0.006, { m: "iron", b: 0 }), k.at(0, 0.048, 0, () => k.ball(0.0055, 6, { m: "brass" }))));
          for (const [y, r] of [[0.02, 0.0018], [0.043, 0.0036]] as const) k.at(0, y, 0, () => k.hoop(0.158, r, { m: r > 0.003 ? "brass" : "iron", seg: 36, sides: 4 }));
          k.lathe([[0.1, 0], [0.1, 0.03], [0.108, 0.034], [0.108, 0.042], [0, 0.042]], 28, { m: "lime" });
          k.around(10, 0.1, () => k.at(0, 0.008, 0, () => k.box(0.026, 0.018, 0.004, { m: "brass", b: 0 })));
          k.at(0, 0.044, 0, () => glazing(k, 0.1, 0.136, 10));
          k.at(0, 0.184, 0, () => {
            k.lathe([[0, -0.004], [0.112, -0.004], [0.122, 0.004], [0.122, 0.012], [0.106, 0.016]], 30, { m: "brass" });
            k.around(10, 0.12, () => k.at(0, 0.01, 0, () => k.lathe([[0.005, 0], [0.007, 0.006], [0, 0.018]], 6, { m: "brass" })));
            k.at(0, 0.014, 0, () => dome(k, 0.104, 0.066, { m: "dome", rib: "brass", ribs: 10, spike: 0.041 }));
          });
        })));
      });
    });
    // The keeper's cottage, its back to the weather.
    k.at(0.215, FLOOR + 0.064, -0.02, () => {
      const w = 0.27, d = 0.36, h = 0.15;
      k.box(w + 0.014, 0.016, d + 0.014, { m: "stone" });
      k.box(w, h, d, { m: "lime" });
      quoins(k, w, d, h, "stone", 0.026);
      k.sides(w, d, (_, i) => {
        if (i === 3) return;
        if (i) return void k.at(0, 0.045, 0, () => k.row(i === 1 ? 3 : 2, i === 1 ? 0.24 : 0.13, () => k.window(0.052, 0.07, { bars: [2, 3], t: 0.006 })));
        k.at(0.062, 0.016, 0, () => (k.door(0.056, 0.108), k.at(0, 0.128, 0.022, () => k.turn(24, 0, 0, () => k.box(0.09, 0.006, 0.05, { m: "slate", b: 0.002 })))));
        k.at(-0.055, 0.046, 0, () => k.window(0.075, 0.07, { bars: [3, 3], t: 0.006, shutters: "door" }));
      });
      k.at(0, h, 0, () => {
        k.gable(w, 0.13, d, { roof: "slate", wall: "lime", ridge: "slate", over: 0.016, tile: 0.03, along: true });
        k.at(0, 0.03, d / 2, () => (k.window(0.042, 0.056, { arch: true, bars: [2, 2], t: 0.005 }), k.at(0, 0.0, 0, () => k.pair(() => k.at(w / 2 + 0.012, -0.036, 0.013, () => k.turn(0, 0, 46, () => k.box(0.01, 0.196, 0.008, { m: "frame", b: 0.002 })))))));
        k.at(0.07, 0.03, -0.09, () => chimney(k, 0.15, "lime", 0.045));
      });
    });
    k.at(0.02, FLOOR + 0.064, 0.29, () => k.pair(() => k.at(0.21, 0, 0, () => k.rail(0.27, 0.044, { m: "iron", n: 14, top: 0.0045 }))));
    // Oil store, signal mast and stacked barrels.
    k.at(0.02, FLOOR + 0.064, -0.215, () => (k.box(0.15, 0.1, 0.13, { m: "stone" }), k.at(0, 0.1, 0, () => k.gable(0.15, 0.06, 0.13, { roof: "slate", wall: "stone", ridge: "slate", over: 0.01, tile: 0.028 }))));
    k.at(-0.335, FLOOR + 0.064, 0.2, () => {
      k.column(0.007, 0.3, { m: "timber", seg: 8 });
      k.at(0, 0.23, 0, () => k.turn(0, 0, 90, () => k.at(0, -0.045, 0, () => k.column(0.0035, 0.09, { m: "timber", seg: 6 }))));
      k.at(0, 0.3, 0, () => k.ball(0.009, 8, { m: "brass" }));
      for (const x of [0.042, -0.042]) k.tube([[x, 0.23, 0], [x * 0.2, 0.02, 0.008]], 0.0013, { m: "iron", sides: 3 });
      for (const [y, m] of [[0.195, "oxide"], [0.155, "frame"], [0.115, "door"]] as const) k.at(0.032 - (0.23 - y) * 0.15, y, 0.003, () => k.box(0.026, 0.028, 0.002, { m, b: 0 }));
    });
    for (const [x, z] of [[-0.33, -0.05], [-0.33, -0.12], [-0.335, 0.03]] as const) k.at(x, FLOOR + 0.064, z, () => (k.lathe([[0, 0], [0.02, 0], [0.025, 0.026], [0.02, 0.052], [0.018, 0.052], [0.018, 0.048], [0, 0.048]], 14, { m: "timber" }), [0.012, 0.04].forEach((y) => k.at(0, y, 0, () => k.hoop(0.0235, 0.0018, { m: "iron", seg: 14, sides: 4 })))));
    k.moving("lens", () => k.at(...LENS3, () => (k.at(0, -0.014, 0, () => k.drum(0.03, 0.014, 14, { m: "brass" })), fresnel(k, 0.076, 0.122))));
  },
};

const EYE: V3 = [0, FLOOR + 0.575, 0];
const SPHERE: V3 = [-0.335, FLOOR + 0.52, 0.19];
const BEACON: V3 = [0.335, FLOOR + 0.462, 0.19];
/** The slit looks this far to the player's right. */
const GAZE = 34;
/** Flat metal band of radius R lying in the x, z plane, engraved and studded. */
function band(k: Kit, R: number, w: number, t: number, m: string, o: { seg?: number; marks?: number; mark?: string } = {}) {
  const seg = o.seg ?? 48;
  k.lathe([[R - t, -w / 2], [R, -w / 2], [R, w / 2], [R - t, w / 2], [R - t, -w / 2]], seg, { m });
  if (o.marks) k.around(o.marks, R, (i) => k.at(0, i % 4 ? -w * 0.2 : -w * 0.36, 0, () => k.box(w * 0.12, i % 4 ? w * 0.4 : w * 0.72, t * 0.6, { m: o.mark ?? "gold", b: 0 })));
}
const observatory: Model = {
  mats: { ...paints(4, "gold", "frame", "door", "pane", "iron", "dark"), marble: MARBLE, dome: WEATHERED, lime: RENDER, light: LIGHT, lens: LENS },
  parts: {
    ecliptic: { at: SPHERE, axis: [Math.sin(23 * RAD), Math.cos(23 * RAD), 0], spin: 0.07 }, colure: { at: SPHERE, axis: [0, 1, 0], spin: -0.11 }, orbit: { at: SPHERE, axis: [0.35, 0.3, 0.89], spin: 0.15 },
    beacon: { at: BEACON, axis: [0, 1, 0], spin: 0.1 },
  },
  build(k) {
    cage(k, 4);
    k.at(0, FLOOR, 0, () => {
      k.box(0.9, 0.022, 0.79, { m: "stone", b: 0.006 });
      // Low wings under a balustrade.
      k.at(0, 0.022, -0.1, () => {
        const w = 0.84, d = 0.46, h = 0.2;
        k.box(w + 0.016, 0.024, d + 0.016, { m: "stone" });
        k.box(w, h, d, { m: "lime" });
        quoins(k, w, d, h, "stone", 0.03);
        k.sides(w, d, (q, i) => k.at(0, 0.05, 0, () => i ? k.row(i === 2 ? 8 : 4, q - 0.12, () => k.window(0.052, 0.12, { arch: true, bars: [2, 4], t: 0.006 })) : k.pair(() => k.at(0.33, 0, 0, () => k.row(2, 0.075, () => k.window(0.046, 0.12, { arch: true, bars: [2, 4], t: 0.006 }))))));
        k.at(0, h, 0, () => (cornice(k, w, d, { h: 0.02, dentils: true }), k.at(0, 0.02, 0, () => k.sides(w, d, (q) => k.rail(q - 0.01, 0.034, { m: "stone", n: Math.round(q / 0.034), top: 0.008 })))));
      });
      // The great round tower, buttressed by pilasters.
      const r = (y: number) => 0.272 - 0.07 * y;
      k.at(0, 0.022, 0, () => {
        k.lathe([[0.29, 0], [0.29, 0.03], [r(0.03), 0.038], [r(0.4), 0.4], [0, 0.4]], 40, { m: "lime" });
        k.around(12, 0, () => {
          k.tube([[0, 0.03, r(0) - 0.004], [0, 0.4, r(0.4) - 0.004]], 0.0125, { m: "stone", sides: 6 });
          k.at(0, 0.375, r(0.38), () => k.box(0.036, 0.022, 0.022, { m: "stone", b: 0.003 }));
        }, 15);
        k.at(0, 0.205, 0, () => k.lathe([[r(0.2), 0], [r(0.2) + 0.012, 0.004], [r(0.2) + 0.012, 0.013], [r(0.2), 0.017]], 40, { m: "stone" }));
        k.around(12, 0, (i) => k.at(0, 0, 0, () => {
          if (i) k.at(0, 0.065, r(0.12), () => k.window(0.056, 0.115, { arch: true, bars: [2, 4], t: 0.006 }));
          k.at(0, 0.242, r(0.3), () => (k.window(0.06, 0.108, { arch: true, bars: [3, 4], t: 0.006 }), k.at(0, 0.116, 0.006, () => k.box(0.018, 0.02, 0.014, { m: "gold", b: 0.003 }))));
        }));
        k.at(0, 0, 0.3, () => {
          k.box(0.17, 0.02, 0.09, { m: "stone" });
          k.at(0, 0, 0.055, () => k.stairs(0.15, 0.02, 0.05, 3, { m: "stone" }));
          k.at(0, 0.02, -0.028, () => k.door(0.078, 0.135, { arch: true }));
          k.pair(() => (k.at(0.066, 0.02, 0.028, () => k.column(0.0095, 0.14, { m: "marble" })), k.at(0.066, 0.02, -0.02, () => k.column(0.0095, 0.14, { m: "marble" }))));
          k.at(0, 0.16, 0, () => (k.box(0.17, 0.016, 0.092, { m: "marble" }), k.at(0, 0.016, 0.034, () => (k.prism([[-0.086, 0], [0.086, 0], [0, 0.044]], 0.022, { m: "marble" }), k.at(0, 0.017, 0.012, () => k.turn(90, 0, 0, () => k.lathe([[0.011, 0], [0.011, 0.002], [0, 0.005]], 14, { m: "gold" })))))));
        });
        // Gallery, turning ring and dome.
        k.at(0, 0.4, 0, () => {
          k.around(36, 0.247, () => k.at(0, -0.016, 0.01, () => k.box(0.01, 0.018, 0.03, { m: "stone", b: 0 })));
          k.lathe([[0.244, 0], [0.276, 0.004], [0.284, 0.01], [0.284, 0.02], [0, 0.02]], 44, { m: "stone" });
          k.at(0, 0.02, 0, () => {
            k.around(44, 0.274, () => k.box(0.003, 0.036, 0.003, { m: "iron", b: 0 }));
            for (const [y, q] of [[0.018, 0.0016], [0.037, 0.0038]] as const) k.at(0, y, 0, () => k.hoop(0.274, q, { m: "brass", seg: 44, sides: 4 }));
            k.lathe([[0.232, 0], [0.232, 0.05], [0.244, 0.054], [0.244, 0.066], [0.236, 0.07]], 44, { m: "brass" });
            k.around(22, 0.233, () => k.at(0, 0.012, 0, () => k.box(0.03, 0.024, 0.004, { m: "iron", b: 0 })));
            k.at(0, 0.07, 0, () => observatoryDome(k, 0.236));
          });
        });
      });
      // The armillary sphere stands on a pier of its own.
      k.at(SPHERE[0], 0.022, SPHERE[2], () => pier(k, 0.36));
      k.at(SPHERE[0], 0.382, SPHERE[2], () => {
        k.lathe([[0.034, 0], [0.034, 0.006], [0.012, 0.016], [0.009, 0.026]], 14, { m: "brass" });
        k.tube(Array.from({ length: 13 }, (_, i) => { const a = Math.PI + (i / 12) * Math.PI; return [Math.cos(a) * 0.109, 0.138 + Math.sin(a) * 0.109, 0] as const; }), 0.0055, { m: "brass", sides: 6 });
        k.at(0, 0.138, 0, () => band(k, 0.109, 0.009, 0.0065, "gold", { marks: 36, mark: "iron" }));
      });
      // A small beacon answers it.
      k.at(BEACON[0], 0.022, BEACON[2], () => pier(k, 0.41));
      k.at(BEACON[0], 0.432, BEACON[2], () => {
        k.lathe([[0.058, 0], [0.058, 0.016], [0.064, 0.02], [0, 0.024]], 20, { m: "brass" });
        k.at(0, 0.024, 0, () => glazing(k, 0.056, 0.09, 8));
        k.at(0, 0.118, 0, () => dome(k, 0.062, 0.05, { m: "dome", rib: "brass", ribs: 8, seg: 20, spike: 0.05 }));
      });
      k.pair(() => k.at(0.15, 0.022, 0.355, () => (k.box(0.03, 0.05, 0.03, { m: "stone" }), k.at(0, 0.05, 0, () => k.lantern(0.018)))));
    });
    k.moving("ecliptic", () => k.at(...SPHERE, () => k.turn(0, 0, -23, () => (band(k, 0.1, 0.016, 0.004, "brass", { marks: 24, mark: "gold", seg: 40 }), k.turn(90, 0, 0, () => k.hoop(0.098, 0.003, { m: "brass", seg: 32, sides: 5 }))))));
    k.moving("colure", () => k.at(...SPHERE, () => (k.turn(90, 30, 0, () => band(k, 0.09, 0.009, 0.003, "brass", { seg: 36 })), k.turn(90, 120, 0, () => k.hoop(0.088, 0.0026, { m: "gold", seg: 32, sides: 4 })), k.tube([[0, -0.09, 0], [0, 0.09, 0]], 0.0024, { m: "brass", sides: 5 }))));
    k.moving("orbit", () => k.at(...SPHERE, () => (k.ball(0.026, 16, { m: "light" }), k.turn(62, 20, 0, () => (k.hoop(0.066, 0.0022, { m: "gold", seg: 28, sides: 4 }), k.at(0.066, -0.009, 0, () => k.ball(0.009, 10, { m: "dome" })), k.at(-0.066, -0.006, 0, () => k.ball(0.006, 8, { m: "marble" })))))));
    k.moving("beacon", () => k.at(...BEACON, () => fresnel(k, 0.042, 0.082, 3)));
  },
};
/** Round pier with a marble cap, h tall, for an instrument to stand on. */
function pier(k: Kit, h: number) {
  k.lathe([[0.084, 0], [0.084, 0.02], [0.074, 0.03], [0.062, h - 0.034], [0.066, h - 0.03], [0.08, h - 0.014], [0.08, h], [0, h]], 24, { m: "stone" });
  k.around(8, 0, () => k.tube([[0, 0.03, 0.072], [0, h - 0.034, 0.06]], 0.0055, { m: "marble", sides: 5 }));
  for (const y of [h * 0.3, h * 0.66]) k.at(0, y, 0.068 - (y / h) * 0.008, () => k.window(0.022, 0.05, { arch: true, bars: [2, 2], t: 0.004 }));
}
/** Copper dome with its slit thrown open, and the great telescope looking out. */
function observatoryDome(k: Kit, R: number) {
  const slit = 21, line: V2[] = Array.from({ length: 13 }, (_, i) => [R * Math.cos((i / 12) * 84 * RAD), R * Math.sin((i / 12) * 84 * RAD)]);
  k.turn(0, GAZE, 0, () => {
    k.lathe(line, 40, { m: "dome", from: slit, span: 360 - 2 * slit });
    k.lathe(line.map(([x, y]) => [x * 0.965, y * 0.965] as const).reverse(), 32, { m: "dark", from: slit, span: 360 - 2 * slit });
    k.around(12, 0, () => k.tube(line.map(([x, y]) => [0, y + 0.001, x + 0.001] as const), 0.0042, { m: "brass", sides: 4 }), slit + 14, 360 - 2 * slit - 28);
    for (const i of [3, 6, 9]) k.at(0, line[i]![1], 0, () => k.lathe([[line[i]![0] + 0.002, -0.002], [line[i]![0] + 0.0035, 0.001], [line[i]![0], 0.004]], 40, { m: "brass", from: slit, span: 360 - 2 * slit }));
    k.at(0, R * 0.985, 0, () => (k.lathe([[0.036, 0], [0.034, 0.01], [0.012, 0.016], [0, 0.016]], 18, { m: "brass" }), k.at(0, 0.014, 0, () => finial(k, 0.05, "gold"))));
    // Shutter rails and the two leaves, rolled back.
    k.pair(() => k.turn(0, slit, 0, () => {
      k.tube(line.map(([x, y]) => [0, y * 1.01, x * 1.01] as const), 0.0085, { m: "brass", sides: 6 });
      k.lathe(line.slice(1, 11).map(([x, y]) => [x * 1.035, y * 1.035] as const), 6, { m: "dome", from: 1, span: 15 });
      k.turn(0, 16, 0, () => k.tube(line.slice(1, 11).map(([x, y]) => [0, y * 1.03, x * 1.03] as const), 0.0045, { m: "brass", sides: 5 }));
    }));
    k.drum(R * 0.93, 0.004, 32, { m: "dark" });
    k.at(0, 0.004, 0, () => (k.drum(R * 0.36, 0.022, 20, { m: "iron" }), k.around(18, R * 0.62, () => k.drum(0.0045, 0.012, 6, { m: "light" }))));
    k.at(0, EYE[1] - FLOOR - 0.512, 0, () => {
      k.pair(() => k.at(0.056, -0.06, 0, () => k.box(0.014, 0.09, 0.05, { m: "iron", b: 0.003 })));
      k.turn(48, 0, 0, () => k.at(0, -0.13, 0, () => {
        // Barrel, collars, dew cap and the burning glass.
        k.lathe([[0.02, 0], [0.024, 0.03], [0.034, 0.05], [0.036, 0.2], [0.043, 0.21], [0.046, 0.4], [0.054, 0.405], [0.054, 0.47], [0.049, 0.472], [0.047, 0.455]], 28, { m: "brass" });
        for (const [y, q] of [[0.05, 0.035], [0.13, 0.0365], [0.205, 0.043], [0.3, 0.0455], [0.4, 0.052], [0.468, 0.053]] as const) k.at(0, y, 0, () => k.hoop(q, 0.0036, { m: "gold", seg: 28, sides: 5 }));
        k.at(0, 0.45, 0, () => (k.lathe([[0.048, 0], [0.036, 0.007], [0.02, 0.0105]], 24, { m: "lens" }), k.lathe([[0.021, 0.0095], [0.016, 0.014], [0, 0.0165]], 20, { m: "light" }), k.at(0, 0.006, 0, () => k.hoop(0.04, 0.0022, { m: "light", seg: 24, sides: 4 }))));
        k.at(0.05, 0.12, 0, () => k.lathe([[0.006, 0], [0.009, 0.02], [0.009, 0.15], [0.012, 0.155], [0.012, 0.18], [0, 0.18]], 12, { m: "brass" }));
      }));
    });
  });
}

const SUN: V3 = [0, FLOOR + 0.62, 0];
const HOOPS: { name: string; R: number; w: number; m: string; axis: V3; spin: number; lie: V3 }[] = [
  { name: "h0", R: 0.272, w: 0.046, m: "brass", axis: [1, 0, 0], spin: 0.03, lie: [66, 0, 0] },
  { name: "h1", R: 0.24, w: 0.036, m: "gold", axis: [0.34, 0.94, 0], spin: -0.045, lie: [90, 42, 0] },
  { name: "h2", R: 0.212, w: 0.032, m: "dome", axis: [-0.5, 0.2, 0.84], spin: 0.06, lie: [24, 0, 32] },
  { name: "h3", R: 0.186, w: 0.026, m: "gold", axis: [0.6, 0.8, 0], spin: -0.08, lie: [-32, 0, -26] },
];
const sun: Model = {
  mats: { ...paints(5, "gold", "door", "pane", "iron"), marble: MARBLE, dome: WEATHERED, light: LIGHT, lens: LENS, sun: { c: "#ffb04e", t: T.glow, r: 0.3, g: 13 }, flare: { c: "#f08a34", t: T.glow, r: 0.3, g: 9 } },
  parts: { sun: { at: SUN, axis: [0, 0, 1], spin: 0.02 }, cagework: { at: SUN, axis: [0, 1, 0], spin: -0.035 }, ...Object.fromEntries(HOOPS.map((h) => [h.name, { at: SUN, axis: h.axis, spin: h.spin }])) },
  build(k) {
    cage(k, 5);
    k.at(0, FLOOR, 0, () => {
      // Temple: three steps, a ring of columns, a lit cella.
      k.box(0.9, 0.014, 0.79, { m: "stone", b: 0.005 });
      for (const [r, y] of [[0.385, 0.014], [0.36, 0.03], [0.335, 0.046]] as const) k.at(0, y, 0, () => (k.drum(r, 0.016, 48, { m: "marble", b: 0.004 }), k.at(0, 0.0145, 0, () => k.hoop(r - 0.0035, 0.0022, { m: "brass", seg: 48, sides: 4 }))));
      k.at(0, 0.062, 0, () => {
        k.drum(0.2, 0.17, 32, { m: "marble" });
        k.around(12, 0.2, (i) => (i ? k.at(0, 0.03, 0, () => k.window(0.056, 0.115, { arch: true, bars: [2, 4], t: 0.006, frame: "brass" })) : k.door(0.075, 0.135, { arch: true, frame: "brass" })));
        k.around(12, 0.202, () => k.box(0.012, 0.168, 0.01, { m: "marble", b: 0.002 }), 15);
        k.around(16, 0.295, () => {
          k.box(0.038, 0.008, 0.038, { m: "marble", b: 0.002 });
          k.at(0, 0.008, 0, () => k.column(0.0125, 0.156, { m: "marble", seg: 12 }));
          k.at(0, 0.146, 0, () => k.hoop(0.0135, 0.0036, { m: "gold", seg: 12, sides: 4 }));
          k.at(0, 0.164, 0, () => k.box(0.04, 0.008, 0.04, { m: "marble", b: 0.002 }));
        }, 11.25);
        k.at(0, 0.172, 0, () => {
          k.lathe([[0.18, 0], [0.315, 0], [0.315, 0.014], [0.32, 0.016], [0.32, 0.034], [0.336, 0.042], [0.336, 0.052], [0.3, 0.056], [0, 0.056]], 56, { m: "marble" });
          // Gilded festoons between the columns, a lamp over each.
          k.around(16, 0.3215, () => (k.tube(Array.from({ length: 7 }, (_, i) => [(i / 3 - 1) * 0.052, 0.029 - Math.sin((i / 6) * Math.PI) * 0.014, 0] as const), 0.0028, { m: "gold", sides: 4 }), k.pair(() => k.at(0.056, 0.024, 0, () => k.ball(0.0055, 6, { m: "gold" })))));
          k.around(16, 0.28, () => k.at(0, -0.013, 0, () => k.lathe([[0, 0], [0.008, 0.005], [0.006, 0.013]], 8, { m: "light" })));
          k.around(16, 0.322, () => k.at(0, 0.054, 0, () => k.rail(0.112, 0.024, { m: "marble", n: 7, top: 0.0055 })), 11.25);
          k.around(16, 0.327, () => k.at(0, 0.052, 0, () => (k.box(0.016, 0.034, 0.016, { m: "marble", b: 0.002 }), k.at(0, 0.034, 0, () => finial(k, 0.034, "gold")))));
          // Brass drum and furnace crown under the sun.
          k.at(0, 0.054, 0, () => {
            k.lathe([[0.27, 0], [0.268, 0.008], [0.225, 0.034], [0.15, 0.05], [0.13, 0.054], [0.13, 0.066], [0.118, 0.066], [0.105, 0.05], [0, 0.046]], 48, { m: "dome" });
            k.around(24, 0, () => k.tube([[0, 0.009, 0.269], [0, 0.036, 0.226], [0, 0.052, 0.151]], 0.0034, { m: "brass", sides: 4 }));
            k.at(0, 0.048, 0, () => k.lathe([[0.1, 0], [0.08, 0.008], [0, 0.012]], 28, { m: "light" }));
            k.at(0, 0.066, 0, () => k.hoop(0.124, 0.0055, { m: "gold", seg: 40, sides: 6 }));
          });
        });
      });
      k.at(0, 0.014, 0.36, () => {
        k.stairs(0.15, 0.05, 0.07, 4, { m: "stone" });
        k.pair(() => k.at(0.092, 0, 0, () => (k.box(0.026, 0.062, 0.06, { m: "marble" }), k.at(0, 0.062, 0.01, () => k.lantern(0.016, { glass: "light" })))));
      });
      // Heliostats at the corners throw the light on to the neighbours.
      for (const x of [1, -1]) for (const z of [1, -1]) k.at(x * 0.375, 0.014, z * 0.325, () => {
        k.lathe([[0.03, 0], [0.03, 0.012], [0.014, 0.022], [0.009, 0.08], [0, 0.08]], 14, { m: "brass" });
        k.at(0, 0.108, 0, () => k.turn(0, x * (z > 0 ? 28 : 152), 0, () => {
          k.tube(Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 + i / 8); return [Math.cos(a) * 0.048, Math.sin(a) * 0.032, 0] as const; }), 0.0036, { m: "brass", sides: 5 });
          k.turn(62, 0, 0, () => (k.lathe([[0, -0.012], [0.03, -0.006], [0.045, 0.006], [0.045, 0.009], [0.03, -0.001], [0, -0.007]], 24, { m: "gold" }), k.at(0, 0.0075, 0, () => k.hoop(0.045, 0.0032, { m: "brass", seg: 24, sides: 5 })), k.at(0, -0.008, 0, () => k.lathe([[0.02, 0.004], [0.013, 0.012], [0, 0.015]], 16, { m: "light" }))));
        }));
      });
      // Two pylons carry the trunnions of the outermost ring.
      k.pair(() => k.at(0.37, 0.014, 0, () => {
        const top = SUN[1] - FLOOR - 0.014;
        k.box(0.11, 0.04, 0.13, { m: "marble" });
        k.at(0, 0.04, 0, () => {
          k.box(0.09, 0.012, 0.11, { m: "brass", b: 0.003 });
          k.lathe([[0.056, 0.012], [0.05, 0.03], [0.036, top - 0.12], [0.046, top - 0.108], [0.046, top - 0.098], [0, top - 0.098]], 20, { m: "marble" });
          k.around(10, 0, () => k.tube([[0, 0.03, 0.049], [0, top - 0.12, 0.035]], 0.0042, { m: "marble", sides: 5 }));
          for (const y of [0.13, 0.27, 0.4]) k.at(0, y, 0, () => k.lathe([[0.0505 - y * 0.03, -0.006], [0.057 - y * 0.03, -0.003], [0.057 - y * 0.03, 0.006], [0.0505 - y * 0.03, 0.009]], 20, { m: "brass" }));
          for (const y of [0.17, 0.31]) k.at(0, y, 0.05 - y * 0.034, () => k.window(0.022, 0.06, { arch: true, bars: [2, 3], t: 0.004, frame: "brass" }));
        });
        k.at(0, top, 0, () => {
          // Bearing block, lamp and spike.
          k.at(0, -0.06, 0, () => k.lathe([[0.036, 0], [0.032, 0.014], [0.026, 0.02], [0.026, 0.086], [0.036, 0.094], [0.036, 0.102], [0, 0.102]], 16, { m: "brass" }));
          k.turn(0, 0, 90, () => (k.at(0, 0, 0, () => k.lathe([[0.022, 0], [0.022, 0.034], [0.012, 0.04], [0.012, 0.1], [0, 0.1]], 16, { m: "gold" }))));
          k.at(0, 0.042, 0, () => (k.lathe([[0.02, 0], [0.026, 0.02], [0.02, 0.045], [0, 0.05]], 12, { m: "light" }), k.around(6, 0.026, () => k.box(0.003, 0.05, 0.003, { m: "gold", b: 0 })), k.at(0, 0.05, 0, () => dome(k, 0.032, 0.026, { m: "dome", rib: "gold", ribs: 8, seg: 16, spike: 0.06 }))));
        });
      }));
    });
    k.moving("sun", () => k.at(...SUN, () => {
      k.at(0, -0.106, 0, () => k.ball(0.106, 40, { m: "sun" }));
      // A baroque glory turned to the player: gilded rays between waving flames.
      for (let i = 0; i < 40; i++) k.turn(0, 0, i * 9, () => {
        if (i % 2) k.at(0, 0.1, 0, () => k.lathe([[0.0052, 0], [0.004, i % 4 === 1 ? 0.045 : 0.032], [0, i % 4 === 1 ? 0.074 : 0.052]], 5, { m: "gold" }));
        else k.tube(Array.from({ length: 9 }, (_, j) => [Math.sin(j * 1.05) * 0.0034 * (j / 5), 0.094 + (j / 8) * (i % 4 ? 0.054 : 0.076), 0] as const), 0.0105, { m: "flare", sides: 6, r2: 0.0012 });
      });
    }));
    k.moving("cagework", () => k.at(...SUN, () => {
      for (const [x, z] of [[0, 0], [90, 0], [0, 90], [45, 45], [-45, 45]] as const) k.turn(x, 0, z, () => k.hoop(0.122, 0.0026, { m: "brass", seg: 48, sides: 5 }));
    }));
    HOOPS.forEach((h, n) => k.moving(h.name, () => k.at(...SUN, () => k.turn(...h.lie, () => {
      band(k, h.R, h.w, 0.006, h.m, { seg: 64, marks: 72, mark: n % 2 ? "iron" : "gold" });
      for (const s of [1, -1]) k.at(0, (s * h.w) / 2, 0, () => k.hoop(h.R - 0.002, 0.0032, { m: n % 2 ? "brass" : "gold", seg: 64, sides: 5 }));
      k.around(8, h.R - 0.002, (i) => k.turn(90, 0, 0, () => (k.lathe([[h.w * 0.36, 0], [h.w * 0.36, 0.005], [h.w * 0.22, 0.008]], 12, { m: "brass" }), k.lathe([[h.w * 0.22, 0.007], [0, 0.011]], 12, { m: i % 2 ? "light" : "lens" }))));
    }))));
  },
};

export const LAMP: Model[] = [street, lanterns, lighthouse, observatory, sun];
