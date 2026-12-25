/** Wonders small and great: circles, wisps, comet tails, what each kind of house lets into the air, and how the largest are welcomed. Light only; the rules never look here. */
import type { Kind, OmenId } from "../content.ts";
import { PLATE, waist } from "../gfx/glass.ts";
import type { P3 } from "@leeabc/engine/math";
import type { Sparks } from "./sparks.ts";

const between = (a: number, b: number) => a + Math.random() * (b - a);
export const scaled = (c: P3, k: number, add = 0): P3 => [c[0] * k + add, c[1] * k + add, c[2] * k + add];

/** A circle of signs, facing the player. */
export function circle(sp: Sparks, at: P3, size: number, c: P3, life: number, a = 1) {
  sp.add({ look: "sigil", p: at, w: size, h: size, grow: 0.06 / life, life, c, a });
}
/** The same circle lying on the ground, or hanging level at some height. */
export function disc(sp: Sparks, x: number, y: number, size: number, c: P3, life: number, a = 1) {
  sp.add({ look: "sigil", p: [x, y, 0.5], w: size, h: size * 0.24, life, c, a });
}
/** Stardust drawn from all around into one point, faster and tighter as it comes. */
export function gather(sp: Sparks, x: number, y: number, c: P3, n: number, time: number) {
  for (let i = 0; i < n; i++) {
    const a0 = between(0, 6.283), far = between(0.9, 2.1), turns = between(1.6, 3.4), z = between(0.45, 0.9), s = between(0.03, 0.06);
    sp.add({
      look: "wisp", p: [x, y, z], w: s, h: s, life: time * between(0.7, 1.05), c, ...(i % 2 ? {} : { trail: scaled(c, 0.5) }),
      path: (k, p) => {
        const r = far * (1 - k) ** 1.5, a = a0 + turns * k * k;
        p[0] = x + Math.cos(a) * r;
        p[1] = y + Math.sin(a) * r;
      },
    });
  }
}
/** A light that leaves a window, bows once, and flies home to `to`. */
export function wisp(sp: Sparks, from: P3, to: P3, c: P3, size: number, life: number) {
  const mx = (from[0] + to[0]) / 2 + between(-1.1, 1.1), my = (from[1] + to[1]) / 2 + between(0.4, 1.8) * Math.sign(to[1] - from[1] || 1), mz = Math.max(from[2], to[2]) + 0.5;
  sp.add({
    look: "wisp", p: [...from], w: size, h: size, life, c, trail: scaled(c, 0.45),
    path: (k, p) => {
      const t = k * k * (2.2 - 1.2 * k), u = 1 - t;
      p[0] = u * u * from[0] + 2 * u * t * mx + t * t * to[0];
      p[1] = u * u * from[1] + 2 * u * t * my + t * t * to[1];
      p[2] = u * u * from[2] + 2 * u * t * mz + t * t * to[2];
    },
  });
}
/** What a falling house leaves behind it. `up` points away from the floor. */
export function comet(sp: Sparks, x: number, y: number, up: number, c: P3) {
  sp.grains({ at: [x, y + up * 0.4, 0.45], n: 60, spread: 0.45, way: [0, up], cone: 0.5, slow: 0.2, fast: 1.8, life: 1.3, c: scaled(c, 0.45), to: scaled(c, 0.9, 0.1), size: 0.007, weight: 0.1, drag: 1.1, bounce: 0.3 });
  for (let i = 0; i < 2; i++) {
    const star = Math.random() < 0.3, s = star ? between(0.05, 0.11) : between(0.018, 0.04);
    sp.add({ look: star ? "star" : "ember", p: [x + between(-0.46, 0.46), y + up * between(0.2, 0.55), between(0.2, 0.6)], v: [between(-0.3, 0.3), up * between(0.2, 1.4), 0.1], w: s, h: s, life: between(0.35, 0.95), c, drag: 1.4 });
  }
}
/** A fountain of stars. */
export function stars(sp: Sparks, x: number, y: number, up: number, n: number, c: P3, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = between(-1.4, 1.4), f = between(0.6, 3.6) * power, s = between(0.05, 0.13);
    sp.add({ look: "star", p: [x + between(-0.25, 0.25), y, between(0.4, 0.8)], v: [Math.sin(a) * f, up * Math.cos(a) * f, between(0, 0.6)], w: s, h: s, life: between(0.6, 1.5), c, weight: 0.12, drag: 1.7, turn: between(0, 0.6) });
  }
  sp.grains({ at: [x, y, 0.6], n: n * 80, spread: 0.2, way: [0, up], cone: 1.3, slow: 0.6 * power, fast: 4.4 * power, life: 2.4, c: scaled(c, 0.55), to: [1.6, 1.4, 1.1], size: 0.007, weight: 0.28, drag: 1.2, bounce: 0.4 });
}

