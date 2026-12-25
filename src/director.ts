/** Acts out what the rules decided, one event after another, with picture and sound in step. */
import { GLORY, gloryOf, KINDS, LAWS, ODDS, OMENS, STAKES } from "./content.ts";
import type { Kind, OmenId, StakeId } from "./content.ts";
import { playMood, setDusk, sfx } from "./audio.ts";
import type { P3 } from "@leeabc/engine/math";
import { rgb } from "@leeabc/engine/math";
import { brightest, CENTER, omenOf, sandPerDay } from "./rules.ts";
import type { Event, Move, Offer, State } from "./rules.ts";
import { colX, DIAL, dialAngle, ease, GLOW_OF, HANG, LARGE, rowY, starAt, WOUNDS } from "./view/stage.ts";
import type { Body, Stage, Wager } from "./view/stage.ts";
import { Debris } from "./view/debris.ts";
import { times } from "./view/hud.ts";
import type { Hud } from "./view/hud.ts";
import { beam, bolt, circle, comet, disc, FINALE, firework, gather, hue, meteor, nova, rays, runes, scaled, stars, veil, wisp } from "./view/magic.ts";

type Of<T extends Event["t"]> = Extract<Event, { t: T }>;
/** The turn lasts this long; things let go when the glass is past level. */
const TURN = 1.7, RELEASE = 1.12;
/** How hard the city falls, cells per second squared. */
const PULL = 30;
const DUSK = 2.9, MOONRISE = 3.62, NIGHT = 4, DAWN = 5.35;
/** For a wager time runs back into the dark before dawn. */
const LATE = 4.02;
/** Colours of the great spells: old gold, moonlight, and the violet between them. */
const GOLD: P3 = [2.4, 1.35, 0.3], MOON: P3 = [0.5, 0.95, 2.3], VIOLET: P3 = [1.2, 0.5, 2.6];
/** A house's own colour, bright enough to glow. */
const bright = (kind: Kind, k = 1.7, add = 0.25): P3 => {
  const c = rgb(KINDS[kind].tint);
  return [c[0] * k + add, c[1] * k + add, c[2] * k + add];
};

export class Director {
  /** Light earned since this morning, as far as it has been shown. */
  private tonight = 0;
  /** Steps of splendour shown so far tonight, and the last of them as it unfolds. */
  private tier = 0;
  private rising: Promise<void> = Promise.resolve();
  private turning: Promise<void> | null = null;
  /** Where the last fusion of this move took place. */
  private spark: P3 | null = null;

  constructor(private stage: Stage, private hud: Hud) {}

  /** Takes up the count where a day stands. */
  begin(s: State, goal: number) {
    this.tonight = s.light;
    this.tier = gloryOf(s.light, goal);
    this.turning = null;
    this.stage.aura = 0.45;
    this.stage.glory = 0;
    this.stage.omenNow = omenOf(s);
    this.hud.gauge(this.tonight, goal);
  }
  /** While it is day the orb is only a promise of what turning now would bring. */
  promise(light: number, goal: number) {
    const tier = gloryOf(light, goal);
    this.stage.orb = { on: tier ? 0.2 + tier * 0.07 : 0, tier, charge: this.charge(light, goal) * 0.6 };
  }
  /** How far a light has come from one step of splendour to the next. */
  private charge(light: number, goal: number) {
    const tier = gloryOf(light, goal), from = tier ? GLORY[tier - 1]!.at : 0, to = GLORY[tier]?.at ?? from * 2, x = light / goal;
    return Math.min(1, from ? Math.log(x / from) / Math.log(to / from) : x);
  }
  /** `s` is the state after all of it happened. */
  async play(events: Event[], s: State, goal: number) {
    this.spark = null;
    for (let i = 0; i < events.length; i++) {
      const e = events[i]!;
      switch (e.t) {
        case "build": await this.build(e, s); break;
        case "fuse": await this.fuse(e, goal); break;
        case "settle": await this.settle(e.moves); break;
        case "flip": await this.flip(events.slice(i).findIndex((x, j) => j > 0 && x.t === "flip") < 0); break;
        case "fall": await this.fall(e, goal); break;
        case "ring": await this.ring(e); break;
        case "count": await this.count(e, goal); break;
        case "bonus": await this.bonus(e, goal); break;
        case "dawn": await this.dawn(); break;
        case "crack": await this.crack(e); break;
        case "toss": await this.toss(e); break;
        case "banked": await this.bank(e, s); break;
        case "paid": await this.pay(e, s, goal); break;
        // Whatever a lost wager still brings about belongs to the new day.
        case "day":
          this.tonight = this.tier = 0;
          this.hud.gauge(0, goal);
      }
    }
    if (events.some((e) => e.t === "day")) await this.wake();
  }

  /** The hour and the sand follow how much of the day is spent. */
  daylight(s: State, time = 0.9) {
    const st = this.stage, left = s.phase === "build" ? s.sand / sandPerDay(s) : 0, h0 = st.hour, s0 = st.sand, h1 = 0.35 + (DUSK - 0.35) * (1 - left);
    setDusk(1 - left);
    return st.tween(time, (k) => ((st.hour = h0 + (h1 - h0) * k), (st.sand = s0 + (left - s0) * k)), ease.both);
  }

  private async build(e: Of<"build">, s: State) {
    const st = this.stage, up = -st.floor, x = colX(e.c), y = rowY(e.to), old = e.razed === null ? undefined : st.bodies.get(e.razed);
    if (old) {
      st.bodies.delete(old.p.id);
      sfx.raze();
      st.sparks.puff(x, y, up, 0.9);
      st.sparks.chips(x, y, up, 26, [0.42, 0.33, 0.24], 0.7);
    }
    st.populate();
    // The last grain leaves with the last building, and the night waits for neither.
    void this.pour(s);
    const b = st.put(e.piece, e.c, e.to);
    b.ghost = 0.9;
    const top = y + up * 1.1;
    await st.tween(0.17, (k) => ((b.y = top + (y - top) * k), (b.ghost = k < 0.6 ? 0.9 : 0)), ease.in);
    b.ghost = 0;
    b.flash = 0.35;
    b.jolt(0.35);
    st.sparks.puff(x, y - up * 0.5, up, 0.55);
    disc(st.sparks, x, y - up * 0.46, 0.72, bright(e.piece.kind), 1.1);
    stars(st.sparks, x, y - up * 0.4, up, 7, bright(e.piece.kind, 2.2));
    st.crowd.react("awe", x, 1, 0.8, 0.6);
    st.shake(0.2);
    sfx.build(e.piece.kind, e.piece.lv);
    await st.wait(0.1);
  }
  private async pour(s: State) {
    const st = this.stage;
    st.flow = 1;
    sfx.grain();
    await this.daylight(s);
    st.flow = 0;
  }

  private async settle(moves: Move[]) {
    const st = this.stage;
    await Promise.all(moves.map(async (m) => {
      const b = st.bodies.get(m.id);
      if (!b) return;
      const from = b.y, to = rowY(m.to);
      await st.tween(0.13 + 0.05 * Math.abs(m.to - m.from), (k) => (b.y = from + (to - from) * k), ease.in);
      this.touch(b, Math.abs(m.to - m.from) * 0.5);
    }));
  }
  /** One building meets the ground. */
  private touch(b: Body, cells: number) {
    const st = this.stage, up = -st.floor, power = Math.min(1.4, 0.25 + cells * 0.16);
    b.jolt(power * 0.6);
    st.sparks.puff(b.x, b.y - up * 0.5, up, power);
    if (cells > 2) st.sparks.chips(b.x, b.y - up * 0.5, up, Math.round(cells * 2), [0.5, 0.42, 0.32], 0.6);
    st.shake(0.1 + power * 0.16);
    sfx.land(cells, b.p.lv);
  }

