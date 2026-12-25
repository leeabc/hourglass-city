/** Bundles the example into one file, dist/example.html. */
const bundle = async (entry: string) => {
  const out = await Bun.build({ entrypoints: [new URL(entry, import.meta.url).pathname], minify: true, target: "browser", format: "esm" });
  if (!out.success) throw new AggregateError(out.logs, `bundling ${entry} failed`);
  return (await out.outputs[0]!.text()).replaceAll("</script", "<\\/script");
};
await Bun.write("dist/example.html", `<!doctype html><meta charset="utf-8"><title>Engine example</title><style>html,body{margin:0;height:100%;background:#000}canvas{width:100%;height:100%;display:block}</style><canvas></canvas><script type="text/plain" id="builder">${await bundle("worker.ts")}</script><script type="module">${await bundle("main.ts")}</script>`);
console.log("dist/example.html");