/** A pillar of light, `h` high to either side of its middle. */
export function beam(sp: Sparks, x: number, y: number, z: number, w: number, h: number, c: P3, life: number, a = 1) {
  sp.add({ look: "beam", p: [x, y, z], w, h, life, c, a });
}
/** Lightning from one place to another. */
export function bolt(sp: Sparks, from: P3, to: P3, c: P3, life: number, a = 1) {
  const dx = to[0] - from[0], dy = to[1] - from[1], l = Math.hypot(dx, dy);
  if (l < 0.05) return;
  sp.add({ look: "bolt", p: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, Math.max(from[2], to[2])], w: 0.28 + l * 0.07, h: l / 2, turn: Math.atan2(-dx, dy), life, c, a });
}
/** A wave of force running outwards until it is `size` wide. */
export function nova(sp: Sparks, at: P3, size: number, c: P3, life: number, a = 1) {
  sp.add({ look: "nova", p: at, w: size * 0.18, h: size * 0.18, grow: 4.6 / life, life, c, a });
  // The front of the wave carries dust with it.
  sp.grains({ at, n: size * 700 * a, spread: size * 0.1, depth: 0.12, slow: size * 1.3, fast: size * 1.75, life: life * 1.5, c: scaled(c, 0.4), to: scaled(c, 0.9, 0.1), size: 0.008, drag: 1.7 });
}
export function rays(sp: Sparks, at: P3, size: number, c: P3, life: number, a = 1) {
  sp.add({ look: "rays", p: at, w: size, h: size, life, c, a });
}
/** Everything but one place goes dark. */
export function veil(sp: Sparks, x: number, y: number, life: number, a: number) {
  sp.add({ look: "veil", p: [x, y, 0.75], w: 13, h: 13, life, c: [0.012, 0.01, 0.035], a });
}
/** Signs that circle a place, slower and wider until they are gone. */
export function runes(sp: Sparks, x: number, y: number, r: number, n: number, c: P3, life: number, size = 0.15) {
  const way = Math.random() < 0.5 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 6.283;
    sp.add({ look: "rune", p: [x, y, 0.8], w: size, h: size, life, c, path: (k, p) => {
      const a = a0 + way * k * life * 1.1, q = r * (0.55 + 0.6 * (1 - (1 - k) ** 3));
      p[0] = x + Math.cos(a) * q;
      p[1] = y + Math.sin(a) * q;
    } });
  }
}
/** A rocket bursts. Some of its stars leave tails. */
export function firework(sp: Sparks, x: number, y: number, z: number, c: P3, n: number, power = 1) {
  sp.add({ look: "flare", p: [x, y, z], w: 0.8 * power, h: 0.8 * power, life: 0.25, c });
  // A flower of fire that hangs, sinks and goes out, in a shell of loose sparks.
  sp.grains({ at: [x, y, z], n: n * 110, rays: n * 2.2, slow: 1.3 * power, fast: 4.2 * power, depth: 1, life: 2.6, c: scaled(c, 0.4), to: scaled(c, 1, 0.35), size: 0.011, weight: 0.07, drag: 1.7 });
  sp.grains({ at: [x, y, z], n: n * 30, slow: 3 * power, fast: 4.6 * power, depth: 1, life: 3, c: scaled(c, 0.8, 0.2), to: [1.8, 1.6, 1.3], size: 0.009, weight: 0.05, drag: 1.7 });
  for (let i = 0; i < n; i++) {
    const a = between(0, 6.283), f = between(1.5, 3.4) * power, s = between(0.045, 0.085), white = Math.random() < 0.2;
    sp.add({ look: "wisp", p: [x, y, z], v: [Math.cos(a) * f, Math.sin(a) * f, between(-0.6, 0.6)], w: s, h: s, life: between(0.9, 1.7), c: white ? [2.4, 2.2, 1.9] : c, drag: 1.9, weight: 0.055, ...(i % 3 ? {} : { trail: scaled(c, 0.5) }) });
  }
}
/** A star that falls across the sky behind the glass. */
export function meteor(sp: Sparks, c: P3) {
  const x0 = between(-9, 7), y0 = between(2.5, 7), dx = between(2.5, 5) * (x0 > 0 ? -1 : 1), dy = -between(1.8, 3.4), s = between(0.07, 0.15), z = -3.4;
  sp.add({ look: "wisp", p: [x0, y0, z], w: s, h: s, life: between(0.6, 1.1), c, trail: scaled(c, 0.8), path: (k, p) => {
    p[0] = x0 + dx * k;
    p[1] = y0 + dy * k;
  } });
}
/** Any colour at all, bright. */
export const hue = (h: number, k = 1.5): P3 => [(1.05 + Math.cos(h)) * k, (1.05 + Math.cos(h - 2.094)) * k, (1.05 + Math.cos(h + 2.094)) * k];

