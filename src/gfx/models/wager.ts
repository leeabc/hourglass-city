/** The small golden hourglass that offers a wager: jewelled brass, ribs of crystal, glowing sand, and two rings that turn about it. */
import { T } from "@leeabc/engine/kit";
import type { Kit, Model } from "@leeabc/engine/kit";

/** Tip of the hand on its crown, which tells how a flip came out, in the model's own units. */
export const TIP = 0.6;
/** Where the two heaps of sand rest: on the lower plate, and in the neck. The stage makes them grow and shrink from there. */
export const HEAPS = [-0.338, 0.006] as const;

/** Half-width of the bulbs at height y above the neck. */
const bulb = (y: number) => 0.017 + 0.135 * Math.sin(Math.PI * (y / 0.345) ** 0.82) ** 0.8;

/** One end: a stepped plate with beads and stones round its rim. It lies on y = 0 and looks up. */
function crown(k: Kit) {
  k.lathe([[0, 0], [0.172, 0], [0.18, 0.006], [0.206, 0.016], [0.206, 0.034], [0.186, 0.044], [0.19, 0.056], [0.176, 0.07], [0.12, 0.078], [0.09, 0.09], [0.05, 0.1], [0.036, 0.116], [0, 0.118]], 48, { m: "gold" });
  k.around(30, 0.193, () => k.at(0, 0.044, 0, () => k.ball(0.0075, 6, { m: "brass" })));
  k.around(12, 0.206, (i) => k.at(0, 0.0165, 0, () => k.turn(0, 0, 45, () => k.box(0.021, 0.021, 0.012, { m: i % 2 ? "ruby" : "gem", b: 0.004 }))));
  k.around(8, 0.112, () => k.at(0, 0.074, 0, () => k.ball(0.011, 8, { m: "gem" })));
}

export const WAGER: Model = {
  scale: 2,
  loose: true,
  mats: {
    gold: { c: "#e2b04c", t: T.metal, r: 0.2, m: 1 }, brass: { c: "#b07f34", t: T.metal, r: 0.34, m: 1 }, dark: { c: "#4c3518", t: T.metal, r: 0.45, m: 1 },
    crystal: { c: "#cfe9ff", t: T.crystal, r: 0.05, g: 1.1 }, sand: { c: "#ffffff", t: T.crystal, r: 0.1, g: 1.5 }, gem: { c: "#ffffff", t: T.crystal, r: 0.05, g: 4 }, ruby: { c: "#ff3a2a", t: T.crystal, r: 0.05, g: 5 },
  },
  parts: { low: { at: [0, HEAPS[0], 0] }, high: { at: [0, HEAPS[1], 0] }, outer: { at: [0, 0, 0], axis: [0, 1, 0] }, inner: { at: [0, 0, 0], axis: [1, 0, 0] } },
  build(k) {
    for (const s of [1, -1]) k.scale(1, s, 1, () => k.at(0, 0.345, 0, () => crown(k)));
    // Four posts of twisted gold stand clear of the front, so that the sand is seen between them.
    k.around(4, 0.168, () => {
      k.tube([[0, -0.345, 0], [0, 0.345, 0]], 0.008, { m: "dark", sides: 8 });
      for (const from of [0, Math.PI]) k.tube(Array.from({ length: 73 }, (_, i) => [Math.cos(from + i * 0.42) * 0.011, -0.33 + (0.66 * i) / 72, Math.sin(from + i * 0.42) * 0.011] as const), 0.0052, { m: "gold", sides: 5 });
      for (const y of [-0.34, -0.012, 0.316]) k.at(0, y, 0, () => k.lathe([[0.008, 0], [0.02, 0.006], [0.02, 0.018], [0.008, 0.024]], 12, { m: "gold" }));
    }, 45);
    // The bulbs are only ribs and hoops of crystal: whole ones would hide what is in them.
    k.around(12, 0, () => {
      for (const s of [1, -1]) k.tube(Array.from({ length: 19 }, (_, i) => [0, (s * 0.345 * i) / 18, bulb((0.345 * i) / 18)] as const), 0.0032, { m: "crystal", sides: 5 });
    });
    for (const s of [1, -1]) for (const y of [0.07, 0.17, 0.27]) k.at(0, s * y, 0, () => k.hoop(bulb(y), 0.0032, { m: "crystal", seg: 40, sides: 5 }));
    for (const y of [-0.016, 0, 0.016]) k.at(0, y, 0, () => k.hoop(0.026, y ? 0.007 : 0.011, { m: "gold", seg: 24, sides: 8 }));

    k.moving("low", () => k.at(0, HEAPS[0], 0, () => k.lathe([[0, 0], [0.05, 0], [0.098, 0.03], [0.13, 0.085], [0.134, 0.13], [0.09, 0.185], [0.03, 0.235], [0, 0.245]], 32, { m: "sand" })));
    k.moving("high", () => k.at(0, HEAPS[1], 0, () => k.lathe([[0, 0], [0.011, 0], [0.05, 0.05], [0.1, 0.105], [0.134, 0.18], [0.132, 0.23], [0.09, 0.252], [0, 0.245]], 32, { m: "sand" })));

    // The hand on the crown: a stone, and a blade of gold that points at the dial.
    k.at(0, 0.455, 0, () => {
      k.ball(0.026, 12, { m: "ruby" });
      k.at(0, 0.044, 0, () => k.prism([[0, 0], [0.026, 0.03], [0.009, 0.042], [0, TIP - 0.499], [-0.009, 0.042], [-0.026, 0.03]], 0.016, { m: "gold", b: 0.004 }));
    });
    k.at(0, -0.49, 0, () => k.ball(0.018, 10, { m: "gem" }));

    // Two rings, one within the other, each with its own way to turn.
    k.moving("outer", () => {
      k.turn(90, 0, 0, () => k.hoop(0.5, 0.0095, { m: "gold", seg: 96, sides: 8 }));
      for (let i = 0; i < 24; i++) if (i % 12) k.turn(0, 0, i * 15, () => k.at(0, 0.5, 0, () => (i % 3 ? k.at(0, -0.006, 0, () => k.ball(0.012, 6, { m: "brass" })) : k.turn(0, 0, 45, () => k.box(0.03, 0.03, 0.018, { m: "gem", b: 0.005 })))));
    });
    k.moving("inner", () => {
      k.turn(90, 0, 0, () => k.hoop(0.468, 0.0065, { m: "brass", seg: 96, sides: 8 }));
      for (let i = 0; i < 8; i++) k.turn(0, 0, 22.5 + i * 45, () => k.at(0, 0.456, 0, () => k.ball(0.012, 8, { m: "ruby" })));
    });
  },
};
