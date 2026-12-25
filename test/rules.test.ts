import { expect, test } from "bun:test";
import { CRACKS, LAST_DAY, LIGHT, MAX_AGE } from "../src/content.ts";
import type { Kind, OmenId } from "../src/content.ts";
import { COLS, ROWS, at, cell, clone, forecast, inside, landing, lights, need, newGame, step } from "../src/rules.ts";
import type { Event, State } from "../src/rules.ts";
import { lottery, player } from "../scripts/sim.ts";

/** A board on day 2 with exactly these buildings: [column, row, kind, size]. */
function town(...list: [number, number, Kind, number?][]): State {
  const s = newGame(1);
  s.day = 2;
  for (const [c, r, kind, lv = 1] of list) s.grid[cell(c, r)] = { id: s.next++, kind, lv, age: 0 };
  return s;
}
const of = <T extends Event["t"]>(ev: Event[], t: T) => ev.filter((e): e is Extract<Event, { t: T }> => e.t === t);
const where = (s: State) => {
  const out: string[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (at(s, c, r)) out.push(`${c},${r}${at(s, c, r)!.kind[0]}${at(s, c, r)!.lv}`);
  return out;
};

test("the glass has the shape of an hourglass", () => {
  const widths = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => inside(c, r)).filter(Boolean).length);
  expect(widths).toEqual([7, 7, 5, 3, 1, 3, 5, 7, 7]);
});

test("a building falls onto whatever is below, on both sides of the world", () => {
  const s = town([3, 0, "house"]);
  expect(landing(s, "house", 3, 8)).toBe(1);
  expect(landing(s, "house", 0, 8)).toBe(7);
  expect(landing(s, "anchor", 3, 5)).toBe(5);
  s.g = 1;
  expect(landing(s, "house", 3, 4)).toBe(8);
  expect(landing(s, "house", 0, 0)).toBe(1);
});

test("a stack falls together and is safe while fewer than three cells are free", () => {
  const s = town([2, 0, "house"], [2, 1, "bell"]);
  const ev = step(s, { t: "flip" });
  expect(where(s)).toEqual(["2,2h1", "2,3b1"]);
  expect(of(ev, "fall")[0]!.smashed).toEqual([]);
  expect(of(ev, "ring")).toEqual([{ t: "ring", id: 2, cells: 2 }]);
});

test("the first to land is smashed by a long fall and cushions the rest", () => {
  const s = town([3, 0, "house"], [3, 1, "bell"], [3, 2, "garden"], [3, 3, "house", 2]);
  const ev = step(s, { t: "flip" }), fall = of(ev, "fall")[0]!;
  // Five cells free: one building pays for it, and the others fall one cell further.
  expect(fall.smashed.map((x) => x.id)).toEqual([4]);
  expect(where(s)).toEqual(["3,6h1", "3,7b1", "3,8g1"]);
  expect(fall.moves.every((m) => m.to - m.from === 6)).toBe(true);
});

test("six free cells smash two, and a lone building in the neck column never survives", () => {
  const a = town([3, 0, "house"], [3, 1, "bell"], [3, 2, "garden"]), b = town([3, 0, "house"]);
  step(a, { t: "flip" });
  step(b, { t: "flip" });
  expect(where(a)).toEqual(["3,8h1"]);
  expect(where(b)).toEqual([]);
});

test("falling multiplies light, twice as fast for bells", () => {
  const s = town([1, 0, "garden"], [5, 0, "bell", 2]);
  const ev = step(s, { t: "flip" });
  expect(of(ev, "count")[0]!.lights).toEqual([{ id: 1, light: 3 }, { id: 2, light: LIGHT[2] * 5 }]);
});

test("a full column does not move, and what stands still grows", () => {
  const s = town([0, 0, "garden"], [0, 1, "house"]);
  const ev = step(s, { t: "flip" });
  expect(of(ev, "fall")).toEqual([]);
  expect(at(s, 0, 0)!.age).toBe(1);
  at(s, 0, 0)!.age = MAX_AGE;
  s.phase = "build";
  step(s, { t: "flip" });
  expect(at(s, 0, 0)!.age).toBe(MAX_AGE);
});

test("anchors stay put and hold both neighbours", () => {
  const s = town([3, 0, "anchor"], [2, 0, "house"], [4, 0, "bell"], [1, 0, "garden"]);
  step(s, { t: "flip" });
  expect(where(s)).toEqual(["2,0h1", "3,0a1", "4,0b1", "1,2g1"]);
});

test("the third of a kind fuses where it was built", () => {
  const s = town([1, 0, "house"], [2, 0, "house"]);
  s.hand = [{ kind: "house", lv: 1 }];
  const ev = step(s, { t: "build", hand: 0, c: 0, r: 1 });
  expect(where(s)).toEqual(["0,0h2"]);
  expect(of(ev, "fuse")[0]).toMatchObject({ c: 0, r: 0, chain: 1, light: LIGHT[2] });
  expect(s.light).toBe(LIGHT[2]);
});

test("turning over lines buildings up anew, and those fusions shine three times as bright", () => {
  // Column 1 is full and stays. The house at the foot of column 2 rises two cells and meets the other two.
  const s = town([1, 0, "garden"], [1, 1, "house"], [1, 2, "house"], [2, 0, "house"], [2, 1, "bell"]);
  const fused = of(step(s, { t: "flip" }), "fuse");
  expect(fused).toHaveLength(1);
  expect(fused[0]).toMatchObject({ ids: [2, 3, 4], c: 2, r: 2, chain: 1, light: LIGHT[2] * 3 });
  // The gap they left closes towards the new floor.
  expect(where(s)).toEqual(["1,2g1", "2,2h2", "2,3b1"]);
});

