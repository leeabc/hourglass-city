/**
 * The first day, with somebody at your side: one thing to do at a time, and the reason for it. The city of this day is made up so that everything that
 * matters happens on it once: three of a kind grow, a building is about to be smashed and is saved, and the light is enough.
 */
import type { Kind } from "./content.ts";
import { landing, newGame } from "./rules.ts";
import type { Action, State } from "./rules.ts";

export interface Lesson {
  title: string;
  /** `light` is what turning the glass now would bring, `goal` what the night asks for. */
  say: (light: string, goal: string) => string;
  /** A blueprint and the cell it belongs in, or the button to press. */
  build?: { kind: Kind; c: number; r: number };
  press?: "peek" | "flip";
  done: (s: State, peeked: boolean) => boolean;
}
export const LESSONS: readonly Lesson[] = [
  { title: "蓋第一棟", say: () => "把「沙磚小屋」拖到發亮的格子。", build: { kind: "house", c: 0, r: 0 }, done: (s) => s.tally.built > 0 },
  { title: "同樣的放旁邊", say: () => "再拿一棟沙磚小屋，放在它旁邊。", build: { kind: "house", c: 1, r: 0 }, done: (s) => s.tally.built > 1 },
  { title: "三棟相連，合併變大", say: () => "再一棟！同樣的三棟靠在一起，會變成更大、更亮的一棟。", build: { kind: "house", c: 2, r: 0 }, done: (s) => s.tally.fused > 0 },
  { title: "小心，它會碎", say: () => "傍晚翻過去時，一柱空 3 格就會撞碎一棟：紅色記號那棟。把「掛鈴亭」疊上去，空格變少就安全。", build: { kind: "bell", c: 2, r: 1 }, done: (s) => s.tally.built > 3 },
  { title: "先看今晚會怎樣", say: () => "記號不見了！按住「偷看今晚」，看看城翻過去的樣子。", press: "peek", done: (_s, peeked) => peeked },
  { title: "把沙漏翻過來", say: (light, goal) => `每掉 1 格，光就多一倍。今晚要 ${goal} 光，現在翻有 ${light} 光，夠了！按「翻轉」。`, press: "flip", done: () => false },
];
/** Which of them it is the turn of. */
export const lessonOf = (s: State, peeked: boolean) => LESSONS.findIndex((x) => !x.done(s, peeked));
/** Whether an action is the one that has just been asked for. */
export function asked(s: State, peeked: boolean, a: Action): boolean {
  const { build, press } = LESSONS[lessonOf(s, peeked)]!;
  return a.t === "build" ? !!build && s.hand[a.hand]?.kind === build.kind && a.c === build.c && landing(s, build.kind, a.c, a.r) === build.r : a.t === press;
}
/** The day it all happens on: the houses come one after another. */
export function firstDay(): State {
  const s = newGame(1);
  s.hand = (["house", "bell", "garden"] as const).map((kind) => ({ kind, lv: 1 }));
  s.bag = ["garden", "bell", "garden", "bell", "house", "house"];
  return s;
}
