/** Off-thread building, so that no frame ever waits for geometry. A game's worker is one line: `serve(MODELS)`. */
import type { Order } from "./crew.ts";
import { Kit } from "./kit.ts";
import type { Model } from "./kit.ts";
import { volume } from "./noise.ts";

export function serve(models: Record<string, Model>) {
  const scope = self as unknown as { onmessage: (e: MessageEvent<Order>) => void; postMessage: (m: unknown, t: Transferable[]) => void };
  scope.onmessage = ({ data: { key, name, sight } }) => {
    if (name[0] === "#") {
      const data = volume(64, name === "#fbm" ? "fbm" : "crack");
      return scope.postMessage({ key, data }, [data.buffer as ArrayBuffer]);
    }
    const model = models[name]!, kit = new Kit(model, sight);
    model.build(kit);
    const data = kit.finish();
    scope.postMessage({ key, data }, [data.verts, data.index.buffer as ArrayBuffer, data.ao.buffer as ArrayBuffer]);
  };
}
