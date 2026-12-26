/**
 * The city as it is seen: where every building is this instant, the camera, the hour, the sand and the people.
 * It knows nothing about rules. The director tells it what happens; here is how it moves.
 */
import { GLORY, KINDS } from "../content.ts";
import type { Kind, OmenId } from "../content.ts";
import { MAX_PARTS, Pace } from "@leeabc/engine";
import type { Gpu, Light, Part } from "@leeabc/engine";
import { about, ident, rgb, trs } from "@leeabc/engine/math";
import type { M4, P3 } from "@leeabc/engine/math";
import { Engine, GLOW } from "../gfx/engine.ts";
import type { Draw, Frame } from "../gfx/engine.ts";
import { keyAt, lightAt, MOON, MOONLIGHT, sunAt } from "../gfx/daylight.ts";
import { Bulb, PLATE, waist } from "../gfx/glass.ts";
import { MODELS } from "../gfx/models.ts";
import { HEAPS, TIP } from "../gfx/models/wager.ts";
import { CENTER, COLS, inside, ROWS } from "../rules.ts";
import type { Piece, State } from "../rules.ts";
import { Crowd } from "./crowd.ts";
import { Debris } from "./debris.ts";
import { charm, firework, hue, meteor, motes, scaled, shroud, weather } from "./magic.ts";
import { Sparks } from "./sparks.ts";

