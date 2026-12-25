/**
 * The people and their animals. They stroll and chat in front of the houses, follow their trades, look up at what is being built, cheer, cower and mourn.
 * When the glass turns they tumble, open umbrellas and drift to the other end.
 */
import type { OmenId } from "../content.ts";
import { FOLK_FLOATS } from "../gfx/engine.ts";
import { PLATE, waist } from "../gfx/glass.ts";
import type { P3 } from "@leeabc/engine/math";
import { JOBS } from "../gfx/models/scenery.ts";
import type { Job } from "../gfx/models/scenery.ts";
import type { Sparks } from "./sparks.ts";

const MAX = 110, TALL = 0.19;
/** How deep in front of the houses people walk. */
const NEAR = 0.66, FAR = 1.72;
/** The fountain, which one walks around. */
const POOL = { z: 1.25, r: 0.32 };
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** Stardust to match the silk of each umbrella; the shader picks the silk by the same fifths. */
const DUST: P3[] = [[2.2, 0.9, 0.3], [0.3, 1.5, 1.6], [2, 1.4, 0.45], [2, 0.6, 0.9], [1.2, 0.8, 2.2]];

const BEASTS: readonly Job[] = ["cat", "dog", "rabbit"], TRADES = JOBS.filter((j) => j !== "towner" && !BEASTS.includes(j));
/** How fast each goes, for whom that is not simply a stroll, and how large they are. */
const PACE: Partial<Record<Job, number>> = { watchman: 1.15, child: 1.9, pedlar: 0.75, cat: 1.2, dog: 1.8, rabbit: 1.5 }, SIZE: Partial<Record<Job, number>> = { child: 0.72, wizard: 1.06, cat: 0.95, dog: 1.05 };
/** Where each keeps left and right hand, for whoever holds something. */
const HOLD: Partial<Record<Job, readonly [number, number]>> = { baker: [0.42, 0.42], gardener: [0.45, 0], watchman: [0, 0.3], wizard: [0, 0.3], bard: [0.34, 0.3], child: [0, 0.93] };
/** Seconds between two things each does for the love of it. */
const HABIT: Partial<Record<Job, readonly [number, number]>> = { gardener: [2, 5], wizard: [6, 13], bard: [1.6, 3.2], child: [2, 5], baker: [1, 2], cat: [5, 11], dog: [4, 9], rabbit: [4, 9] };
const PETALS: P3[] = [[0.9, 0.3, 0.45], [0.95, 0.75, 0.6], [0.9, 0.55, 0.2]];

/** What a person can be about, besides walking. */
export type Mood = "joy" | "dance" | "awe" | "fear" | "sad" | "dizzy" | "chat" | "hello";
/** How each mood looks: both arms, how low they crouch, how far they lean (forward is positive), how high they jump. */
const POSE: Record<Mood, { left: number; right: number; crouch: number; lean: number; hop: number }> = {
  joy: { left: 1, right: 1, crouch: 0, lean: -0.1, hop: 1 },
  dance: { left: 0.9, right: 0.9, crouch: 0, lean: 0, hop: 0.6 },
  awe: { left: 0, right: 0.62, crouch: 0, lean: -0.3, hop: 0 },
  fear: { left: 0.95, right: 0.95, crouch: 0.15, lean: 0.25, hop: 0 },
  sad: { left: 0.2, right: 0.2, crouch: 0.35, lean: 0.75, hop: 0 },
  dizzy: { left: 0.35, right: 0.35, crouch: 0.4, lean: 0.2, hop: 0 },
  chat: { left: 0, right: 0.18, crouch: 0, lean: 0.05, hop: 0 },
  hello: { left: 0, right: 1, crouch: 0, lean: -0.1, hop: 0.8 },
};
/** Pictures over a head, by the number the shader knows. */
const ICONS = { heart: 0, note: 1, alarm: 2, tear: 3, star: 4, talk: 5 } as const;
type Icon = keyof typeof ICONS;
const INK: Record<Icon, P3> = { heart: [0.8, 0.2, 0.2], note: [0.95, 0.7, 0.3], alarm: [0.98, 0.48, 0.16], tear: [0.36, 0.58, 0.85], star: [0.98, 0.78, 0.36], talk: [0.88, 0.8, 0.66] };
/** What each mood may put there, and how likely it is to. */
const THOUGHT: Record<Mood, [Icon[], number]> = {
  joy: [["heart", "star", "note"], 0.28], dance: [["note", "heart"], 0.35], awe: [["star"], 0.12], fear: [["alarm"], 0.45], sad: [["tear"], 0.4], dizzy: [["star"], 0.25], chat: [["talk"], 0.4], hello: [["heart"], 1],
};

