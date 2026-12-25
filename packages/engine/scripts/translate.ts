/**
 * Turns WGSL into the GLSL that WebGL2 needs, with naga, and writes it into a module next to the shaders.
 * The result is kept in the repository, so that only whoever changes a shader needs naga: `cargo install naga-cli`.
 *
 * Usage: bun translate.ts <module exporting SHADERS> <output.ts>
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Shader } from "../src/gpu/reflect.ts";
import { fingerprint } from "./fingerprint.ts";

/**
 * naga writes every loop as `while (true)`. Browsers guard loops that might never end in a way that keeps them from being unrolled, which makes
 * them several times slower, so loops that count get their bounds back, and the others a bound they never reach.
 */
function counted(glsl: string) {
  const loop = /bool (loop_init\w*) = true;\nwhile\(true\) \{\nif \(!\1\) \{\n(int|uint) (_e\d+) = (\w+);\n\4 = \(\3 \+ 1u?\);\n\}\n\1 = false;\n\2 (_e\d+) = \4;\nif \(\(\5 (<=?) (\w+)\)\) \{\n\} else \{\nbreak;\n\}\n/;
  for (let m = loop.exec(glsl); m; m = loop.exec(glsl)) {
    const [all, , type, , i, , less, end] = m, start = [...glsl.slice(0, m.index).matchAll(new RegExp(`\\b${i} = (-?\\w+|\\(-\\w+\\));`, "g"))].at(-1)![1];
    glsl = `${glsl.slice(0, m.index)}for (${type} ${i} = ${start}; ${i} ${less} ${end}; ${i}++) {\n${glsl.slice(m.index + all.length)}`;
  }
  return glsl.replaceAll("while(true) {", "for (int turns = 0; turns < 4096; turns++) {");
}

const [from, to] = process.argv.slice(2).map((p) => resolve(p)), naga = process.env.NAGA ?? "naga";
if (!from || !to) throw new Error("usage: bun translate.ts <module> <output>");
// Each game has its own shaders, and which module holds them is only known from the command line.
const { SHADERS } = (await import(from)) as { SHADERS: Record<string, Shader> }, dir = await mkdtemp(join(tmpdir(), "shaders-")), out: Record<string, string> = {};
try {
  for (const s of Object.values(SHADERS)) {
    // WebGL2 cannot compute, nor draw what was computed.
    if (/@compute|var<storage/.test(s.code)) continue;
    const file = join(dir, `${s.name}.wgsl`);
    await Bun.write(file, s.code);
    for (const [, stage, entry] of s.code.matchAll(/@(vertex|fragment)\s+fn\s+(\w+)/g)) for (const screen of stage === "vertex" ? [false, true] : [false]) {
      const glsl = join(dir, stage === "vertex" ? "out.vert" : "out.frag"), run = Bun.spawnSync([naga, file, glsl, "--profile", "es300", "--shader-stage", stage!, "--entry-point", entry!, "--compact", ...(screen ? ["--keep-coordinate-space"] : [])]);
      if (run.exitCode) throw new Error(`${s.name}.${entry}\n${run.stderr}`);
      // Indentation and blank lines are for people, and nobody reads this.
      let text = (await Bun.file(glsl).text()).replace(/^\s+/gm, "");
      // Every field of a uniform block becomes a uniform of its own. On Macs, Chrome converts the whole buffer behind a block for every draw,
      // and copies a whole struct for every vertex that reads a bit of it.
      for (const [all, type, name] of [...text.matchAll(/layout\(std140\) uniform \w+ \{ (\w+) (\w+); \};/g)]) {
        const fields = new RegExp(`struct ${type} \\{\\n([^}]*)\\};`).exec(text)![1]!;
        text = text.replace(all, fields.replace(/^(\w+) (\w+)/gm, `uniform $1 ${name}_$2`)).replaceAll(`${name}.`, `${name}_`);
      }
      out[`${s.name}.${entry}${screen ? ".screen" : ""}`] = counted(text);
    }
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
await Bun.write(to, `/** Made by \`bun run shaders\` from the WGSL. Do not edit. */\nexport const MADE_FROM = "${fingerprint(SHADERS)}";\nexport const GLSL: Record<string, string> = ${JSON.stringify(out, null, 1)};\n`);
console.log(`${Object.keys(out).length} stages, ${Math.round(JSON.stringify(out).length / 1024)} KB`);
