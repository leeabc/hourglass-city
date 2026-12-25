/** Off-thread building, so that no frame ever waits for geometry. A game's worker is one line: `serve(MODELS)`. */
import { Kit } from "./kit.ts";
import type { Model } from "./kit.ts";
import { volume } from "./noise.ts";

export function serve(models: Record<string, Model>) {
  const scope = self as unknown as { onmessage: (e: MessageEvent<string>) => void; postMessage: (m: unknown, t: Transferable[]) => void };
  scope.onmessage = ({ data: name }) => {
    if (name[0] === "#") {
      const data = volume(64, name === "#fbm" ? "fbm" : "crack");
      return scope.postMessage({ name, data }, [data.buffer as ArrayBuffer]);
    }
    const model = models[name]!, kit = new Kit(model);
    model.build(kit);
    const data = kit.finish();
    scope.postMessage({ name, data }, [data.verts, data.index.buffer as ArrayBuffer, data.ao.buffer as ArrayBuffer]);
  };
}
