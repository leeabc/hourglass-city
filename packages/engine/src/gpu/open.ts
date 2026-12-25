import type { Gpu } from "./types.ts";
import { WebGL } from "./webgl.ts";
import { WebGPU } from "./webgpu.ts";

/**
 * The best backend this browser has for a canvas. `glsl` is what `scripts/translate.ts` made of the shaders, for browsers without WebGPU.
 * A canvas belongs to the first kind of context it is asked for, so WebGPU is only tried on it once a device is certain.
 *
 * Safari has WebGPU as well, but makes far slower programs of large shaders: what it draws in 5.5 ms with WebGL2 takes it 13.5 ms.
 * It gets WebGL2, unless WebGPU is asked for by name.
 */
export async function open(canvas: HTMLCanvasElement, glsl: Record<string, string>, only?: Gpu["kind"]): Promise<Gpu> {
  const slow = navigator.vendor.startsWith("Apple") && only !== "webgpu";
  return (only !== "webgl2" && !slow && (await WebGPU.open(canvas))) || new WebGL(canvas, glsl);
}
