/** Keeps pictures coming evenly by giving up finery, then sharpness, and takes both back when there is time to spare. */
import type { Renderer } from "./renderer.ts";

/** Milliseconds of graphics work per picture that leave room for spare pixels. */
const EASE = 5.5;
/** Each step down the ladder leaves about this much of the work. */
const STEP = 0.85;
/** Ways to draw, from fine to light: pixels as a share of what looks sharp, and finery. */
const RUNGS: readonly (readonly [pixels: number, quality: 0 | 1 | 2])[] = [[1, 2], [1, 1], [1, 0], [0.8, 0], [0.64, 0], [0.5, 0]];
interface Manner {
  /** Pictures a second to aim for, and the milliseconds from one to the next below which the screen is asking too soon. */
  rate: number;
  gap: number;
  /** Milliseconds of graphics work per picture that just leave enough for the rest. */
  limit: number;
  /** Seconds to look back over, and the share of the rate that is good enough. */
  span: number;
  least: number;
}
/** A machine on a desk is as fast in an hour as it is now. The fastest screens get every second picture: an even pace looks smoother than a hurried, ragged one. */
const LARGE: Manner = { rate: 60, gap: 9.5, limit: 14, span: 1.7, least: 0.87 };
/** One in the hand has pixels enough for a picture twice as sharp, but not sixty times a second. It draws half as many, and as it grows hot and slow it keeps more time in reserve. */
const SMALL: Manner = { rate: 30, gap: 26, limit: 20, span: 1, least: 0.85 };

export class Pace {
  /** False holds the resolution where it is, for measuring. */
  steady = true;
  private last = performance.now();
  /** When the screen last asked for a picture, and the shortest time it ever took to ask again. */
  private beat = -Infinity;
  private pulse = Infinity;
  /** Pictures since the last look back, and the seconds they took. */
  private frames = 0;
  private clock = 0;
  /** Looks back in a row that found it too slow. One alone is a hiccup. */
  private slow = 0;
  /** Seconds to look away: a change of resolution makes the next few pictures late by itself. */
  private blink = 0;
  /** The most pixels this machine was found to draw with ease. */
  private best = 0;
  /** The rung in use, 0 being the finest, and the highest one that has not failed yet. */
  private at = 0;
  private top = 0;
  /** Where the way down began, and whether the pace was thirty a second there. */
  private fall: { at: number; half: boolean } | null = null;
  /** The screen itself stops at thirty, and drawing less does nothing for it. */
  private thirty = false;
  private draw: () => void = () => {};
  private manner: Manner;

  constructor(private r: Renderer) {
    this.manner = r.small ? SMALL : LARGE;
  }

