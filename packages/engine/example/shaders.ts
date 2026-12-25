import { ENGINE, FRAME, FULL, HEAD, library, SKY, swarmShaders } from "@leeabc/engine";

/** The sky behind everything, drawn wherever nothing stands in front of it. */
const BACK = `${HEAD}${FRAME}${SKY}${FULL}
@fragment fn fs(u: U) -> @location(0) vec4f { let h = F.inv * vec4f(u.uv.x * 2. - 1., 1. - u.uv.y * 2., 1., 1.); return vec4f(enc(sky(normalize(F.spin * (h.xyz / h.w - F.eye)), 0.)), 1.); }`;
/** Grains land on the plate and roll off its edge. */
const WORLD = `fn meet(p: ptr<function, vec3f>, v: ptr<function, vec3f>, bounce: f32) { let a = *p; if (a.y < -1. && a.y > -1.2 && abs(a.x) < 2.5 && abs(a.z) < 1.5) { *p = vec3f(a.x, -1., a.z); let b = *v; *v = vec3f(b.x * .8, abs(b.y) * bounce, b.z * .8); } }`;

export const OWN = library({ back: BACK });
export const GRAINS = swarmShaders(WORLD);
/** For `translate.ts`, which makes the GLSL that browsers without WebGPU need. */
export const SHADERS = { ...ENGINE, ...OWN, ...GRAINS };
