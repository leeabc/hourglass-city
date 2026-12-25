/** All sound is synthesised, so the game ships without audio files. */

import type { Kind, OmenId } from "./content.ts";
import type { Job } from "./gfx/models/scenery.ts";

export type Mood = "title" | "day" | "night" | "choose" | "wager" | "end" | "off";

let ctx: AudioContext | null = null;
let noise: AudioBuffer, kit: Kit, cues: Desk, sfxBus: Bus, musicBus: Bus;
/** Where the music passes on its way to its bus, so that a cue can push it aside for a moment. */
let stage: Bus;
let wantSfx = true, wantMusic = true, hidden = false;
/** Browsers allow sound only once the player has touched something. */
let allowed = false;
let mood: Mood = "off", day = 1, dusk = 0, layer: Layer | null = null;
/** Semitones above D. Tuned cues read it too, which is why they always fit the music. */
let key = 0;
/** Until then the lamps are singing, and the music keeps its tunes to itself. */
let lampsUntil = 0;

const SFX_LEVEL = 0.58, MUSIC_LEVEL = 0.6;

export function unlockAudio() {
  allowed = true;
  if (ctx && ctx.state !== "running" && !hidden) void ctx.resume();
}

/** Builds every instrument and the hall. It takes a moment, so it happens while the game loads. */
export function prepareAudio() {
  ctx = new AudioContext();
  noise = buffer(ctx, 2, (out) => {
    for (let i = 0; i < out.length; i++) out[i] = Math.random() * 2 - 1;
  });
  kit = makeKit(ctx);

  // buses -> mix -> compressor -> trim -> ceiling -> speakers, with the hall returning into mix.
  const mix = ctx.createGain(), squash = ctx.createDynamicsCompressor(), trim = ctx.createGain(), ceiling = ctx.createWaveShaper();
  squash.threshold.value = -18;
  squash.knee.value = 20;
  squash.ratio.value = 3;
  squash.attack.value = 0.006;
  squash.release.value = 0.25;
  trim.gain.value = 0.25;
  ceiling.curve = softCeiling();
  mix.connect(squash).connect(trim).connect(ceiling).connect(ctx.destination);
  const hall = ctx.createConvolver();
  hall.buffer = glassHall(ctx);
  hall.connect(mix);
  sfxBus = makeBus(ctx, mix, hall);
  musicBus = makeBus(ctx, mix, hall);
  stage = makeBus(ctx, musicBus.dry, musicBus.wet);
  stage.dry.gain.value = stage.wet.gain.value = 1;
  cues = new Desk(ctx, sfxBus.dry, sfxBus.wet);

  setVolumes(wantSfx, wantMusic);
  setInterval(schedule, 60);
}

export function pauseAudio(hide: boolean) {
  hidden = hide;
  if (hide) void ctx?.suspend();
  else if (allowed) void ctx?.resume();
}

export function setVolumes(sfx: boolean, music: boolean) {
  wantSfx = sfx;
  wantMusic = music;
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const g of [sfxBus.dry, sfxBus.wet]) g.gain.setTargetAtTime(sfx ? SFX_LEVEL : 0, t, 0.02);
  for (const g of [musicBus.dry, musicBus.wet]) g.gain.setTargetAtTime(music ? MUSIC_LEVEL : 0, t, 0.1);
  retune();
}

// ---- the room ----

interface Bus { dry: GainNode; wet: GainNode }

function makeBus(ctx: AudioContext, dryTo: AudioNode, wetTo: AudioNode): Bus {
  const dry = ctx.createGain(), wet = ctx.createGain();
  dry.gain.value = wet.gain.value = 0;
  dry.connect(dryTo);
  wet.connect(wetTo);
  return { dry, wet };
}

/** Linear up to 0.6, then bends so that nothing can leave above 0.96. Spans +-4 of input, undoing the trim before it; 0.72 is the master level. */
function softCeiling() {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * 4 * 0.72, a = Math.abs(x);
    curve[i] = a < 0.6 ? x : Math.sign(x) * (0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36));
  }
  return curve;
}

function buffer(ctx: AudioContext, seconds: number, fill: (out: Float32Array, rate: number) => void, channels = 1) {
  const buf = ctx.createBuffer(channels, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  for (let c = 0; c < channels; c++) fill(buf.getChannelData(c), ctx.sampleRate);
  return buf;
}

/** Impulse response of the inside of the glass: close bright walls first, then 3.6 s of tail that stays airy and never rumbles. */
function glassHall(ctx: AudioContext) {
  return buffer(ctx, 3.62, (out, rate) => {
    const gap = Math.round(0.018 * rate), fade = Math.exp(-6.9 / (3.6 * rate));
    let level = 1, soft = 0, low = 0, open = 0;
    for (let i = gap; i < out.length; i++) {
      const k = i - gap;
      if (k % 256 === 0) open = 1 - Math.exp((-2 * Math.PI * (900 + 6500 * Math.exp((-2.1 * k) / rate))) / rate);
      soft += open * (Math.random() * 2 - 1 - soft);
      low += 0.022 * (soft - low);
      out[i] = (soft - low) * level * Math.min(1, k / (0.05 * rate));
      level *= fade;
    }
    for (let i = 0; i < 9; i++) {
      const at = gap + Math.floor((i * 0.009 + Math.random() * 0.008) * rate), slap = (Math.random() < 0.5 ? -1 : 1) * 0.45 * 0.82 ** i;
      for (let k = 0; k < 24; k++) out[at + k]! += slap * Math.exp(-k / 5);
    }
  }, 2);
}

// ---- struck, plucked and bowed things, rendered once so that one hit costs two nodes instead of twenty ----

/** A recording of something that sounds at `f` Hz when played at normal speed. A looping one goes on for as long as it is held. */
interface Sample { buf: AudioBuffer; f: number; loop?: boolean }
type Kit = Record<"glass" | "stone" | "box" | "celesta" | "harp" | "bell" | "iron" | "cog" | "wood" | "drum" | "thud" | "harmonica" | "strings" | "sand" | "shards" | "rubble" | "chain" | "paper", Sample>;
type Mode = readonly [ratio: number, amp: number, decay: number];

function normalise(out: Float32Array) {
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < out.length; i++) out[i]! /= peak;
}

/** Adds one sine. `decay` is the number of samples to -60 dB; without it the sine never dies. */
function addSine(out: Float32Array, cycles: number, amp: number, phase: number, decay = Infinity) {
  const w = 2 * Math.PI * cycles, r = Math.exp(-6.9 / decay), b = 2 * r * Math.cos(w), c = r * r, end = Math.min(out.length, decay);
  let y0 = amp * Math.sin(phase), y1 = amp * r * Math.sin(phase + w);
  for (let i = 0; i < end; i++) {
    out[i]! += y0;
    const y2 = b * y1 - c * y0;
    y0 = y1;
    y1 = y2;
  }
}