  /** Seconds to move on by, or null if this picture is to be left out. */
  tick(now: number): number | null {
    this.pulse = Math.min(this.pulse, now - this.beat);
    this.beat = now;
    if (now - this.last < this.manner.gap) return null;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (dt > 0 && !this.r.busy) this.measure(dt);
    return dt;
  }
  private measure(dt: number) {
    if ((this.blink -= dt) > 0) return;
    this.clock += dt;
    this.frames++;
    if (this.clock < this.manner.span) return;
    // The pace as a share of what is aimed for, or of what the screen allows. Every phone's screen allows thirty: one that asks less often is waiting for a slow picture.
    const { rate } = this.manner, pace = this.frames / this.clock, share = pace / (this.r.small ? rate : Math.min(rate, 1000 / this.pulse)), half = Math.abs(pace - 30) < 1.8;
    this.frames = this.clock = 0;
    if (!this.steady || share >= this.manner.least) return void ((this.fall = null), (this.thirty = false), (this.slow = 0));
    if (++this.slow < 2 || (this.thirty && half)) return;
    this.fall ??= { at: this.at, half };
    const last = this.ladder.length - 1;
    if (this.at < last) {
      this.top = Math.max(this.top, this.at + 1);
      // A little more than it takes, for one change is less of a nuisance than two.
      return this.go(this.at + Math.ceil(Math.log(share * 0.95) / Math.log(STEP)));
    }
    // A laptop that saves its battery may stop at thirty, however little there is to draw. Then the picture may as well be a good one.
    if (!half || !this.fall.half) return;
    this.thirty = true;
    this.top = this.fall.at;
    this.go(this.fall.at);
    this.fall = null;
  }
  /** Takes back sharpness if there is time to spare. To be called in a pause, where nobody feels a few pictures being late. */
  async adapt() {
    if (!this.steady || this.fall || this.thirty) return;
    // What failed once may have failed for a passing reason, but it takes a while to earn another try.
    this.top = Math.max(0, this.top - 0.25);
    const highest = Math.ceil(this.top);
    if (this.at <= highest) return;
    const spare = Math.floor(Math.log((await this.cost()) / this.manner.limit) / Math.log(STEP));
    if (spare > 0) this.go(Math.max(highest, this.at - spare));
    else this.blink = 0.3;
  }
  /** Milliseconds a picture takes. Whatever else keeps the machine busy for a moment is not held against it. */
  private async cost() {
    const { r } = this;
    let least = Infinity;
    for (let i = 0; i < 4; i++) {
      const t = performance.now();
      for (let j = 0; j < 2; j++) {
        // On a small screen what counts is a picture in full motion, with nothing left over from the one before.
        r.stale ||= r.small;
        this.draw();
      }
      await r.gpu.sync();
      least = Math.min(least, (performance.now() - t) / 2);
    }
    return least;
  }

  /** Ways to draw, from the finest to the lightest. */
  private get ladder(): (readonly [pixels: number, quality: 0 | 1 | 2])[] {
    const { floor } = this.r, spare: [number, 2][] = [];
    for (let n = this.best; n > floor * 1.08; n *= STEP) spare.push([n, 2]);
    return [...spare, ...RUNGS.map(([k, q]) => [k * floor, q] as const)];
  }
  private go(to: number) {
    const { r, ladder } = this;
    this.at = Math.min(ladder.length - 1, to);
    [r.budget, r.quality] = ladder[this.at]!;
    r.resize(innerWidth, innerHeight);
    this.blink = 0.3;
    this.frames = this.clock = this.slow = 0;
  }
  /** Finds out by drawing how much this machine does with ease, and settles on that. */
  async tune(draw: () => void) {
    const { r } = this, time = async () => {
      const t = performance.now();
      draw();
      await r.gpu.sync();
      return performance.now() - t;
    };
    const at = async (budget: number) => {
      r.budget = budget;
      r.resize(innerWidth, innerHeight);
      await time();
      const all: number[] = [];
      for (let i = 0; i < 5; i++) all.push(await time());
      return { t: all.sort((a, b) => a - b)[1]!, n: r.w * r.h };
    };
    this.draw = draw;
    // A graphics chip that was idle needs a moment to wake up.
    for (let i = 0; i < 6; i++) await time();
    if (r.small) {
      // Every pixel there is, if it comes to that. A slow phone would take long to draw them, so the climb begins at what looks sharp enough.
      this.best = r.W * r.H * r.density ** 2;
      this.go(this.ladder.length - RUNGS.length);
      for (let from = Infinity; this.at < from; ) (from = this.at), await this.adapt();
    } else {
      const a = await at(1.2e6), b = a.t < EASE ? await at(4e6) : a;
      this.best = Math.min(5e6, b.n > a.n ? a.n + ((EASE - a.t) * (b.n - a.n)) / Math.max(0.1, b.t - a.t) : 0);
      this.go(0);
    }
    // Whoever cannot keep up with that starts further down, rather than finding out while playing.
    for (let i = 0; i < 4; i++) {
      const t = await this.cost(), { limit } = this.manner;
      if (t <= limit || this.at === this.ladder.length - 1) return;
      this.go(this.at + Math.max(1, Math.round(Math.log(limit / t) / Math.log(STEP))));
    }
  }
}
