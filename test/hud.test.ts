import { expect, test } from "bun:test";
import { fmt, times } from "../src/view/hud.ts";

test("light is written out until it gets long, then in four figures and a unit", () => {
  expect([0, 999, 27_119, 99_999].map(fmt)).toEqual(["0", "999", "27,119", "99,999"]);
  expect([100_000, 1_234_567, 98_765_432, 123_456_789, 4.2e14, 9.87e16].map(fmt)).toEqual(["10萬", "123.4萬", "9,876萬", "1.234億", "420兆", "9.87京"]);
});

test("light that falls short by a hair is never written as enough", () => {
  expect(fmt(99_999_999)).toBe("9,999萬");
  expect(fmt(199_999_999)).toBe("1.999億");
});

test("however long a run lasts, its numbers fit the board", () => {
  for (let e = 0; e < 52; e++) for (const m of [1, 1.2345, 9.9999]) {
    expect(fmt(Math.floor(m * 10 ** e)).length).toBeLessThanOrEqual(6);
    expect(times(m * 10 ** e).length).toBeLessThanOrEqual(7);
  }
});
