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