function makeKit(ctx: AudioContext): Kit {
  /** Sum of decaying partials plus a noise click; decays are in seconds to -60 dB. */
  const struck = (f: number, modes: readonly Mode[], click: number, clickLen: number): Sample => ({
    f,
    buf: buffer(ctx, Math.max(...modes.map((m) => m[2])), (out, rate) => {
      for (const [ratio, amp, decay] of modes) addSine(out, (f * ratio) / rate, amp, 0, decay * rate);
      for (let i = 0; i < clickLen * rate; i++) out[i]! += click * (Math.random() * 2 - 1) * Math.exp((-6.9 * i) / (clickLen * rate));
      normalise(out);
    }),
  });

  /**
   * A stereo loop of steady partials. Each completes whole cycles in the loop, so there is no seam to hear,
   * and the right side can be the left one read from elsewhere.
   */
  const bowed = (f: number, seconds: number, partials: readonly (readonly [hz: number, amp: number])[]): Sample => {
    const buf = buffer(ctx, seconds, () => {}, 2), left = buf.getChannelData(0), right = buf.getChannelData(1);
    for (const [hz, amp] of partials) addSine(left, Math.round(hz * seconds) / left.length, amp, Math.random() * 2 * Math.PI);
    normalise(left);
    const from = Math.floor(left.length * 0.37);
    right.set(left.subarray(from));
    right.set(left.subarray(0, from), left.length - from);
    return { f, buf, loop: true };
  };

  /** A skin or a floor: the pitch drops while the slap dies. */
  const thump = (f: number, seconds: number, drop: number, body: number, slap: number): Sample => ({
    f,
    buf: buffer(ctx, seconds, (out, rate) => {
      let phase = 0, skin = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / rate;
        phase += (2 * Math.PI * f * (1 + drop * Math.exp(-t / 0.028))) / rate;
        skin += 0.14 * (Math.random() * 2 - 1 - skin);
        out[i] = Math.tanh(
          1.4 * Math.sin(phase) * Math.exp(-t / body) + 0.5 * Math.sin(phase * 1.59) * Math.exp(-t / (body * 0.5)) +
          slap * skin * Math.exp(-t / 0.024),
        ) * Math.min(1, (seconds - t) / (seconds * 0.25));
      }
      normalise(out);
    }),
  });

  /** Many small copies of one thing, thrown over some seconds: rubble, shards, a chain, sand. `when` returns 0..1. */
  const scatter = (what: Sample, seconds: number, count: number, lowest: number, highest: number, when: () => number): Sample => {
    const from = what.buf.getChannelData(0), buf = buffer(ctx, seconds, () => {}, 2);
    const left = buf.getChannelData(0), right = buf.getChannelData(1);
    for (let n = 0; n < count; n++) {
      const speed = lowest * (highest / lowest) ** Math.random(), size = 0.15 + 0.85 * Math.random() ** 3, side = Math.random();
      const start = Math.floor(when() * left.length), end = Math.min(left.length, start + Math.floor((from.length - 1) / speed));
      for (let i = start; i < end; i++) {
        const p = (i - start) * speed, j = Math.floor(p), x = size * (from[j]! + (p - j) * (from[j + 1]! - from[j]!));
        left[i]! += x * (1 - side);
        right[i]! += x * side;
      }
    }
    // The last 50 ms fade, so that whatever is still ringing is not cut.
    const tail = Math.round(0.05 * ctx.sampleRate);
    for (const out of [left, right]) {
      for (let i = 0; i < tail; i++) out[out.length - 1 - i]! *= i / tail;
      normalise(out);
    }
    return { f: what.f, buf };
  };

  const glass = struck(1400, [[1, 0.7, 0.6], [1.008, 0.3, 0.5], [2.32, 0.6, 0.3], [4.25, 0.4, 0.14], [6.63, 0.25, 0.06]], 0.15, 0.002);
  const stone = struck(300, [[1, 1, 0.13], [1.73, 0.7, 0.09], [2.41, 0.6, 0.06], [3.63, 0.4, 0.04], [5.2, 0.3, 0.025]], 0.8, 0.02);
  const link = struck(900, [[1, 0.8, 0.16], [1.47, 0.7, 0.13], [2.76, 0.6, 0.1], [4.1, 0.5, 0.06], [6.3, 0.3, 0.03]], 0.4, 0.003);
  const fold = struck(1100, [[1, 0.12, 0.03]], 1, 0.06);
  const speck = struck(6200, [[1, 1, 0.0022], [1.6, 0.5, 0.0015]], 0.5, 0.0008);

  const strings: [number, number][] = [];
  for (let k = 1; k <= 14; k++) for (const player of [-0.45, 0, 0.6]) strings.push([k * (110 + player), 1 / (k * (1 + (k / 6) ** 2))]);
  const finger: [number, number][] = [[439.25, 0.7], [440, 1], [440.5, 0.6], [880.5, 0.11], [881.25, 0.07], [1320.75, 0.05], [2210, 0.015]];
  for (let i = 0; i < 8; i++) finger.push([434 + 12 * Math.random(), 0.09]); // the wet finger never runs quite evenly

  return {
    glass, stone,
    /** The comb of a music box: a clean note with a bright tooth on it. */
    box: struck(880, [[1, 1, 2], [1.0025, 0.35, 1.7], [3.01, 0.13, 0.7], [6.27, 0.42, 0.32], [6.32, 0.16, 0.26], [17.55, 0.08, 0.06]], 0.2, 0.004),
    celesta: struck(587, [[1, 1, 2.4], [1.002, 0.3, 2.1], [2.76, 0.3, 0.8], [5.4, 0.18, 0.34], [8.93, 0.08, 0.12]], 0.1, 0.009),
    harp: struck(220, Array.from({ length: 13 }, (_, i): Mode => {
      const k = i + 1;
      return [k * Math.sqrt(1 + 0.00025 * k * k), Math.sin(k * Math.PI * 0.29) / k, 2.8 / (1 + 0.28 * i)];
    }), 0.05, 0.01),
    /** Bronze, with its minor third held back so that it can sit in a major chord. */
    bell: struck(220, [
      [0.5, 0.55, 5], [1, 0.8, 3.8], [1.003, 0.4, 3.5], [1.2, 0.28, 2.2], [1.5, 0.25, 1.8], [2, 0.8, 2], [2.52, 0.2, 0.9],
      [3.01, 0.35, 0.7], [4.17, 0.3, 0.4], [5.43, 0.2, 0.22], [6.8, 0.12, 0.1],
    ], 0.2, 0.005),
    iron: struck(260, [
      [1, 0.8, 1.1], [1.009, 0.6, 1], [2.756, 0.9, 0.7], [2.8, 0.5, 0.6], [5.404, 0.6, 0.35], [8.933, 0.4, 0.15], [13.34, 0.25, 0.07],
    ], 0.5, 0.007),
    /** One tooth of a big wheel: wood on iron. */
    cog: struck(180, [[1, 1, 0.12], [2.7, 0.8, 0.08], [5.1, 0.5, 0.05], [9.3, 0.3, 0.03], [14, 0.2, 0.02]], 0.6, 0.012),
    wood: struck(400, [[1, 1, 0.13], [2.57, 0.4, 0.07], [4.9, 0.2, 0.04]], 0.25, 0.006),
    drum: thump(58, 1, 0.9, 0.17, 2),
    /** A building meeting the floor. */
    thud: thump(78, 0.42, 1.2, 0.07, 3.4),
    harmonica: bowed(440, 4, finger),
    strings: bowed(110, 4, strings),
    sand: { ...scatter(speck, 1.6, 7000, 0.5, 1.5, Math.random), loop: true },
    shards: scatter(glass, 1.5, 110, 0.7, 3.2, () => 0.8 * Math.random() ** 2.4),
    rubble: scatter(stone, 1.1, 46, 0.3, 1.5, () => 0.85 * Math.random() ** 1.6),
    chain: scatter(link, 1.5, 44, 0.7, 1.3, () => 0.92 * Math.random()),
    paper: scatter(fold, 1, 46, 0.6, 1.8, () => 0.45 * (Math.random() + Math.random())),
  };
}

// ---- notes ----

const SCALE = [0, 2, 4, 5, 7, 9, 11] as const;
const PENTA = [0, 1, 2, 4, 5] as const;
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Frequency of a step of the major scale; step 0 is the tonic near middle D. By day the tonic is home, by night the sixth below it is. */
const hz = (step: number, k = key) => 440 * 2 ** ((62 + k + 12 * Math.floor(step / 7) + SCALE[mod(step, 7)]! - 69) / 12);
/** The n-th step without the two that rub, for notes that pile up. */
const penta = (n: number) => 7 * Math.floor(n / 5) + PENTA[mod(n, 5)]!;

/**
 * The tune of the hourglass falls in three handfuls, like sand. Turned over, it climbs:
 * that is what the lamps play as the city lights up.
 */
const MOTIF = [[14, 13, 11, 9], [12, 11, 9, 8], [10, 9, 7, 4]] as const;
const TURNED = MOTIF.map((cell) => cell.map((step) => 13 - step));
/** When the four notes of a handful fall, in eighths of its two 6/8 bars. */
const FALL = [0, 3, 5, 6] as const;

// ---- voices ----

interface Shape {
  /** Seconds after the desk's `t`. */
  at?: number;
  /** Seconds until the voice is 60 dB down and stops. */
  len: number;
  vol: number;
  rise?: number;
  /** Seconds after the start when the decay begins; defaults to the end of the rise. */
  hold?: number;
  /** How much goes to the hall, relative to the dry sound. */
  send?: number;
  /** Replaces the desk's dry output. */
  into?: AudioNode;
}

/** Starts one-shot voices into a pair of outputs and takes them apart when they end. */
class Desk {
  /** Moment the current cue or step begins, on the audio clock. */
  t = 0;
  /** Scales everything the current cue plays. */
  level = 1;
  /** Voices started or scheduled that have not ended yet. */
  live = 0;
  constructor(readonly ctx: AudioContext, readonly dry: AudioNode, readonly wet: AudioNode) {}

  /** Started head -> filter (if any) -> envelope -> dry, and hall through a send. */
  private run(head: AudioScheduledSourceNode, s: Shape, filter?: AudioNode) {
    const t = this.start(s), rise = s.rise ?? 0.002, hold = Math.max(rise, s.hold ?? 0);
    const env = this.ctx.createGain(), nodes: AudioNode[] = [head, env];
    env.gain.value = 0; // `t` can fall between two samples, and the head may be one sample ahead of the ramp
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(s.vol * this.level, t + rise);
    env.gain.setTargetAtTime(0, t + hold, (s.len - hold) / 6.9);
    if (filter) {
      head.connect(filter).connect(env);
      nodes.push(filter);
    } else head.connect(env);
    env.connect(s.into ?? this.dry);
    if (s.send) {
      const send = this.ctx.createGain();
      send.gain.value = s.send;
      env.connect(send).connect(this.wet);
      nodes.push(send);
    }
    head.stop(t + s.len);
    this.live++;
    head.onended = () => {
      this.live--;
      for (const n of nodes) n.disconnect();
    };
  }

  private start(s: Shape) {
    return this.t + (s.at ?? 0);
  }

  /** Slides `p` from one value to another. */
  private slide(p: AudioParam, from: number, to: number | undefined, s: Shape, over = s.len) {
    const t = this.start(s);
    p.setValueAtTime(from, t);
    if (to) p.exponentialRampToValueAtTime(to, t + over);
  }

  /** Hits, plucks or bows one of the kit's objects, tuned to `f` Hz. */
  strike(what: Sample, s: Shape & { f?: number; to?: number; over?: number }) {
    const src = this.ctx.createBufferSource();
    src.buffer = what.buf;
    this.slide(src.playbackRate, (s.f ?? what.f) / what.f, s.to && s.to / what.f, s, s.over);
    src.loop = !!what.loop;
    src.start(this.start(s), what.loop ? Math.random() * what.buf.duration : 0);
    this.run(src, s);
  }

  /** Several steps of the scale at once, sharing `vol`. */
  chord(what: Sample, steps: readonly number[], s: Shape) {
    for (const step of steps) this.strike(what, { ...s, f: hz(step), vol: s.vol / Math.sqrt(steps.length) });
  }

  /** Steps of the scale one after another, `gap` seconds apart. */
  roll(what: Sample, steps: readonly number[], gap: number, s: Shape) {
    steps.forEach((step, i) => this.strike(what, { ...s, f: hz(step), at: (s.at ?? 0) + i * gap }));
  }

  /** Sine that falls: the weight under an impact. `over` is how long the fall takes. */
  sub(s: Shape & { f: number; to: number; over?: number }) {
    const o = this.ctx.createOscillator();
    this.slide(o.frequency, s.f, s.to, s, s.over);
    o.start(this.start(s));
    this.run(o, s);
  }

  /** Filtered noise, or something else that hisses, whose colour moves from `f` to `to`. */
  air(s: Shape & { f: number; to: number; over?: number; q?: number; type?: BiquadFilterType; of?: AudioBuffer }) {
    const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter();
    src.buffer = s.of ?? noise;
    src.loop = true;
    filter.type = s.type ?? "bandpass";
    filter.Q.value = s.q ?? 0.8;
    this.slide(filter.frequency, s.f, s.to, s, s.over);
    src.start(this.start(s), Math.random() * src.buffer.duration); // no two bursts alike
    this.run(src, s, filter);
  }
}

// ---- cues ----

const MAX_VOICES = 150;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const jitter = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** Wraps a cue so that it is silent when it must be, and so that a crowd of the same cue is a crowd and not a wall. */
const cue = <A extends unknown[]>(play: (d: Desk, ...args: A) => void) => {
  let last = 0, load = 0;
  return (...args: A) => {
    if (!ctx || !allowed || !wantSfx || hidden || cues.live > MAX_VOICES) return;
    const t = ctx.currentTime;
    load = load * Math.exp((last - t) / 0.25) + 1;
    last = t;
    cues.level = 1 / Math.sqrt(load);
    cues.t = t + 0.003; // a block of headroom, so that attacks are not cut in half
    play(cues, ...args);
  };
};

/** Pushes the music down to `depth` for some seconds. */
function duck(d: Desk, depth: number, seconds: number, back = 0.4) {
  for (const g of [stage.dry, stage.wet]) {
    g.gain.cancelScheduledValues(d.t);
    g.gain.setTargetAtTime(depth, d.t, 0.05);
    g.gain.setTargetAtTime(1, d.t + seconds, back);
  }
}

/** Where a bell tower of each size rings; the bronze is at home on these two notes. */
const BELLS = [9, 5, 2, -2, -9] as const;