test("mirrors stand in for anyone but keep the family's name", () => {
  const s = town([1, 0, "mirror"], [2, 0, "bell"]);
  s.hand = [{ kind: "bell", lv: 1 }];
  step(s, { t: "build", hand: 0, c: 3, r: 0 });
  expect(where(s)).toEqual(["3,0b2"]);
});

test("building on an old building replaces it on the spot", () => {
  const s = town([0, 0, "house"], [0, 1, "bell"]);
  s.hand = [{ kind: "garden", lv: 1 }];
  const ev = step(s, { t: "build", hand: 0, c: 0, r: 0 });
  expect(of(ev, "build")[0]!.razed).toBe(1);
  expect(where(s)).toEqual(["0,0g1", "0,1b1"]);
});

test("neighbours decide the light of houses, lamps and mills", () => {
  const s = town([1, 0, "house"], [0, 0, "bell"], [2, 0, "garden"], [1, 1, "lamp", 2]);
  const by = Object.fromEntries(lights(s).map((x) => [x.id, x.light]));
  // One light, half more for each of three strangers, plus the lamp's five.
  expect(by[1]).toBe(Math.round(1 * 2.5 + 5));
  expect(by[4]).toBe(0);
  const m = town([3, 4, "mill", 2]);
  expect(lights(m)[0]!.light).toBe(LIGHT[2] * 3);
});

test("the last piece of sand turns the glass by itself", () => {
  const s = newGame(3);
  let ev: Event[] = [];
  while (s.phase === "build") ev = step(s, { t: "build", hand: 0, c: 3, r: 8 });
  expect(of(ev, "flip")).toHaveLength(1);
  expect(s.phase).toBe("choose");
  expect(s.offer).toHaveLength(3);
});

test("too little light cracks the glass, three cracks end the run", () => {
  const s = newGame(4);
  for (let i = 1; i <= CRACKS; i++) {
    const ev = step(s, { t: "flip" });
    expect(of(ev, "crack")[0]!.cracks).toBe(i);
    if (i < CRACKS) step(s, { t: "take", i: s.offer.findIndex((o) => o.id !== "mend") });
  }
  expect(s.phase).toBe("over");
  expect(step(s, { t: "flip" })).toEqual([]);
});

test("mending the glass every morning cannot carry a city that never shines", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = newGame(seed);
    while (s.phase === "build") {
      step(s, { t: "flip" });
      step(s, { t: "take", i: Math.max(0, s.offer.findIndex((o) => o.id === "mend")) });
    }
    expect(s.phase).toBe("over");
    expect(s.day).toBeLessThanOrEqual(CRACKS + 2);
  }
});

test("omens bend the day they belong to", () => {
  const omen = (o: OmenId) => {
    const s = town([2, 0, "house"], [2, 1, "bell"]);
    s.day = 4;
    s.omens = [o, o, o];
    return s;
  };
  const quake = omen("quake"), twice = omen("twice"), envy = omen("envy");
  expect(of(step(quake, { t: "flip" }), "fall")[0]!.smashed).toHaveLength(1);
  const ev = step(twice, { t: "flip" });
  expect(of(ev, "flip")).toHaveLength(2);
  expect(where(twice)).toEqual(["2,0h1", "2,1b1"]);
  expect(of(ev, "count")[0]!.lights[1]!.light).toBe(1 + 4 * 2);
  expect(of(step(envy, { t: "flip" }), "count")[0]!.lights.every((x) => x.light === 0)).toBe(true);
});

test("laws change the light they talk about", () => {
  const s = town([0, 0, "house"], [0, 1, "house", 2]);
  s.laws = { pillar: 1 };
  expect(lights(s).map((x) => x.light)).toEqual([2, 10]);
  s.laws = { lonely: 1 };
  expect(lights(town([3, 0, "house"])).map((x) => x.light)).toEqual([1]);
  const net = town([3, 0, "house"]);
  net.laws = { net: 1 };
  expect(of(step(net, { t: "flip" }), "fall")[0]).toMatchObject({ smashed: [], saved: [1] });
});

test("the forecast changes nothing and tells the truth", () => {
  const s = town([1, 0, "house"], [3, 0, "bell"], [3, 1, "house"]), copy = clone(s), { state, events } = forecast(s);
  expect(s).toEqual(copy);
  expect(step(s, { t: "flip" })).toEqual(events);
  expect(s).toEqual(state);
});

test("bots can finish whole runs, the same seed always plays the same, and goals keep rising", () => {
  const play = () => {
    const s = newGame(77), bot = player("seasoned", lottery(3));
    while (s.phase !== "won" && s.phase !== "over") {
      step(s, bot(s));
      expect(s.grid.every((p, i) => !p || inside(i % COLS, Math.floor(i / COLS)))).toBe(true);
    }
    return s;
  };
  const a = play();
  expect(play()).toEqual(a);
  expect(a.phase).toBe("won");
  expect(a.day).toBe(LAST_DAY);
  step(a, { t: "onward" });
  step(a, { t: "take", i: 0 });
  expect(a.day).toBe(LAST_DAY + 1);
  for (let d = 2; d < 20; d++) expect(need(a, d)).toBeGreaterThan(need(a, d - 1));
});