export const colX = (c: number) => c - CENTER;
export const rowY = (r: number) => r - (ROWS - 1) / 2;
export const meshOf = (p: { kind: Kind; lv: number }) => `${p.kind}${p.lv}`;
export const ease = {
  out: (k: number) => 1 - (1 - k) ** 3,
  in: (k: number) => k * k * k,
  both: (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2),
  back: (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2,
  line: (k: number) => k,
};
const TINT = Object.fromEntries(Object.entries(KINDS).map(([k, d]) => [k, rgb(d.tint)])) as Record<Kind, P3>;
const HOT: P3 = [1, 0.62, 0.24];
/** The colour of a night's light before it is enough, and at each step of splendour after. Bright enough to glow. */
export const GLOW_OF: P3[] = [[1.5, 1.25, 0.95], ...GLORY.map((g): P3 => {
  const c = rgb(g.c);
  return [c[0] * 2.3 + 0.1, c[1] * 2.3 + 0.1, c[2] * 2.3 + 0.1];
})];
/** What each step does to the northern lights. */
const SKY_OF: P3[] = [[1, 1, 1], [1, 1, 1], [2.3, 0.75, 1], [1.9, 0.75, 1.9], [0.7, 1.35, 2.3], [2.1, 1.5, 1.9]];
/** How a day with an omen differs: more mist, another sky, another sun, and the tint of dark things. */
const AIR: Record<OmenId, { mist: number; sky: P3; sun: P3; lo: P3 }> = {
  drought: { mist: 0.06, sky: [1.12, 0.68, 0.32], sun: [1.12, 0.88, 0.6], lo: [1.1, 0.95, 0.8] },
  quake: { mist: 0.03, sky: [0.62, 0.27, 0.22], sun: [0.98, 0.7, 0.58], lo: [1.14, 0.9, 0.86] },
  fog: { mist: 0.17, sky: [0.72, 0.8, 0.9], sun: [0.78, 0.86, 0.95], lo: [0.94, 1, 1.1] },
  twice: { mist: 0.01, sky: [0.26, 0.28, 0.62], sun: [0.78, 0.82, 1.05], lo: [0.9, 0.94, 1.22] },
  envy: { mist: 0.03, sky: [0.36, 0.5, 0.3], sun: [0.86, 1, 0.72], lo: [0.9, 1.1, 0.9] },
  hollow: { mist: 0.02, sky: [0.2, 0.15, 0.36], sun: [0.72, 0.66, 0.98], lo: [0.95, 0.88, 1.24] },
};

/** One building on stage. */
export class Body {
  x: number; y: number; z = 0;
  /** Built the other way up. */
  turned: boolean;
  /** Extra lean while shaken, and its speed. */
  lean = 0; leanV = 0;
  /** Share of its windows that are lit. */
  lit = 0;
  rise = 9;
  flash = 0; tone: P3 = [1, 0.85, 0.6];
  rim = 0;
  size = 1;
  ghost = 0;
  readonly parts = new Float32Array(MAX_PARTS * 16);
  private turn: number[];
  private swing: number[];
  private swingV: number[];
  constructor(readonly p: Piece, c: number, r: number, turned: boolean) {
    this.x = colX(c);
    this.y = rowY(r);
    this.turned = turned;
    const n = Object.keys(MODELS[meshOf(p)]!.parts ?? {}).length;
    this.turn = Array.from({ length: n }, () => Math.random() * 6.28);
    this.swing = Array<number>(n).fill(0);
    this.swingV = Array<number>(n).fill(0);
    this.pose(0, 0, 0);
  }
  get mesh() {
    return meshOf(this.p);
  }
  /** A jolt: it rocks, and whatever hangs inside starts to swing. */
  jolt(power: number) {
    this.leanV += (Math.random() < 0.5 ? -1 : 1) * power * 2.4;
    this.swingV = this.swingV.map((v) => v + (Math.random() < 0.5 ? -1 : 1) * power * 9);
  }
  pose(dt: number, wind: number, time: number) {
    // Two half steps keep the stiff spring calm at low frame rates.
    for (let i = 0; i < 2; i++) {
      this.leanV += (-this.lean * 420 - this.leanV * 13) * dt * 0.5;
      this.lean += this.leanV * dt * 0.5;
    }
    this.flash *= Math.exp(-dt * 7);
    partsOf(this.mesh, time, (d, i) => {
      if (!d.swing) return (this.turn[i]! += (d.spin ?? 0) * Math.PI * 2 * dt * (1 + wind * 7));
      this.swingV[i]! += (-this.swing[i]! * 46 - this.swingV[i]! * 1.1 + wind * Math.sin(time * 9 + i) * 40) * dt;
      return (this.swing[i] = Math.max(-0.75, Math.min(0.75, this.swing[i]! + this.swingV[i]! * dt * d.swing)));
    }, this.parts);
  }
  model(): M4 {
    return trs([this.x, this.y, this.z], [0, 0, (this.turned ? Math.PI : 0) + this.lean], this.size);
  }
}

/** Turns by `a` about an axis through a point, then lifts. */
function partMatrix(at: readonly number[], axis: readonly number[], a: number, lift: number): M4 {
  const l = Math.hypot(...axis), x = axis[0]! / l, y = axis[1]! / l, z = axis[2]! / l, s = Math.sin(a), c = Math.cos(a), t = 1 - c;
  const m = about(new Float32Array([t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1]), at);
  m[13]! += lift;
  return m;
}
/** Matrices for every part of a model, the still one first. `angle` says how far each has turned. */
function partsOf(mesh: string, time: number, angle: (d: Part, i: number) => number, out = new Float32Array(MAX_PARTS * 16)) {
  out.set(ident());
  Object.values(MODELS[mesh]!.parts ?? {}).forEach((d, i) => out.set(partMatrix(d.at, d.axis ?? [0, 0, 1], angle(d, i), (d.bob ?? 0) * Math.sin(time * 1.7 + i * 2)), (i + 1) * 16));
  return out;
}
/** A model that is not part of the city yet simply runs by the clock. */
const idling = (mesh: string, time: number) => partsOf(mesh, time, (d, i) => (d.swing ? Math.sin(time * 2.2 + i) * 0.12 * d.swing : time * (d.spin ?? 0) * Math.PI * 2));

export interface Hint {
  /** The blueprint in the hand and where it would come to rest. */
  kind: Kind; lv: number; c: number; r: number;
  /** Buildings that would fuse with it, and the one it would replace. */
  group: Set<number>; razed: number | null; ok: boolean;
}
/** The small golden hourglass while a wager is on. It hangs just before the neck of the glass, and so clear of every house. */
export interface Wager {
  y: number;
  /** Turn in the plane of the picture, 0 upright, and how fast it is turning: the hand on its crown points at the dial. */
  angle: number; speed: number;
  size: number;
  /** The dial round it: how far it has opened, and the share of it that wins. */
  dial: number; chance: number;
  /** Rungs won so far; the colour, the light and the crowd of sparks follow from it. */
  rung: number;
  flash: number;
}
/** Where the small hourglass hangs, how large it is there, and how far out its dial runs. */
export const HANG = 1.9, LARGE = 1.75, DIAL = 1.36;
/** How a place on the dial is told: what was drawn, 0..1, runs once round it, and the winning part lies about the top. */
export const dialAngle = (lot: number, chance: number) => (chance - 2 * lot) * Math.PI;
/** Slots for stars won, one after the other, to either side of the neck first, where they are seen by day, and then all over the sky. An upright phone has less of it to either side. */
export function starAt(i: number): [x: number, y: number] {
  const side = i % 2 ? 1 : -1, j = i >> 1, far = innerWidth < innerHeight ? 1.5 : 3.8;
  // Steps by these two shares fill a square evenly, however many are taken, and never crowd two together.
  const u = (0.42 + j * 0.7549 + side * 0.11) % 1, v = (0.3 + j * 0.5698 + side * 0.17) % 1, y = j < 3 ? 2.3 * u - 1.1 : 7 * u - 1.6;
  return [side * (waist(y)[0] + 0.5 + far * v), y];
}

interface Tween { t: number; time: number; f: (k: number) => void; done: () => void; ease: (k: number) => number }
/** After this hour the glass is about to turn, and nothing else may shake it. */
const DUSKY = 2.95;
/** Where the three cracks start. */
export const WOUNDS: P3[] = [[-2.5, -2.7, 1.28], [2.2, 2.3, 1.42], [0.5, -1.0, 1.35]];

export class Stage {
  readonly g: Engine;
  bodies = new Map<number, Body>();
  readonly sparks: Sparks;
  readonly crowd: Crowd;
  debris: Debris[] = [];

  /** Turn of the sky, radians. Gravity in the city follows from it. */
  spin = 0;
  hour = 0.35;
  /** Share of sand still up there, 0..1, and how fast it runs. */
  sand = 1; flow = 0;
  cracks = [0, 0, 0];
  /** 0 the half being built, 1 the whole glass. */
  wide = 0;
  /** Side the camera leans to: -1 lower half, 1 upper. */
  side = -1;
  /** Lets the picture turn with the glass instead of the sky. */
  follow = false;
  calm = false;
  fade = 1;
  chill = 0;
  lamps = 0;
  /** Strength of the northern lights. They blaze once the night has brought enough. */
  aura = 0.45;
  /** The omen that hangs over this day. */
  omenNow: OmenId | null = null;
  /** How splendid the night has become so far, 0..5. */
  glory = 0;
  /** The light gathered so far, hanging in the waist of the glass: how clearly it is seen, its step of splendour, and how near the next one is. */
  orb = { on: 0, tier: 0, charge: 0 };
  /** The small golden hourglass, while it is here. */
  wager: Wager | null = null;
  /** Where the stake is, marked in red, with the size of the mark. */
  risk: { x: number; y: number; z: number; size: number } | null = null;
  /** Rung of every wager won: stars that stay in the sky for the rest of the run. */
  stars: number[] = [];
  /** How far the camera has gone in to watch a flip, 0..1. */
  close = 0;
  /** The vessel is gone. */
  shattered = false;
  hint: Hint | null = null;
  /** Tonight's outcome, shown as blueprints over a dimmed city. */
  omen: State | null = null;
  hover: number | null = null;
  /** The plan in the player's hand. Buildings it could join put their lights on. */
  hand: { kind: Kind; lv: number } | null = null;
  /** One building alone on stage. It sways with `turn`, never far enough to show the back of its wall. In the collection it is seen `close`. */
  exhibit: { mesh: string; turn: number; lit: number; hour: number; close: boolean } | null = null;

  insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** Game speed, and a temporary slowdown on top. */
  speed = 1; slow = 1;
  time = 0;
  onFrame: (dt: number) => void = () => {};

  private tweens: Tween[] = [];
  private bulbs = [new Bulb(false), new Bulb(true)] as const;
  private levels = { key: "", low: 0, high: 0 };
  private glow = new Float32Array(GLOW * GLOW * 4);
  /** Where grains of sand find a roof. */
  private full = new Float32Array(64);
  private cam = { x: 0, y: -2, d: 24, tilt: 1, vx: 0, vy: 0, vd: 0 };
  private pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  private trauma = 0;
  private push = 0;
  private hit = 0;
  private frozen = 0;
  private wind = 0;
  private gears = [0, 0];
  private gearV = 0;
  private shocks: { x: number; y: number; t: number; p: number }[] = [];
  private snapped = true;
  readonly pace: Pace;
  private running = false;
  /** Played with a finger rather than a mouse. */
  private touched = matchMedia("(pointer: coarse)").matches;
  /** How far the omen has set in, and the omen that is on its way out. */
  private set = 0;
  private air: OmenId | null = null;
  /** The orb as it is drawn, always a little behind. */
  private seen = { on: 0, size: 0, c: [1, 1, 1] as P3 };
  /** How the small hourglass runs: the turn of its rings, the sand still in its upper half, and its matrices. */
  private trinket = { turn: 0, sand: 1, c: [1, 1, 1] as P3, parts: new Float32Array(MAX_PARTS * 16) };

  constructor(readonly canvas: HTMLCanvasElement, gpu: Gpu) {
    this.g = new Engine(gpu);
    this.pace = new Pace(this.g);
    this.sparks = new Sparks(this.g.swarm);
    this.crowd = new Crowd(this.sparks);
    window.addEventListener("pointermove", (e) => {
      this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / innerHeight) * 2 - 1;
    });
  }

  // ---- gravity ----

  /** Direction things fall, in the city. */
  get gravity(): [number, number] {
    return [-Math.sin(this.spin), -Math.cos(this.spin)];
  }
  /** Turn that makes something in the city stand upright on the screen, whichever way the picture has been turned. */
  private get plumb() {
    return this.follow && this.floor > 0 ? Math.PI : 0;
  }
  /** Which plate is the floor. */
  get floor(): 1 | -1 {
    return Math.cos(this.spin) > 0 ? -1 : 1;
  }

  // ---- bodies ----

  /** Puts the whole city on stage as it stands in `s`. */
  show(s: State) {
    this.bodies.clear();
    this.debris = [];
    this.sparks.clear();
    s.grid.forEach((p, i) => p && this.put(p, i % COLS, Math.floor(i / COLS), false));
    this.spin = s.g > 0 ? Math.PI : 0;
    this.side = s.g;
    this.cracks = [0, 1, 2].map((i) => (i < s.cracks ? 1 : 0));
    this.shattered = false;
    this.glory = 0;
    this.omenNow = null;
    this.orb = { on: 0, tier: 0, charge: 0 };
    this.wager = this.risk = null;
    this.close = 0;
    this.stars = [...s.stars];
    this.populate();
    this.crowd.settle(this.floor);
    this.snapped = true;
  }
  put(p: Piece, c: number, r: number, turned = this.floor > 0) {
    const b = new Body(p, c, r, turned);
    this.bodies.set(p.id, b);
    void this.g.load(b.mesh, true);
    return b;
  }
  populate() {
    this.crowd.want = Math.min(110, 22 + this.bodies.size * 4);
  }
  /** Building under a point of the screen. */
  at(px: number, py: number): number | null {
    const [x, y] = this.g.pick(px, py, 0.4);
    for (const [id, b] of this.bodies) if (Math.abs(x - b.x) < 0.5 && Math.abs(y - b.y) < 0.5) return id;
    return null;
  }
  /** Cell under a point of the screen, the nearest one inside the glass if it is a near miss. */
  cellAt(px: number, py: number): [c: number, r: number] | null {
    const [x, y] = this.g.pick(px, py, 0.1), fx = x + CENTER, fy = y + (ROWS - 1) / 2;
    let best: [number, number] | null = null, near = 1.15;
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const d = Math.max(Math.abs(c - fx), Math.abs(r - fy));
      if (inside(c, r) && d < near) (near = d), (best = [c, r]);
    }
    return best;
  }
  /** Screen position of a place in the city. */
  spot(x: number, y: number, z = 0.45): [number, number] {
    const [px, py] = this.g.project([x, y, z]);
    return [px, py];
  }

  // ---- shaking ----

  shake(power: number) {
    this.trauma = Math.min(1, this.trauma + power * (this.calm ? 0.25 : 1));
  }
  /** Camera lunges in and springs back. */
  punch(power: number) {
    this.push = Math.max(this.push, power * (this.calm ? 0.3 : 1));
  }
  /** Colour fringes at the edge of the picture. */
  strike(power: number) {
    this.hit = Math.max(this.hit, this.calm ? 0 : power);
  }
  /** Time stops for a blink, so that the blow is felt. */
  freeze(seconds: number) {
    this.frozen = Math.max(this.frozen, this.calm ? seconds * 0.5 : seconds);
  }
  gust(power: number) {
    this.wind = Math.max(this.wind, power);
  }
  shock(x: number, y: number, power: number) {
    if (!this.calm) this.shocks.push({ x, y, t: 0, p: power });
  }
  crank(speed: number) {
    this.gearV = speed;
  }

  // ---- time ----

  tween(time: number, f: (k: number) => void, e: (k: number) => number = ease.both): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.tweens.push({ t: 0, time, f, done: resolve, ease: e });
    return promise;
  }
  wait(time: number) {
    return this.tween(time, () => {});
  }
  start() {
    if (this.running) return;
    this.running = true;
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      const real = this.pace.tick(now);
      if (real === null || document.hidden) return;
      this.studio.shift()?.();
      this.update(real);
      this.render();
      this.onFrame(real);
    };
    requestAnimationFrame(frame);
  }
  /** Picks a picture this machine can draw with ease, judged by the city now on stage. */
  async tune() {
    await this.pace.tune(() => this.render());
    // Whatever is drawn for the first time makes the graphics chip stop and prepare. Half-built houses, sand and sparks get that over with here.
    const b = this.bodies.values().next().value;
    if (!b) return;
    b.rise = this.flow = 1;
    this.sparks.add({ look: "wisp", a: 0 });
    this.sparks.grains({ at: [0, 0, 0], n: 64, slow: 0, fast: 1, life: 1, c: [0, 0, 0], size: 0.01 });
    this.sparks.update(0, this.gravity);
    this.render();
    b.rise = 9;
    this.flow = 0;
    this.sparks.clear();
  }
  resize() {
    this.g.resize(innerWidth, innerHeight);
  }

  update(real: number) {
    if (this.frozen > 0) {
      this.frozen -= real;
      real *= 0.04;
    }
    const dt = real * this.speed * this.slow;
    this.time += dt;
    this.g.time = this.time;
    // Whatever is staged scatters its sparks step by step, sixty steps a second, however few pictures are drawn of it.
    for (let i = 0, steps = Math.max(1, Math.round(real * 60)); i < steps; i++) {
      // Tweens may start others while they run; those begin with the next step.
      const now = this.tweens;
      this.tweens = [];
      for (const w of now) {
        w.t += dt / steps;
        const k = Math.min(1, w.t / Math.max(1e-6, w.time));
        w.f(w.ease(k));
        if (k < 1) this.tweens.push(w);
        else w.done();
      }
    }
    const g = this.gravity;
    for (const b of this.bodies.values()) b.pose(dt, this.wind, this.time);
    this.debris = this.debris.filter((d) => d.update(dt, g, this.floor * PLATE));
    if (!this.exhibit && !this.shattered) {
      const up = -this.floor, night = Math.min(1, Math.max(0, (this.hour - 2.4) / 1.4)) * (this.hour < 4.6 ? 1 : Math.max(0, 5.2 - this.hour));
      for (const b of this.bodies.values()) charm(this.sparks, b, up, night, dt);
      motes(this.sparks, up, night, dt);
      if (this.hint?.ok && Math.random() < dt * 22) {
        const c = TINT[this.hint.kind], a = Math.random() * 4, e = (a % 1) - 0.5, edge = a < 1 ? [e, 0.5] : a < 2 ? [e, -0.5] : a < 3 ? [0.5, e] : [-0.5, e];
        this.sparks.add({ look: "star", p: [colX(this.hint.c) + edge[0]!, rowY(this.hint.r) + edge[1]!, 0.5], v: [0, up * 0.25, 0], w: 0.06, h: 0.06, life: 0.7, c: [c[0] * 2 + 0.5, c[1] * 2 + 0.5, c[2] * 2 + 0.5] });
      }
    }
    this.crowd.omen = this.omenNow;
    this.crowd.watch = this.hint ? colX(this.hint.c) : null;
    this.crowd.upright = this.floor > 0 && !this.follow ? Math.PI : 0;
    this.sparks.update(dt, g);
    if (this.flow > 0) this.sparks.grains({ at: [0, 0, 0.1], n: 240 * this.flow, spread: 0.09, way: g, cone: 0.1, depth: 0.12, slow: 0.5, fast: 2, life: 2.4, c: [0.72, 0.42, 0.14], to: [0.95, 0.7, 0.36], size: 0.007, weight: 0.8, drag: 0.35, bounce: 0.35, solid: 1 });
    this.crowd.update(dt, g, this.floor, this.lamps);
    if (!this.exhibit) this.firmament();
    if (!this.exhibit && !this.shattered) this.wonders(dt);
    this.wind *= Math.exp(-dt * 1.5);
    this.gears = [this.gears[0]! + this.gearV * dt, this.gears[1]! - this.gearV * dt];
    this.trauma = Math.max(0, this.trauma - real * 1.7);
    this.push *= Math.exp(-real * 7);
    this.hit *= Math.exp(-real * 5);
    this.shocks = this.shocks.filter((s) => (s.t += real) < 0.6);
    this.aim(real);
  }

  /** What hangs in the air for as long as an omen or a splendid night lasts. */
  private wonders(dt: number) {
    const sp = this.sparks, up = -this.floor;
    // One omen leaves before another comes.
    if (this.air !== this.omenNow) {
      this.set = Math.max(0, this.set - dt * 1.2);
      if (!this.set) this.air = this.omenNow;
    } else if (this.air) this.set = Math.min(1, this.set + dt * 0.7);
    if (this.air) weather(sp, this.air, up, this.set, this.time, dt);
    if (this.air === "hollow") {
      for (const b of this.bodies.values()) if (!b.x) shroud(sp, b.x, b.y, up, [0.16, 0.09, 0.3], dt);
    } else if (this.air === "envy") {
      const n = new Map<Kind, number>();
      for (const b of this.bodies.values()) n.set(b.p.kind, (n.get(b.p.kind) ?? 0) + 1);
      const most = Math.max(...n.values());
      for (const b of this.bodies.values()) if (n.get(b.p.kind) === most) shroud(sp, b.x, b.y, up, [0.16, 0.42, 0.12], dt);
    } else if (this.air === "quake" && this.hour < DUSKY && Math.random() < dt / 7) {
      this.shake(0.42);
      for (const b of this.bodies.values()) b.jolt(0.22);
      this.crowd.react("dizzy", 0, 5, 1.2, 0.8, 30);
    }

    for (const b of this.bodies.values()) if (b.p.lv > 3 && b.rise > 1.2 && !b.ghost) this.halo(b);
    if (this.hint && this.touched) this.mark(this.hint);

    const { glory } = this, c = GLOW_OF[glory]!;
    if (glory > 1 && Math.random() < dt * (glory - 1) * 0.8) meteor(sp, glory > 4 ? hue(Math.random() * 6.28) : c);
    if (glory > 2 && Math.random() < dt * (glory - 2) * 0.75) firework(sp, (Math.random() * 2 - 1) * 5, this.side * (0.6 + Math.random() * 3.6), -2.6, glory > 4 || Math.random() < 0.35 ? hue(Math.random() * 6.28) : c, 24 + glory * 4, 0.7 + Math.random() * 0.6);

    if (this.risk) this.endanger(this.risk);
    if (this.wager) this.gamble(this.wager, dt);

    const o = this.orb, s = this.seen, soft = Math.min(1, dt * 5), t = this.time;
    s.on += (o.on - s.on) * soft;
    s.size += (0.15 + 0.05 * Math.min(4, o.tier) + 0.13 * o.charge - s.size) * soft;
    // It warms towards the colour that comes next. At the very top it has all of them.
    const from = GLOW_OF[o.tier]!, to = GLOW_OF[Math.min(5, o.tier + 1)]!, all = o.tier > 4 ? hue(t * 1.7, 1.1) : null;
    for (const i of [0, 1, 2] as const) s.c[i] += ((all ? all[i] : from[i] + (to[i] - from[i]) * o.charge * 0.55) - s.c[i]) * soft;
    if (s.on < 0.02) return;
    // Close to the next step it can hardly hold itself.
    const shiver = Math.max(0, o.charge - 0.6) * 2.5 * o.on, x = Math.sin(t * 43) * 0.022 * shiver, y = Math.sin(t * 37 + 1) * 0.022 * shiver, p: P3 = [x, y, 1], z = s.size, beat = 1 + 0.07 * Math.sin(t * (4 + 14 * shiver));
    sp.hold("rays", p, z * 6.5 * beat, z * 6.5 * beat, s.c, 0.42 * s.on, 0.4);
    if (o.tier) sp.hold("sigil", p, z * 2.7, z * 2.7, s.c, 0.6 * s.on, 0.12 + o.tier * 0.16);
    sp.hold("wisp", p, z * 2 * beat, z * 2 * beat, s.c, s.on, 0.5);
    sp.hold("star", p, z * 3.4, z * 3.4, s.c, 0.55 * s.on, 0.5, t * 0.3);
    for (let i = 0; i < o.tier * 2 + 1; i++) {
      const a = t * (1.5 + (i % 3) * 0.35) + i * 2.4, r = z * (1.7 + 0.35 * (i % 3));
      sp.hold("wisp", [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, 1 + Math.sin(a) * 0.1], z * 0.38, z * 0.38, s.c, s.on, 0.5);
    }
    // Whatever is near is drawn in.
    if (Math.random() < dt * (6 + 40 * shiver) * o.on) {
      const a0 = Math.random() * 6.28, far = 0.7 + Math.random() * 0.9;
      sp.add({ look: "wisp", p: [0, 0, 1], w: 0.03, h: 0.03, life: 0.7, c: [...s.c], path: (k, q) => ((q[0] = Math.cos(a0 + k * 2.4) * far * (1 - k)), (q[1] = Math.sin(a0 + k * 2.4) * far * (1 - k))) });
    }
  }

  /** Stars won stand in the sky and turn with it. The newest of each side is tied to the one before. */
  private firmament() {
    const sp = this.sparks, c = Math.cos(this.spin), s = Math.sin(this.spin), t = this.time, deep = -3.2, a = 0.6 + 0.4 * this.lamps;
    const place = (i: number): P3 => {
      const [x, y] = starAt(i);
      return [x * c + y * s, y * c - x * s, deep];
    };
    this.stars.forEach((rung, i) => {
      const p = place(i), ink = GLOW_OF[rung]!, beat = 0.85 + 0.15 * Math.sin(t * (1.1 + (i % 5) * 0.23) + i * 2), z = (0.19 + 0.04 * rung) * beat;
      if (rung > 3) sp.hold("rays", p, z * 3.2, z * 3.2, ink, 0.2 * a, 0.2 + (i % 7) * 0.1);
      sp.hold("flare", p, z * 3, z * 3, ink, 0.45 * a, 0.5);
      sp.hold("wisp", p, z * 1.15, z * 1.15, ink, a, 0.5);
      sp.hold("star", p, z * 2.6, z * 2.6, ink, a, 0.5, (i % 3) * 0.2);
      if (rung > 2) sp.hold("star", p, z * 1.7, z * 1.7, ink, 0.7, 0.5, 0.785 + (i % 3) * 0.2);
      if (i < 2) return;
      const q = place(i - 2), dx = q[0] - p[0], dy = q[1] - p[1], long = Math.hypot(dx, dy);
      if (long < 4.2) sp.hold("streak", [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, deep], 0.045, long * 0.6, scaled(ink, 0.5), 0.6, 0.5, Math.atan2(-dx, dy));
    });
  }
  /** What a lost wager would cost is ringed in red, so that nobody has to guess. */
  private endanger({ x, y, z, size }: { x: number; y: number; z: number; size: number }) {
    // While a flip is watched from close by it would only be in the way.
    const sp = this.sparks, beat = 0.5 + 0.5 * Math.sin(this.time * 4.2), red: P3 = [3, 0.42, 0.2], a = 1 - this.close;
    sp.hold("ring", [x, y, z], size * (1.02 + 0.1 * beat), size * (1.02 + 0.1 * beat), red, (0.16 + 0.3 * beat) * a);
    sp.hold("sigil", [x, y, z], size * 1.05, size * 1.05, red, 0.9 * a, 0.2);
    sp.hold("rays", [x, y, z - 0.05], size * 1.3, size * 1.3, red, (0.12 + 0.12 * beat) * a, 0.7);
  }
  /** Light round the small hourglass, and the dial that shows how likely the next flip is: gold wins, embers lose. */
  private gamble(w: Wager, dt: number) {
    const sp = this.sparks, k = this.trinket, t = this.time, top = w.rung > 4, c = k.c, soft = Math.min(1, dt * 6), z = HANG, big = w.size / LARGE;
    const ink = top ? hue(t * 1.6, 1.15) : GLOW_OF[Math.max(1, w.rung)]!;
    for (const i of [0, 1, 2] as const) c[i] += (ink[i] - c[i]) * soft;
    k.turn += dt * (0.5 + Math.min(9, Math.abs(w.speed)) * 0.55);
    k.sand = Math.max(0.3, k.sand - dt * 0.02);
    w.flash *= Math.exp(-dt * 3.2);

    const beat = 1 + 0.04 * Math.sin(t * 2.6), glow = big * (1.35 + 0.22 * w.rung) * beat;
    sp.hold("rays", [0, w.y, z - 0.6], glow * 1.5, glow * 1.5, c, 0.34 + 0.07 * w.rung + w.flash * 0.3, 0.35);
    // Circles are drawn only as far round as they are opaque, so these are whole and pale rather than thin.
    sp.hold("sigil", [0, w.y, z - 0.55], big * 1.02, big * 1.02, scaled(c, 0.5), 1, 0.3);
    if (w.rung > 1) sp.hold("sigil", [0, w.y, z - 0.6], big * 1.95, big * 1.95, scaled(c, 0.3), 1, 0.72);
    if (w.rung > 3) sp.hold("sigil", [0, w.y, z - 0.65], big * 2.5, big * 2.5, top ? hue(t * 1.6 + 2, 0.4) : scaled(c, 0.3), 1, 0.14);
    // Every rung won sends two more lights round it, before and behind.
    for (let i = 0; i < w.rung * 2; i++) for (let j = 0; j < 8; j++) {
      const a = (i % 2 ? -1 : 1) * (t * 1.9 - j * 0.07) + i * 2.1, tip = 0.4 + i * 0.7, u = Math.cos(a), v = Math.sin(a) * 0.32, r = big * 1.02, fade = 1 - j / 8;
      sp.hold("wisp", [(u * Math.cos(tip) - v * Math.sin(tip)) * r, w.y + (u * Math.sin(tip) + v * Math.cos(tip)) * r, z + Math.sin(a) * 0.75], 0.062 * fade * big, 0.062 * fade * big, top ? hue(i * 0.7 + t, 1.2) : c, fade * fade, 0.5);
    }
    if (Math.random() < dt * (5 + w.rung * 9)) {
      const a = Math.random() * 6.283, r = 0.3 + Math.random() * 0.9, s = 0.04 + Math.random() * 0.07;
      sp.add({ look: "star", p: [Math.cos(a) * r, w.y + Math.sin(a) * r, z + 0.4], v: [0, 0.15 * -this.floor, 0], w: s, h: s, life: 0.5 + Math.random() * 0.8, c: [...c], turn: Math.random() });
    }
    if (w.dial < 0.01) return;

    // As many marks to each part of the dial as the odds give it.
    const marks = 84, wins = Math.round(marks * w.chance), open = w.dial, plumb = this.plumb, at = (a: number, r: number, zz = z): P3 => [-Math.sin(a + plumb) * r, w.y + Math.cos(a + plumb) * r, zz];
    const turn = ((w.angle + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, luck = Math.abs(turn) < w.chance * Math.PI;
    for (let i = 0; i < marks; i++) {
      const won = i < wins, a = won ? ((i + 0.5) / wins - 0.5) * 2 * Math.PI * w.chance : Math.PI + ((i - wins + 0.5) / (marks - wins) - 0.5) * 2 * Math.PI * (1 - w.chance);
      if (Math.abs(a > Math.PI ? a - 2 * Math.PI : a) > open * Math.PI) continue;
      const away = Math.abs(((a - w.angle) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI), near = Math.max(0, 1 - away * 5), long = i % 7 === 3 ? 0.1 : 0.066, mark: P3 = won ? [2.6 + near * 3, 1.7 + near * 2.4, 0.5 + near] : [1.9 + near * 3, 0.16 + near * 0.2, 0.1 + near * 0.1];
      sp.hold("chip", at(a, DIAL * big, z - 0.02), 0.05, long + 0.035, [0.015, 0.008, 0.015], 0.8 * open, 0.3, a + plumb);
      sp.hold("chip", at(a, DIAL * big + near * 0.05), 0.022 + near * 0.012, long * 0.9 + near * 0.03, mark, 1, 0.3, a + plumb);
      sp.hold("streak", at(a, DIAL * big + near * 0.05, z + 0.01), 0.1 + near * 0.05, long * 1.5 + near * 0.06, scaled(mark, 0.55), 1, 0.5, a + plumb);
      if (won) sp.hold("wisp", at(a, DIAL * big), 0.07, 0.07, [1.5, 0.9, 0.25], 0.35, 0.5);
    }
    // Where winning ends stands a gem on either side.
    for (const side of [1, -1]) sp.hold("star", at(side * Math.PI * w.chance * Math.min(1, open), DIAL * big, z + 0.02), 0.2, 0.2, [3, 2.4, 1.6], open, 0.5);
    const tip = at(w.angle, TIP * w.size, z + 0.12), hand: P3 = luck ? [3.2, 2.2, 0.8] : [3.2, 0.6, 0.3];
    sp.hold("star", tip, 0.3, 0.3, hand, open, 0.5, t);
    // Turning fast, the hand draws a bow of light behind it.
    const bow = Math.min(1.5, Math.abs(w.speed) * 0.05);
    if (bow > 0.03) for (let j = 1; j < 26; j++) {
      const f = 1 - j / 26, q = at(w.angle - Math.sign(w.speed) * bow * (j / 26), TIP * w.size, z + 0.1);
      sp.hold("wisp", q, 0.12 * f, 0.12 * f, hand, f * f * 0.9, 0.5);
    }
  }
  /** On a small screen a blueprint is hard to tell from what stands there already: a frame says which place is meant, a red one that something has to go. */
  private mark({ c, r, razed }: Hint) {
    const beat = 0.5 + 0.5 * Math.sin(this.time * 6), e = 0.51 + 0.04 * beat, x = colX(c), y = rowY(r), ink: P3 = razed === null ? [4, 3.4, 1.9] : [3.2, 0.16, 0.1];
    // Dark behind bright, so that it stands off houses, sky and sand alike.
    for (const [w, tone, z] of [[0.075, [0.02, 0.01, 0.02], 0.7], [0.042, ink, 0.71]] as const) for (const s of [-1, 1]) {
      this.sparks.hold("chip", [x + s * e, y, z], w, e * 1.12, [...tone], 1);
      this.sparks.hold("chip", [x, y + s * e, z], w, e * 1.12, [...tone], 1, 0.3, Math.PI / 2);
    }
  }
  /** Light that never leaves a great house: rays behind it, and sparks on orbits that pass before and behind. */
  private halo(b: Body) {
    const sp = this.sparks, last = b.p.lv > 4, t = this.time + b.p.id * 1.7, tint = TINT[b.p.kind], c: P3 = [tint[0] * 1.5 + 0.35, tint[1] * 1.5 + 0.28, tint[2] * 1.5 + 0.15], { x, y } = b, s = b.size;
    sp.hold("rays", [x, y, -0.36], (last ? 1.05 : 0.8) * s, (last ? 1.05 : 0.8) * s, c, last ? 0.62 : 0.46, 0.2 + (b.p.id % 7) * 0.1);
    if (last) sp.hold("sigil", [x, y, -0.38], 0.45 * s, 0.45 * s, c, 0.85, 0.05 + (b.p.id % 9) * 0.1);
    for (let i = 0; i < (last ? 3 : 1); i++) {
      const way = i % 2 ? -1 : 1, tip = 0.35 + i * 0.75;
      // A bright head, and what it drags behind.
      for (let j = 0; j < (last ? 9 : 7); j++) {
        const a = way * (t * 1.5 - j * 0.085) + i * 2.1, u = Math.cos(a) * 0.5, w = Math.sin(a), k = 1 - j / (last ? 9 : 7), q = (last ? 0.058 : 0.046) * k * s;
        sp.hold("wisp", [x + u * Math.cos(tip) * s, y + (u * Math.sin(tip) + w * 0.1) * s, w * 0.5], q, q, c, k * k, 0.5);
      }
    }
    if (last) sp.hold("star", [x, y - this.floor * 0.44 * s, 0.47], 0.13 * s, 0.13 * s, c, 0.75 + 0.25 * Math.sin(t * 3), 0.5, t * 0.4);
  }
  /** Fits a range of heights into the part of the screen the interface leaves free. */
  private fit(lo: number, hi: number, wide: number) {
    const { top, right, bottom, left } = this.insets, W = innerWidth, H = innerHeight, w = W - left - right, h = H - top - bottom;
    const scale = Math.min(h / (hi - lo), w / wide), lift = top + h / 2 - H / 2, slide = left + w / 2 - W / 2;
    // Once the picture has turned with the glass, left is right and up is down.
    const way = this.plumb ? -1 : 1;
    return { d: H / (2 * Math.tan(this.g.fov / 2) * scale) + 0.45, x: (-slide * way) / scale, y: (lo + hi) / 2 + (lift * way) / scale };
  }
  private aim(dt: number) {
    const c = this.cam, s = this.side, g = this.g;
    if (this.exhibit) {
      const { d, x, y } = this.fit(-0.72, 0.72, 1.5);
      this.exhibit.turn += dt * 0.4;
      g.eye = [x, y + 0.5, d];
      g.target = [x, y - 0.02, 0];
      g.focus = d;
      g.roll = 0;
      g.aim();
      this.snapped = true;
      return;
    }
    // The half being built fills the view, but whatever pokes through the neck has to stay in it.
    let reach = 1.15;
    for (const b of this.bodies.values()) reach = Math.max(reach, -s * b.y + 0.95);
    if (this.wager) reach = Math.max(reach, DIAL + 0.5, this.risk ? -s * this.risk.y + 0.9 : 0);
    // On an upright phone every bit of width goes to the houses rather than to the glass around them.
    const broad = innerWidth < innerHeight ? 7.35 : 7.9, near = s < 0 ? this.fit(-5.05, reach, broad) : this.fit(-reach, 5.05, broad), far = this.fit(-5.35, 5.35, 8.9), k = this.wide;
    const to = { x: near.x + (far.x - near.x) * k, y: near.y + (far.y - near.y) * k, d: Math.max(near.d + (far.d - near.d) * k, near.d) };
    if (this.close) {
      const shot = this.fit(-DIAL - 0.75, DIAL + 0.75, DIAL * 2 + 1.1);
      for (const v of ["x", "y", "d"] as const) to[v] += (shot[v] - to[v]) * this.close;
    }
    if (this.snapped) Object.assign(c, to, { tilt: -s, vx: 0, vy: 0, vd: 0 });
    this.snapped = false;
    const spring = (v: number, x: number, goal: number, w: number): [number, number] => {
      const f = 1 + 2 * dt * w, oo = w * w, q = dt * oo, det = 1 / (f + dt * q);
      return [(f * x + dt * v + dt * q * goal) * det, (v + q * (goal - x)) * det];
    };
    [c.x, c.vx] = spring(c.vx, c.x, to.x, 7);
    [c.y, c.vy] = spring(c.vy, c.y, to.y, 5);
    [c.d, c.vd] = spring(c.vd, c.d, to.d, 5);
    c.tilt += (-s - c.tilt) * Math.min(1, dt * 3);
    const p = this.pointer, soft = Math.min(1, dt * 4);
    p.sx += (p.x - p.sx) * soft;
    p.sy += (p.y - p.sy) * soft;
    const q = this.trauma ** 2, t = this.time * 31, sx = Math.sin(t * 1.1) * q * 0.16, sy = Math.sin(t * 1.37 + 2) * q * 0.2, breath = this.calm ? 0 : Math.sin(this.time * 0.31) * 0.012;
    const d = c.d * (1 - this.push * 0.09), pitch = 0.085 * c.tilt + (this.calm ? 0 : p.sy * -0.012) + breath * 0.5, yaw = this.calm ? 0 : p.sx * 0.05 + breath;
    g.target = [c.x + sx, c.y + sy, 0];
    g.eye = [c.x + sx + Math.sin(yaw) * d, c.y + sy + Math.sin(pitch) * d, Math.cos(pitch) * Math.cos(yaw) * d];
    g.roll = (this.follow ? this.spin : 0) + Math.sin(t * 0.9) * q * 0.012;
    // Watching a flip, the eye lets the city behind it blur.
    g.focus = d - HANG * this.close;
    g.aim();
  }

  // ---- picture ----

  private light(): Pick<Frame, "light" | "sun" | "moon" | "spin" | "key" | "up"> {
    const h = this.exhibit?.hour ?? this.hour, a = this.exhibit ? 0 : this.spin, c = Math.cos(a), s = Math.sin(a), light = this.aired(lightAt(h)), night = light.moon;
    const back = (v: P3): P3 => [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]], day = keyAt(h), k = night * night;
    const key: P3 = [day[0] + (MOONLIGHT[0] - day[0]) * k, day[1] + (MOONLIGHT[1] - day[1]) * k, day[2] + (MOONLIGHT[2] - day[2]) * k], l = Math.hypot(...key);
    return { light, sun: sunAt(h), moon: MOON, spin: new Float32Array([c, s, 0, -s, c, 0, 0, 0, 1]), key: back([key[0] / l, key[1] / l, key[2] / l]), up: back([0, 1, 0]) };
  }
  /** The same hour under an omen. */
  private aired(l: Light): Light {
    if (!this.air || this.exhibit) return l;
    // By night the dark is enough of an omen.
    const { mist, sky, sun, lo } = AIR[this.air], k = this.set, day = k * (1 - 0.75 * l.moon), tint = (c: P3, by: P3, n: number): P3 => [c[0] * (1 + (by[0] - 1) * n), c[1] * (1 + (by[1] - 1) * n), c[2] * (1 + (by[2] - 1) * n)];
    return {
      ...l, mist: l.mist + mist * k, lo: tint(l.lo, lo, k), key: tint(l.key, sun, day), up: tint(l.up, sun, day),
      zenith: tint(l.zenith, sky, day), horizon: tint(l.horizon, sky, day), nadir: tint(l.nadir, sky, day), glare: tint(l.glare, sky, day), cloudLit: tint(l.cloudLit, sky, day), cloudDark: tint(l.cloudDark, sky, day),
    };
  }
  private sandLevels(g: [number, number]) {
    // Full is a little under two thirds of a bulb. The bulb gravity points away from holds what is left.
    const full = 0.6, upper = this.floor < 0 ? 1 : 0, src = full * this.sand, dst = full * (1 - this.sand), key = `${g[0].toFixed(3)},${g[1].toFixed(3)},${src.toFixed(3)},${upper}`;
    if (key !== this.levels.key) this.levels = { key, low: this.bulbs[0].level(g[0], g[1], upper ? dst : src), high: this.bulbs[1].level(g[0], g[1], upper ? src : dst) };
    return this.levels;
  }
  private shine(x: number, y: number, c: P3, power: number) {
    const cx = Math.round(x) + 5, cy = Math.round(y) + 5;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const u = cx + i, v = cy + j;
      if (u < 0 || v < 0 || u >= GLOW || v >= GLOW) continue;
      const w = Math.exp(-((u - 5 - x) ** 2 + (v - 5 - y) ** 2) * 0.75) * power, o = (v * GLOW + u) * 4;
      this.glow[o]! += c[0] * w;
      this.glow[o + 1]! += c[1] * w;
      this.glow[o + 2]! += c[2] * w;
    }
  }

  render() {
    const f = this.compose();
    this.g.render(f);
  }
  private compose(): Frame {
    const draws: Draw[] = [], sky = this.light(), g = this.gravity, solo = this.exhibit;
    this.glow.fill(0);
    const north = SKY_OF[this.glory]!, base = {
      ...sky, draws, sprites: this.sparks.data, spriteCount: solo ? 0 : this.sparks.count, folk: this.crowd.data, folkCount: solo ? 0 : this.crowd.count, glow: this.glow,
      full: this.full, hit: this.hit, fade: this.fade, chill: this.chill, aura: [north[0] * this.aura, north[1] * this.aura, north[2] * this.aura] as P3,
    };
    if (solo) {
      draws.push({ mesh: solo.close ? this.g.closeup(solo.mesh) : solo.mesh, model: trs([0, 0, 0], [0, Math.sin(solo.turn) * 0.55, 0]), parts: idling(solo.mesh, this.time), lit: solo.lit });
      this.shine(0, 0, HOT, solo.lit * 0.25);
      return { ...base, sand: { low: 9, high: 9, flow: 0, slope: 0, g: [0, -1], drop: 0, spread: 0 }, wounds: [], shocks: [], vessel: false, motion: "cut" };
    }
    const lv = this.sandLevels(g);
    this.scenery(draws);
    this.full.fill(0);
    for (const b of this.bodies.values()) if (!b.ghost) this.full[Math.round(b.x) + CENTER + Math.round(b.y + (ROWS - 1) / 2) * COLS] = 1;
    // The stream breaks on the roof of whatever stands in the middle.
    let drop = PLATE;
    // Lamps are lit in the kitchens towards evening, and go out when the glass begins to turn.
    const evening = 0.55 * Math.min(1, Math.max(0, (this.hour - 1.9) / 0.9)) * (this.hour < 3.06 ? 1 : 0);
    for (const b of this.bodies.values()) {
      // The windows of great houses are never quite dark.
      const kin = this.hand?.lv === b.p.lv && (this.hand.kind === b.p.kind || this.hand.kind === "mirror" || b.p.kind === "mirror"), lit = Math.max(b.lit, evening, kin ? 0.75 : 0, b.p.lv > 4 ? 0.6 : b.p.lv > 3 ? 0.35 : 0);
      if (b.x === 0) drop = Math.min(drop, Math.max(0.1, b.y * this.floor - 0.5));
      const grouped = this.hint?.group.has(b.p.id), doomed = this.hint?.razed === b.p.id, own = this.hover === b.p.id && !this.hint;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 7), edge: P3 = doomed ? [0.9, 0.14, 0.06] : grouped ? TINT[b.p.kind] : [0.8, 0.75, 0.6], rim = doomed || grouped ? 0.35 + pulse * 0.35 : kin ? 0.5 : own ? 0.28 : b.rim;
      draws.push({
        mesh: b.mesh, model: b.model(), parts: b.parts, lit, rise: b.rise, tint: this.omen ? [0.35, 0.6, 0.95] : TINT[b.p.kind],
        ghost: this.omen ? 0.3 : b.ghost, flash: [b.tone[0] * b.flash, b.tone[1] * b.flash, b.tone[2] * b.flash], rim: [edge[0] * rim, edge[1] * rim, edge[2] * rim],
      });
      const c = TINT[b.p.kind], power = (lit * (0.6 + 0.14 * b.p.lv) + b.flash * 0.7) * b.size;
      if (power > 0.01) this.shine(b.x, b.y, [HOT[0] * 0.6 + c[0] * 0.5, HOT[1] * 0.6 + c[1] * 0.4, HOT[2] * 0.6 + c[2] * 0.4], power);
    }
    if (this.omen) this.prophecy(draws, this.omen);
    if (this.hint) this.plan(draws, this.hint);
    if (this.wager) this.trophy(draws, this.wager);
    for (const d of this.debris) draws.push({ mesh: d.mesh, model: ident(), shards: d.shards });
    // Same meshes side by side save the renderer from switching.
    draws.sort((a, b) => (a.ghost ? 1 : 0) - (b.ghost ? 1 : 0) || (a.mesh < b.mesh ? -1 : a.mesh > b.mesh ? 1 : 0));
    return {
      ...base, vessel: !this.shattered, motion: !this.tweens.length && !this.debris.length && this.trauma < 0.02 ? "none" : "some",
      sand: { low: lv.low, high: lv.high, flow: this.flow, slope: 0.35 * (1 - Math.abs(Math.sin(this.spin))) * (this.sand > 0.02 ? 1 : 0.5), g, drop, spread: 0.8 },
      wounds: WOUNDS.map(([x, y, z], i) => [x, y, z, this.cracks[i]!]),
      shocks: this.shocks.map((s) => {
        const [x, y] = this.spot(s.x, s.y);
        return [x / innerWidth, y / innerHeight, s.t * 0.95, s.p * (1 - s.t / 0.6)];
      }),
    };
  }
  private scenery(draws: Draw[]) {
    draws.push({ mesh: "clock", model: trs([0, 0, -5.5], [0, 0, -this.spin]), lit: this.lamps });
    if (this.shattered) return;
    const lit = this.lamps, turned = Math.PI, gears = partsOf("frame", 0, (_, i) => this.gears[i]!);
    draws.push({ mesh: "plate", model: trs([0, -PLATE, 0], [0, 0, 0]), lit }, { mesh: "plate", model: trs([0, PLATE, 0], [0, 0, turned]), lit }, { mesh: "frame", model: ident(), parts: gears, lit });
    for (const [c, y] of [[3, 2.5], [2, 1.5], [1, 0.5]] as const) for (const x of [c, -c]) draws.push({ mesh: "ledge", model: trs([x, -y, 0], [0, 0, 0]) }, { mesh: "ledge", model: trs([x, y, 0], [0, 0, turned]) });
  }
  /** The small hourglass itself. Its sand sinks from one heap to the other, and its rings never rest. */
  private trophy(draws: Draw[], w: Wager) {
    const { turn, sand, c, parts } = this.trinket, sway = Math.sin(this.time * 0.9) * 0.22, heap = (at: number, wide: number, tall: number) => about(trs([0, 0, 0], [0, 0, 0], [wide, tall, wide]), [0, at, 0]);
    parts.set(ident());
    parts.set(heap(HEAPS[0], 1, 1.15 - sand * 0.75), 16);
    parts.set(heap(HEAPS[1], Math.cbrt(sand), Math.cbrt(sand)), 32);
    parts.set(partMatrix([0, 0, 0], [0, 1, 0], turn * 0.9, 0), 48);
    parts.set(partMatrix([0, 0, 0], [1, 0, 0], -turn * 1.3, 0), 64);
    const lit = 0.85 + w.rung * 0.1 + w.flash;
    draws.push({ mesh: "wager", model: trs([0, w.y, HANG], [0, sway, w.angle + this.plumb], w.size), parts, lit, tint: [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], flash: [c[0] * w.flash * 0.5, c[1] * w.flash * 0.5, c[2] * w.flash * 0.5], rim: [0.26 + c[0] * 0.1, 0.17 + c[1] * 0.1, 0.05 + c[2] * 0.1] });
    this.shine(0, w.y, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], 0.8 + w.rung * 0.15 + w.flash);
  }
  /** The blueprint under the player's finger. */
  private plan(draws: Draw[], h: Hint) {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    draws.push({ mesh: meshOf(h), model: trs([colX(h.c), rowY(h.r), 0], [0, 0, this.floor > 0 ? Math.PI : 0], 1.002), ghost: 0.8 + pulse * 0.2, tint: h.ok ? TINT[h.kind] : [0.9, 0.2, 0.1], lit: 0.6, parts: idling(meshOf(h), this.time) });
  }
  /** Where everything will be once the glass has turned. */
  private prophecy(draws: Draw[], s: State) {
    s.grid.forEach((p, i) => {
      if (!p) return;
      const was = this.bodies.get(p.id), tint: P3 = was ? TINT[p.kind] : [1, 0.85, 0.45];
      draws.push({ mesh: meshOf(p), model: trs([colX(i % COLS), rowY(Math.floor(i / COLS)), 0], [0, 0, (was ? was.turned : this.floor < 0) ? Math.PI : 0]), ghost: 0.95, tint, lit: 1 });
    });
  }

  private portraits = new Map<string, Promise<HTMLCanvasElement>>();
  /** Portraits waiting to be painted, one at the start of each frame: the frame itself then covers it up. */
  private studio: (() => void)[] = [];
  /** A small picture of one building as it looks in the city, painted once and kept. */
  portrait(mesh: string): Promise<HTMLCanvasElement> {
    const kept = this.portraits.get(mesh) ?? this.paint(mesh);
    this.portraits.set(mesh, kept);
    return kept;
  }
  private async paint(mesh: string) {
    await this.g.load(mesh);
    const { promise, resolve } = Promise.withResolvers<HTMLCanvasElement>();
    this.studio.push(() => resolve(this.sitting(mesh)));
    return promise;
  }
  private sitting(mesh: string) {
    const { exhibit, insets, time, fade, chill } = this, size = 360, out = document.createElement("canvas");
    this.exhibit = { mesh, turn: 0.08, lit: 0.4, hour: 0.6, close: false };
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this.time = this.chill = 0;
    this.fade = 1;
    this.aim(0);
    this.render();
    const { w, h } = this.g, side = Math.min(innerHeight / 1.44, innerWidth / 1.5) * 1.08 * (w / innerWidth);
    out.width = out.height = size;
    out.getContext("2d")!.drawImage(this.canvas, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
    Object.assign(this, { exhibit, insets, time, fade, chill });
    // It stays a canvas: turning it into a file would hold everything up until the graphics chip had caught up.
    return out;
  }
}