/** What a building sounds like when it settles. `deep` lowers the pitch and `size` is 0..1 as it grows. */
const SETTLE: Record<Kind, (d: Desk, lv: number, size: number, deep: number) => void> = {
  house(d, _, size, deep) {
    for (const at of [0, 0.055]) d.strike(kit.stone, { f: 300 * deep * jitter(0.06), at, len: 0.16 + 0.1 * size, vol: 0.4 - at * 3, send: 0.2 });
    d.strike(kit.wood, { f: 420 * deep, at: 0.1, len: 0.14, vol: 0.3, send: 0.3 });
    d.strike(kit.harp, { f: hz(4), at: 0.1, len: 1.1, vol: 0.16, send: 0.6 });
  },
  bell(d, lv, size) {
    d.strike(kit.wood, { f: 260, len: 0.1, vol: 0.2 });
    d.strike(kit.bell, { f: hz(BELLS[lv - 1]!), at: 0.03, len: 1.4 + 1.8 * size, vol: 0.32 + 0.1 * size, send: 0.7 });
  },
  garden(d, _, size, deep) {
    d.strike(kit.paper, { f: 800 * deep, len: 0.5 + 0.3 * size, vol: 0.2, rise: 0.05, send: 0.4 });
    d.strike(kit.wood, { f: 230 * deep, len: 0.13, vol: 0.28, send: 0.2 });
    d.roll(kit.harp, [2, 4, 7, 9].slice(0, 3 + Math.round(size)), 0.075, { at: 0.04, len: 1.3, vol: 0.17, send: 0.7 });
  },
  lamp(d, _, size) {
    d.strike(kit.glass, { f: hz(21 - 4 * Math.round(size)), len: 0.7, vol: 0.13, send: 0.9 });
    d.air({ f: 500, to: 1900, at: 0.09, len: 0.3 + 0.2 * size, vol: 0.32, rise: 0.05, q: 1.3, send: 0.3 }); // the flame catches
    d.roll(kit.celesta, [4, 11], 0.09, { at: 0.09, len: 1.4 + size, vol: 0.2, send: 0.8 });
  },
  anchor(d, _, size, deep) {
    d.strike(kit.chain, { f: 800 * deep, len: 0.55 + 0.35 * size, vol: 0.34, send: 0.35 });
    d.strike(kit.iron, { f: 210 * deep, at: 0.06, len: 0.7 + 0.5 * size, vol: 0.26, send: 0.5 });
    d.sub({ f: 110, to: 48 * deep + 14, over: 0.12, at: 0.06, len: 0.35 + 0.3 * size, vol: 0.45 });
  },
  mirror(d, _, size) {
    d.roll(kit.glass, [14, 18, 16, 21], 0.05, { len: 0.6, vol: 0.12, send: 1 });
    d.strike(kit.harmonica, { f: hz(9 - 7 * Math.round(size)), len: 1.1 + 0.6 * size, vol: 0.15, rise: 0.14, hold: 0.25, send: 1 });
  },
  stone(d, _, size, deep) {
    d.air({ f: 420 * deep, to: 170, len: 0.24, vol: 0.9, rise: 0.12, q: 1.6, send: 0.2 }); // it is dragged the last inch
    d.strike(kit.stone, { f: 130 * deep, at: 0.13, len: 0.3 + 0.2 * size, vol: 0.7, send: 0.5 });
    d.sub({ f: 95, to: 40, over: 0.14, at: 0.13, len: 0.45 + 0.4 * size, vol: 0.6 });
    d.strike(kit.harp, { f: hz(-7), at: 0.14, len: 1.6, vol: 0.2, send: 0.6 });
  },
  mill(d, lv, size, deep) {
    for (let i = 0; i < 3; i++) d.air({ f: 900 * deep, to: 260, at: i * (0.12 + 0.05 * size), len: 0.13 + 0.05 * size, vol: 0.7 - i * 0.18, rise: 0.03, q: 0.9, send: 0.2 });
    for (let i = 0; i < 4 + lv; i++) d.strike(kit.wood, { f: (i % 2 ? 520 : 610) * deep, at: 0.05 + i * 0.05, len: 0.07, vol: 0.2 * 0.88 ** i, send: 0.3 });
    d.strike(kit.harp, { f: hz(1), at: 0.05, len: 1.1, vol: 0.15, send: 0.6 });
  },
};

