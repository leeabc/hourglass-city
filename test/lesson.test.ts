import { expect, test } from "bun:test";
import { asked, firstDay, lessonOf, LESSONS } from "../src/lesson.ts";
import { forecast, need, step } from "../src/rules.ts";
import type { Event } from "../src/rules.ts";

const doomed = (ev: Event[]) => ev.flatMap((e) => (e.t === "fall" ? e.smashed : [])).length;

test("whoever does what the first day asks for sees a merger, a building in danger, its rescue, and a night that is bright enough", () => {
  const s = firstDay(), danger: number[] = [];
  let peeked = false, i = 0;
  for (; LESSONS[i]!.press !== "flip"; i++) {
    expect(lessonOf(s, peeked)).toBe(i);
    const { build } = LESSONS[i]!;
    if (!build) {
      peeked = true;
      continue;
    }
    const a = { t: "build", hand: s.hand.findIndex((p) => p.kind === build.kind), c: build.c, r: build.r } as const;
    expect(asked(s, peeked, a)).toBe(true);
    // Neither another place nor another building nor turning the glass is what was asked for.
    expect(asked(s, peeked, { ...a, c: 6 })).toBe(false);
    expect(asked(s, peeked, { ...a, hand: s.hand.findIndex((p) => p.kind !== build.kind) })).toBe(false);
    expect(asked(s, peeked, { t: "flip" })).toBe(false);
    step(s, a);
    danger.push(doomed(forecast(s).events));
  }
  expect(s.tally.fused).toBe(1);
  expect(danger.at(-2)).toBe(1);
  expect(danger.at(-1)).toBe(0);
  expect(asked(s, peeked, { t: "flip" })).toBe(true);
  step(s, { t: "flip" });
  expect(s.light).toBeGreaterThanOrEqual(need(s));
  expect([s.phase, s.cracks]).toEqual(["choose", 0]);
});
