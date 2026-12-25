import { expect, test } from "bun:test";
import { fingerprint } from "../packages/engine/scripts/fingerprint.ts";
import { GLSL, MADE_FROM } from "../src/gfx/glsl.ts";
import { SHADERS } from "../src/gfx/shaders.ts";

// Whoever changes a shader sees it at once with WebGPU. Everybody on Safari would go on seeing the old one.
test("the GLSL was made from the WGSL as it is now: `bun run shaders`", () => {
  expect(MADE_FROM).toBe(fingerprint(SHADERS));
});

// Browsers slow down loops that might never end, and WebGL2 has no blocks this fast on every machine.
test("no translated shader has an endless loop or a uniform block", () => {
  for (const [name, code] of Object.entries(GLSL)) expect(/while\s*\(true\)|uniform \w+ \{/.test(code), name).toBe(false);
});

// The translator renames whatever GLSL has another use for, and a value sent under the old name arrives nowhere.
test("every field of a uniform block goes by the same name in both languages", () => {
  for (const [name, code] of Object.entries(GLSL)) {
    const [shader, stage] = name.split(".") as [keyof typeof SHADERS, string];
    for (const b of SHADERS[shader].bindings) {
      const at = `_group_${b.group}_binding_${b.slot}_${stage}_`;
      if (b.kind !== "uniform" || !code.includes(at)) continue;
      for (const field of SHADERS[shader].structs.get(b.struct!)!.fields.keys()) expect(new RegExp(`uniform \\w+ ${at}${field}(\\[\\d+\\])?;`).test(code), `${name} ${field}`).toBe(true);
    }
  }
});