export const sfx = {
  over: cue((d) => d.strike(kit.wood, { f: 950 * jitter(0.05), len: 0.04, vol: 0.1 })),
  pick: cue((d) => {
    d.strike(kit.wood, { f: 700 * jitter(0.03), len: 0.07, vol: 0.18 });
    d.strike(kit.box, { f: hz(11), len: 0.5, vol: 0.09, send: 0.6 });
  }),
  drop: cue((d) => {
    d.strike(kit.wood, { f: 380 * jitter(0.03), len: 0.12, vol: 0.24, send: 0.2 });
    d.strike(kit.box, { f: hz(7), len: 0.4, vol: 0.07, send: 0.6 });
  }),
  /** A wheel that will not turn. */
  nope: cue((d) => {
    for (const at of [0, 0.09]) {
      d.strike(kit.cog, { f: at ? 118 : 136, at, len: 0.13, vol: 0.3, send: 0.15 });
      d.strike(kit.harp, { f: hz(at ? -5 : -4), at, len: 0.22, vol: 0.2 });
    }
  }),
  click: cue((d) => {
    d.strike(kit.cog, { f: 420 * jitter(0.03), len: 0.05, vol: 0.2 });
    d.strike(kit.box, { f: hz(14), len: 0.3, vol: 0.05, send: 0.5 });
  }),
  page: cue((d) => {
    d.air({ f: 1300, to: 4200, len: 0.24, vol: 0.4, rise: 0.09, q: 0.9, send: 0.2 });
    d.strike(kit.paper, { f: 1250, len: 0.22, vol: 0.11, rise: 0.04 });
  }),

  /** A building settles on its spot. */
  build: cue((d, kind: Kind, lv: number) => {
    const at = clamp(Math.round(lv), 1, 5), size = (at - 1) / 4;
    d.strike(kit.thud, { f: 92 - 34 * size, len: 0.2 + 0.22 * size, vol: 0.26 + 0.34 * size, send: 0.15 + 0.2 * size });
    SETTLE[kind](d, at, size, 2 ** (-1.1 * size));
  }),
  raze: cue((d) => {
    d.strike(kit.wood, { f: 190, to: 120, len: 0.16, vol: 0.4, send: 0.2 });
    d.strike(kit.rubble, { f: 270, at: 0.03, len: 0.95, vol: 0.5, hold: 0.25, send: 0.35 });
    d.air({ f: 1200, to: 280, at: 0.04, len: 0.7, vol: 0.5, rise: 0.05, send: 0.3 });
    d.strike(kit.thud, { f: 70, at: 0.12, len: 0.35, vol: 0.4 });
  }),
  grain: cue((d) => {
    d.air({ of: kit.sand.buf, f: 3600, to: 6400, len: 0.5, vol: 0.55, rise: 0.05, hold: 0.16, q: 0.6, send: 0.25 });
    for (let i = 0; i < 3; i++) d.strike(kit.glass, { f: 3300 * jitter(0.25), at: 0.05 + Math.random() * 0.25, len: 0.08, vol: 0.03, send: 0.8 });
  }),
  /** One grain, one breath in, and the music stops where it stands. */
  hush: cue((d) => {
    duck(d, 0.08, 0.6);
    d.strike(kit.glass, { f: hz(23), len: 0.5, vol: 0.09, send: 1.2 });
    d.strike(kit.cog, { f: 300, len: 0.05, vol: 0.12 });
    d.air({ f: 420, to: 1700, len: 0.5, vol: 0.16, rise: 0.4, hold: 0.42, q: 1.6 });
    d.strike(kit.harmonica, { f: hz(12), len: 0.55, vol: 0.05, rise: 0.4, hold: 0.42, send: 0.5 });
  }),

  /** The whole glass turns over in 1.7 s. Everything leans into 1.15 s, when the city lets go. */
  turn: cue((d) => {
    const go = 1.15, home = 1.62;
    duck(d, 0.25, 1.9, 0.8);
    // The latch.
    d.strike(kit.iron, { f: 96, len: 0.9, vol: 0.34, send: 0.6 });
    d.strike(kit.drum, { f: 50, len: 0.6, vol: 0.45, send: 0.4 });
    // One tooth per equal share of the turn, so the ratchet hurries and slows as the glass does.
    for (let i = 0; i < 17; i++) {
      const at = 0.08 + 1.5 * (0.5 - Math.sin(Math.asin(1 - i / 8) / 3));
      d.strike(kit.cog, { f: (i % 2 ? 92 : 108) * jitter(0.03), at, len: 0.13, vol: 0.34, send: i % 4 ? 0 : 0.6 });
    }
    d.strike(kit.chain, { f: 480, to: 760, len: 1.5, vol: 0.3, rise: 0.25, hold: 1.1, send: 0.35 });
    // The groan of the axle.
    d.strike(kit.strings, { f: 37, to: 52, len: 1.7, vol: 0.5, rise: 0.5, hold: go, send: 0.4 });
    d.strike(kit.strings, { f: 38.6, to: 49, len: 1.7, vol: 0.4, rise: 0.7, hold: go, send: 0.4 });
    d.strike(kit.iron, { f: 58, to: 82, len: 1.2, vol: 0.28, rise: 0.35, send: 0.7 });
    // The rush: air and all the sand at once.
    d.air({ f: 160, to: 2300, over: go, len: go + 0.4, vol: 2.2, rise: go, q: 0.8, send: 0.35 });
    d.air({ of: kit.sand.buf, f: 1500, to: 5200, over: go, len: go + 0.5, vol: 0.8, rise: go, send: 0.3 });
    d.chord(kit.harmonica, [2, 5, 9], { len: go + 0.5, vol: 0.22, rise: go, send: 1 });
    d.sub({ f: 86, to: 28, over: 0.4, at: go, len: 0.8, vol: 0.9 });
    // It locks home.
    d.strike(kit.iron, { f: 74, at: home, len: 1.1, vol: 0.32, send: 0.8 });
    d.strike(kit.drum, { f: 44, at: home, len: 0.9, vol: 0.55, send: 0.7 });
  }),
  slip: cue((d) => {
    d.strike(kit.rubble, { f: 420, len: 0.4, vol: 0.24, send: 0.3 });
    d.air({ f: 1500, to: 380, len: 0.5, vol: 0.55, rise: 0.1, q: 1.3, send: 0.3 });
    d.strike(kit.strings, { f: hz(-2), to: hz(-9), len: 0.5, vol: 0.18, rise: 0.05, send: 0.5 });
  }),
  /** One building lands. In a crowd only the floor itself is heard. */
  land: cue((d, cells: number, weight: number) => {
    const w = clamp(weight, 0, 1), far = Math.min(1, cells / 8), hit = 0.4 + 0.35 * w + 0.25 * far;
    d.strike(kit.thud, { f: (104 - 46 * w) * jitter(0.08), len: 0.2 + 0.2 * w, vol: hit });
    if (d.level < 0.4) return;
    d.strike(kit.stone, { f: (360 - 170 * w) * jitter(0.12), len: 0.15, vol: 0.5 * hit, send: 0.3 });
    if (w > 0.5) d.sub({ f: 90, to: 36, over: 0.12, len: 0.4 + 0.3 * w, vol: 0.5 * w });
  }),
  /** Brass frame, glass and brick. */
  smash: cue((d, lv: number) => {
    const size = clamp((lv - 1) / 4, 0, 1), deep = 2 ** (-0.8 * size);
    d.air({ f: 5200, to: 1400, len: 0.07 + 0.08 * size, vol: 0.9 + 0.5 * size, rise: 0.001, send: 0.3 });
    d.strike(kit.shards, { f: 1400 * deep * jitter(0.12), len: 0.9 + 0.5 * size, vol: 0.55, hold: 0.2, send: 0.5 });
    if (d.level < 0.4) return;
    d.strike(kit.iron, { f: 330 * deep * jitter(0.1), to: 290 * deep, len: 0.5 + 0.4 * size, vol: 0.3, send: 0.5 });
    d.strike(kit.rubble, { f: 300 * deep * jitter(0.1), at: 0.02, len: 0.7 + 0.35 * size, vol: 0.5, hold: 0.15, send: 0.3 });
    d.strike(kit.thud, { f: 84 - 30 * size, len: 0.3 + 0.12 * size, vol: 0.5 + 0.3 * size, send: 0.2 });
  }),
  /** A bell tower rings from the fall, once per cell; only the last stroke is left to ring out. */
  ring: cue((d, cells: number, lv: number) => {
    const at = clamp(Math.round(lv), 1, 5), strokes = clamp(Math.round(cells), 1, 12), f = hz(BELLS[at - 1]!), long = 1.2 + 0.55 * at;
    for (let i = 0; i < strokes; i++) {
      const last = i === strokes - 1;
      d.strike(kit.bell, { f: f * jitter(0.0015), at: i * 0.09, len: last ? long : 0.55, vol: last ? 0.42 : 0.2 + (0.12 * i) / strokes, send: last ? 1 : 0.4 });
    }
  }),
  /** Equal buildings become a larger one: wheels engage and a chord opens, higher with every link of the chain. */
  fuse: cue((d, lv: number, chain: number, night: boolean) => {
    const from = clamp(Math.round(chain) - 1, 0, 8), size = clamp((lv - 1) / 4, 0, 1), count = 3 + Math.round(2 * size), base = 5 - Math.round(4 * size) + from;
    const climb = Array.from({ length: count }, (_, i) => penta(base + [0, 2, 3, 5, 7][i]!));
    for (let i = 0; i < 3; i++) d.strike(kit.cog, { f: 260 + 70 * i, at: i * 0.035, len: 0.07, vol: 0.2 });
    d.roll(kit.celesta, climb, 0.065, { at: 0.03, len: 1.3 + 0.8 * size, vol: 0.24, send: 0.7 });
    d.chord(kit.harmonica, [climb[0]!, climb[2]!], { len: 0.9 + 0.6 * size, vol: 0.2, rise: 0.1, hold: 0.3, send: 0.9 });
    d.strike(kit.thud, { f: 82 - 26 * size, at: 0.03, len: 0.35, vol: 0.3 + 0.25 * size, send: 0.2 });
    if (!night) return;
    d.strike(kit.bell, { f: hz(penta(from)), at: 0.05, len: 2.2 + size, vol: 0.28 + 0.1 * size, send: 1 });
    d.chord(kit.strings, [penta(from) - 7, penta(from + 2) - 7], { len: 1.5 + 0.7 * size, vol: 0.3, rise: 0.12, hold: 0.5, send: 0.7 });
    d.sub({ f: 98, to: 41, over: 0.2, at: 0.03, len: 0.7 + 0.4 * size, vol: 0.4 + 0.25 * size });
    d.air({ f: 1800, to: 6500, len: 0.8, vol: 0.2, rise: 0.25, q: 1.2, send: 0.8 });
  }),
  /** Light is drawn in from everywhere; the note it climbs to is left for the blow itself. */
  charge: cue((d, lv: number) => {
    const last = lv > 4, len = last ? 1.35 : 0.72;
    duck(d, last ? 0.12 : 0.35, len, 0.5);
    d.air({ f: 260, to: 5200, over: len, len: len + 0.08, vol: last ? 1 : 0.6, rise: len, q: 1.6, send: 0.7 });
    d.chord(kit.harmonica, last ? [-7, 0, 2, 4] : [0, 4], { len: len + 0.3, vol: 0.3, rise: len, send: 1 });
    d.strike(kit.strings, { f: hz(-14), to: hz(-7), over: len, len: len + 0.2, vol: 0.5, rise: len * 0.9, send: 0.6 });
    for (let i = 0; i < (last ? 22 : 11); i++) d.strike(kit.box, { f: hz(penta(i % 11)), at: len * (1 - (1 - i / (last ? 22 : 11)) ** 1.8), len: 0.6, vol: 0.05 + 0.006 * i, send: 1 });
  }),
  /** A house of the two greatest sizes stands. */
  grand: cue((d, lv: number) => {
    const last = lv > 4, k = last ? 1 : 0.65;
    d.sub({ f: 120, to: 26, over: 0.5, len: 1.7 * k, vol: 0.95 * k });
    d.strike(kit.drum, { f: 46, len: 1.3, vol: 0.7 * k, send: 0.9 });
    d.air({ f: 6500, to: 900, len: 0.9 * k, vol: 0.8 * k, rise: 0.002, send: 0.8 });
    d.chord(kit.strings, last ? [-14, -7, -3, 0, 2, 4, 7] : [-7, 0, 2, 4], { len: 3.6 * k, vol: 0.8 * k, rise: 0.06, hold: 1.4 * k, send: 0.9 });
    d.chord(kit.harmonica, [4, 7, 9, 11], { at: 0.05, len: 3.8 * k, vol: 0.36 * k, rise: 0.2, hold: 1.5 * k, send: 1.1 });
    (last ? [0, 4, 7, 11] : [0, 7]).forEach((step, i) => d.strike(kit.bell, { f: hz(step), at: i * 0.13, len: 3.6, vol: 0.3 - 0.04 * i, send: 1.1 }));
    d.roll(kit.celesta, [7, 9, 11, 14, 16, 18, 21], 0.055, { at: 0.12, len: 1.9, vol: 0.2 * k, send: 1 });
    if (last) d.roll(kit.harp, [0, 2, 4, 7, 9, 11, 14, 16, 18], 0.07, { at: 0.5, len: 2.2, vol: 0.2, send: 0.9 });
  }),
  /** The night grows more splendid by a step; every step stands higher than the one before. */
  ascend: cue((d, n: number) => {
    const at = clamp(n, 2, 5), base = (at - 2) * 2;
    lampsUntil = d.t + 2.5;
    d.air({ f: 900, to: 7600, len: 0.8, vol: 0.4 + 0.1 * at, rise: 0.22, q: 1.1, send: 0.9 });
    d.sub({ f: 105, to: 38, over: 0.3, len: 1.1, vol: 0.4 + 0.1 * at });
    d.chord(kit.strings, [base - 7, base - 3, base, base + 2, base + 4], { len: 2 + 0.3 * at, vol: 0.55 + 0.06 * at, rise: 0.08, hold: 1, send: 0.8 });
    d.roll(kit.celesta, [0, 2, 4, 7, 9].map((s) => s + base), 0.05, { len: 1.8, vol: 0.24, send: 0.9 });
    d.strike(kit.bell, { f: hz(base + 7), at: 0.08, len: 3, vol: 0.26, send: 1.1 });
    if (at > 3) d.strike(kit.drum, { f: 50, len: 1, vol: 0.5, send: 0.9 });
    // Rockets, far off.
    for (let i = 0; i < (at - 2) * 4; i++) d.strike(kit.drum, { f: 90 * jitter(0.3), at: 0.35 + i * 0.17 * jitter(0.3), len: 0.4, vol: 0.12, send: 1.2 });
  }),
  /** Everything holds its breath before the one light that will change the night. */
  breath: cue((d) => {
    duck(d, 0.2, 0.5, 0.4);
    d.air({ f: 420, to: 2600, over: 0.42, len: 0.46, vol: 0.5, rise: 0.4, q: 1.8, send: 0.5 });
    d.strike(kit.harmonica, { f: hz(9), len: 0.6, vol: 0.12, rise: 0.38, send: 1 });
  }),
  /** Each omen has a voice of its own. */
  omen: cue((d, id: OmenId) => {
    duck(d, 0.25, 2, 1);
    d.strike(kit.bell, { f: hz(-9), len: 3.6, vol: 0.34, send: 1.2 });
    switch (id) {
      case "drought":
        d.air({ of: kit.sand.buf, f: 2600, to: 5800, len: 3, vol: 1, rise: 0.9, hold: 1.4, send: 0.5 });
        d.air({ f: 320, to: 900, len: 2.8, vol: 0.6, rise: 1.1, hold: 1.3, q: 2.2, send: 0.5 });
        break;
      case "quake":
        d.sub({ f: 48, to: 27, over: 1.6, len: 2.2, vol: 1 });
        d.strike(kit.rubble, { f: 190, len: 1.9, vol: 0.7, hold: 0.8, send: 0.5 });
        d.strike(kit.stone, { f: 240, at: 0.12, len: 0.4, vol: 0.5, send: 0.5 });
        break;
      case "fog":
        d.air({ f: 260, to: 520, len: 3.4, vol: 0.8, rise: 1.4, hold: 1.8, q: 1.2, send: 1 });
        d.chord(kit.harmonica, [-7, -5, -2], { len: 3.2, vol: 0.24, rise: 1, hold: 1.4, send: 1.3 });
        break;
      case "twice":
        d.strike(kit.bell, { f: hz(0), at: 0.35, len: 2.6, vol: 0.28, send: 1 });
        d.strike(kit.bell, { f: hz(-3), at: 0.7, len: 2.8, vol: 0.28, send: 1 });
        for (let i = 0; i < 10; i++) d.strike(kit.cog, { f: i % 2 ? 150 : 190, at: 0.2 + i * 0.13, len: 0.09, vol: 0.2, send: 0.4 });
        break;
      case "envy":
        for (const rub of [1, 1.06, 1.5]) d.strike(kit.strings, { f: hz(-7) * rub, len: 2.8, vol: 0.26, rise: 0.7, hold: 1.3, send: 0.9 });
        break;
      case "hollow":
        d.sub({ f: 90, to: 24, over: 2, len: 2.6, vol: 0.8 });
        d.strike(kit.glass, { f: hz(9), to: hz(-5), over: 2.2, len: 2.6, vol: 0.18, rise: 0.4, send: 1.3 });
    }
  }),
  /** Someone small says hello. */
  chirp: cue((d, who: Job) => {
    const near = 1 + (Math.random() - 0.5) * 0.12;
    if (who === "cat") {
      d.strike(kit.harmonica, { f: 620 * near, to: 980 * near, over: 0.13, len: 0.16, vol: 0.12, rise: 0.03, hold: 0.12, send: 0.4 });
      return d.strike(kit.harmonica, { f: 980 * near, to: 560 * near, over: 0.3, at: 0.13, len: 0.34, vol: 0.13, rise: 0.01, hold: 0.2, send: 0.5 });
    }
    if (who === "dog") {
      for (const at of [0, 0.17]) d.strike(kit.harmonica, { f: 330 * near, to: 190 * near, over: 0.08, at, len: 0.11, vol: 0.2, rise: 0.006, hold: 0.05, send: 0.35 });
      return;
    }
    if (who === "rabbit") {
      for (const at of [0, 0.09, 0.2]) d.strike(kit.harmonica, { f: 1500 * near, to: 1950 * near, over: 0.05, at, len: 0.07, vol: 0.07, rise: 0.008, hold: 0.03, send: 0.5 });
      return;
    }
    const f = hz(penta(8 + Math.floor(Math.random() * 5)));
    d.strike(kit.harmonica, { f: f * 0.8, to: f * 1.3, over: 0.14, len: 0.2, vol: 0.13, rise: 0.02, hold: 0.1, send: 0.5 });
    d.strike(kit.box, { f: f * 2, at: 0.1, len: 0.6, vol: 0.08, send: 0.8 });
  }),
  /** Small voices going head over heels: whee. */
  tumble: cue((d) => {
    for (let i = 0; i < 11; i++) {
      const f = hz(penta(9 + Math.floor(Math.random() * 6)));
      d.strike(kit.harmonica, { f, to: f * 0.42, over: 0.55, at: Math.random() * 0.6, len: 0.6, vol: 0.05, rise: 0.05, hold: 0.3, send: 0.7 });
    }
  }),
  umbrella: cue((d) => {
    d.strike(kit.paper, { len: 1, vol: 0.45, hold: 0.7, send: 0.35 });
    d.strike(kit.paper, { f: 1900, at: 0.08, len: 0.7, vol: 0.2, send: 0.5 });
    d.roll(kit.box, [9, 11, 12, 14, 16, 18], 0.075, { at: 0.12, len: 0.8, vol: 0.08, send: 1 });
  }),

  /**
   * The i-th of n buildings lights up. Every night begins with the same climb and a bigger city
   * gets further; whatever the count, the last lamp is home.
   */
  lamp: cue((d, i: number, n: number, big: number) => {
    const b = clamp(big, 0, 1), last = i >= n - 1, round = Math.min(3, Math.floor(i / 12));
    const climb = TURNED[Math.floor(i / 4) % 3]![i % 4]! + [0, 3, 7, 10][round]!, step = last ? 7 * Math.ceil(climb / 7) : climb;
    const far = Math.min(1, i / Math.max(8, n - 1));
    lampsUntil = d.t + 2.5;
    d.strike(kit.celesta, { f: hz(step), len: 1.3 + 0.9 * b, vol: 0.3 + 0.14 * far + 0.1 * b, send: 0.8 });
    d.strike(kit.glass, { f: hz(step + 14), len: 0.35, vol: 0.05, send: 1 });
    if (b > 0.35) d.strike(kit.harp, { f: hz(step - 7), len: 1.4, vol: 0.26 * b, send: 0.6 });
    if (last) {
      d.level = 1;
      d.strike(kit.bell, { f: hz(step), at: 0.02, len: 2.8, vol: 0.18, send: 1 });
      d.chord(kit.harmonica, [2, 4, 7], { len: 2.4, vol: 0.2, rise: 0.25, hold: 0.8, send: 1 });
    }
  }),
  /** The night's sixth finally opens into the major. */
  goal: cue((d) => {
    lampsUntil = d.t + 2.5;
    d.chord(kit.strings, [-7, -3, 0, 2], { len: 2.8, vol: 0.62, rise: 0.45, hold: 1.2, send: 0.7 });
    d.chord(kit.harmonica, [4, 7, 9], { len: 2.8, vol: 0.28, rise: 0.5, hold: 1.2, send: 1 });
    d.roll(kit.harp, [0, 2, 4, 7, 9, 11, 14], 0.06, { len: 2, vol: 0.2, send: 0.8 });
    d.strike(kit.bell, { f: hz(0), at: 0.42, len: 3, vol: 0.28, send: 1 });
    d.sub({ f: hz(-14), to: hz(-14) * 0.99, len: 2, vol: 0.35, rise: 0.4, hold: 0.8 });
  }),
  dawn: cue((d) => {
    const up = 1.25;
    duck(d, 0.4, 2, 0.8);
    d.chord(kit.strings, [-7, -3, 2, 4], { len: 3.4, vol: 0.75, rise: up, hold: 1.8, send: 0.8 });
    d.chord(kit.harmonica, [7, 9, 11, 14], { at: 0.3, len: 3.2, vol: 0.34, rise: up, hold: 1.7, send: 1 });
    d.air({ f: 500, to: 7000, over: 2, len: 2.8, vol: 0.4, rise: up, q: 0.7, send: 0.7 });
    for (let i = 0; i < 15; i++) d.strike(kit.harp, { f: hz(penta(i - 2)), at: up * Math.sqrt(i / 14), len: 1.8, vol: 0.13 + 0.005 * i, send: 0.7 });
    d.strike(kit.bell, { f: hz(0), at: up, len: 3.4, vol: 0.34, send: 1 });
    d.strike(kit.drum, { f: 52, at: up, len: 1, vol: 0.4, send: 0.8 });
    d.roll(kit.box, [14, 16, 18, 21], 0.16, { at: up, len: 1.6, vol: 0.18, send: 1 });
  }),

  /** A split that runs, and a tone that belongs to no key. Each one is lower and runs further. */
  crack: cue((d, n: number) => {
    const deep = clamp(n, 1, 3), f = 2650 / deep ** 0.35;
    duck(d, 0.15, 0.7 + 0.3 * deep, 0.7);
    d.air({ f: 7000, to: 2400, len: 0.06, vol: 2.6, rise: 0.0006, q: 0.5, send: 0.7 });
    d.strike(kit.stone, { f: 900, len: 0.07, vol: 0.7 });
    d.strike(kit.glass, { f: 1900 / deep ** 0.3, len: 0.6, vol: 0.4, send: 1 });
    for (let i = 0; i < 4 + 4 * deep; i++) {
      d.strike(kit.glass, { f: 2900 * jitter(0.35), at: 0.05 + 0.5 * (i / (4 + 4 * deep)) ** 0.7 * jitter(0.2), len: 0.12, vol: 0.2 * 0.9 ** i, send: 0.8 });
    }
    for (const rub of [1, 1.052, 1.413]) d.strike(kit.harmonica, { f: f * rub, to: f * rub * 0.965, len: 1.6 + 0.3 * deep, vol: 0.09, rise: 0.02, hold: 0.3, send: 1.3 });
    d.sub({ f: 120, to: 34, over: 0.25, len: 0.5 + 0.25 * deep, vol: 0.4 + 0.15 * deep });
  }),
  /** The hourglass bursts. When the pieces have fallen, the music box tries its tune once more and does not finish. */
  shatter: cue((d) => {
    duck(d, 0.02, 4, 1);
    d.air({ f: 6000, to: 1200, len: 0.35, vol: 2.2, rise: 0.001, send: 0.6 });
    d.air({ f: 2200, to: 70, len: 1.6, vol: 1, type: "lowpass", rise: 0.004, send: 0.4 });
    d.strike(kit.shards, { f: 800, len: 1.9, vol: 0.8, hold: 0.7, send: 0.7 });
    d.strike(kit.shards, { f: 1500, at: 0.09, len: 1.4, vol: 0.6, hold: 0.4, send: 0.8 });
    d.strike(kit.rubble, { f: 210, at: 0.12, len: 1.5, vol: 0.55, hold: 0.5, send: 0.5 });
    d.sub({ f: 105, to: 25, over: 0.7, len: 1.9, vol: 1 });
    d.strike(kit.drum, { f: 42, len: 1.2, vol: 0.6, send: 0.8 });
    for (const rub of [1, 1.06, 1.42]) d.strike(kit.harmonica, { f: 980 * rub, to: 610 * rub, over: 2, len: 2.4, vol: 0.12, rise: 0.02, hold: 0.5, send: 1 });
    d.air({ of: kit.sand.buf, f: 5200, to: 1600, at: 0.25, len: 3.6, vol: 0.6, rise: 0.4, hold: 1.4, send: 0.4 });
    [1.7, 2.35, 2.95, 3.75].forEach((at, i) => d.strike(kit.box, { f: hz(MOTIF[0][i]!) * 0.995, at, len: 2, vol: 0.24 - 0.035 * i, send: 1.2 }));
    d.chord(kit.strings, [-9, -5], { at: 1.8, len: 4, vol: 0.4, rise: 1.2, hold: 2, send: 0.9 });
    d.strike(kit.bell, { f: hz(-9), at: 2.95, len: 4, vol: 0.3, send: 1 });
  }),

  /** Law cards fan out over a chord that asks. */
  offer: cue((d) => {
    for (let i = 0; i < 3; i++) d.air({ f: 1100 + 250 * i, to: 3600, at: i * 0.11, len: 0.2, vol: 0.4, rise: 0.06, send: 0.3 });
    d.roll(kit.harp, [1, 4, 7, 10], 0.11, { len: 1.6, vol: 0.2, send: 0.8 });
    d.strike(kit.box, { f: hz(15), at: 0.44, len: 1.4, vol: 0.13, send: 1 });
  }),
  /** The seal comes down and the chord answers. */
  take: cue((d) => {
    d.strike(kit.thud, { f: 84, len: 0.3, vol: 0.42, send: 0.3 });
    d.strike(kit.cog, { f: 230, len: 0.1, vol: 0.28, send: 0.3 });
    d.roll(kit.celesta, [4, 7, 9, 14], 0.07, { at: 0.04, len: 1.8, vol: 0.2, send: 0.8 });
    d.strike(kit.bell, { f: hz(0), at: 0.04, len: 2, vol: 0.17, send: 0.9 });
  }),

  /** The small golden hourglass rises: wheels wake under it, and a chord opens that nobody has heard by day. */
  rise: cue((d) => {
    duck(d, 0.15, 1.8, 1);
    d.air({ f: 180, to: 3600, over: 1.45, len: 1.7, vol: 0.9, rise: 1.4, q: 1.1, send: 0.6 });
    for (let i = 0; i < 13; i++) d.strike(kit.cog, { f: (i % 2 ? 150 : 190) * (1 + i * 0.03), at: 1.4 * (1 - (1 - i / 13) ** 1.7), len: 0.1, vol: 0.2, send: 0.4 });
    d.chord(kit.strings, [-9, -5, -2], { len: 3.4, vol: 0.6, rise: 1.4, hold: 1.8, send: 0.8 });
    d.chord(kit.harmonica, [2, 5, 9], { at: 0.5, len: 3.2, vol: 0.3, rise: 1, hold: 1.5, send: 1.1 });
    d.roll(kit.harp, [-2, 0, 2, 5, 7, 9, 12, 14], 0.12, { at: 0.5, len: 2, vol: 0.18, send: 0.9 });
    d.strike(kit.bell, { f: hz(5), at: 1.5, len: 3.4, vol: 0.32, send: 1.1 });
    d.strike(kit.drum, { f: 50, at: 1.5, len: 1, vol: 0.5, send: 0.8 });
    for (const [i, step] of [16, 19, 21].entries()) d.strike(kit.glass, { f: hz(step), at: 1.5 + i * 0.09, len: 0.9, vol: 0.09, send: 1.2 });
  }),
  /** The flip is thrown. Under it lies a tone that strains upwards for as long as it turns. */
  spin: cue((d, rung: number, seconds: number) => {
    const len = seconds + 0.5, base = rung - 6;
    duck(d, 0.12, len, 0.8);
    d.strike(kit.iron, { f: 150, len: 0.8, vol: 0.26, send: 0.6 });
    d.air({ f: 2600, to: 260, over: seconds * 0.7, at: 0.3, len: seconds * 0.8, vol: 0.9, rise: 0.12, q: 0.9, send: 0.4 });
    d.air({ of: kit.sand.buf, f: 5200, to: 2200, over: seconds, at: 0.3, len, vol: 0.4, rise: 0.2, hold: seconds * 0.6, send: 0.3 });
    d.strike(kit.strings, { f: hz(base - 7), to: hz(base - 5), over: len, at: 0.3, len, vol: 0.34 + 0.04 * rung, rise: seconds * 0.7, hold: seconds, send: 0.6 });
    d.strike(kit.strings, { f: hz(base - 3), to: hz(base - 1), over: len, at: 0.3, len, vol: 0.26 + 0.04 * rung, rise: seconds * 0.8, hold: seconds, send: 0.7 });
    if (rung > 2) d.strike(kit.harmonica, { f: hz(base + 8), to: hz(base + 11), over: len, at: 0.3, len, vol: 0.08 + 0.02 * rung, rise: seconds * 0.9, hold: seconds, send: 1.1 });
  }),
  /** One tooth of the ratchet passes. `k` is how far the flip has come: the slower it turns, the heavier each one falls. */
  tooth: cue((d, k: number) => {
    d.strike(kit.cog, { f: (330 - 190 * k) * jitter(0.03), len: 0.07 + 0.09 * k, vol: 0.2 + 0.22 * k, send: 0.15 + 0.35 * k });
    if (k > 0.45) d.strike(kit.wood, { f: 900 - 300 * k, len: 0.05, vol: 0.1 + 0.1 * k, send: 0.5 });
  }),
  heart: cue((d, rung: number, k: number) => {
    d.level = 1;
    for (const [at, vol] of [[0, 1], [0.17 - 0.012 * rung, 0.65]] as const) {
      d.strike(kit.drum, { f: 44 + 5 * rung + 10 * k, at, len: 0.34, vol: (0.42 + 0.06 * rung + 0.22 * k) * vol, send: 0.25 });
      d.sub({ f: 74 + 9 * rung + 14 * k, to: 38, over: 0.1, at, len: 0.24, vol: (0.3 + 0.2 * k) * vol });
    }
  }),
  /** The ratchet catches, and for a moment there is nothing at all. */
  stop: cue((d) => {
    d.strike(kit.iron, { f: 118, len: 0.35, vol: 0.3, send: 0.5 });
    d.strike(kit.cog, { f: 120, len: 0.2, vol: 0.4, send: 0.4 });
  }),
  /** A flip won: the same call each time, a step higher in the key of the music, with more of the band behind it. */
  prize: cue((d, rung: number) => {
    const n = clamp(rung, 1, 5), base = penta(n - 1), last = n > 4;
    lampsUntil = d.t + 2;
    d.sub({ f: 110, to: 34, over: 0.35, len: 0.9 + 0.2 * n, vol: 0.45 + 0.1 * n });
    d.strike(kit.drum, { f: 50, len: 1, vol: 0.4 + 0.07 * n, send: 0.8 });
    d.air({ f: 1100, to: 8200, len: 0.7, vol: 0.35 + 0.1 * n, rise: 0.1, q: 1, send: 0.9 });
    d.roll(kit.celesta, [0, 2, 4, 7, 9, 11, 14].slice(0, 3 + n).map((s) => s + base), 0.06, { len: 1.7, vol: 0.26, send: 0.9 });
    d.chord(kit.strings, [base - 7, base - 3, base, base + 2, base + 4], { len: 1.7 + 0.35 * n, vol: 0.5 + 0.07 * n, rise: 0.05, hold: 0.8, send: 0.8 });
    d.strike(kit.bell, { f: hz(base + 7), at: 0.05, len: 3, vol: 0.28, send: 1.1 });
    // Coins of sand.
    for (let i = 0; i < 6 + n * 4; i++) d.strike(kit.glass, { f: hz(penta(9 + Math.floor(Math.random() * 7)) + base), at: 0.12 + Math.random() * (0.5 + 0.16 * n), len: 0.4, vol: 0.05, send: 1 });
    if (n > 2) d.chord(kit.harmonica, [base + 4, base + 7, base + 9], { at: 0.08, len: 2.6, vol: 0.32, rise: 0.15, hold: 1.1, send: 1.1 });
    for (let i = 0; i < (n - 1) * 3; i++) d.strike(kit.drum, { f: 90 * jitter(0.3), at: 0.35 + i * 0.15 * jitter(0.3), len: 0.4, vol: 0.13, send: 1.2 });
    if (!last) return;
    // The very top: every bell in the city, and the tune turned upwards.
    [0, 4, 7, 11, 14].forEach((step, i) => d.strike(kit.bell, { f: hz(step), at: 0.3 + i * 0.16, len: 3.6, vol: 0.28 - 0.02 * i, send: 1.1 }));
    TURNED.forEach((cell, c) => cell.forEach((step, i) => d.strike(kit.box, { f: hz(step + 7), at: 0.5 + c * 0.5 + i * 0.12, len: 1.6, vol: 0.2, send: 1 })));
    d.chord(kit.strings, [-14, -7, -3, 0, 2, 4, 7], { at: 0.5, len: 4, vol: 0.8, rise: 0.2, hold: 2, send: 0.9 });
  }),
  /** All of it gone at once. The music falls off its notes and lies there. */
  bust: cue((d) => {
    duck(d, 0.03, 2, 1.2);
    d.level = 1;
    d.air({ f: 6000, to: 900, len: 0.3, vol: 1.9, rise: 0.001, send: 0.6 });
    d.strike(kit.shards, { f: 1150, len: 1.6, vol: 0.75, hold: 0.4, send: 0.7 });
    d.strike(kit.iron, { f: 240, to: 130, over: 0.8, len: 1.4, vol: 0.4, send: 0.6 });
    d.sub({ f: 130, to: 24, over: 0.9, len: 1.8, vol: 1 });
    d.strike(kit.drum, { f: 40, len: 1.2, vol: 0.7, send: 0.8 });
    for (const rub of [1, 1.06, 1.414]) d.strike(kit.harmonica, { f: hz(6) * rub, to: hz(-3) * rub, over: 1.3, len: 1.8, vol: 0.13, rise: 0.02, hold: 0.5, send: 1 });
    for (const [i, step] of [4, 2, 1, -2].entries()) d.strike(kit.strings, { f: hz(step), to: hz(step - 2), over: 0.7, at: 0.25 + i * 0.22, len: 1.1, vol: 0.32, rise: 0.04, hold: 0.25, send: 0.7 });
    d.air({ of: kit.sand.buf, f: 5200, to: 1500, at: 0.15, len: 2, vol: 0.7, rise: 0.15, hold: 0.7, send: 0.4 });
  }),
  /** Sand that was meant for building runs out. */
  drain: cue((d) => {
    d.air({ of: kit.sand.buf, f: 4200, to: 1700, len: 2, vol: 1.2, rise: 0.1, hold: 1.2, send: 0.3 });
    d.strike(kit.strings, { f: hz(-4), to: hz(-9), over: 1.7, len: 1.9, vol: 0.3, rise: 0.2, hold: 1, send: 0.6 });
    for (let i = 0; i < 3; i++) d.strike(kit.drum, { f: 60 - 6 * i, at: 0.2 + i * 0.5, len: 0.5, vol: 0.4, send: 0.5 });
  }),
  /** What was won is safe: a warm chord, and a light that climbs through it. */
  star: cue((d, rung: number) => {
    duck(d, 0.3, 3, 1);
    d.chord(kit.strings, [-14, -7, -3, 0, 2], { len: 5, vol: 0.6, rise: 0.8, hold: 2.6, send: 0.8 });
    d.chord(kit.harmonica, [4, 7, 9], { at: 0.4, len: 4.4, vol: 0.24, rise: 1.1, hold: 2.2, send: 1.1 });
    for (let i = 0; i < 9 + rung; i++) d.strike(kit.box, { f: hz(penta(i + 2)), at: 0.75 + 1.15 * (i / (8 + rung)) ** 0.8, len: 1.1, vol: 0.07 + 0.005 * i, send: 1 });
  }),
  /** One more star stands in the sky. */
  twinkle: cue((d, rung: number) => {
    d.roll(kit.celesta, [14, 18, 21].slice(0, 1 + Math.ceil(rung / 2)), 0.11, { len: 2.6, vol: 0.24, send: 1.1 });
    d.strike(kit.glass, { f: hz(21), len: 1.2, vol: 0.12, send: 1.3 });
    d.strike(kit.bell, { f: hz(0), len: 3.4, vol: 0.18, send: 1 });
  }),
  secret: cue((d) => {
    duck(d, 0.4, 1.8, 0.6);
    d.air({ f: 700, to: 5000, len: 1, vol: 0.25, rise: 0.7, q: 2, send: 0.9 });
    d.roll(kit.box, [6, 7, 9, 11, 13, 16, 18], 0.13, { at: 0.1, len: 1.8, vol: 0.17, send: 1.1 });
    d.chord(kit.harmonica, [4, 6, 9], { at: 0.25, len: 2.8, vol: 0.3, rise: 0.8, hold: 1.3, send: 1.1 });
    d.strike(kit.bell, { f: hz(2), at: 0.9, len: 2.6, vol: 0.18, send: 1.1 });
  }),
  /** The whole tune, at last with an ending, over a bass that never leaves home. */
  win: cue((d) => {
    const bar = 1.3, home = 3 * bar;
    duck(d, 0.12, 6, 1.4);
    [...MOTIF.slice(0, 2), [10, 9, 8, 7]].forEach((cell, c) => cell.forEach((step, i) => {
      const at = c === 2 && i === 3 ? home : c * bar + (FALL[i]! * bar) / 12; // the last note waits for its chord
      d.strike(kit.box, { f: hz(step), at, len: 1.7, vol: 0.24, send: 0.9 });
      d.strike(kit.celesta, { f: hz(step - 7), at, len: 1.7, vol: 0.2, send: 0.7 });
    }));
    [[-7, 0, 2, 4], [-7, 0, 3, 5], [-7, 1, 4, 6]].forEach((steps, i) => d.chord(kit.strings, steps, { at: i * bar, len: bar * 1.7, vol: 0.62, rise: 0.25, hold: bar, send: 0.7 }));
    d.chord(kit.strings, [-14, -7, -3, 0, 2, 4], { at: home, len: 4.2, vol: 0.85, rise: 0.25, hold: 1.9, send: 0.8 });
    d.chord(kit.harmonica, [7, 9, 11, 14], { at: home, len: 4.4, vol: 0.38, rise: 0.4, hold: 2, send: 1 });
    for (let i = 0; i < 14; i++) d.strike(kit.harp, { f: hz(penta(i)), at: home - 0.55 + i * 0.045, len: 2, vol: 0.17, send: 0.7 });
    [0, 2, 7].forEach((step, i) => d.strike(kit.bell, { f: hz(step), at: home + i * 0.32, len: 3.6, vol: 0.3 - 0.05 * i, send: 1 }));
    d.strike(kit.drum, { f: 50, at: home, len: 1, vol: 0.55, send: 0.8 });
    d.roll(kit.box, [14, 16, 18, 21], 0.2, { at: home + 0.6, len: 1.6, vol: 0.13, send: 1 });
  }),
};