/** How a great house is welcomed, each kind in its own way. `up` points away from the floor; `k` is 0.5 for the fourth size and 1 for the last. */
export const FINALE: Record<Kind, (sp: Sparks, x: number, y: number, up: number, k: number, c: P3) => void> = {
  // Every window lets a lantern go.
  house(sp, x, y, up, k) {
    for (let i = 0; i < 90 * k; i++) {
      const s = between(0.07, 0.14);
      sp.add({ look: "wisp", p: [x + between(-0.5, 0.5), y + up * between(-0.4, 0.5), between(0.5, 1)], v: [between(-0.5, 0.5) * (1 + k), up * between(0.4, 1.7), 0], w: s, h: s, life: between(2, 4.4), c: [between(2, 3), between(0.9, 1.4), 0.3], drag: 0.25 });
    }
  },
  // The stroke goes through the whole city, ring after ring.
  bell(sp, x, y, _up, k, c) {
    for (let i = 0; i < 4 + 4 * k; i++) nova(sp, [x, y, 0.7 + i * 0.01], 2.2 + i * 1.5, scaled(c, 1.1), 1.2 + i * 0.22);
    for (let i = 0; i < 26 * k; i++) {
      const a = between(0, 6.283), f = between(1, 3), s = 0.09;
      sp.add({ look: "icon", seed: 0.25, p: [x, y, 0.9], v: [Math.cos(a) * f, Math.sin(a) * f, 0], w: s, h: s, life: between(1.2, 2.6), c: [1.15, 0.8, 0.25], drag: 0.7, turn: between(-0.4, 0.4) });
    }
  },
  // A storm of petals, first in, then out.
  garden(sp, x, y, up, k) {
    for (let i = 0; i < 190 * k; i++) {
      const a0 = between(0, 6.283), r1 = between(0.8, 4.2), w = between(2.5, 5.5), s = between(0.028, 0.06), z = between(0.5, 1.2);
      sp.add({ look: "petal", p: [x, y, z], w: s, h: s * 1.6, life: between(1.8, 3.6), c: PETALS[i % 4]!, turn: between(0, 6), spin: between(-3, 3), path: (t, p) => {
        const q = r1 * (1 - (1 - t) ** 2.2), a = a0 + w * t;
        p[0] = x + Math.cos(a) * q;
        p[1] = y + Math.sin(a) * q * 0.8 + up * t * 0.8;
      } });
    }
  },
  // A small sun rises.
  lamp(sp, x, y, _up, k) {
    const c: P3 = [2.3, 1.45, 0.5];
    rays(sp, [x, y, 0.8], 2.6 + 2 * k, scaled(c, 0.5), 2.6);
    rays(sp, [x, y, -0.5], 5 + 5 * k, c, 3.8);
    for (let i = 0; i < 12 * k + 4; i++) {
      const a = (i / (12 * k + 4)) * 6.283;
      sp.add({ look: "streak", p: [x + Math.cos(a) * 0.7, y + Math.sin(a) * 0.7, 0.8], v: [Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0], w: 0.05, h: 0.75, turn: a - Math.PI / 2, life: 0.8, c, drag: 1.4 });
    }
  },
  // Chains of lightning reach for everything near.
  anchor(sp, x, y, up, k, c) {
    for (let i = 0; i < 9 * k + 3; i++) {
      const a = between(0, 6.283), r = between(1.2, 2.2 + 1.6 * k);
      bolt(sp, [x, y, 0.8], [x + Math.cos(a) * r, y + Math.sin(a) * r, 0.8], c, between(0.35, 0.95));
    }
    bolt(sp, [x, y, 0.8], [x, -up * PLATE, 0.8], c, 1.2);
    bolt(sp, [x, y, 0.8], [x, up * PLATE, 0.8], scaled(c, 0.7), 1);
  },
  // Light goes in white and comes out in every colour.
  mirror(sp, x, y, up, k) {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.24 + (up < 0 ? Math.PI : 0), c = hue((i / n) * 5.4, 1.1), l = 2 + 2.2 * k;
      sp.add({ look: "beam", p: [x + Math.cos(a) * l, y + Math.sin(a) * l, 0.8], w: 0.32, h: l, turn: a - Math.PI / 2, life: 1.9, c, a: 0.85 });
    }
    for (let i = 0; i < 90 * k; i++) {
      const s = between(0.06, 0.2);
      sp.add({ look: "star", p: [x + between(-2.4, 2.4) * (0.5 + k), y + between(-2, 2) * (0.5 + k), between(0.5, 1)], w: s, h: s, life: between(0.5, 2.4), c: hue(between(0, 6.283), 1.2) });
    }
  },
  // The names of the fallen rise and circle it once.
  stone(sp, x, y, up, k) {
    const red: P3 = [2.7, 0.65, 0.2];
    beam(sp, x, y + up * 2, 0.7, 0.55, 3, red, 2.2);
    runes(sp, x, y, 1.1, 10, red, 3, 0.2);
    runes(sp, x, y, 1.8 + k * 0.6, Math.round(18 * k), red, 3.4, 0.16);
    for (let i = 0; i < 130 * k; i++) sp.add({ look: "ember", p: [x + between(-0.7, 0.7), y - up * 0.4, between(0.4, 1)], v: [between(-0.7, 0.7), up * between(0.8, 3.6), 0], w: 0.034, h: 0.034, life: between(1, 2.8), c: red, drag: 0.6 });
  },
  // A whirlwind stands up around it.
  mill(sp, x, y, up, k, c) {
    for (let i = 0; i < 70 * k + 10; i++) {
      const a0 = between(0, 6.283), h0 = between(-0.5, 0.4), w = between(6, 11), life = between(1.3, 2.7), s = between(0.03, 0.055);
      sp.add({ look: "wisp", p: [x, y, 0.8], w: s, h: s, life, c, trail: scaled(c, 0.4), path: (t, p) => {
        const lift = h0 + t * (1.6 + 1.6 * k), q = 0.35 + (lift + 0.5) * 0.42, a = a0 + w * t;
        p[0] = x + Math.cos(a) * q;
        p[1] = y + up * lift;
        p[2] = 0.75 + Math.sin(a) * 0.35;
      } });
    }
  },
};

