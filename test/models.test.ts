import { expect, test } from "bun:test";
import { WEARERS } from "../src/gfx/models/scenery.ts";
import { KIND_IDS, MAX_LEVEL } from "../src/content.ts";
import { Kit } from "@leeabc/engine/kit";
import { MODELS } from "../src/gfx/models.ts";

// A model that fails to build would leave the game waiting for it for ever.
test("every building of every size can be built, fits its cell and stays light enough to draw by the dozen", () => {
  for (const kind of KIND_IDS) for (let lv = 1; lv <= MAX_LEVEL; lv++) {
    const model = MODELS[`${kind}${lv}`]!, kit = new Kit(model);
    model.build(kit);
    const { min, max, index, cuts } = kit.finish(), pad = 0.12, name = `${kind}${lv}`;
    for (const [axis, half] of [[0, 0.51], [1, 0.51], [2, 0.46]] as const) {
      expect(min[axis] + pad, name).toBeGreaterThan(-half);
      expect(max[axis] - pad, name).toBeLessThan(half);
    }
    expect(index.length / 3, name).toBeLessThan(85_000);
    expect(cuts, name).toEqual([...cuts].sort((a, b) => b - a));
  }
}, 20_000);

// Phones draw every model built for how small it looks there. Whatever is left out has to be too small to miss.
test("on a phone every model is far lighter, keeps its outline and refers to no corner it does not have", () => {
  const least = 6 / 780;
  let full = 0, light = 0;
  for (const [name, model] of Object.entries(MODELS)) {
    const [a, b] = [undefined, { least, lean: 0.32 }].map((sight) => {
      const kit = new Kit(model, sight);
      model.build(kit);
      return kit.finish();
    }) as [ReturnType<Kit["finish"]>, ReturnType<Kit["finish"]>];
    full += a.index.length;
    light += b.index.length;
    const corners = b.verts.byteLength / 24, place = new Float32Array(b.verts), reach = (of: Float32Array, axis: number, way: number) => {
      let most = -Infinity;
      for (let i = axis; i < of.length; i += 6) most = Math.max(most, of[i]! * way);
      return most;
    };
    expect(Math.max(...b.index.slice(0, 60_000)), name).toBeLessThan(corners);
    for (const axis of [0, 1]) for (const way of [1, -1]) expect(reach(new Float32Array(a.verts), axis, way) - reach(place, axis, way), `${name} ${axis} ${way}`).toBeLessThan(name === "folk" ? 0.05 : least * 1.5);
  }
  expect(light).toBeLessThan(full * 0.45);
}, 40_000);

test("everything anyone wears survives being built for a phone", () => {
  const model = MODELS.folk!, kit = new Kit(model, { least: 6 / 780, lean: 0.32 });
  model.build(kit);
  const { verts, index } = kit.finish(), bytes = new Uint8Array(verts), worn = new Set([...index].map((v) => bytes[v * 24 + 15]!));
  // Eyes and collars are smaller than a pixel there; clothes, tools and fur are not.
  expect(WEARERS.length - worn.size).toBeLessThanOrEqual(5);
});