// ---- music ----

/** The players. Their level and seat are fixed; the notes say how hard they play. */
const PARTS = {
  box: { what: "box", vol: 0.3, seat: 1, ring: 2.1, tune: true },
  celesta: { what: "celesta", vol: 0.26, seat: 1, ring: 1.7, tune: true },
  harp: { what: "harp", vol: 0.25, seat: -1, ring: 1.35, tune: true },
  glass: { what: "harmonica", vol: 0.1, seat: 0, ring: 0, tune: false },
  strings: { what: "strings", vol: 0.24, seat: 0, ring: 0, tune: false },
  bell: { what: "bell", vol: 0.16, seat: -1, ring: 4.5, tune: true },
  tick: { what: "wood", vol: 0.13, seat: 1, ring: 0.06, tune: false },
  heart: { what: "drum", vol: 0.3, seat: 0, ring: 0.5, tune: false },
} as const satisfies Record<string, { what: keyof Kit; vol: number; seat: -1 | 0 | 1; ring: number; tune: boolean }>;
type Part = keyof typeof PARTS;

interface Note {
  /** Eighths after the start of the phrase, 0..11. */
  at: number;
  part: Part;
  step: number;
  vol: number;
  /** Eighths a bowed note is held. */
  len?: number;
}

/** What the next four phrases have in common. */
interface Plan {
  /** Root of each of the eight bars. */
  roots: readonly number[];
  form: "theme" | "turned" | "wander" | "rest";
  harp: readonly number[];
}