interface Person {
  job: Job;
  /** Seconds until they next follow their habit, light in a wizard's staff, seconds a chase still lasts. */
  habit: number; orb: number; dash: number;
  x: number; y: number; z: number;
  vx: number; vy: number;
  yaw: number; roll: number;
  /** Where they are heading, and how long they stand about first. */
  tx: number; tz: number; idle: number;
  pace: number; phase: number; stride: number;
  /** 0 folded, 1 open. */
  umbrella: number; opens: number;
  flying: boolean;
  /** The plate they last stood on, how fast they turn head over heels, and 0..1 how long they have been off the ground. */
  on: 1 | -1; tumble: number; air: number;
  /** What they feel, for how much longer, and what they will feel once the news has reached them. */
  mood: Mood | null; left: number;
  next: { mood: Mood; wait: number; left: number; x: number } | null;
  /** Where their attention is, along the street. */
  eye: number;
  /** The pose they are in, on its way to the one the mood asks for. */
  armL: number; armR: number; crouch: number; lean: number; hop: number;
  coat: number; trousers: number; sway: number; weight: number;
}

export class Crowd {
  readonly data = new Float32Array(MAX * FOLK_FLOATS);
  count = 0;
  /** How many the city can house. */
  want = 24;
  /** Called when the ground gives way, and when the first umbrellas open. */
  onDrop: () => void = () => {};
  onOpen: () => void = () => {};
  /** Turn of a picture on the screen that stands upright for the people. */
  upright = 0;
  /** Something hangs over this place of the street, about to be built. */
  watch: number | null = null;
  omen: OmenId | null = null;
  private list: Person[] = [];
  private hush = 0;
  private time = 0;

  constructor(private sparks: Sparks) {}

  private spot(): [number, number] {
    const z = between(NEAR, FAR), [w, d] = waist(PLATE), x = between(-1, 1) * (w * Math.sqrt(1 - (z / d) ** 2) - 0.25);
    return Math.hypot(x, z - POOL.z) < POOL.r + 0.05 ? [Math.sign(x) * (POOL.r + 0.1), z] : [x, z];
  }
  /** The `i`th to move in: first one of each animal, then one of each trade, then whoever comes. */
  private born(side: 1 | -1, i: number): Person {
    const [x, z] = this.spot(), [tx, tz] = this.spot(), any = (of: readonly Job[]) => of[Math.floor(Math.random() * of.length)]!, dice = Math.random();
    const job = BEASTS[i] ?? TRADES[i - BEASTS.length] ?? (dice < 0.14 ? any(BEASTS) : dice < 0.6 ? any(TRADES) : "towner");
    return { job, habit: between(0, 6), orb: 0, dash: 0, x, y: side * PLATE, z, vx: 0, vy: 0, yaw: between(0, 6), roll: side > 0 ? Math.PI : 0, tx, tz, idle: between(0, 6), pace: between(0.16, 0.34) * (PACE[job] ?? 1), phase: between(0, 6), stride: 0, umbrella: 0, opens: 0, flying: false, on: side, tumble: 0, air: 0, mood: null, left: 0, next: null, eye: 0, armL: 0, armR: 0, crouch: 0, lean: 0, hop: 0, coat: Math.random(), trousers: Math.random(), sway: between(0, 6), weight: between(0.75, 1.3) };
  }
  /** Sets everyone down on the plate that is the floor now. */
  settle(side: 1 | -1) {
    this.list = Array.from({ length: Math.min(MAX, this.want) }, (_, i) => this.born(side, i));
  }
  /** News spreads along the street from `x`, as far as `reach`; a `share` of those it reaches take it to heart. */
  react(mood: Mood, x: number, reach: number, seconds: number, share = 1, speed = 6) {
    for (const p of this.list) {
      const far = Math.abs(p.x - x);
      if (far > reach || Math.random() > share) continue;
      p.next = { mood, wait: far / speed + between(0, 0.18), left: seconds * between(0.7, 1.25), x };
    }
  }
  /** Greets whoever stands nearest to a place, and tells who it was, if anyone is close. */
  greet(x: number, y: number): Job | null {
    let best: Person | null = null, near = 0.3;
    for (const p of this.list) {
      const far = Math.hypot(p.x - x, p.y - p.on * TALL * 0.5 - y);
      if (far < near) (near = far), (best = p);
    }
    if (!best) return null;
    this.react("joy", best.x, 0.9, 0.9, 0.6, 3);
    best.next = { mood: "hello", wait: 0, left: 1.7, x: best.x };
    return best.job;
  }
  private think(p: Person, icon: Icon) {
    const up = -p.on, s = 0.056;
    this.sparks.add({ look: "icon", seed: (ICONS[icon] + 0.5) / 6, p: [p.x, p.y + up * (BEASTS.includes(p.job) || p.job === "child" ? 0.2 : 0.31), p.z + 0.05], v: [0, up * 0.11, 0], w: s, h: s, life: between(1.1, 1.6), c: INK[icon], turn: this.upright });
  }

