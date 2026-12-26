import { afterAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { Pace } from "../packages/engine/src/pace.ts";
import type { Renderer } from "@leeabc/engine";

let clock = 0;
beforeEach(() => {
  clock = 0;
  spyOn(performance, "now").mockImplementation(() => clock);
  Object.assign(globalThis, { innerWidth: 390, innerHeight: 844 });
});
afterAll(() => {
  mock.restore();
  for (const k of ["innerWidth", "innerHeight"]) Reflect.deleteProperty(globalThis, k);
});

/** A phone with three pixels to a point, which takes `fixed` milliseconds for any picture and `each` for every million pixels of a fine one. */
class Phone {
  W = 390; H = 844; w = 0; h = 0;
  small = true; busy = false; stale = false;
  density = 3; budget = 2.4e6; quality = 2;
  floor = 390 * 844 * 4;
  private work = 0;
  gpu = { sync: async () => void ((clock += this.work), (this.work = 0)) };
  constructor(public fixed: number, public each: number) {}
  get cost() {
    return this.fixed + ((this.w * this.h) / 1e6) * this.each * (0.7 + 0.15 * this.quality);
  }
  /** Pixels to a point as they are drawn. */
  get sharp() {
    return this.w / this.W;
  }
  resize() {
    const k = Math.min(this.density, Math.sqrt(this.budget / (this.W * this.H)));
    this.w = Math.round(this.W * k);
    this.h = Math.round(this.H * k);
  }
  draw = () => void (this.work += this.cost);
}
/** Plays for some seconds on a screen of so many hertz. Gives the milliseconds between one picture and the next. */
function play(pace: Pace, phone: Phone, seconds: number, hertz = 60) {
  const beat = 1000 / hertz, end = clock + seconds * 1000, gaps: number[] = [];
  for (let last = clock, n = Math.ceil(clock / beat + 1e-6); clock < end; ) {
    clock = n * beat;
    const drawn = pace.tick(clock) !== null;
    if (drawn) gaps.push(clock - last), (last = clock);
    n += drawn ? Math.max(1, Math.ceil(phone.cost / beat)) : 1;
  }
  return gaps.slice(1);
}
async function start(phone: Phone) {
  const pace = new Pace(phone as unknown as Renderer);
  await pace.tune(phone.draw);
  return pace;
}

test("a phone draws thirty even pictures a second, however often its screen asks", async () => {
  for (const hertz of [30, 60, 90, 120]) {
    const phone = new Phone(2, 1), gaps = play(await start(phone), phone, 5, hertz);
    expect(Math.min(...gaps)).toBeCloseTo(1000 / 30, 6);
    expect(Math.max(...gaps)).toBeCloseTo(1000 / 30, 6);
  }
});

test("a phone with time to spare uses every pixel it has, and keeps them", async () => {
  const phone = new Phone(5, 4), pace = await start(phone);
  play(pace, phone, 30);
  expect([phone.sharp, phone.quality]).toEqual([3, 2]);
});

test("a slower phone gives up finery before it draws less than two pixels to a point", async () => {
  const phone = new Phone(8, 9.5), pace = await start(phone);
  expect(phone.sharp).toBeCloseTo(2, 1);
  expect(phone.quality).toBeLessThan(2);
  const gaps = play(pace, phone, 30);
  expect(gaps.length / 30).toBeGreaterThan(29);
  expect(phone.sharp).toBeCloseTo(2, 1);
});

test("the slowest phone still gets twice the pixels of a plain picture", async () => {
  const phone = new Phone(40, 30), pace = await start(phone);
  play(pace, phone, 60);
  expect(phone.sharp ** 2).toBeGreaterThan(1.95);
});

test("a phone that grows hot steps down, and takes its sharpness back in a pause once it has cooled", async () => {
  const phone = new Phone(5, 4), pace = await start(phone);
  phone.each = 14;
  play(pace, phone, 15);
  expect(play(pace, phone, 10).length / 10).toBeGreaterThan(29);
  expect(phone.sharp).toBeLessThan(3);
  phone.each = 4;
  for (let day = 0; day < 12; day++) await pace.adapt();
  expect([phone.sharp, phone.quality]).toEqual([3, 2]);
});