interface Score {
  /** Seconds per eighth. */
  pace(): number;
  level: number;
  /** Where the lowpass over the whole band sits, in Hz. */
  veil(): number;
  send: number;
  plan(round: number, last: Plan | null): Plan;
  /** Writes one phrase of two 6/8 bars; `phrase` is 0..3 within its plan. */
  write(phrase: number, plan: Plan): Note[];
}

const PHRASE = 12;
const pick = <T>(from: readonly T[]) => from[Math.floor(Math.random() * from.length)]!;
const other = <T>(from: readonly T[], last: T | undefined) => pick(from.filter((x) => x !== last));
/** The same note of the scale in the octave that starts at `low`: chords change by moving each voice as little as possible. */
const settle = (step: number, low: number) => low + mod(step - low, 7);

const tune = (part: Part, steps: readonly number[], vol: number): Note[] => steps.map((step, i) => ({ at: FALL[i]!, part, step, vol: vol * (i ? 0.85 : 1) }));
const held = (part: Part, steps: readonly number[], at: number, len: number, vol: number): Note[] => steps.map((step) => ({ at, part, step, len, vol }));

/** Harmonies the tune sits on, one root per bar; the second set leans on the minor side of the same scale. */
const BRIGHT = [[0, 5, 3, 4, 1, 0, 3, 4], [0, 2, 3, 4, 3, 0, 1, 4], [3, 0, 5, 4, 1, 2, 3, 4], [0, 0, 3, 1, 3, 5, 1, 4]] as const;
const GLOOMY = [[5, 2, 3, 1, 1, 5, 3, 2], [5, 3, 1, 2, 3, 2, 1, 1], [3, 5, 1, 1, 3, 2, 5, 4], [5, 5, 3, 4, 1, 2, 3, 3]] as const;
/** Chord notes counted upwards from the root, one per eighth; -1 is a rest. */
const RIPPLES = [[0, 2, 3, 4, 3, 2], [0, 1, 2, 4, 2, 1], [0, 2, 4, 5, 4, 2], [0, 3, 2, 4, 3, 1]] as const;
const DROPS = [[0, -1, 2, -1, 3, -1], [0, -1, -1, 2, 4, -1], [0, 2, 4, -1, -1, -1]] as const;