/** The air on a day with an omen, `dt` seconds of it. `share` is how strongly it has set in. */
export function weather(sp: Sparks, omen: OmenId, up: number, share: number, time: number, dt: number) {
  const often = (n: number) => Math.random() < n * dt * share;
  switch (omen) {
    case "drought": // Sand on a hot wind.
      if (often(26)) sp.add({ look: "streak", p: [-5, between(-4.4, 4.4), between(0.6, 1.3)], v: [between(4, 7), between(-0.3, 0.3), 0], w: 0.012, h: between(0.16, 0.42), turn: Math.PI / 2, life: between(1.1, 2), c: [1.5, 0.85, 0.35], a: 0.55 });
      if (often(3.4)) sp.add({ look: "dust", p: [-5, between(-3.8, 3.8), 0.9], v: [between(1.8, 3), 0, 0], w: 0.8, h: 0.5, grow: 0.4, life: 3.4, c: [0.75, 0.52, 0.3], a: 0.2, spin: 0.2 });
      return;
    case "quake": // Grit from the ceiling, and a red seam in the ground.
      if (often(12)) sp.add({ look: "chip", p: [between(-3.8, 3.8), up * between(3.6, 4.4), between(0.5, 1.2)], v: [0, 0, 0], w: 0.02, h: 0.02, life: 1.1, c: [0.5, 0.4, 0.3], weight: 0.7, spin: 5 });
      if (often(22)) sp.add({ look: "ember", p: [between(-3.8, 3.8), -up * 4.4, between(0.6, 1.4)], v: [between(-0.2, 0.2), up * between(0.4, 1.8), 0], w: 0.042, h: 0.042, life: between(0.8, 2.4), c: [2.8, 0.6, 0.18] });
      if (often(0.8)) {
        const x = between(-3.4, 2.4);
        bolt(sp, [x, -up * 4.42, 1.3], [x + between(0.7, 1.5), -up * 4.42, 1.3], [2.8, 0.5, 0.15], between(0.3, 0.7), 0.8);
      }
      return;
    case "fog": // Banks that drift past in front of everything.
      if (often(2.6)) sp.add({ look: "dust", p: [-5.4, between(-4.4, 4), between(0.9, 1.5)], v: [between(0.5, 1), between(-0.05, 0.05), 0], w: between(1.4, 2.4), h: between(0.7, 1.1), grow: 0.05, life: 9, c: [0.72, 0.77, 0.84], a: 0.42, spin: between(-0.05, 0.05) });
      return;
    case "twice": // Two circles that cannot agree which way is up.
      sp.hold("sigil", [0, 0, -0.5], 2.7, 2.7, [0.55, 0.85, 2.1], 0.42 * share, 0.32);
      sp.hold("sigil", [0, 0, -0.5], 1.9, 1.9, [2, 1.05, 0.35], 0.42 * share, 0.86);
      if (often(9)) {
        const a0 = between(0, 6.283), way = Math.random() < 0.5 ? 1 : -1, c: P3 = way > 0 ? [0.6, 1, 2.3] : [2.2, 1.2, 0.4], r = way > 0 ? 2.7 : 1.9;
        sp.add({ look: "wisp", p: [0, 0, 0.8], w: 0.035, h: 0.035, life: 2.4, c, trail: scaled(c, 0.35), path: (k, p) => {
          p[0] = Math.cos(a0 + way * k * 3) * r;
          p[1] = Math.sin(a0 + way * k * 3) * r;
        } });
      }
      return;
    case "envy": // Seen at the houses it is about; see `shroud`.
      if (often(14)) sp.add({ look: "wisp", p: [between(-3.6, 3.6), between(-4, 4), 0.8], v: [between(-0.1, 0.1), up * between(0.1, 0.4), 0], w: 0.04, h: 0.04, life: 2.4, c: [0.7, 1.9, 0.5] });
      return;
    case "hollow": // The middle drinks light.
      sp.hold("beam", [0, 0, 0.72], 0.78, 6, [0.6, 0.3, 1.5], (0.3 + 0.08 * Math.sin(time * 1.4)) * share);
      if (often(34)) {
        const y = between(-4.2, 4.2), side = Math.random() < 0.5 ? -1 : 1, x0 = side * between(1.1, 2.4);
        sp.add({ look: "wisp", p: [x0, y, 0.8], w: 0.03, h: 0.03, life: between(0.9, 1.6), c: [1, 0.6, 2.2], trail: [0.35, 0.2, 0.8], path: (k, p) => ((p[0] = x0 * (1 - k * k)), (p[1] = y + Math.sin(k * 5) * 0.12)) });
      }
  }
}
/** Green smoke around a house that is envied, or the violet dark around one that is empty tonight. */
export function shroud(sp: Sparks, x: number, y: number, up: number, c: P3, dt: number) {
  if (Math.random() < 5 * dt) sp.add({ look: "dust", p: [x + between(-0.4, 0.4), y - up * 0.35, 0.6], v: [between(-0.1, 0.1), up * between(0.15, 0.4), 0], w: 0.2, h: 0.2, grow: 0.7, life: between(1.4, 2.4), c, a: 0.5, spin: between(-0.4, 0.4) });
}

