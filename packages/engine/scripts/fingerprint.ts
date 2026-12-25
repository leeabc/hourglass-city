import type { Shader } from "../src/gpu/reflect.ts";

/** Tells whether GLSL was made from these shaders or from an older version of them. */
export const fingerprint = (shaders: Record<string, Shader>) => Bun.hash(Object.values(shaders).map((s) => s.code).join("\0")).toString(16);
