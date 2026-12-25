/** Everything remembered between visits. */
import type { SecretId } from "./content.ts";
import { revive } from "./rules.ts";
import type { State } from "./rules.ts";

export interface Save {
  /** Best run: days stood and light shown. */
  bestDay: number;
  bestLight: number;
  /** Highest difficulty available, and the one picked last. */
  open: number;
  rank: number;
  secrets: SecretId[];
  /** Buildings seen, as mesh names, and tips already given. */
  met: string[];
  tips: string[];
  sfx: boolean;
  music: boolean;
  fast: boolean;
  calm: boolean;
  /** The picture turns with the glass. */
  follow: boolean;
  run: State | null;
  runDaily: string | null;
  daily: { date: string; day: number; light: number; won: boolean } | null;
}

const KEY = "hourglass.v1";
const fresh: Save = {
  bestDay: 0, bestLight: 0, open: 0, rank: 0, secrets: [], met: [], tips: [],
  sfx: true, music: true, fast: false, calm: false, follow: false, run: null, runDaily: null, daily: null,
};

function load(): Save {
  const base = structuredClone(fresh);
  base.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  try {
    const kept = { ...base, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Save>) };
    return { ...kept, run: kept.run && revive(kept.run) };
  } catch {
    return base; // corrupt or blocked storage: start clean
  }
}
export const save = load();

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Private windows may refuse storage; the run still plays, it just is not remembered.
  }
}
/** Marks a tip as given. True the first time. */
export function firstTime(id: string): boolean {
  if (save.tips.includes(id)) return false;
  save.tips.push(id);
  persist();
  return true;
}
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