const PETALS: P3[] = [[0.95, 0.55, 0.62], [0.98, 0.86, 0.8], [0.62, 0.8, 0.36], [0.95, 0.72, 0.4]];
/** How often a house of size one does something, per second. */
const RATE: Record<Kind, number> = { house: 0.5, bell: 0.35, garden: 0.55, lamp: 0.4, anchor: 0.5, mirror: 0.7, stone: 0.7, mill: 0.45 };

/** One house, `dt` seconds: perhaps nothing, perhaps a petal, a firefly, an ember. `up` points away from the floor, `night` runs 0..1. */
export function charm(sp: Sparks, b: { x: number; y: number; p: { kind: Kind; lv: number } }, up: number, night: number, dt: number) {
  const { kind, lv } = b.p;
  if (Math.random() > RATE[kind] * (0.6 + 0.4 * lv) * dt) return;
  const { x, y } = b, side = between(-0.42, 0.42), z = between(0.44, 0.62), g = 0.5 + night * 0.9;
  switch (kind) {
    case "house": // The warmth of a kitchen, going up from the roof.
      return sp.add({ look: "wisp", p: [x + side * 0.6, y + up * 0.3, z], v: [between(-0.05, 0.05), up * between(0.12, 0.3), 0], w: 0.03, h: 0.03, life: between(1.6, 3), c: [2.2 * g, 1.1 * g, 0.35 * g], a: 0.8 });
    case "bell": // A chime nobody struck.
      return sp.add({ look: "ring", p: [x, y, z], w: 0.07, h: 0.07, grow: 3.2, life: 1.3, c: [1.1 * g, 0.85 * g, 0.3 * g], a: 0.5 });
    case "garden":
      return sp.add({ look: "petal", p: [x + side, y + up * between(0, 0.4), z], v: [between(-0.25, 0.25), -up * 0.05, 0.05], w: between(0.014, 0.024), h: between(0.022, 0.036), life: between(2.4, 4.2), c: PETALS[Math.floor(Math.random() * 4)]!, weight: 0.016, drag: 0.4, turn: between(0, 6), spin: between(-1.4, 1.4) });
    case "lamp": { // A firefly that cannot leave the light.
      const a0 = between(0, 6.3), r = between(0.18, 0.4), w = between(1.5, 3) * (Math.random() < 0.5 ? -1 : 1);
      return sp.add({ look: "wisp", p: [x, y, z], w: 0.028, h: 0.028, life: between(2, 3.6), c: [2.2 * g, 1.9 * g, 0.8 * g], a: 0.9, path: (k, p) => {
        const a = a0 + w * k * 2.4, q = r * (0.8 + 0.2 * Math.sin(k * 19));
        p[0] = x + Math.cos(a) * q;
        p[1] = y + up * 0.2 + Math.sin(a) * q * 0.7;
      } });
    }
    case "anchor": // Sparks off the chain.
      for (let i = 0; i < 3; i++) sp.add({ look: "ember", p: [x + side, y + up * 0.3, z], v: [between(-0.5, 0.5), up * between(0, 0.6), 0.1], w: 0.018, h: 0.018, life: between(0.5, 0.9), c: [0.5 * g, 1.5 * g, 2.6 * g], weight: 0.3 });
      return;
    case "mirror": { // Every glint another colour.
      const h = Math.random() * 6.283, s = between(0.07, 0.15);
      return sp.add({ look: "star", p: [x + side, y + between(-0.4, 0.4), z], w: s, h: s, life: between(0.5, 1), c: [(1.3 + Math.cos(h)) * g, (1.3 + Math.cos(h + 2.1)) * g, (1.3 + Math.cos(h + 4.2)) * g] });
    }
    case "stone": // What it remembers is still warm.
      return sp.add({ look: "ember", p: [x + side, y - up * 0.3, z], v: [between(-0.08, 0.08), up * between(0.2, 0.5), 0], w: 0.022, h: 0.022, life: between(1.2, 2.4), c: [2.6 * g, 0.7 * g, 0.25 * g] });
    case "mill": { // A breeze one can see, once around the sails.
      const r = between(0.34, 0.5), a0 = between(0, 6.3);
      return sp.add({ look: "wisp", p: [x, y, z], w: 0.014, h: 0.014, life: 1.3, c: [0.5 * g, 1.2 * g, 1.1 * g], a: 0.8, trail: [0.25 * g, 0.7 * g, 0.65 * g], path: (k, p) => {
        p[0] = x + Math.cos(a0 - k * 4.4) * r;
        p[1] = y + Math.sin(a0 - k * 4.4) * r;
      } });
    }
  }
}
/** Motes that hang in the air of the glass, more of them and brighter at night. */
export function motes(sp: Sparks, up: number, night: number, dt: number) {
  if (Math.random() > (9 + night * 14) * dt) return;
  const y = between(-0.96, 0.96) * PLATE, z = between(0.5, 1.2), [w, d] = waist(y), x = between(-0.9, 0.9) * w * Math.sqrt(Math.max(0, 1 - (z / d) ** 2)), s = between(0.012, 0.028), g = 0.35 + night * 0.9;
  sp.add({ look: Math.random() < 0.25 ? "star" : "wisp", p: [x, y, z], v: [between(-0.09, 0.09), up * between(-0.03, 0.12), 0], w: s, h: s, life: between(3, 6), c: Math.random() < 0.25 * night ? [0.5 * g, 1.3 * g, 1.6 * g] : [1.7 * g, 1.15 * g, 0.5 * g], a: 0.75 });
}