  private async fuse(e: Of<"fuse">, goal: number) {
    const st = this.stage, night = this.turning !== null, x = colX(e.c), y = rowY(e.r), up = -st.floor, tint = rgb(KINDS[e.piece.kind].tint), hot: P3 = [tint[0] * 5 + 1, tint[1] * 5 + 0.8, tint[2] * 5 + 0.5];
    const old = e.ids.flatMap((id) => st.bodies.get(id) ?? []);
    for (const b of old) {
      b.tone = [tint[0] * 2 + 0.6, tint[1] * 2 + 0.5, tint[2] * 2 + 0.4];
      b.flash = 1;
    }
    // The spell is written first; everything it calls comes flying.
    const glow = bright(e.piece.kind), lv = e.piece.lv;
    // Each link of a chain strikes the next one.
    if (this.spark) for (let i = 0; i < Math.min(4, e.chain); i++) bolt(st.sparks, this.spark, [x, y, 0.8], GLOW_OF[Math.min(5, e.chain)]!, 0.35 + i * 0.12);
    this.spark = [x, y, 0.8];
    if (lv > 3) await this.summon(old, x, y, lv, glow);
    else {
      circle(st.sparks, [x, y, 0.62], 0.72 + lv * 0.16, glow, 1 + lv * 0.16);
      if (lv > 2) circle(st.sparks, [x, y, -0.5], 2.3, scaled(glow, 0.6), 2.2);
      gather(st.sparks, x, y, glow, 12 + lv * 7, 0.42);
      await st.wait(0.09);
    }
    const from = old.map((b) => [b.x, b.y] as const);
    await st.tween(0.24, (k) => old.forEach((b, i) => {
      b.x = from[i]![0] + (x - from[i]![0]) * k;
      b.y = from[i]![1] + (y - from[i]![1]) * k;
      b.z = 0.25 * Math.sin(k * Math.PI) * (i % 2 ? 1 : -0.4);
      b.size = 1 - 0.55 * k;
      b.flash = 0.3 + k * 0.6;
      if (Math.random() < 0.5) st.sparks.add({ look: "ember", p: [b.x, b.y, 0.4], v: [(Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 0.6], w: 0.045, h: 0.045, life: 0.5, c: hot });
    }), ease.in);
    for (const b of old) st.bodies.delete(b.p.id);
    const b = st.put(e.piece, e.c, e.r), big = e.piece.lv;
    b.rise = 0;
    b.tone = [1.6, 1.15, 0.6];
    b.lit = night ? 0.3 : 0;
    st.populate();
    sfx.fuse(big, e.chain, night);
    st.freeze(big > 4 ? 0.16 : 0.03 + big * 0.014);
    st.shake(0.2 + big * 0.09 + e.chain * 0.04);
    st.punch(0.18 + big * 0.14 + e.chain * 0.05);
    if (big > 2) st.strike(0.15 * big);
    st.shock(x, y, 0.25 + big * 0.14);
    // One bright instant, then out of the way: the thing to watch is the building going up.
    st.sparks.flare(x, y, [tint[0] * 2 + 0.7, tint[1] * 2 + 0.5, tint[2] * 2 + 0.25], 0.7 + big * 0.2, 0.14 + big * 0.012);
    st.sparks.ring(x, y, [tint[0] * 2 + 0.6, tint[1] * 2 + 0.45, tint[2] * 2 + 0.2], 0.75 + big * 0.22, 0.4);
    st.sparks.burst(x, y - up * 0.3, up, 16 + big * 12, hot, 0.7 + big * 0.12);
    stars(st.sparks, x, y - up * 0.3, up, 6 + big * 6, bright(e.piece.kind, 2.4), 0.8 + big * 0.12);
    disc(st.sparks, x, y - up * 0.46, 0.7, glow, 0.9 + big * 0.12);
    if (big > 2) {
      nova(st.sparks, [x, y, 0.7], 1.4 + big * 0.8, glow, 0.7 + big * 0.1);
      runes(st.sparks, x, y, 0.75 + big * 0.12, 2 + big * 2, glow, 1.6 + big * 0.3);
      if (big < 4) beam(st.sparks, x, y + up * 1.1, 0.62, 0.5, 1.7, glow, 1.1);
    }
    if (big > 3) this.crown(e.piece.kind, x, y, up, big, glow);
    st.crowd.react("joy", x, big * 1.3, 0.7 + big * 0.35, 0.35 + big * 0.13);
    // The greatest are named before they are counted.
    const count = () => this.gain(e.light, x, y, goal, `big${e.chain > 1 ? " chain" : ""}`, e.chain > 1 ? `連鎖 ${e.chain}` : null);
    if (big < 5) count();
    const time = 0.5 + big * 0.12, foot = y - up * 0.5;
    const grown = st.tween(time, (k) => {
      b.rise = k * 1.1;
      for (let i = 0; i < big; i++) st.sparks.add({ look: "ember", p: [x + (Math.random() - 0.5) * 0.95, foot + up * Math.min(1, b.rise), (Math.random() - 0.3) * 0.8], v: [(Math.random() - 0.5) * 0.9, up * (0.4 + Math.random() * 1.2), 0.3], w: 0.022, h: 0.022, life: 0.35 + Math.random() * 0.4, c: hot });
    }, ease.both).then(() => ((b.rise = 9), (b.flash = Math.max(b.flash, 0.4)), b.jolt(0.3)));
    if (big > 3) await grown;
    else await st.wait(0.26);
    if (big < 5) return;
    await st.wait(0.7);
    count();
    await this.rising;
  }
  /** Before a great house is made the world goes dark and quiet around one place, and everything lends it light. */
  private async summon(old: Body[], x: number, y: number, lv: number, glow: P3) {
    const st = this.stage, sp = st.sparks, last = lv > 4, time = last ? 1.15 : 0.55;
    veil(sp, x, y, time + (last ? 1.9 : 1), last ? 0.86 : 0.64);
    rays(sp, [x, y, 0.55], last ? 3.2 : 2, scaled(glow, 0.8), time + 0.9);
    for (let i = 0; i < (last ? 4 : 2); i++) circle(sp, [x, y, 0.76 + i * 0.02], 0.95 + i * 0.72, scaled(i % 2 ? GOLD : glow, 0.9 - i * 0.12), time + 0.75 + i * 0.1);
    gather(sp, x, y, glow, last ? 90 : 46, time * 1.02);
    for (const b of st.bodies.values()) {
      const far = Math.hypot(b.x - x, b.y - y);
      if (old.includes(b) || (!last && far > 2.3)) continue;
      b.tone = bright(b.p.kind, 0.9);
      b.flash = Math.max(b.flash, 0.6);
      for (let i = 0; i < (last ? 2 : 1); i++) wisp(sp, [b.x, b.y, 0.6], [x, y, 0.8], bright(b.p.kind), 0.12, time * (0.72 + 0.24 * i));
    }
    sfx.charge(lv);
    st.crowd.react("awe", x, 6, time + 0.9, 0.9, 14);
    if (last) for (let i = 0; i < 9; i++) void st.wait(0.25 + (i / 9) * 0.85).then(() => {
      const a = Math.random() * 6.283, r = 1.6 + Math.random() * 1.8;
      bolt(sp, [x + Math.cos(a) * r, y + Math.sin(a) * r, 0.8], [x, y, 0.8], i % 2 ? GOLD : glow, 0.22);
    });
    // They strain against the ground, harder and harder.
    await st.tween(time, (k) => {
      if (Math.random() < 0.2 + k * 0.5) for (const b of old) b.jolt(0.08 + k * 0.16);
      for (const b of old) b.flash = 0.2 + k * 0.45;
      st.shake(k * 0.035);
    }, ease.line);
  }
  /** A great house stands: light goes right through the glass, and its kind celebrates in its own way. */
  private crown(kind: Kind, x: number, y: number, up: number, lv: number, glow: P3) {
    const st = this.stage, sp = st.sparks, last = lv > 4;
    if (last) veil(sp, x, y, 4.4, 0.66);
    beam(sp, x, y, -0.5, last ? 1.5 : 0.8, 7, glow, last ? 3.4 : 2);
    void st.wait(0.16).then(() => nova(sp, [x, y, 0.72], last ? 8 : 5, scaled(GOLD, 0.8), 1.3));
    FINALE[kind](sp, x, y, up, last ? 1 : 0.5, glow);
    if (kind === "mill") st.gust(1);
    for (const b of st.bodies.values()) {
      if (kind === "bell") b.jolt(0.7);
      if (b.p.kind !== kind || (b.x === x && b.y === y)) continue;
      b.tone = glow;
      b.flash = Math.max(b.flash, 0.9);
    }
    sfx.grand(lv);
    if (!last) return;
    nova(sp, [x, y, 0.74], 9, glow, 1.9);
    circle(sp, [x, y, -0.5], 4.2, scaled(glow, 0.7), 4.6);
    this.hud.herald(KINDS[kind].sizes[4], "最大的那一種，蓋成了", KINDS[kind].tint, 3);
    for (let i = 0; i < 10; i++) void st.wait(0.3 + i * 0.19).then(() => firework(sp, (Math.random() * 2 - 1) * 4.6, st.side * Math.random() * 4.4, i % 3 ? -2.6 : 1.4, i % 2 ? glow : GOLD, 34, 1 + Math.random() * 0.4));
  }

  private gain(light: number, x: number, y: number, goal: number, look: string, note: string | null = null) {
    if (light <= 0) return;
    this.tonight += light;
    const st = this.stage, tier = gloryOf(this.tonight, goal);
    this.hud.number(x, y, light, look, note, tier, light / goal);
    this.hud.gauge(this.tonight, goal);
    st.orb.charge = this.charge(this.tonight, goal);
    // One strong light may take several steps at once; each still gets its moment.
    for (let n = this.tier + 1; n <= tier; n++) this.rising = this.rising.then(() => this.ascend(n, n === tier));
    this.tier = Math.max(this.tier, tier);
  }
  /** The night reaches its next step of splendour: the orb gives way, and the sky takes another colour. */
  private async ascend(n: number, top: boolean) {
    const st = this.stage, sp = st.sparks, c = GLOW_OF[n]!, a0 = st.aura, a1 = 0.9 + n * 0.45, mid = st.side * 2.2, far = -st.floor;
    // At the very top every part takes a colour of its own: all of them in white would only be glare.
    const all = n > 4, tone = (i: number, k = 1): P3 => (all ? hue(0.5 + i * 1.25, k * 1.15) : scaled(c, k));
    st.glory = st.orb.tier = n;
    if (n > 3) veil(sp, 0, 0, 1.7, all ? 0.7 : 0.55);
    for (let i = 0; i < (all ? 3 : 1); i++) void st.wait(i * 0.13).then(() => nova(sp, [0, 0, 1], 3.4 + n * 1.5 - i * 1.6, tone(i * 1.6), 1 + n * 0.14));
    circle(sp, [0, mid, -0.5], 3 + n * 0.32, tone(3, 0.85), 3 + n * 0.35);
    stars(sp, 0, 0, far, 16 + n * 9, c, 1.4 + n * 0.16);
    stars(sp, 0, 0, -far, 16 + n * 9, c, 1.4 + n * 0.16);
    void st.tween(1.4, (k) => (st.aura = a0 + (a1 - a0) * k));
    st.shock(0, 0, 0.25 + n * 0.1);
    if (n < 2) {
      sfx.goal();
      st.crowd.react("joy", 0, 6, 1.8, 0.85, 5);
      return st.wait(0.15);
    }
    sfx.ascend(n);
    const { name, at, c: ink } = GLORY[n - 1]!;
    if (top) this.hud.herald(name, `今晚的光，是要的 ${at} 倍`, ink, 2.2);
    st.punch(0.2 + n * 0.09);
    st.crowd.react("dance", 0, 6, 3 + n * 1.2, 0.6 + n * 0.08, 7);
    for (let i = 0; i < n * 3; i++) void st.wait(i * 0.09).then(() => meteor(sp, n > 4 ? hue(i) : c));
    if (n > 2) {
      rays(sp, [0, 0, -0.5], 5 + n, all ? hue(3.6, 0.45) : scaled(c, 0.7), 2.8);
      // Every lit house sends its light up.
      for (const b of st.bodies.values()) if (b.lit > 0.3) beam(sp, b.x, b.y + far * 0.9, 0.62, 0.3, 1.8, scaled(bright(b.p.kind), 0.8), 1.5 + Math.random() * 0.6, 0.8);
      for (let i = 0; i < n * 2; i++) void st.wait(0.15 + i * 0.15).then(() => firework(sp, (Math.random() * 2 - 1) * 4.8, st.side * (0.4 + Math.random() * 4), i % 3 ? -2.6 : 1.5, i % 2 ? c : n > 4 ? hue(i * 1.3) : GOLD, 26 + n * 4, 0.9 + Math.random() * 0.5));
    }
    if (n > 3) {
      beam(sp, 0, 0, -0.5, all ? 1.15 : 1.3 + n * 0.14, 7.5, all ? [1.25, 0.78, 0.3] : c, 2.8);
      for (let i = 0; i < 3; i++) circle(sp, [0, 0, 1 + i * 0.02], 1.2 + i * 0.9, tone(i * 1.7, 0.9), 2.4 + i * 0.3);
      runes(sp, 0, 0, 2.2, 20, tone(2), 3.4, 0.2);
      st.strike(0.35);
    }
    await st.wait(top ? 0.34 + n * 0.07 : 0.2);
  }

  // ---- night ----

  /** Before the glass turns, everyone holds their breath. */
  private async dusk() {
    const st = this.stage;
    st.flow = 0;
    playMood("night");
    sfx.hush();
    const h0 = st.hour, w0 = st.wide;
    circle(st.sparks, [0, 0, -0.5], 3.7, GOLD, 3.6, 0.85);
    circle(st.sparks, [0, 0, -0.5], 2.1, VIOLET, 3.2, 0.9);
    await st.tween(0.55, (k) => ((st.hour = h0 + (3.05 - h0) * k), (st.wide = w0 + (1 - w0) * k)));
  }
  private async flip(last: boolean) {
    await (this.turning ?? this.dusk());
    const st = this.stage, from = st.spin, h0 = st.hour, h1 = last ? MOONRISE : (h0 + MOONRISE) / 2;
    sfx.turn();
    st.gust(0.7);
    for (const b of st.bodies.values()) b.jolt(0.3);
    let crossed = false;
    st.crank(2.4);
    this.turning = st.tween(TURN, (k) => {
      // Slow to leave, quick through the middle, and a heavy stop.
      const q = k < 0.5 ? 2.6 * k ** 2.38 : 1 - 2.6 * (1 - k) ** 2.38;
      st.spin = from + Math.PI * q;
      st.hour = h0 + (h1 - h0) * Math.min(1, k * 1.25);
      // The spell streams along with the turn.
      if (k > 0.1 && k < 0.9) for (let i = 0; i < 3; i++) {
        const a = Math.random() * 6.283, r = 1 + Math.random() * 2.9, w = 1.5 + Math.random(), c = i ? GOLD : MOON;
        st.sparks.add({ look: "wisp", p: [Math.cos(a) * r, Math.sin(a) * r, 0.7], w: 0.03, h: 0.03, life: 0.7, c, trail: [c[0] * 0.4, c[1] * 0.4, c[2] * 0.4], path: (t, p) => ((p[0] = Math.cos(a + w * t) * r * 0.95), (p[1] = Math.sin(a + w * t) * r)) });
      }
      if (!crossed && q > 0.5) {
        crossed = true;
        st.sand = 1 - st.sand;
        st.side = -st.side;
        st.shock(0, 0, 0.45);
        st.sparks.ring(0, 0, [0.7, 0.48, 0.22], 3.2, 0.9);
        stars(st.sparks, 0, 0, 1, 18, GOLD, 1.6);
        stars(st.sparks, 0, 0, -1, 18, MOON, 1.6);
      }
    }, ease.line).then(() => {
      st.crank(0);
      st.shake(0.25);
    });
    await st.wait(RELEASE);
  }

  private async fall(e: Of<"fall">, goal: number) {
    const st = this.stage, dir = st.floor, saved = new Set(e.saved);
    st.gust(1);
    const lanes = new Map<number, { id: number; from: number; to: number; light: number; dies: boolean }[]>();
    const lane = (c: number) => lanes.get(c) ?? lanes.set(c, []).get(c)!;
    for (const m of e.smashed) lane(m.c).push({ ...m, dies: true });
    for (const m of e.moves) lane(m.c).push({ ...m, light: 0, dies: false });
    // Whatever is anchored holds on with all it has.
    for (const b of st.bodies.values()) if (b.p.kind === "anchor") for (const x of [-1, 0, 1]) bolt(st.sparks, [b.x, b.y, 0.6], [b.x + x * 0.9, b.y - st.floor * 0.45, 0.6], bright("anchor"), 0.7 + Math.random() * 0.4);
    await Promise.all([...lanes].map(async ([c, list]) => {
      list.sort((a, b) => (b.from - a.from) * dir);
      const head = Math.random() * 0.13;
      await Promise.all(list.map(async (m, i) => {
        const b = st.bodies.get(m.id);
        if (!b) return;
        const from = b.y, to = rowY(m.to), far = Math.abs(to - from), time = Math.sqrt((2 * far) / PULL);
        await st.wait(head + i * 0.055);
        b.jolt(0.25);
        sfx.slip();
        const tail = bright(b.p.kind);
        await st.tween(time, (k) => {
          b.y = from + (to - from) * k * k;
          if (k > 0.25) comet(st.sparks, b.x, b.y, -dir, tail);
        }, ease.line);
        if (m.dies) return this.smash(b, c, m.light, goal);
        this.touch(b, far);
        if (saved.has(m.id)) {
          b.tone = [0.3, 1.4, 1.3];
          b.flash = 1.4;
          const net: P3 = [0.35, 1.7, 1.6], foot = b.y + dir * 0.5;
          circle(st.sparks, [b.x, b.y, 0.62], 0.85, net, 1.2);
          nova(st.sparks, [b.x, b.y, 0.7], 2.4, net, 0.9);
          for (const y of [0, 0.12, 0.24]) bolt(st.sparks, [b.x - 0.75, foot + dir * y, 0.7], [b.x + 0.75, foot + dir * y, 0.7], net, 0.8);
          stars(st.sparks, b.x, foot, -dir, 14, net);
          this.hud.word(b.x, b.y, "接住了", "saved");
        }
        // A short, dead bounce sells the weight.
        const hop = Math.min(0.13, 0.02 + far * 0.016);
        await st.tween(0.17 + hop, (k) => (b.y = to - dir * hop * 4 * k * (1 - k)), ease.line);
        b.y = to;
      }));
    }));
    for (const m of e.smashed) st.crowd.react("sad", colX(m.c), 1.6, 2.6, 0.5);
    await this.turning;
  }
  private smash(b: Body, c: number, light: number, goal: number) {
    const st = this.stage, up = -st.floor, x = colX(c), foot = b.y - up * 0.5, lv = b.p.lv;
    st.bodies.delete(b.p.id);
    st.debris.push(new Debris(b.mesh, b.x, b.y, b.turned, up, 0.8 + lv * 0.08));
    st.sparks.puff(x, foot, up, 1.7);
    st.sparks.chips(x, foot, up, 42, [0.55, 0.42, 0.3], 1.1);
    st.sparks.burst(x, foot, up, 22, [4, 1.8, 0.6], 1);
    st.shake(0.5 + lv * 0.06);
    st.freeze(0.045);
    st.strike(0.35);
    st.shock(x, foot, 0.4);
    sfx.smash(lv);
    // Every stone takes in the name of what was lost.
    for (const s of st.bodies.values()) if (s.p.kind === "stone") for (let i = 0; i < 2; i++) wisp(st.sparks, [x, foot + up * 0.3, 0.7], [s.x, s.y, 0.7], [2.4, 0.9, 0.5], 0.11, 0.9 + i * 0.2);
    if (light) this.gain(light, x, b.y, goal, "", "墊背");
    else this.hud.word(x, b.y, "碎了", "gone");
  }
  private async ring(e: Of<"ring">) {
    const st = this.stage, b = st.bodies.get(e.id);
    if (!b) return;
    sfx.ring(e.cells, b.p.lv);
    b.jolt(0.8);
    b.tone = [1.5, 1.2, 0.5];
    b.flash = 0.8;
    for (let i = 0; i < 3; i++) st.sparks.add({ look: "ring", p: [b.x, b.y, 0.5], w: 0.2 + i * 0.12, h: 0.2 + i * 0.12, grow: 4, life: 0.7 + i * 0.15, c: [1.5, 1.1, 0.45], a: 0.32 });
    await st.wait(0.1);
  }

  /** Windows come on one by one, and each brings its light to the total. */
  private async count(e: Of<"count">, goal: number) {
    const st = this.stage, up = -st.floor;
    await this.turning;
    this.turning = null;
    // The camera comes close and the last daylight goes before the first window is lit.
    const h0 = st.hour;
    void st.tween(1.1, (k) => ((st.wide = 1 - k), (st.hour = h0 + (NIGHT - h0) * k)));
    st.orb = { on: goal === Infinity ? 0 : 1, tier: this.tier, charge: this.charge(this.tonight, goal) };
    await st.wait(0.75);
    void st.tween(1.2, (k) => (st.lamps = k));
    // The smallest first, so that the night keeps growing; the greatest has the last word.
    const list = e.lights.flatMap((l) => {
      const b = st.bodies.get(l.id);
      return b ? [{ b, light: l.light }] : [];
    }).sort((p, q) => p.light - q.light || (p.b.y - q.b.y) * up || p.b.x - q.b.x);
    // Lamps share themselves out before anything is counted.
    for (const { b } of list) if (b.p.kind === "lamp") for (const { b: q } of list) if (Math.abs(b.x - q.x) + Math.abs(b.y - q.y) < 1.1 && q !== b) wisp(st.sparks, [b.x, b.y, 0.6], [q.x, q.y, 0.6], bright("lamp", 1.4), 0.1, 0.55);
    const n = list.length, gap = Math.min(0.17, 2.6 / Math.max(1, n)), top = Math.max(1, ...list.map((l) => l.light));
    for (const [i, { b, light }] of list.entries()) {
      const c = rgb(KINDS[b.p.kind].tint), big = light / top;
      // Before a light that will change everything, one held breath.
      if (light > goal * 0.4 && gloryOf(this.tonight + light, goal) > this.tier && i > 2) {
        await this.rising;
        veil(st.sparks, b.x, b.y, 0.95, 0.5);
        gather(st.sparks, b.x, b.y, bright(b.p.kind), 26, 0.42);
        sfx.breath();
        st.orb.charge = 1;
        await st.wait(0.42);
      }
      void st.tween(0.4, (k) => (b.lit = Math.max(b.lit, light ? k : k * 0.12)), ease.out);
      if (light) {
        b.tone = [1.5, 1, 0.45];
        b.flash = 0.35 + big * 0.6;
        st.sparks.flare(b.x, b.y, [2 + c[0] * 3, 1.4 + c[1] * 2.4, 0.7 + c[2] * 2], 0.45 + big * 0.7, 0.45);
        st.shake(0.05 + big * 0.12);
        if (big > 0.7) st.punch(0.12 + big * 0.12);
        // The light goes to the orb in the waist of the glass, a wisp for each part of it.
        const glow = bright(b.p.kind, 1.9, 0.4);
        for (let j = 0; j < 1 + Math.round(big * 4); j++) wisp(st.sparks, [b.x, b.y, 0.6], [0, 0, 1], glow, 0.13 + big * 0.1, 0.5 + j * 0.11);
        if (big > 0.55) {
          circle(st.sparks, [b.x, b.y, 0.62], 0.75, glow, 0.9);
          nova(st.sparks, [b.x, b.y, 0.7], 1.6 + big * 1.4, glow, 0.7);
          st.crowd.react("joy", b.x, 1.8, 0.8, 0.5);
        }
        this.gain(light, b.x, b.y, goal, big > 0.55 ? "big" : "");
      }
      sfx.lamp(i, n, big);
      await st.wait(gap);
    }
    await this.rising;
    // Full of it all, the orb hands its light over to the count.
    if (this.tonight && goal !== Infinity) {
      const [hx, hy] = this.hud.purse(), home = st.g.pick(hx, hy, 1);
      for (let i = 0; i < 6 + this.tier * 5; i++) void st.wait(i * 0.03).then(() => wisp(st.sparks, [0, 0, 1], home, this.tier > 4 ? hue(i * 0.5) : GLOW_OF[this.tier]!, 0.13, 0.65));
    }
    await st.wait(0.5 + this.tier * 0.14);
  }
  private async bonus(e: Of<"bonus">, goal: number) {
    const st = this.stage;
    gather(st.sparks, 0, 0, GOLD, 40, 0.35);
    await st.wait(0.32);
    nova(st.sparks, [0, 0, 1], 4, GOLD, 1);
    st.crowd.react("joy", 0, 6, 1.2, 0.7);
    this.gain(e.light, 0, 0, goal, "big", LAWS[e.why].name);
    await this.rising;
    await st.wait(0.6);
  }

  private async dawn() {
    const st = this.stage;
    sfx.dawn();
    st.punch(0.35);
    for (const b of st.bodies.values()) st.sparks.burst(b.x, b.y, -st.floor, 5, [4, 2.6, 1], 0.8);
    nova(st.sparks, [0, st.side * 2.2, -0.5], 9, [1.6, 1.05, 0.45], 1.8, 0.8);
    st.crowd.react("joy", 0, 6, 1.4, 0.55, 4);
    await this.morning(2.1);
  }
  /** `sand` is what the upper half is filled up to. */
  private async morning(time: number, sand = 1) {
    const st = this.stage, h0 = st.hour, w0 = st.wide, s0 = st.sand, a0 = st.aura, lit = [...st.bodies.values()].map((b) => [b, b.lit] as const);
    st.orb.on = 0;
    await st.tween(time, (k) => {
      st.hour = h0 + (DAWN - h0) * k;
      st.lamps = 1 - k;
      st.aura = a0 + (0.45 - a0) * k;
      st.sand = s0 + (sand - s0) * k;
      st.wide = w0 * (1 - Math.max(0, k * 2 - 1));
      for (const [b, l] of lit) b.lit = l * (1 - Math.max(0, k * 1.6 - 0.6));
    });
    st.hour = DAWN - 5;
    st.glory = 0;
  }
  private async crack(e: Of<"crack">) {
    const st = this.stage;
    this.hud.fell(e.need - e.light);
    await st.wait(0.35);
    const grow = this.wound(e.cracks);
    if (e.cracks > 2) return grow;
    await grow;
    await this.morning(1.5);
  }
  /** The glass splits once more, for the `n`-th time. */
  private wound(n: number) {
    const st = this.stage, i = n - 1;
    this.hud.cracked(n);
    sfx.crack(n);
    st.shake(0.9);
    st.strike(1);
    st.freeze(0.09);
    void st.tween(0.5, (k) => (st.chill = Math.sin(k * Math.PI) * 0.7), ease.line);
    const [wx, wy] = WOUNDS[i]!, red: P3 = [2.5, 0.35, 0.2], at: P3 = [wx, wy, 1.45];
    veil(st.sparks, wx, wy, 1.6, 0.6);
    nova(st.sparks, at, 6, red, 1.2);
    for (let j = 0; j < 9; j++) {
      const a = Math.random() * 6.283, r = 0.9 + Math.random() * 2.2;
      bolt(st.sparks, at, [wx + Math.cos(a) * r, wy + Math.sin(a) * r, 1.45], red, 0.4 + Math.random() * 0.8);
    }
    st.crowd.react("fear", wx, 6, 1.5, 0.9, 9);
    void st.wait(1.7).then(() => st.crowd.react("sad", 0, 6, 2.4, 0.6));
    return st.tween(1.1, (k) => (st.cracks[i] = k), (k) => (k < 0.3 ? k * 2 : k < 0.6 ? 0.6 : 0.6 + (k - 0.6)));
  }

  // ---- the wager ----

  /** Time turns back into the night, and the small golden hourglass comes up out of the city to hang in the waist of the large one. */
  async table(s: State) {
    await this.stage.g.load("wager", true);
    const st = this.stage, sp = st.sparks, rung = s.wager!.rung, h0 = st.hour < 2 ? st.hour + 5 : st.hour, a0 = st.aura, from = st.side * 2.4;
    const w: Wager = (st.wager = { y: from, angle: 0, speed: 0, size: 0.15, dial: 0, chance: ODDS[Math.min(rung, ODDS.length - 1)]!, rung, flash: 0.6 });
    // Yesterday's omen has had its day.
    st.omenNow = null;
    sfx.rise();
    st.crowd.react("awe", 0, 6, 2.6, 0.8, 10);
    circle(sp, [0, 0, 1.2], 2.1, GOLD, 2.6);
    gather(sp, 0, 0, GOLD, 80, 1.35);
    beam(sp, 0, 0, -0.5, 1.1, 7, GOLD, 2.4, 0.8);
    void st.tween(1.5, (k) => {
      st.hour = h0 + (LATE - h0) * k;
      st.lamps = k;
      st.aura = a0 + (0.9 + rung * 0.45 - a0) * k;
      for (const b of st.bodies.values()) b.lit = Math.max(b.lit, k * 0.55);
    });
    const spins = st.calm ? 1 : 3;
    await st.tween(1.5, (k) => {
      w.y = from * (1 - k);
      w.size = 0.15 + (LARGE - 0.15) * k;
      w.angle = (1 - k) * spins * 2 * Math.PI;
      w.speed = (1 - k) * -14;
      if (k < 0.92) comet(sp, 0, w.y, st.side, GOLD);
    }, ease.out);
    w.angle = w.speed = 0;
    w.flash = 1.1;
    st.glory = rung;
    st.punch(0.25);
    nova(sp, [0, 0, HANG - 0.3], 5, GOLD, 1.3);
    stars(sp, 0, 0, 1, 14, GOLD, 1.1);
    stars(sp, 0, 0, -1, 14, GOLD, 1.1);
    await st.tween(0.7, (k) => (w.dial = k), ease.out);
  }
  /** Points at what would be lost. */
  threaten(id: StakeId, s: State) {
    const st = this.stage, b = id === "house" ? st.bodies.get(brightest(s) ?? -1) : undefined, [x, y] = WOUNDS[s.cracks] ?? [0, 0];
    st.risk = b ? { x: b.x, y: b.y, z: 0.66, size: 0.74 } : id === "crack" ? { x, y, z: 1.5, size: 0.8 } : null;
  }

  /** One flip: the hand runs round the dial, slower and slower, and stops exactly where the lot fell. */
  private async toss(e: Of<"toss">) {
    const st = this.stage, sp = st.sparks, w = st.wager!, chance = ODDS[e.rung - 1]!, time = 2.3 + e.rung * 0.5, bend = 3 + e.rung * 0.15;
    void st.tween(0.7, (k) => (st.close = Math.max(st.close, k)));
    sfx.spin(e.rung, time / st.speed);
    // Drawn back first, like anything that is thrown.
    await st.tween(0.32, (k) => ((w.angle = 0.42 * k), (w.speed = 1)), ease.out);
    // Clear of the border by a hair at least, so that nobody has to squint.
    const hair = 0.035, lot = e.won ? Math.min(chance - hair / 2, Math.max(hair / 2, e.lot)) : Math.min(1 - hair / 2, Math.max(chance + hair / 2, e.lot));
    const to = dialAngle(lot, chance) - 2 * Math.PI * (st.calm ? 2 : 4 + e.rung), from = w.angle, tooth = (2 * Math.PI) / 28, last = ODDS.length;
    let teeth = Math.floor(from / tooth), beat = 0;
    veil(sp, 0, 0, time + 0.9, 0.34 + e.rung * 0.07);
    st.crowd.react("awe", 0, 6, time, 0.9, 12);
    await st.tween(time, (k) => {
      w.angle = from + (to - from) * (1 - (1 - k) ** bend);
      w.speed = ((to - from) * bend * (1 - k) ** (bend - 1)) / time;
      const n = Math.floor(w.angle / tooth);
      if (n !== teeth) sfx.tooth(k);
      teeth = n;
      if (k * time >= beat) {
        sfx.heart(e.rung, k);
        beat += Math.max(0.36, 1 - e.rung * 0.09 - k * 0.3);
        w.flash = Math.max(w.flash, 0.12 + k * 0.25);
        st.punch(0.03 + k * 0.05 + e.rung * 0.008);
      }
      st.shake(k * k * (0.02 + e.rung * 0.008));
      // Light is drawn in, the more the nearer it comes to a decision.
      if (Math.random() < 0.2 + k * 0.5) gather(sp, 0, 0, scaled(GLOW_OF[Math.min(last, e.rung)]!, 0.8), 1 + Math.round(k * e.rung), 0.5);
    }, ease.line);
    w.speed = 0;
    sfx.stop();
    await st.wait(0.22 + e.rung * 0.07);
    await (e.won ? this.prize(e, w) : this.bust(e.stake));
  }
  /** A rung won: each one is greeted more splendidly than the one below it. */
  private async prize(e: Of<"toss">, w: Wager) {
    const st = this.stage, sp = st.sparks, n = e.rung, all = n > 4, c = GLOW_OF[n]!, tone = (i: number, k = 1): P3 => (all ? hue(0.5 + i * 1.25, k * 1.15) : scaled(c, k)), z = HANG - 0.3, a0 = st.aura, ink = GLORY[n - 1]!.c;
    w.rung = n;
    w.flash = 1.1;
    st.glory = n;
    sfx.prize(n);
    st.freeze(0.05 + n * 0.02);
    st.punch(0.3 + n * 0.1);
    st.strike(0.1 * n);
    st.shake(0.12 + n * 0.08);
    st.shock(0, 0, 0.2 + n * 0.1);
    void st.tween(1.2, (k) => (st.aura = a0 + (0.9 + n * 0.45 - a0) * k));
    // The dark behind it keeps the colours from drowning in each other.
    veil(sp, 0, 0, 1.6 + n * 0.3, 0.45 + n * 0.06);
    this.hud.herald(times(STAKES[e.stake].prize[n - 1]!), n === ODDS.length ? "爬到最高了" : "現在收手，就是你的", ink, 1.7 + n * 0.15, st.spot(0, DIAL * 0.7, HANG));
    st.sparks.flare(0, 0, scaled(c, 1.2), 1.4 + n * 0.2, 0.3);
    for (let i = 0; i < 1 + n; i++) void st.wait(i * 0.12).then(() => nova(sp, [0, 0, z], 3 + n * 1.2 - i * 0.5, tone(i), 0.9 + n * 0.12));
    rays(sp, [0, 0, z - 0.4], 2.4 + n * 0.8, tone(1, all ? 0.3 : 0.5), 1.8 + n * 0.3);
    for (let i = 0; i < n; i++) circle(sp, [0, 0, z - 0.1 - i * 0.02], 1.5 + i * 0.62, tone(i * 1.4, 0.9), 1.7 + n * 0.25);
    runes(sp, 0, 0, 1.7 + n * 0.12, 8 + n * 4, tone(2), 2 + n * 0.3, 0.16);
    for (const up of [1, -1]) stars(sp, 0, 0, up, 8 + n * 7, c, 1 + n * 0.16);
    sp.grains({ at: [0, 0, z], n: 700 + n * 500, spread: 0.3, slow: 1.4, fast: 3.4 + n * 0.8, depth: 0.7, life: 2.8, c: scaled(c, all ? 0.2 : 0.35), to: scaled(c, 0.6, 0.2), size: 0.009, weight: 0.14, drag: 1.3, bounce: 0.4 });
    for (let i = 0; i < (n - 1) * 3; i++) void st.wait(0.15 + i * 0.13).then(() => firework(sp, (Math.random() * 2 - 1) * 4.8, (Math.random() * 2 - 1) * 2.6, i % 3 ? -2.6 : 1.5, i % 2 ? GOLD : tone(i), 22 + n * 4, 0.8 + Math.random() * 0.5));
    if (n > 2) {
      beam(sp, 0, 0, -0.5, 0.9 + n * 0.14, 7.5, tone(3, 0.6), 2.6);
      for (let i = 0; i < n * 3; i++) void st.wait(i * 0.08).then(() => meteor(sp, tone(i)));
    }
    if (n > 3) for (const b of st.bodies.values()) beam(sp, b.x, b.y - st.floor * 0.9, 0.62, 0.3, 1.8, scaled(bright(b.p.kind), 0.8), 1.4 + Math.random() * 0.6, 0.8);
    if (all) for (let i = 0; i < 12; i++) void st.wait(0.1 + i * 0.09).then(() => bolt(sp, [0, 0, HANG], [Math.cos(i * 2.4) * 3.4, Math.sin(i * 2.4) * 3.4, HANG], hue(i), 0.5));
    st.crowd.react("dance", 0, 6, 1.6 + n * 0.6, 0.7 + n * 0.05, 8);
    // It turns upright again the short way, and the dial already shows how likely the next flip is.
    const lean = Math.round(w.angle / (2 * Math.PI)) * 2 * Math.PI, a1 = w.angle, c0 = w.chance, c1 = ODDS[Math.min(n, ODDS.length - 1)]!;
    await st.wait(0.45 + n * 0.12);
    await st.tween(0.7, (k) => ((w.angle = a1 + (lean - a1) * k), (w.chance = c0 + (c1 - c0) * k), (w.dial = n === ODDS.length ? 1 - k : 1)));
    w.angle = 0;
    void st.tween(0.8, (k) => (st.close = 1 - k * 0.45));
  }
  /** Luck fails: the small hourglass flies to pieces, and all it had promised goes out. */
  private async bust(stake: StakeId) {
    const st = this.stage, sp = st.sparks, up = -st.floor, red: P3 = [2.8, 0.4, 0.2], a0 = st.aura, c0 = st.close;
    st.wager = null;
    st.glory = 0;
    this.hud.fold();
    sfx.bust();
    st.freeze(0.14);
    st.shake(0.9);
    st.strike(1.1);
    st.punch(0.7);
    st.shock(0, 0, 0.8);
    st.debris.push(new Debris("wager", 0, 0, false, up, 1, 2.6, LARGE));
    this.hud.herald("沒了", STAKES[stake].cost, "#ff7a5c", 1.9, st.spot(0, DIAL * 0.7, HANG));
    sp.flare(0, 0, [3.4, 1.4, 0.7], 2.4, 0.3);
    nova(sp, [0, 0, HANG], 6, red, 1.1);
    for (let i = 0; i < 190; i++) {
      const a = Math.random() * 6.283, r = Math.random() * 0.8, f = 1 + Math.random() * 5.5, s = 0.04 + Math.random() ** 2 * 0.2;
      sp.add({ look: "shard", p: [Math.cos(a) * r, Math.sin(a) * r, HANG], v: [Math.cos(a) * f, Math.sin(a) * f + up, Math.random() * 2.4 - 0.6], w: s, h: s * (0.6 + Math.random()), life: 1.2 + Math.random() * 1.8, c: i % 3 ? [1.7, 1.05, 0.4] : [0.7, 0.8, 1], a: 0.9, weight: 0.35, drag: 0.9, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 12 });
    }
    sp.chips(0, 0, up, 70, [1.1, 0.7, 0.22], 1.1);
    sp.burst(0, 0, up, 40, [4, 1.6, 0.4], 1.1);
    for (let i = 0; i < 8; i++) bolt(sp, [0, 0, HANG], [Math.cos(i * 0.785 + 0.3) * 2.2, Math.sin(i * 0.785 + 0.3) * 2.2, HANG], red, 0.3 + Math.random() * 0.4);
    // All its sand falls at once.
    sp.grains({ at: [0, 0, HANG - 0.4], n: 5200, spread: 0.55, way: [0, -up], cone: 1.5, slow: 0.2, fast: 2.6, depth: 0.5, life: 3, c: [1.5, 0.8, 0.22], to: [0.7, 0.4, 0.14], size: 0.009, weight: 0.7, drag: 0.4, bounce: 0.3, solid: 1 });
    void st.tween(1.1, (k) => ((st.chill = Math.sin(k * Math.PI) * 0.6), (st.aura = a0 * (1 - k * 0.8))), ease.line);
    st.crowd.react("fear", 0, 6, 1.6, 0.9, 9);
    await st.wait(0.9);
    await st.tween(0.7, (k) => (st.close = c0 * (1 - k)));
  }
  /** The stake is taken where everybody can see it. */
  private async pay(e: Of<"paid">, s: State, goal: number) {
    const st = this.stage, sp = st.sparks, up = -st.floor;
    if (e.stake !== "house") {
      // Sand and glass are lost far above the houses, so the camera steps back first.
      void st.tween(1, (k) => (st.wide = k));
      await st.wait(0.45);
    }
    if (e.stake === "crack") {
      st.risk = null;
      await this.wound(e.cracks);
      await st.wait(0.4);
      return;
    }
    if (e.stake === "sand") {
      const s0 = st.sand, left = s.sand / sandPerDay(s);
      sfx.drain();
      st.flow = 2.4;
      this.hud.word(0, up * 2.2, `少蓋 ${e.grains} 棟`, "short", 2.4);
      await st.tween(1.7, (k) => {
        st.sand = s0 + (left - s0) * k;
        sp.grains({ at: [0, 0, 0.5], n: 130, spread: 0.3, way: [0, -up], cone: 0.5, slow: 0.8, fast: 3.4, depth: 0.3, life: 2.4, c: [1.3, 0.7, 0.2], to: [0.9, 0.5, 0.2], size: 0.008, weight: 0.8, drag: 0.4, bounce: 0.35, solid: 1 });
        st.shake(0.03);
      }, ease.both);
      st.flow = 0;
      return;
    }
    const b = st.bodies.get(e.id);
    if (!b) return;
    // What is left of its light turns on the brightest house.
    const red: P3 = [2.8, 0.5, 0.2];
    b.tone = red;
    sfx.breath();
    veil(sp, b.x, b.y, 1.5, 0.55);
    for (let i = 0; i < 12; i++) wisp(sp, [0, 0, HANG - 0.4], [b.x, b.y, 0.7], red, 0.12, 0.45 + i * 0.03);
    await st.tween(0.6, (k) => ((b.flash = k * 0.9), Math.random() < 0.5 && b.jolt(0.1 + k * 0.3)), ease.line);
    for (let i = 0; i < 4; i++) bolt(sp, [0, 0, HANG - 0.4], [b.x, b.y, 0.7], red, 0.3 + i * 0.1);
    st.risk = null;
    this.smash(b, b.x + CENTER, 0, goal);
    st.crowd.react("sad", b.x, 6, 2.2, 0.6);
    await st.wait(1);
  }
  /** What was won leaves the small hourglass, climbs over the great one and stays there as a star. */
  private async bank(e: Of<"banked">, s: State) {
    const st = this.stage, sp = st.sparks, w = st.wager!, c = GLOW_OF[e.rung]!, [sx, sy] = starAt(s.stars.length - 1), a = st.spin, c0 = st.close, d0 = w.dial, home: P3 = [sx * Math.cos(a) + sy * Math.sin(a), sy * Math.cos(a) - sx * Math.sin(a), -3.2];
    st.risk = null;
    this.hud.fold();
    sfx.star(e.rung);
    void st.tween(0.4, (k) => (w.dial = d0 * (1 - k)));
    gather(sp, 0, 0, c, 40 + e.rung * 14, 0.7);
    // The camera goes back so that the whole sky is there to receive it.
    void st.tween(1.3, (k) => ((st.close = c0 * (1 - k)), (st.wide = k)));
    await st.tween(0.75, (k) => ((w.size = LARGE * (1 - k)), (w.angle = -k * 5), (w.flash = 0.4 + k)), ease.in);
    st.wager = null;
    nova(sp, [0, 0, HANG], 3.5, c, 0.9);
    const bend = [home[0] * 0.1 - Math.sign(home[0]) * 1.4, Math.sign(home[1] || 1) * 3.4] as const;
    sp.add({ look: "flare", p: [0, 0, HANG], w: 1.1, h: 1.1, life: 1.4, c, path: (k, p) => {
      const q = k * k * (3 - 2 * k), u = 1 - q;
      p[0] = 2 * u * q * bend[0] + q * q * home[0];
      p[1] = 2 * u * q * bend[1] + q * q * home[1];
      p[2] = u * HANG + q * home[2];
      // A tail that hangs in the air until long after it has passed.
      sp.add({ look: "wisp", p: [...p], w: 0.17 * (1 - k * 0.4), h: 0.17 * (1 - k * 0.4), life: 0.7, c, a: 0.7 });
      for (let i = 0; i < 2; i++) sp.add({ look: "star", p: [p[0] + (Math.random() - 0.5) * 0.2, p[1] + (Math.random() - 0.5) * 0.2, p[2]], v: [(Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, 0], w: 0.12, h: 0.12, life: 0.6 + Math.random() * 0.8, c });
    } });
    await st.wait(1.25);
    st.stars.push(e.rung);
    sfx.twinkle(e.rung);
    rays(sp, home, 2 + e.rung * 0.4, scaled(c, 0.6), 2);
    nova(sp, home, 3 + e.rung * 0.8, c, 1.4);
    circle(sp, home, 0.8 + e.rung * 0.14, c, 2.2);
    for (let i = 0; i < 2 + e.rung * 2; i++) void st.wait(i * 0.1).then(() => meteor(sp, e.rung > 4 ? hue(i) : c));
    // Its light falls on every house, from the nearest to the farthest.
    for (const b of st.bodies.values()) void st.wait(Math.hypot(b.x - home[0], b.y - home[1]) * 0.09).then(() => ((b.tone = scaled(c, 0.6)), (b.flash = Math.max(b.flash, 0.7)), (b.lit = 1), disc(sp, b.x, b.y + st.floor * 0.46, 0.7, c, 0.9, 0.4)));
    this.hud.herald(`星光 ${times(s.star)}`, "從今以後，每一點光都更亮", GLORY[e.rung - 1]!.c, 2.2, st.spot(0, st.side * 1.4));
    st.crowd.react("joy", 0, 6, 2, 0.8, 5);
    await st.wait(1.6);
  }
  /** The wager is over, one way or another, and the day that was held back begins. */
  private async wake() {
    const st = this.stage, w = st.wager, c0 = st.close;
    st.risk = null;
    if (w) {
      this.hud.fold();
      sfx.page();
      gather(st.sparks, 0, 0, GOLD, 30, 0.5);
      await st.tween(0.5, (k) => ((w.dial = 1 - k), (w.size = LARGE * (1 - k)), (w.angle = k * 4), (st.close = c0 * (1 - k))), ease.in);
      st.wager = null;
    }
    await this.morning(1.3, st.sand);
  }

  // ---- days that are not like others ----

  /** An omen shows itself on the morning of its day. */
  omen(id: OmenId) {
    const st = this.stage, sp = st.sparks, up = -st.floor, mid = st.side * 2.4;
    this.hud.herald(OMENS[id].name, OMENS[id].text, "#c9b6ff", 3.2);
    sfx.omen(id);
    veil(sp, 0, mid, 2.2, 0.5);
    switch (id) {
      case "drought":
        for (let i = 0; i < 130; i++) sp.add({ look: "streak", p: [-6 - Math.random() * 3, (Math.random() * 2 - 1) * 4.6, 0.5 + Math.random()], v: [6 + Math.random() * 5, Math.random() - 0.5, 0], w: 0.016, h: 0.3 + Math.random() * 0.4, turn: Math.PI / 2, life: 1.4 + Math.random() * 1.2, c: [2, 1.05, 0.35] });
        rays(sp, [0, mid, -0.5], 7, [1.8, 0.8, 0.2], 3);
        st.crowd.react("fear", -5, 12, 1.4, 0.5, 8);
        break;
      case "quake":
        st.shake(1);
        for (const b of st.bodies.values()) b.jolt(0.8);
        for (let i = 0; i < 6; i++) bolt(sp, [-4 + i * 1.4, -up * 4.4, 1], [-2.6 + i * 1.4, -up * (4.2 + Math.random() * 0.2), 1], [2.8, 0.5, 0.15], 0.8 + Math.random());
        sp.chips(0, up * 4, -up, 60, [0.5, 0.4, 0.3], 0.8);
        st.crowd.react("fear", 0, 6, 1, 1, 30);
        void st.wait(1.1).then(() => st.crowd.react("dizzy", 0, 6, 1.4, 0.8, 30));
        break;
      case "fog":
        for (let i = 0; i < 16; i++) sp.add({ look: "dust", p: [(Math.random() * 2 - 1) * 5, (Math.random() * 2 - 1) * 4.4, 0.9 + Math.random() * 0.6], v: [0.4 + Math.random() * 0.5, 0, 0], w: 1.8, h: 1, grow: 0.12, life: 5 + Math.random() * 4, c: [0.72, 0.77, 0.84], a: 0.5 });
        st.crowd.react("awe", 0, 6, 2, 0.7);
        break;
      case "twice":
        nova(sp, [0, 0, 1], 8, MOON, 1.8);
        void st.wait(0.35).then(() => nova(sp, [0, 0, 1], 8, GOLD, 1.8));
        void st.tween(2.4, (k) => st.crank(Math.sin(k * Math.PI * 4) * 2.4), ease.line).then(() => st.crank(0));
        st.crowd.react("dizzy", 0, 6, 2, 0.8, 10);
        break;
      case "envy":
        nova(sp, [0, mid, 0.8], 8, [0.6, 2.1, 0.4], 2);
        circle(sp, [0, mid, -0.5], 3.4, [0.5, 1.7, 0.35], 3);
        st.crowd.react("awe", 0, 6, 2, 0.7);
        break;
      case "hollow":
        beam(sp, 0, 0, 0.8, 1.3, 7, [0.8, 0.35, 2.2], 3);
        gather(sp, 0, mid, VIOLET, 90, 1.4);
        st.crowd.react("fear", 0, 1.8, 1.6, 1, 6);
    }
  }
  /** What was chosen for the new day comes down on the city. */
  blessing(o: Offer, cracks: number) {
    const st = this.stage, sp = st.sparks, up = -st.floor, mid = st.side * 2.3, mended = o.t === "law" && o.id === "mend", c: P3 = o.t === "law" ? (mended ? [0.4, 1.7, 1.6] : GOLD) : bright(o.id);
    if (mended) {
      // Light runs into the wound and closes it.
      const [x, y] = WOUNDS[cracks]!;
      gather(sp, x, y, c, 80, 0.9);
      circle(sp, [x, y, 1.45], 1.3, c, 1.8);
      void st.wait(0.85).then(() => nova(sp, [x, y, 1.45], 5, c, 1.2));
      return st.crowd.react("joy", x, 6, 1.8, 0.8);
    }
    circle(sp, [0, mid, 0.9], 2.5, c, 1.9);
    runes(sp, 0, mid, 2.2, 16, c, 2.4, 0.19);
    beam(sp, 0, mid + up * 1.5, 0.8, 0.9, 4, c, 1.6);
    nova(sp, [0, mid, 0.85], 6, c, 1.3);
    // The news runs from the middle outwards.
    for (const b of st.bodies.values()) void st.wait(0.2 + Math.hypot(b.x, b.y - mid) * 0.09).then(() => {
      b.tone = c;
      b.flash = Math.max(b.flash, 0.5);
      disc(sp, b.x, b.y - up * 0.46, 0.7, c, 0.9);
    });
    st.crowd.react("joy", 0, 6, 1.4, 0.7, 5);
  }
  /** Something nobody knew about has been found. */
  secret() {
    const st = this.stage, sp = st.sparks;
    circle(sp, [0, 0, -0.5], 4, VIOLET, 4);
    circle(sp, [0, 0, 1.2], 1.5, MOON, 2.6);
    runes(sp, 0, 0, 2.7, 24, VIOLET, 3.6, 0.2);
    for (let i = 0; i < 14; i++) void st.wait(i * 0.12).then(() => meteor(sp, i % 2 ? VIOLET : MOON));
    stars(sp, 0, 0, 1, 30, VIOLET, 1.8);
    stars(sp, 0, 0, -1, 30, MOON, 1.8);
    st.crowd.react("dance", 0, 6, 3.4, 0.8, 8);
  }

  // ---- endings ----

  /** The third crack: the glass bursts and the city drifts apart among the stars. */
  async shatter() {
    const st = this.stage;
    st.slow = 0.35;
    sfx.shatter();
    st.freeze(0.16);
    st.shake(1);
    st.strike(1.6);
    st.punch(0.9);
    st.shattered = true;
    st.shock(0, 0, 1);
    st.shock(0, -3, 0.8);
    for (let i = 0; i < 420; i++) {
      const y = (Math.random() * 2 - 1) * 4.4, x = (Math.random() * 2 - 1) * 4, a = Math.atan2(y, x), f = 1 + Math.random() * 6, s = 0.05 + Math.random() ** 2 * 0.42;
      st.sparks.add({ look: "shard", p: [x, y, 0.4 + Math.random() * 1.4], v: [Math.cos(a) * f, Math.sin(a) * f, Math.random() * 5], w: s, h: s * (0.6 + Math.random()), life: 4 + Math.random() * 5, c: [0.55, 0.72, 0.95], a: 0.8, drag: 0.5, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 6 });
    }
    for (let i = 0; i < 260; i++) {
      const x = (Math.random() * 2 - 1) * 3.6, y = (Math.random() * 2 - 1) * 4.2;
      st.sparks.add({ look: "ember", p: [x, y, 0], v: [x * Math.random(), y * Math.random() * 0.8, Math.random()], w: 0.035, h: 0.035, life: 4 + Math.random() * 4, c: [1.6, 1, 0.4], drag: 0.3 });
    }
    const drift = [...st.bodies.values()].map((b) => ({ b, x: b.x, y: b.y, vx: b.x * 0.4 + (Math.random() - 0.5) * 0.7, vy: b.y * 0.25 + (Math.random() - 0.5) * 0.7, vz: (Math.random() - 0.3) * 1.2, w: (Math.random() - 0.5) * 1.1 }));
    st.crowd.want = 0;
    void st.tween(1.2, (k) => (st.slow = 0.35 + k * 0.65), ease.line);
    void st.tween(14, (k) => drift.forEach(({ b, x, y, vx, vy, vz, w }) => {
      const t = k * 14;
      b.x = x + vx * t;
      b.y = y + vy * t;
      b.z = vz * t * 0.5;
      b.lean = w * t;
      b.leanV = 0;
      b.lit = Math.max(0, 1 - k * 2.2);
    }), ease.line);
    await st.wait(2.4);
  }
  /** Twelve days stood: lanterns rise from every roof. */
  async triumph() {
    const st = this.stage, up = -st.floor;
    sfx.win();
    st.wide = 1;
    for (const b of st.bodies.values()) void st.tween(1, (k) => (b.lit = k));
    st.glory = 5;
    st.aura = 2.4;
    st.crowd.react("dance", 0, 6, 16, 1, 6);
    for (let i = 0; i < 6; i++) void st.wait(i * 0.35).then(() => circle(st.sparks, [0, 0, -0.5], 1.4 + i * 0.6, hue(i), 7));
    for (let i = 0; i < 34; i++) void st.wait(0.4 + i * 0.28).then(() => firework(st.sparks, (Math.random() * 2 - 1) * 5.4, (Math.random() * 2 - 1) * 4, i % 3 ? -2.6 : 1.6, hue(Math.random() * 6.28), 36, 1 + Math.random() * 0.5));
    for (let i = 0; i < 150; i++) void st.wait(Math.random() * 4).then(() => {
      const x = (Math.random() * 2 - 1) * 5.5;
      st.sparks.add({ look: "flare", p: [x, -up * (4 + Math.random()), (Math.random() * 2 - 1) * 2], v: [(Math.random() - 0.5) * 0.25, up * (0.5 + Math.random() * 0.8), 0], w: 0.16, h: 0.16, life: 8 + Math.random() * 5, c: [4, 1.9, 0.6], a: 0.9 });
    });
    await st.wait(2);
  }
}
