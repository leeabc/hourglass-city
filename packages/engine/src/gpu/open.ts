import type { Gpu } from "./types.ts";
import { WebGL } from "./webgl.ts";
import { WebGPU } from "./webgpu.ts";

/**
 * The best backend this browser has for a canvas. `glsl` is what `scripts/translate.ts` made of the shaders, for browsers without WebGPU.
 * A canvas belongs to the first kind of context it is asked for, so WebGPU is only tried on it once a device is certain.
 */
export async function open(canvas: HTMLCanvasElement, glsl: Record<string, string>, only?: Gpu["kind"]): Promise<Gpu> {
  return (only !== "webgl2" && (await WebGPU.open(canvas))) || new WebGL(canvas, glsl);
}
