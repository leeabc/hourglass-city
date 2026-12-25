/** Off-thread building, so the first frame never waits for geometry. */
import { Kit } from "./kit.ts";
import { MODELS } from "./models.ts";
import { volume } from "./noise.ts";

const scope = self as unknown as { onmessage: (e: MessageEvent<string>) => void; postMessage: (m: unknown, t: Transferable[]) => void };

scope.onmessage = ({ data: name }) => {
  if (name[0] === "#") {
    const size = 64, v = volume(size, name === "#fbm" ? "fbm" : "crack");
    scope.postMessage({ name, data: [v, size] }, [v.buffer as ArrayBuffer]);
    return;
  }
  const model = MODELS[name]!, kit = new Kit(model);
  model.build(kit);
  const data = kit.finish();
  scope.postMessage({ name, data }, [data.verts, data.index.buffer as ArrayBuffer, data.ao.buffer as ArrayBuffer]);
};
