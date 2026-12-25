import { expect, test } from "bun:test";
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
