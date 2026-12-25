/** Bundles everything into one self-contained dist/index.html. */
const root = new URL("..", import.meta.url).pathname;
const text = (p: string) => Bun.file(root + p).text();
const font = async (p: string) => `data:font/woff2;base64,${Buffer.from(await Bun.file(`${root}assets/${p}.woff2`).arrayBuffer()).toString("base64")}`;

async function bundle(entry: string) {
  const out = await Bun.build({ entrypoints: [root + entry], minify: true, target: "browser", format: "esm" });
  if (!out.success) throw new AggregateError(out.logs, `bundling ${entry} failed`);
  return (await out.outputs[0]!.text()).replaceAll("</script", "<\\/script");
}

const parts: Record<string, string> = {
  "/*STYLE*/": (await text("src/style.css")).replace("FONT_SERIF", await font("serif")).replace("FONT_SANS", await font("sans")).replace("FONT_DIGITS", await font("digits")),
  "/*LICENSES*/": (await Promise.all(["serif", "sans", "digits"].map((f) => text(`assets/${f}-OFL.txt`)))).join("\n\n"),
  "/*BUILDER*/": await bundle("src/gfx/worker.ts"),
  "/*SCRIPT*/": await bundle("src/main.ts"),
};
let html = await text("src/index.html");
for (const [mark, body] of Object.entries(parts)) html = html.replace(mark, () => body);

await Bun.write(`${root}dist/index.html`, html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
