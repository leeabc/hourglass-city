/** Plays thousands of runs with players of different skill, to see where the difficulty really is. */
import { LAST_DAY, LIGHT } from "../src/content.ts";
import type { LawId } from "../src/content.ts";
import { COLS, ROWS, at, canBuild, clone, family, forecast, inside, landing, lights, need, newGame, step } from "../src/rules.ts";
import type { Action, State } from "../src/rules.ts";

const GOOD: LawId[] = ["shovel", "pillar", "chain", "neck", "still", "chime", "fair", "roots", "gossip", "echo", "quad", "dusk", "crowd", "twin", "reflect", "soft", "wide", "net", "mason", "giant", "swarm", "cushion", "far", "smith", "thrift", "lonely"];

/** Distinct places a piece could end up. */
function spots(s: State, hand: number) {
  const out: [number, number][] = [], seen = new Set<string>(), { kind, lv } = s.hand[hand]!;
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    // Rebuilding on something as large as the new piece is never worth a thought.
    if (!canBuild(s, hand, c, r) || (at(s, c, r)?.lv ?? 0) > lv) continue;
    const key = `${c},${landing(s, kind, c, r)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([c, r]);
  }
  return out;
}
/** What a board is worth beyond tonight: its light again on later days, near-families, and room to build. */
function outlook(s: State) {
  let near = 0, room = 0;
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const p = at(s, c, r);
    if (p && family(s, c, r).length === 2) near += LIGHT[p.lv]! * 0.7;
    if (!p && inside(c, r)) room++;
  }
  const later = Math.min(3, Math.max(0, LAST_DAY - s.day));
  return (lights(s).reduce((n, x) => n + x.light, 0) * 0.45 + near) * later + Math.min(room, 14) * need(s) * 0.012;
}
export type Bot = (s: State) => Action;
/**
 * novice: drops a third next to two when it sees them, otherwise anywhere; takes any law.
 * seasoned: checks what the night will do to every spot. expert: also thinks one building ahead.
 * casual: a seasoned player who does not bother half of the time.
 */
export type Skill = "novice" | "casual" | "seasoned" | "expert";
export const player = (who: Skill, rand: () => number): Bot => (s) => {
  const skill = who === "casual" ? (rand() < 0.5 ? "novice" : "seasoned") : who;
  if (s.phase === "won") return { t: "onward" };
  if (s.phase === "choose") {
    if (skill === "novice") return { t: "take", i: Math.floor(rand() * s.offer.length) };
    const worth = s.offer.map((o) => (o.t === "kind" ? 14 + (s.day < 4 ? 6 : -8) : o.id === "mend" ? 40 : 30 - GOOD.indexOf(o.id)));
    return { t: "take", i: worth.indexOf(Math.max(...worth)) };
  }
  const tries = (from: State) => {
    const out: { a: Action; next: State; fused: boolean }[] = [];
    from.hand.forEach((plan, hand) => {
      if (from.hand.findIndex((p) => p.kind === plan.kind && p.lv === plan.lv) < hand) return;
      for (const [c, r] of spots(from, hand)) {
        const next = clone(from), a: Action = { t: "build", hand, c, r };
        out.push({ a, fused: step(next, a).some((e) => e.t === "fuse"), next });
      }
    });
    return out;
  };
  const worth = (x: State) => {
    if (x.phase !== "build") return x.total + (x.phase === "over" ? 0 : outlook(x));
    const night = forecast(x).state;
    return night.total + outlook(night);
  };
  const options = tries(s);
  if (!options.length) return { t: "flip" };
  if (skill === "novice") {
    const good = options.filter((o) => o.fused);
    return (good.length && rand() < 0.75 ? good : options)[Math.floor(rand() * (good.length || options.length)) % (good.length || options.length)]!.a;
  }
  const ranked = options.map((o) => ({ ...o, v: worth(o.next) })).sort((a, b) => b.v - a.v);
  if (skill === "seasoned") return ranked[rand() < 0.25 ? Math.floor(rand() * Math.min(4, ranked.length)) : 0]!.a;
  const deep = ranked.slice(0, 7).map((o) => ({ a: o.a, v: o.next.phase === "build" ? Math.max(o.v, ...tries(o.next).map((q) => worth(q.next))) : o.v }));
  return deep.reduce((a, b) => (b.v > a.v ? b : a)).a;
};
export function lottery(seed: number) {
  let x = seed | 1;
  return () => ((x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296;
}

if (import.meta.main) {
  const runs = Number(process.argv[2] ?? 60), rank = Number(process.env.RANK ?? 0), rand = lottery(7);
  for (const name of (process.argv[3]?.split(",") ?? ["seasoned", "casual", "novice"]) as Skill[]) {
    const bot = player(name, rand);
    let wins = 0, days = 0, built = 0, fused = 0, smashed = 0, chain = 0, top = 0;
    const ratio = Array.from({ length: LAST_DAY + 1 }, () => [0, 0] as [number, number]);
    for (let i = 0; i < runs; i++) {
      const s = newGame(1000 + i * 77, rank);
      while (s.phase !== "over" && s.phase !== "won") {
        const day = s.day, goal = need(s);
        for (const e of step(s, bot(s))) if (e.t === "dawn" || e.t === "crack") ratio[day]![0] += process.env.RAW ? e.light : e.light / goal, ratio[day]![1]++;
      }
      wins += s.phase === "won" ? 1 : 0;
      days += s.day;
      built += s.tally.built; fused += s.tally.fused; smashed += s.tally.smashed; chain += s.tally.chain; top += s.tally.top;
    }
    const avg = (n: number) => (n / runs).toFixed(1);
    console.log(`${name.padEnd(8)} win ${((wins / runs) * 100).toFixed(0).padStart(3)}%  days ${avg(days)}  built ${avg(built)}  fused ${avg(fused)}  smashed ${avg(smashed)}  chain ${avg(chain)}  top ${avg(top)}`);
    console.log(`         light/need by day: ${ratio.slice(1).map(([a, n]) => (n ? (a / n).toFixed(1) : "-")).join(" ")}`);
  }
}
