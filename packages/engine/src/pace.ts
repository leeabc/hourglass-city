/** Keeps sixty pictures a second by giving up sharpness, and takes sharpness back when there is time to spare. */
import type { Renderer } from "./renderer.ts";

/** Milliseconds of graphics work per picture that leave room for everything else. */
const SHARE = 5.5;

export class Pace {
  /** False holds the resolution where it is, for measuring. */
  steady = true;
  private last = performance.now();
  /** When the screen last asked for a picture, and the shortest time it ever took to ask again. */
  private beat = -Infinity;
  private pulse = Infinity;
  private frames = 0;
  private clock = 0;
  /** The most pixels this machine was found to draw with ease. */
  private best = 0;

  constructor(private r: Renderer) {}

  /** Seconds to move on by, or null if this picture is to be left out. */
  tick(now: number): number | null {
    this.pulse = Math.min(this.pulse, now - this.beat);
    this.beat = now;
    // The fastest screens get every second picture: an even pace looks smoother than a hurried, ragged one.
    if (now - this.last < 9.5) return null;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (dt > 0 && !this.r.busy) this.measure(dt);
    return dt;
  }
  /** The pace lately, as a share of sixty a second, or of what the screen allows: a phone saving its battery stops at thirty, however fast it could draw. */
  private get share() {
    return this.frames / this.clock / Math.min(60, 1000 / this.pulse);
  }
  private measure(dt: number) {
    this.clock += dt;
    if (++this.frames <= 150) return;
    if (this.share < 0.87) this.adapt();
    // What was long ago counts for less and less.
    else if (this.frames > 300) (this.frames /= 2), (this.clock /= 2);
  }
  /**
   * Looks back at the pace lately and picks a resolution for what comes next. A pace that drops is seen to at once;
   * sharpness comes back only when this is called in a pause, where nobody feels the change.
   */
  adapt() {
    const { r, share } = this, n = this.frames, least = r.floor / 2;
    this.frames = this.clock = 0;
    if (n < 120 || !this.steady) return;
    if (share < 0.87) {
      // The pace comes first: spare pixels go, then finery, and in the end the picture may even grow a little soft.
      // Every change is felt, so one that fits how far behind we are beats a string of small ones.
      const spare = r.budget > r.floor, far = share < 0.7;
      if (!spare && !r.quality && r.budget <= least) return;
      if (spare || far || !r.quality) r.budget = Math.max(spare && !far ? r.floor : least, r.budget * Math.max(0.5, Math.min(0.8, share ** 1.5)));
      if (!spare || far) r.quality = far ? 0 : Math.max(0, r.quality - 1);
    } else if (share > 0.97 && r.budget < this.best) r.budget = Math.min(this.best, r.budget * 1.15);
    else return;
    r.resize(innerWidth, innerHeight);
  }
  /** Finds out by drawing how many pixels this machine fills with ease, and settles on that many. */
  async tune(draw: () => void) {
    const { r } = this, frame = async () => {
      const t = performance.now();
      draw();
      await r.gpu.sync();
      return performance.now() - t;
    };
    const cost = async (budget: number) => {
      r.budget = budget;
      r.resize(innerWidth, innerHeight);
      await frame();
      const all: number[] = [];
      for (let i = 0; i < 5; i++) all.push(await frame());
      return { t: all.sort((a, b) => a - b)[1]!, n: r.w * r.h };
    };
    // A graphics chip that was idle needs a moment to wake up.
    for (let i = 0; i < 6; i++) await frame();
    const a = await cost(1.2e6), b = a.t < SHARE ? await cost(4e6) : a;
    this.best = r.budget = Math.min(5e6, Math.max(r.floor, b.n > a.n ? a.n + ((SHARE - a.t) * (b.n - a.n)) / Math.max(0.1, b.t - a.t) : 0));
    r.resize(innerWidth, innerHeight);
  }
}