  /** A wizard's trick: the staff flares, and stars climb out of it. */
  private cast(p: Person) {
    const up = -p.on, tip: P3 = [p.x + Math.cos(p.yaw) * 0.035, p.y + up * TALL * 1.25, p.z + 0.03], c = DUST[Math.floor(p.trousers * 5)]!;
    p.orb = 1;
    this.sparks.add({ look: "sigil", p: [...tip], w: 0.12, h: 0.12, grow: 0.7, life: 1.3, c, a: 0.8, spin: 1.5 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.sparks.add({ look: i % 3 ? "ember" : "star", p: [...tip], v: [Math.cos(a) * 0.35, Math.sin(a) * 0.35 + up * 0.45, 0.1], w: i % 3 ? 0.018 : 0.05, h: i % 3 ? 0.018 : 0.05, life: between(0.7, 1.4), c, drag: 1.8, trail: i % 3 ? undefined : c });
    }
  }
  /** What someone does out of habit, once in a while, when nothing else is going on. */
  private follow(p: Person, dt: number) {
    const every = HABIT[p.job];
    if (!every || (p.habit -= dt) > 0) return;
    p.habit = between(...every);
    const up = -p.on;
    switch (p.job) {
      case "gardener":
        for (let i = 0; i < 3; i++) this.sparks.add({ look: "petal", p: [p.x + between(-0.04, 0.04), p.y + up * 0.11, p.z + 0.04], v: [between(-0.25, 0.25), up * between(0.1, 0.3), 0.05], w: 0.013, h: 0.02, life: between(1.2, 2), c: PETALS[i]!, weight: 0.03, drag: 1, turn: between(0, 6), spin: between(-3, 3) });
        break;
      case "baker": this.sparks.add({ look: "dust", p: [p.x + Math.sin(p.yaw) * 0.045, p.y + up * 0.12, p.z + 0.04], v: [0, up * 0.08, 0], w: 0.02, h: 0.03, grow: 1.2, life: 1.2, c: [0.9, 0.86, 0.8], a: 0.3 }); break;
      case "wizard":
        if (p.idle <= 0) break;
        this.cast(p);
        this.react("awe", p.x, 0.5, 1.2, 0.4, 3);
        break;
      case "bard":
        this.think(p, "note");
        if (p.idle > 1 && Math.random() < 0.3) this.react("dance", p.x, 0.55, 2, 0.35, 4);
        break;
      case "child": p.next = { mood: "joy", wait: 0, left: between(0.5, 1), x: p.x }; break;
      case "rabbit": case "cat": p.idle = 0; break;
      case "dog": {
        // No cat within reach is left in peace. Otherwise there is always somebody to be glad of.
        const cat = this.list.find((q) => q.job === "cat" && !q.flying && Math.abs(q.x - p.x) < 1.5);
        if (cat && Math.random() < 0.6) {
          cat.next = { mood: "fear", wait: 0.25, left: 1.5, x: p.x };
          p.dash = 1.5;
          p.idle = 0;
          this.think(p, "alarm");
        } else {
          const friend = this.list.find((q) => !BEASTS.includes(q.job) && !q.flying && !q.mood && Math.abs(q.x - p.x) < 0.9);
          if (!friend) break;
          [p.tx, p.tz, p.idle] = [friend.x + 0.1, friend.z, 0];
          friend.next = { mood: "joy", wait: 0.8, left: 1.2, x: p.x };
          this.think(p, "heart");
        }
      }
    }
  }

  /** `g` is gravity's direction in the city, `side` the plate that is the floor. */
  update(dt: number, g: readonly [number, number], side: 1 | -1, lamps: number) {
    while (this.list.length < Math.min(MAX, this.want)) this.list.push(this.born(side, this.list.length));
    if (this.list.length > this.want) this.list.length = Math.max(0, this.want);
    const lean = Math.atan2(g[0], -g[1]), d = this.data;
    this.hush -= dt;
    this.time += dt;
    let dropped = false;
    this.list.forEach((p, i) => {
      const beast = BEASTS.includes(p.job), [left, right] = HOLD[p.job] ?? [0, 0], strum = p.job === "bard" && !p.flying ? Math.sin(this.time * 13) * 0.05 : 0;
      // What was the floor is a ceiling now.
      if (!p.flying && p.on !== side) {
        dropped = p.flying = true;
        p.opens = between(0.2, 0.95);
        p.tumble = between(3.5, 9) * (Math.random() < 0.5 ? -1 : 1);
        p.vx += between(-0.8, 0.8);
        p.vy = 0;
        p.mood = p.next = null;
      }
      if (p.flying) this.fly(p, dt, g, side, lean);
      else if (Math.abs(g[0]) > 0.3) this.slide(p, dt, g[0]);
      else if (!this.feel(p, dt)) this.walk(p, dt);
      const pose = p.mood && !p.flying ? POSE[p.mood] : null, ease = Math.min(1, dt * 11), beat = p.phase * 0.9;
      // Raised arms wave, and dancers' arms take turns.
      p.armL += (Math.max(left, pose ? pose.left * (p.mood === "dance" ? 0.55 + 0.45 * Math.sin(beat) : 0.93 + 0.07 * Math.sin(beat * 2)) : 0) - p.armL) * ease;
      p.armR += (Math.max(right + strum, pose ? pose.right * (p.mood === "dance" ? 0.55 - 0.45 * Math.sin(beat) : p.mood === "hello" ? 0.84 + 0.16 * Math.sin(beat * 1.6) : 0.93 - 0.07 * Math.sin(beat * 2)) : 0) - p.armR) * ease;
      // Animals with nothing to do sit down.
      p.crouch += ((pose?.crouch ?? (beast && p.idle > 0.4 && !p.flying ? 1 : 0)) - p.crouch) * ease * (beast ? 0.5 : 1);
      p.lean += ((pose?.lean ?? (this.watch !== null && p.idle > 0 ? -0.22 : 0)) - p.lean) * ease;
      p.hop = pose?.hop ? Math.abs(Math.sin(beat)) * pose.hop * 0.085 : p.hop * (1 - ease);
      p.air = Math.max(0, Math.min(1, p.air + dt * (p.flying ? 2.5 : -3)));
      p.orb = Math.max(0, p.orb - dt * 0.9);
      // Rabbits do not walk, they bounce.
      const bounce = p.job === "rabbit" ? p.stride * Math.abs(Math.sin(p.phase * 0.5)) * 0.045 : 0;
      const o = i * FOLK_FLOATS;
      d[o] = p.x;
      d[o + 1] = p.y - p.on * (p.hop + bounce);
      d[o + 2] = p.z;
      // A little larger in the air, where they are the thing to watch.
      d[o + 3] = TALL * (0.86 + p.coat * 0.24) * (1 + p.air * 0.45) * (SIZE[p.job] ?? 1);
      d[o + 4] = p.yaw;
      d[o + 5] = p.roll + (p.mood === "dizzy" ? Math.sin(p.phase * 0.5) * 0.24 : 0);
      d[o + 6] = p.stride;
      d[o + 7] = p.umbrella;
      d[o + 8] = p.coat;
      d[o + 9] = p.trousers;
      // In fog everyone carries a light.
      d[o + 10] = Math.max(lamps * (i % 3 ? 1 : 0), this.omen === "fog" ? 1 : 0);
      d[o + 11] = p.phase;
      d[o + 12] = p.armL;
      d[o + 13] = p.armR;
      d[o + 14] = p.crouch;
      d[o + 15] = p.lean;
      const own = this.time + p.sway, glad = p.mood === "joy" || p.mood === "hello" || p.mood === "dance" || p.dash > 0;
      d[o + 16] = JOBS.indexOf(p.job);
      d[o + 17] = p.job === "dog" ? Math.sin(own * (glad ? 26 : 11)) * (glad ? 0.75 : 0.35) : p.job === "cat" ? Math.sin(own * 1.9) * 0.5 : Math.sin(own * 17) * 0.2;
      d[o + 18] = p.mood === "sad" ? 0.5 : p.mood === "awe" || (this.watch !== null && p.idle > 0) ? -0.5 : Math.sin(own * 0.7) * 0.14 + (p.job === "rabbit" ? Math.sin(own * 23) * 0.03 : 0);
      d[o + 19] = p.orb;
    });
    if (dropped) this.onDrop();
    this.count = this.list.length;
  }
  /** Half the width of the floor or of the air at the depth where `p` stands. */
  private room(p: Person) {
    const [w, d] = waist(p.y);
    return Math.max(0.12, w * Math.sqrt(Math.max(0.02, 1 - (p.z / d) ** 2)) - 0.2);
  }
  /** The floor tips: legs run uphill while the rest goes down. */
  private slide(p: Person, dt: number, pull: number) {
    p.vx += (pull * 7 * p.weight - p.vx * 1.4) * dt;
    p.x += p.vx * dt;
    const room = this.room(p);
    if (Math.abs(p.x) > room) (p.x = Math.sign(p.x) * room), (p.vx = 0);
    const face = (Math.sign(pull) * (p.roll > 1 ? 1 : -1) * Math.PI) / 2, turn = Math.atan2(Math.sin(face - p.yaw), Math.cos(face - p.yaw));
    p.yaw += turn * Math.min(1, dt * 9);
    p.stride = 1;
    p.phase += dt * 26;
  }
  private face(p: Person, dx: number, dz: number, dt: number, quick = 7) {
    // Upside down, left and right change places for whoever stands there.
    const to = Math.atan2(p.roll > 1 ? -dx : dx, dz);
    p.yaw += Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)) * Math.min(1, dt * quick);
  }
  /** Lives through a mood. False when there is none and life goes on. */
  private feel(p: Person, dt: number): boolean {
    if (p.next && (p.next.wait -= dt) <= 0) {
      const { mood, left, x } = p.next, [icons, chance] = THOUGHT[mood];
      Object.assign(p, { mood, left, eye: x, next: null });
      if (Math.random() < chance) this.think(p, icons[Math.floor(Math.random() * icons.length)]!);
      if (p.job === "wizard" && (mood === "joy" || mood === "dance")) this.cast(p);
    }
    if (!p.mood) return false;
    if ((p.left -= dt) <= 0) {
      p.mood = null;
      p.idle = between(0, 1.5);
      return false;
    }
    p.umbrella = Math.max(0, p.umbrella - dt * 2.4);
    p.stride = p.mood === "fear" ? 1 : Math.max(0, p.stride - dt * 6);
    switch (p.mood) {
      case "joy": p.phase += dt * 11; this.face(p, p.eye - p.x, 1.4, dt); break;
      case "hello": p.phase += dt * 11; this.face(p, 0, 1, dt, 10); break;
      case "dance":
        p.phase += dt * 9;
        p.yaw += dt * 3.4 * (p.coat < 0.5 ? 1 : -1);
        if (Math.random() < dt * 0.35) this.think(p, Math.random() < 0.7 ? "note" : "heart");
        break;
      case "awe": this.face(p, p.eye - p.x, -0.5, dt); break;
      case "fear": {
        const away = Math.sign(p.x - p.eye) || 1, room = this.room(p) - 0.05;
        p.phase += dt * 25;
        p.x = Math.max(-room, Math.min(room, p.x + away * 0.95 * p.weight * dt));
        this.face(p, away, 0.15, dt, 12);
        break;
      }
      case "dizzy": p.phase += dt * 9; break;
      case "chat":
        p.phase += dt * 4;
        this.face(p, p.eye - p.x, 0.12, dt);
        if (Math.random() < dt * 0.08) this.think(p, Math.random() < 0.75 ? "talk" : "heart");
        break;
      case "sad": break;
    }
    return true;
  }
  /** Two who stand near each other with nothing to do begin to talk. */
  private meet(p: Person) {
    if (BEASTS.includes(p.job)) return;
    const q = this.list.find((o) => o !== p && !BEASTS.includes(o.job) && !o.flying && !o.mood && !o.next && o.idle > 0 && Math.abs(o.x - p.x) < 0.45 && Math.abs(o.z - p.z) < 0.3);
    if (!q) return;
    const left = between(3, 6);
    p.next = { mood: "chat", wait: 0, left, x: q.x };
    q.next = { mood: "chat", wait: between(0.1, 0.5), left, x: p.x };
  }
  private walk(p: Person, dt: number) {
    this.follow(p, dt);
    if (p.dash > 0) {
      // On the heels of a cat, wherever it runs.
      p.dash -= dt;
      const cat = this.list.find((q) => q.job === "cat" && !q.flying && Math.abs(q.x - p.x) < 2.5);
      if (cat) [p.tx, p.tz] = [cat.x, cat.z];
    }
    // Under a hot wind some put up a parasol.
    const shade = this.omen === "drought" && p.trousers < 0.45 ? 0.85 : 0;
    p.umbrella += Math.max(-dt * 2.4, Math.min(dt * 2.4, shade - p.umbrella));
    if (p.idle > 0) {
      p.idle -= dt;
      p.stride = Math.max(0, p.stride - dt * 5);
      if (this.watch !== null) this.face(p, this.watch - p.x, -0.6, dt, 4);
      else if (p.idle > 1 && Math.random() < dt * 0.35) this.meet(p);
      return;
    }
    const dx = p.tx - p.x, dz = p.tz - p.z, l = Math.hypot(dx, dz);
    if (l < 0.06) {
      [p.tx, p.tz] = this.spot();
      p.idle = Math.random() < 0.6 ? between(1, 7) : 0;
      return;
    }
    const pace = p.dash > 0 ? 0.85 : p.pace;
    this.face(p, dx, dz, dt);
    p.x += (dx / l) * pace * dt;
    p.z += (dz / l) * pace * dt;
    const px = p.x, pz = p.z - POOL.z, r = Math.hypot(px, pz) || 1;
    if (r < POOL.r) (p.x = (px / r) * POOL.r), (p.z = POOL.z + (pz / r) * POOL.r);
    p.stride = Math.min(1, p.stride + dt * 4);
    p.phase += pace * dt * 34;
  }
  private fly(p: Person, dt: number, g: readonly [number, number], side: 1 | -1, lean: number) {
    p.opens -= dt;
    const open = p.opens < 0, dust = DUST[Math.min(4, Math.floor(p.coat * 5))]!, sp = this.sparks;
    if (open && p.umbrella === 0) {
      if (this.hush < 0) this.onOpen();
      this.hush = 1;
      for (let i = 0; i < 4; i++) sp.add({ look: "star", p: [p.x, p.y - g[1] * 0.25, p.z + 0.1], v: [between(-1, 1), between(-1, 1), 0.2], w: 0.07, h: 0.07, life: between(0.4, 0.8), c: dust, drag: 2.5 });
    }
    if (open) {
      p.umbrella = Math.min(1, p.umbrella + dt * 6);
      if (Math.random() < dt * 9) sp.add({ look: "ember", p: [p.x + between(-0.1, 0.1), p.y - g[1] * 0.3, p.z], v: [between(-0.1, 0.1), -g[1] * 0.12, 0], w: 0.026, h: 0.026, life: between(0.5, 1.2), c: dust });
    }
    p.sway += dt * 2.6;
    p.stride = open ? 0.5 : 1;
    p.phase += dt * (open ? 5 : 22);
    // An open umbrella catches the air: the fall eases into a slow, swinging drift.
    const drag = 1 + p.umbrella * 3, wind = Math.sin(p.sway) * p.umbrella * 1.5;
    p.vx += (g[0] * 8 * p.weight + wind - p.vx * drag) * dt;
    p.vy += (g[1] * 11 * p.weight - p.vy * drag) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Through the neck everyone has to squeeze in behind the front glass.
    const deep = Math.max(0.5, waist(p.y)[1] - 0.3), room = this.room(p);
    if (p.z > deep) p.z += (deep - p.z) * Math.min(1, dt * 9);
    if (Math.abs(p.x) > room) (p.x += (Math.sign(p.x) * room - p.x) * Math.min(1, dt * 10)), (p.vx *= 0.7);
    if (open) {
      const goal = lean + Math.sin(p.sway) * 0.3 * p.umbrella, turn = Math.atan2(Math.sin(goal - p.roll), Math.cos(goal - p.roll));
      p.roll += turn * Math.min(1, dt * 6);
    } else p.roll += p.tumble * dt;
    if (p.y * side >= PLATE) {
      p.y = side * PLATE;
      p.roll = side > 0 ? Math.PI : 0;
      p.flying = false;
      p.on = side;
      p.vx = p.vy = 0;
      p.idle = between(0.2, 1.6);
      [p.tx, p.tz] = this.spot();
      // Down safe: some take a moment to find their feet, some are proud of it.
      if (Math.random() < 0.45) p.next = { mood: Math.random() < 0.5 ? "dizzy" : "joy", wait: 0, left: between(0.7, 1.3), x: p.x };
    }
  }
}