const harpNote = (root: number, n: number) => settle(root, -9) + 7 * Math.floor(n / 3) + 2 * (n % 3);

/** A line of its own in the rhythm of the tune: starts and ends on the chord and moves by step in between. */
function wander(from: number, to: number): number[] {
  const start = settle(from + pick([0, 2, 4]), 8), end = settle(to + pick([0, 2, 4]), 7), way = Math.sign(end - start) || 1;
  return [start, start + pick([1, -1]), end + pick([way, -way]), end];
}

const SCORES: Record<Exclude<Mood, "off">, Score> = {
  /** The tune, wide and alone; then upside down. */
  title: {
    pace: () => 0.4, level: 1.15, veil: () => 9000, send: 1,
    plan: (round) => ({ roots: [0, 0, 3, 3, 5, 5, 3, 4], form: (["theme", "rest", "turned", "rest"] as const)[round % 4]!, harp: DROPS[0] }),
    write(phrase, { roots, form }) {
      const root = roots[phrase * 2]!, notes = [
        ...held("strings", [settle(root, -14)], 0, PHRASE, 0.4),
        ...held("glass", [settle(root + 4, 0), settle(root + 2, 2)], 1, PHRASE - 1, 0.6),
      ];
      const cell = (form === "turned" ? TURNED.map((c) => c.map((step) => step + 7)) : MOTIF)[phrase];
      if (form === "rest") {
        if (phrase === 1) notes.push({ at: 0, part: "bell", step: 0, vol: 0.7 });
        if (phrase === 3) for (const [i, step] of [4, 7, 11].entries()) notes.push({ at: 6 + 2 * i, part: "harp", step, vol: 0.5 });
      } else if (cell) notes.push(...tune("box", cell, 1));
      else notes.push({ at: 3, part: "box", step: form === "theme" ? 14 : 18, vol: 0.45 });
      return notes;
    },
  },

  /** A waltz of harp and music box that gains players as the days go by and winds down with the sand. */
  day: {
    pace: () => (0.3 - 0.004 * Math.min(day, 12)) * (1 + 0.45 * dusk * dusk),
    level: 1.1,
    veil: () => 11000 * 0.1 ** dusk,
    send: 0.45,
    plan: (round, last) => ({
      roots: other<readonly number[]>(Math.random() < Math.min(0.85, 0.07 * (day - 1) + 0.45 * dusk) ? GLOOMY : BRIGHT, last?.roots),
      form: round % 2 ? other(["wander", "turned", "rest"] as const, last?.form) : "theme",
      harp: other<readonly number[]>(day < 2 ? DROPS : RIPPLES, last?.harp),
    }),
    write(phrase, { roots, form, harp }) {
      const a = roots[phrase * 2]!, b = dusk > 0.55 ? a : roots[phrase * 2 + 1]!, notes: Note[] = [];
      for (const [bar, root] of [a, b].entries()) {
        const at = bar * 6;
        for (const [i, n] of harp.entries()) {
          if (n >= 0 && (i === 0 || Math.random() > 0.08 + 0.65 * dusk)) notes.push({ at: at + i, part: "harp", step: harpNote(root, n), vol: (i ? 0.55 : 0.85) * jitter(0.15) });
        }
        if (day >= 6 || dusk > 0.72) {
          const near = Math.max(day >= 6 ? 0.35 : 0, (dusk - 0.72) / 0.28);
          notes.push({ at, part: "tick", step: 14, vol: near }, { at: at + 3, part: "tick", step: 11, vol: near * 0.8 });
          if (day >= 8 && dusk < 0.7) for (const off of [2, 5]) notes.push({ at: at + off, part: "tick", step: 18, vol: 0.2 });
        }
        if (bar && a === b) continue; // a chord that stays is not struck again
        const len = a === b ? PHRASE : 6, tones = day >= 9 ? [0, 2, 4, 6] : [0, 2, 4];
        notes.push(...held("glass", tones.map((n) => settle(root + n, -1)), at, len, 0.9 - 0.3 * dusk));
        if (day >= 3) notes.push(...held("strings", [settle(root, -14)], at, len, Math.min(0.8, 0.3 + 0.06 * day)));
        if (day >= 11) notes.push(...held("strings", [settle(root + 4, -7)], at, len, 0.4));
        if (day >= 9) notes.push({ at, part: "heart", step: -14, vol: 0.6 }, { at: at + 1, part: "heart", step: -14, vol: 0.3 });
      }
      const cell = MOTIF[phrase];
      if (form === "theme") {
        if (cell) {
          notes.push(...tune("box", cell, 1));
          if (day >= 4) notes.push(...tune("celesta", cell.map((step) => step - 7), 0.6));
        } else for (const [i, step] of MOTIF[0].entries()) notes.push({ at: 4 + FALL[i]!, part: "celesta", step, vol: 0.4 }); // an echo
      } else if (form === "turned" && phrase < 3) notes.push(...tune("celesta", TURNED[phrase]!.map((step) => step + 7), 0.8));
      else if (form === "wander" && phrase !== 2) notes.push(...tune("celesta", wander(a, b), 0.8));
      else if (form === "rest" && phrase % 2) notes.push({ at: pick([2, 3, 4]), part: "box", step: settle(a + 4, 11), vol: 0.6 });
      return notes;
    },
  },

  /** Held breath on the sixth: low strings, one wet glass, and room for the lamps. */
  night: {
    pace: () => 0.42, level: 0.8, veil: () => 3600, send: 0.9,
    plan: (round, last) => ({
      roots: round ? other<readonly number[]>([[5, 5, 3, 3, 5, 5, 1, 1], [5, 5, 1, 1, 3, 3, 5, 5], [3, 3, 5, 5, 1, 1, 2, 2]], last?.roots) : [5, 5, 5, 5, 3, 3, 1, 1],
      form: round % 2 ? "theme" : "rest",
      harp: DROPS[1],
    }),
    write(phrase, { roots, form }) {
      const root = roots[phrase * 2]!, low = settle(root, -14);
      const notes = [
        ...held("strings", [low, low + 4], 0, PHRASE, 0.75),
        ...held("glass", [settle(root + pick([2, 4, 8]), 4)], pick([2, 3, 4]), 7, 1),
      ];
      if (day >= 5) notes.push({ at: 0, part: "heart", step: -14, vol: 0.55 }, { at: 1, part: "heart", step: -14, vol: 0.35 });
      if (day >= 9) notes.push(...held("strings", [settle(root + 1, -7)], 6, 6, 0.3));
      if (form === "theme" && phrase < 2) notes.push(...tune("celesta", MOTIF[phrase]!.map((step) => step - 7), 0.45));
      if (form === "rest" && phrase === 3) notes.push({ at: 6, part: "bell", step: -2, vol: 0.5 });
      return notes;
    },
  },

  /** Never comes home: chords with a fourth where the third should be, and the tune turned into a question. */
  choose: {
    pace: () => 0.31, level: 1.2, veil: () => 8000, send: 0.7,
    plan: (round, last) => ({
      roots: other<readonly number[]>([[4, 4, 3, 3, 1, 1, 4, 4], [3, 3, 1, 1, 4, 4, 5, 5], [1, 1, 4, 4, 3, 3, 4, 4]], last?.roots),
      form: round % 2 ? "wander" : "theme",
      harp: other<readonly number[]>(DROPS, last?.harp),
    }),
    write(phrase, { roots, form, harp }) {
      const root = roots[phrase * 2]!, notes = held("glass", [0, 3, 4, 8].map((n) => settle(root + n, -1)), 0, PHRASE, 0.75);
      for (const [i, n] of harp.entries()) if (n >= 0) notes.push({ at: 6 + i, part: "harp", step: harpNote(root, n + 1), vol: 0.6 * jitter(0.15) });
      notes.push({ at: 0, part: "harp", step: settle(root, -7), vol: 0.7 }, { at: 4, part: "tick", step: 9, vol: 0.4 }, { at: 5, part: "tick", step: 12, vol: 0.3 });
      if (phrase % 2 === 0) {
        const [a, b, c, d] = form === "theme" ? MOTIF[phrase / 2]! : wander(root, root);
        notes.push(...tune("box", [a!, b!, c!, form === "theme" ? a! + 1 : d! + 1], 0.8));
      }
      return notes;
    },
  },

  /** A clock in an empty hall: low strings on the sixth, ticks that never tire, and a question on the music box. */
  wager: {
    pace: () => 0.27, level: 1.05, veil: () => 5200, send: 0.8,
    plan: (round, last) => ({
      roots: round ? other<readonly number[]>([[5, 5, 3, 3, 1, 1, 4, 4], [5, 5, 1, 1, 3, 3, 4, 4], [3, 3, 5, 5, 1, 1, 4, 4]], last?.roots) : [5, 5, 5, 5, 3, 3, 4, 4],
      form: round % 2 ? "turned" : "rest",
      harp: DROPS[2],
    }),
    write(phrase, { roots, form, harp }) {
      const root = roots[phrase * 2]!, low = settle(root, -14), notes = [...held("strings", [low, low + 4], 0, PHRASE, 0.65), ...held("glass", [settle(root + 2, 0), settle(root + 8, 4)], 2, 9, 0.7)];
      for (let at = 0; at < PHRASE; at += 2) notes.push({ at, part: "tick", step: at % 4 ? 11 : 14, vol: at % 6 ? 0.45 : 0.8 });
      for (const at of [0, 6]) notes.push({ at, part: "heart", step: -14, vol: 0.6 }, { at: at + 1, part: "heart", step: -14, vol: 0.35 });
      for (const [i, n] of harp.entries()) if (n >= 0) notes.push({ at: 6 + i, part: "harp", step: harpNote(root, n), vol: 0.5 * jitter(0.15) });
      if (form === "turned" && phrase < 3) notes.push(...tune("celesta", TURNED[phrase]!, 0.55));
      if (form === "rest" && phrase === 3) notes.push({ at: 6, part: "box", step: 15, vol: 0.5 });
      return notes;
    },
  },

  /** The tune finds its last note. */
  end: {
    pace: () => 0.36, level: 1, veil: () => 8500, send: 0.8,
    plan: (round, last) => ({
      roots: round % 2 ? [3, 3, 0, 0, 3, 1, 0, 0] : [0, 5, 3, 4, 4, 0, 3, 0],
      form: round % 2 ? "wander" : "theme",
      harp: other<readonly number[]>(RIPPLES, last?.harp),
    }),
    write(phrase, { roots, form, harp }) {
      const a = roots[phrase * 2]!, b = roots[phrase * 2 + 1]!, len = a === b ? PHRASE : 6, notes: Note[] = [];
      for (const [bar, root] of [a, b].entries()) {
        for (const [i, n] of harp.entries()) if (!(phrase === 3 && bar)) notes.push({ at: bar * 6 + i, part: "harp", step: harpNote(root, n), vol: (i ? 0.45 : 0.7) * jitter(0.15) });
        if (bar && a === b) continue;
        notes.push(
          ...held("strings", [settle(root, -14), settle(root + 4, -7)], bar * 6, len, 0.6),
          ...held("glass", [0, 2, 4].map((n) => settle(root + n, 0)), bar * 6, len, 0.8),
        );
      }
      if (form === "theme" && phrase < 3) notes.push(...tune("box", phrase === 2 ? [10, 9, 8, 7] : MOTIF[phrase]!, 1));
      else if (form === "theme") notes.push({ at: 0, part: "bell", step: 0, vol: 0.7 });
      else if (phrase % 2 === 0) notes.push(...tune("celesta", wander(a, b), 0.7));
      return notes;
    },
  },
};

