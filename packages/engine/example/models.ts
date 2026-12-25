import { T } from "@leeabc/engine/kit";
import type { Model } from "@leeabc/engine/kit";

/** A pavilion on a plate, with a wheel on its roof. */
const pavilion: Model = {
  mats: { floor: { c: "#8f8a80", t: T.cobble, r: 0.8 }, wall: { c: "#a8543a", t: T.brick, r: 0.8 }, gold: { c: "#d9a441", t: T.metal, r: 0.25, m: 1 }, lamp: { c: "#ffcf7a", t: T.glow, r: 0.3, g: 2 } },
  parts: { wheel: { at: [0, 0.75, 0], axis: [0, 0, 1], spin: 0.2 } },
  build(k) {
    // A box stands on the origin.
    k.at(0, -1.2, 0, () => k.box(5, 0.2, 3, { m: "floor", b: 0.02 }));
    for (const x of [-0.7, 0.7]) k.at(x, -1, 0, () => k.box(0.3, 1.2, 0.3, { m: "wall", b: 0.01 }));
    k.at(0, 0.2, 0, () => k.box(2, 0.2, 0.7, { m: "wall", b: 0.01 }));
    k.at(0, -0.1, 0, () => k.box(0.2, 0.3, 0.2, { m: "lamp", b: 0.02 }));
    k.moving("wheel", () => k.at(0, 0.75, 0, () => { for (let i = 0; i < 6; i++) k.turn(0, 0, i * 30, () => k.box(0.8, 0.05, 0.06, { m: "gold", b: 0.01 })); }));
  },
};
export const MODELS = { pavilion };
