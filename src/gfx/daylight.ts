/** What time it is, as light. One turn of the clock runs dawn, noon, gold, dusk, night and back to dawn. */
import { norm, rgb } from "./math.ts";
import type { P3 } from "./math.ts";

export interface Light {
  zenith: P3; horizon: P3; nadir: P3;
  /** Glow around the sun, and how clouds look in and out of the light. */
  glare: P3; cloudLit: P3; cloudDark: P3;
  /** Direct light on the city, sky light from above and below, and a soft lamp by the camera. */
  key: P3; up: P3; down: P3; fill: P3;
  /** 1 when clouds are lit from the side. */
  low: number;
  stars: number; sun: number; moon: number;
  mist: number; gain: number;
  hi: P3; lo: P3;
}

const L = (o: { zenith: string; horizon: string; nadir: string; glare: P3; lit: P3; dark: P3; key: P3; up: P3; down: P3; fill: P3; low: number; stars: number; sun: number; moon: number; mist: number; gain: number; hi: P3; lo: P3 }): Light => ({
  ...o, zenith: rgb(o.zenith), horizon: rgb(o.horizon), nadir: rgb(o.nadir), cloudLit: o.lit, cloudDark: o.dark,
});
/** Hours of the clock at whole numbers. */
const HOURS: Light[] = [
  // Dawn: peach and pale blue.
  L({ zenith: "#5f8fc4", horizon: "#f6c9a0", nadir: "#8fa3c4", glare: [2.6, 1.5, 0.8], lit: [1.12, 0.82, 0.62], dark: [0.24, 0.25, 0.4], key: [8.4, 6.2, 4.3], up: [0.62, 0.68, 0.86], down: [0.42, 0.34, 0.32], fill: [0.75, 0.72, 0.8], low: 0.7, stars: 0.02, sun: 1, moon: 0, mist: 0.04, gain: 1, hi: [1.03, 1, 0.96], lo: [0.97, 0.99, 1.06] }),
  // Forenoon: clear and bright.
  L({ zenith: "#3f7fc6", horizon: "#cfe2ee", nadir: "#8db2d4", glare: [1.5, 1.35, 1.1], lit: [0.92, 0.86, 0.8], dark: [0.2, 0.27, 0.42], key: [8.4, 7.4, 6.0], up: [0.62, 0.78, 1.04], down: [0.36, 0.34, 0.32], fill: [0.5, 0.54, 0.62], low: 0.1, stars: 0, sun: 1, moon: 0, mist: 0.028, gain: 0.98, hi: [1.02, 1.01, 0.98], lo: [0.98, 1, 1.04] }),
  // Golden hour.
  L({ zenith: "#4a6fa8", horizon: "#ffb765", nadir: "#9a7f8f", glare: [4.2, 2.0, 0.75], lit: [1.45, 0.78, 0.38], dark: [0.26, 0.2, 0.31], key: [12.5, 6.6, 2.7], up: [0.58, 0.55, 0.66], down: [0.44, 0.28, 0.2], fill: [0.62, 0.52, 0.55], low: 1, stars: 0.05, sun: 1, moon: 0, mist: 0.045, gain: 1, hi: [1.06, 1, 0.9], lo: [0.98, 0.97, 1.05] }),
  // Dusk: the last red light.
  L({ zenith: "#27305f", horizon: "#d2573f", nadir: "#2f2347", glare: [3.4, 0.9, 0.35], lit: [1.05, 0.38, 0.3], dark: [0.15, 0.12, 0.23], key: [5.2, 1.75, 0.8], up: [0.26, 0.25, 0.42], down: [0.22, 0.12, 0.13], fill: [0.52, 0.4, 0.48], low: 1, stars: 0.4, sun: 0.7, moon: 0.2, mist: 0.04, gain: 1.08, hi: [1.06, 0.98, 0.94], lo: [0.95, 0.95, 1.1] }),
  // Night: moon and stars.
  L({ zenith: "#070d24", horizon: "#1a2a4d", nadir: "#080a1a", glare: [0.05, 0.07, 0.14], lit: [0.13, 0.18, 0.31], dark: [0.012, 0.018, 0.045], key: [1.25, 1.65, 2.6], up: [0.1, 0.14, 0.25], down: [0.05, 0.055, 0.1], fill: [0.2, 0.24, 0.36], low: 0.55, stars: 1, sun: 0, moon: 1, mist: 0.04, gain: 1.22, hi: [1.03, 1, 0.96], lo: [0.9, 0.97, 1.16] }),
];

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** The light at any hour, 0 (dawn) up to but not including 5, wrapping round. */
export function lightAt(hour: number): Light {
  const h = ((hour % 5) + 5) % 5, i = Math.floor(h), k = h - i, a = HOURS[i]!, b = HOURS[(i + 1) % 5]!, o = {} as Record<string, number | P3>;
  for (const f of Object.keys(a) as (keyof Light)[]) {
    const x = a[f], y = b[f];
    o[f] = typeof x === "number" ? mix(x, y as number, k) : (x.map((v, j) => mix(v, (y as P3)[j]!, k)) as P3);
  }
  return o as unknown as Light;
}

/** Where the sun stands in the world: high at noon, on the horizon at dusk, below it at night. */
export function sunAt(hour: number): P3 {
  const h = ((hour % 5) + 5) % 5, up = [0.42, 0.8, 0.36, 0.16, -0.5, 0.42], turn = [-0.75, -0.35, 0.95, 2.7, 3.4, 5.533], i = Math.floor(h), k = h - i, y = mix(up[i]!, up[i + 1]!, k), a = mix(turn[i]!, turn[i + 1]!, k), r = Math.sqrt(1 - y * y);
  return norm([Math.sin(a) * r, y, Math.cos(a) * r]);
}
/** Direct light always comes in from the front and slantwise, so that it reaches under the upper plate and models the walls. */
export function keyAt(hour: number): P3 {
  const s = sunAt(hour);
  return norm([s[0] * 1.15 || 0.3, Math.min(0.62, Math.max(0.24, s[1] * 0.8)), Math.max(0.62, s[2])]);
}
export const MOON: P3 = norm([0.5, 0.3, -0.9]);
/** Moonlight falls from the front so that faces stay readable, though its disc hangs behind the city. */
export const MOONLIGHT: P3 = norm([-0.5, 0.62, 0.6]);