const FADE = 0.55; // time constant: a crossfade is done after about 2 s
const LOOKAHEAD = 0.4;

/** One running piece of music. Changing mood fades this one out and starts another. */
class Layer {
  private readonly desk: Desk;
  private readonly score: Score;
  private readonly out: GainNode;
  private readonly veil: BiquadFilterNode;
  private readonly nodes: readonly AudioNode[];
  /** Left, middle and right. */
  private readonly seats: readonly AudioNode[];
  private plan: Plan | null = null;
  private notes: readonly Note[] = [];
  private phrase = 0;
  private step = 0;
  private next: number;

  constructor(private readonly ctx: AudioContext, readonly name: Exclude<Mood, "off">, readonly key: number) {
    const score = (this.score = SCORES[name]), t = ctx.currentTime;
    this.next = t + 0.1;
    // seats -> out (the fade) -> veil -> stage, and hall through a send.
    const out = (this.out = ctx.createGain()), veil = (this.veil = ctx.createBiquadFilter()), send = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.setTargetAtTime(score.level, t, FADE * 0.6);
    veil.frequency.value = score.veil();
    veil.Q.value = 0.3;
    send.gain.value = score.send;
    out.connect(veil).connect(stage.dry);
    veil.connect(send).connect(stage.wet);
    const [left, right] = [-0.35, 0.3].map((pan) => {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(out);
      return p;
    });
    this.seats = [left!, out, right!];
    this.nodes = [out, veil, send, left!, right!];
    this.desk = new Desk(ctx, out, stage.wet);
  }

  /** Schedules everything that falls before `until`. */
  advance(until: number) {
    // The timer slept while the clock ran: carry on from here instead of playing what was missed all at once.
    this.next = Math.max(this.next, this.ctx.currentTime);
    while (this.next < until) {
      if (this.step === 0) {
        if (this.phrase % 4 === 0) this.plan = this.score.plan(this.phrase / 4, this.plan);
        this.notes = this.score.write(this.phrase % 4, this.plan!);
        this.phrase++;
      }
      const pace = this.score.pace();
      this.desk.t = this.next;
      for (const n of this.notes) if (n.at === this.step) this.play(n, pace);
      this.step = (this.step + 1) % PHRASE;
      this.next += pace;
    }
  }

  /** Follows the sand. */
  dim() {
    this.veil.frequency.setTargetAtTime(this.score.veil(), this.ctx.currentTime, 0.6);
  }

  stop() {
    this.out.gain.cancelScheduledValues(this.ctx.currentTime);
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, FADE);
    setTimeout(() => this.nodes.forEach((n) => n.disconnect()), FADE * 8000);
  }

  private play(n: Note, pace: number) {
    const part = PARTS[n.part], into = this.seats[part.seat + 1]!;
    if (part.tune && this.desk.t < lampsUntil) return;
    const f = hz(n.step, this.key), vol = n.vol * part.vol;
    if (n.len) {
      const len = n.len * pace * 1.5; // bowed notes overlap the next ones
      this.desk.strike(kit[part.what], { f, len, vol, rise: len * 0.3, hold: len * 0.62, into });
    } else this.desk.strike(kit[part.what], { f, at: Math.random() * 0.012, len: part.ring, vol, into });
  }
}

export function playMood(name: Mood, onDay?: number) {
  if (name === "day" && (mood !== "day" || (onDay ?? day) !== day)) dusk = 0; // a new morning, even if nobody has touched the sand yet
  mood = name;
  day = name === "title" ? 1 : Math.max(1, onDay ?? day);
  // Every fourth day an omen comes and the city moves to another key.
  key = [0, 3, 5][Math.floor((day - 1) / 4) % 3]!;
  retune();
  layer?.dim();
}

export function setDusk(k: number) {
  dusk = clamp(k, 0, 1);
  layer?.dim();
}

/** Brings the running layer in line with the wanted mood, key and mute. */
function retune() {
  if (!ctx) return;
  const want = wantMusic ? mood : "off";
  if (layer ? layer.name === want && layer.key === key : want === "off") return;
  layer?.stop();
  layer = want === "off" ? null : new Layer(ctx, want, key);
}

function schedule() {
  if (ctx) layer?.advance(ctx.currentTime + LOOKAHEAD);
}
