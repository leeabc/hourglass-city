/**
 * The whole game without a single pixel. `step` changes the state and tells what happened, so the same
 * code drives play, the forecast under the player's finger, the balance bots and the tests.
 */
import {
  BAG_COPIES, CRACKS, GOALS, HAND, KIND_IDS, LAST_DAY, LAWS, LAW_IDS, LIGHT, MAX_AGE, MAX_LEVEL, NIGHT_FUSION, ODDS, OMEN_EVERY, OMEN_IDS, RANK_STEP, SAND, SMASH,
  STAKES, STAKE_IDS, STAKE_SAND, STARTERS, WAGER_EVERY, WAGER_FROM,
} from "./content.ts";
import type { Kind, LawId, OmenId, SecretId, StakeId } from "./content.ts";

export const COLS = 7, ROWS = 9, CENTER = 3;
/** Cells from the plate to the glass, by column. The middle one runs through the neck. */
const DEEP = [2, 3, 4, ROWS, 4, 3, 2] as const;
export const inside = (c: number, r: number) => c >= 0 && c < COLS && r >= 0 && r < ROWS && (r < DEEP[c]! || r >= ROWS - DEEP[c]!);
export const cell = (c: number, r: number) => c + r * COLS;

export interface Piece {
  id: number;
  kind: Kind;
  lv: number;
  /** Nights stood still, or for a stone, buildings mourned. */
  age: number;
}
/** A blueprint in the hand: what, and how large. */
export interface Plan { kind: Kind; lv: number }
export type Offer = { t: "law"; id: LawId } | { t: "kind"; id: Kind };
export interface State {
  rng: number;
  next: number;
  rank: number;
  day: number;
  /** -1 while things fall to row 0, +1 while they fall to the last row. */
  g: 1 | -1;
  grid: (Piece | null)[];
  sand: number;
  hand: Plan[];
  bag: Kind[];
  deck: Kind[];
  laws: Partial<Record<LawId, number>>;
  /** One per omen day, in order. */
  omens: OmenId[];
  /** Light already earned today, and over the whole run. */
  light: number;
  total: number;
  cracks: number;
  built: number;
  phase: "build" | "choose" | "wager" | "won" | "over";
  offer: Offer[];
  endless: boolean;
  /** Multiplies all light of this run, and the rung each banked wager had reached. */
  star: number;
  stars: number[];
  /** The wager on the table: nothing staked yet, or so many flips won in a row. */
  wager: { stake: StakeId | null; rung: number } | null;
  /** Tallies for the end screen and the secrets. */
  tally: { built: number; fused: number; smashed: number; chain: number; best: number; calm: number; top: number };
}

export type Action =
  | { t: "build"; hand: number; c: number; r: number }
  | { t: "flip" }
  | { t: "take"; i: number }
  | { t: "bet"; stake: StakeId }
  | { t: "again" }
  | { t: "bank" }
  | { t: "pass" }
  | { t: "onward" };

export interface Move { id: number; c: number; from: number; to: number }
export type Event =
  | { t: "build"; piece: Piece; hand: number; c: number; from: number; to: number; razed: number | null }
  | { t: "fuse"; ids: number[]; piece: Piece; c: number; r: number; light: number; chain: number }
  | { t: "settle"; moves: Move[] }
  | { t: "flip"; g: 1 | -1 }
  | { t: "fall"; moves: Move[]; smashed: { id: number; c: number; from: number; to: number; light: number }[]; saved: number[] }
  | { t: "ring"; id: number; cells: number }
  | { t: "count"; lights: { id: number; light: number }[] }
  | { t: "bonus"; why: LawId; light: number }
  | { t: "dawn"; light: number; need: number }
  | { t: "crack"; light: number; need: number; cracks: number }
  | { t: "offer" }
  | { t: "taken"; offer: Offer }
  | { t: "wager" }
  /** `lot` is the number drawn, 0..1: anything below the chance of the rung wins. */
  | { t: "toss"; stake: StakeId; rung: number; won: boolean; lot: number }
  | { t: "banked"; prize: number; rung: number }
  | { t: "paid"; stake: "sand"; grains: number }
  | { t: "paid"; stake: "house"; id: number }
  | { t: "paid"; stake: "crack"; cracks: number }
  | { t: "day"; day: number; omen: OmenId | null }
  | { t: "secret"; id: SecretId }
  | { t: "won" }
  | { t: "over" };

// ---- chance ----

function roll(s: State) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: State, list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(roll(s) * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

// ---- looking around ----

export const has = (s: State, id: LawId) => s.laws[id] ?? 0;
export const at = (s: State, c: number, r: number) => (inside(c, r) ? s.grid[cell(c, r)]! : null);
export function find(s: State, id: number): [c: number, r: number] | null {
  const i = s.grid.findIndex((p) => p?.id === id);
  return i < 0 ? null : [i % COLS, Math.floor(i / COLS)];
}
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const CORNERS = [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const;

export const omenOf = (s: State, day = s.day): OmenId | null => (day % OMEN_EVERY || (day > LAST_DAY && !s.endless) ? null : s.omens[(day / OMEN_EVERY - 1) % s.omens.length]!);
/** Light the city must show tonight. */
export function need(s: State, day = s.day) {
  return Math.round(GOALS[Math.min(day, LAST_DAY) - 1]! * RANK_STEP ** s.rank * 1.35 ** Math.max(0, day - LAST_DAY));
}
export const smashEvery = (s: State) => Math.max(2, SMASH + has(s, "soft") - (omenOf(s) === "quake" ? 1 : 0));
export const sandPerDay = (s: State) => SAND + has(s, "shovel") - (omenOf(s) === "drought" ? 2 : 0);

/** Buildings that will not fall: anchors, and whoever they hold on to. */
export function held(s: State, c: number, r: number) {
  const p = at(s, c, r);
  return !!p && (p.kind === "anchor" || at(s, c - 1, r)?.kind === "anchor" || at(s, c + 1, r)?.kind === "anchor");
}
/** Where a piece let go at a cell comes to rest. Anchors stay where they are put, and rebuilding happens on the spot. */
export function landing(s: State, kind: Kind, c: number, r: number) {
  if (kind === "anchor" || at(s, c, r)) return r;
  while (inside(c, r + s.g) && !at(s, c, r + s.g)) r += s.g;
  return r;
}
export const canBuild = (s: State, hand: number, c: number, r: number) => s.phase === "build" && s.sand > 0 && hand < s.hand.length && inside(c, r);

/** A column cut into stretches that things can slide along, each listed from the end they fall towards. */
function stretches(s: State): { c: number; rows: number[] }[] {
  const out: { c: number; rows: number[] }[] = [];
  for (let c = 0; c < COLS; c++) {
    let rows: number[] = [];
    for (let i = 0; i <= ROWS; i++) {
      const r = s.g > 0 ? ROWS - 1 - i : i;
      if (i < ROWS && inside(c, r) && !held(s, c, r)) rows.push(r);
      else if (rows.length) out.push({ c, rows }), (rows = []);
    }
  }
  return out;
}

// ---- moving ----

/** Closes gaps after a fusion. Short drops onto one's own neighbours harm nobody. */
function settle(s: State, ev: Event[]) {
  const moves: Move[] = [];
  for (const { c, rows } of stretches(s)) {
    let k = 0;
    for (const r of rows) {
      const p = at(s, c, r);
      if (!p) continue;
      const to = rows[k++]!;
      if (to === r) continue;
      s.grid[cell(c, r)] = null;
      s.grid[cell(c, to)] = p;
      moves.push({ id: p.id, c, from: r, to });
    }
  }
  if (moves.length) ev.push({ t: "settle", moves });
}

/** What a night did to the buildings: how many cells each fell, and who never moved. */
interface Night { fell: Map<number, number>; still: Set<number> }

/** Turns the glass over. Loose stacks race to the other end, and the first to land cushion the rest. */
function flip(s: State, ev: Event[], night: Night) {
  s.g = s.g > 0 ? -1 : 1;
  ev.push({ t: "flip", g: s.g });
  const every = smashEvery(s), moves: Move[] = [], smashed: { id: number; c: number; from: number; to: number; light: number }[] = [], saved: number[] = [];
  let nets = has(s, "net");
  for (const { c, rows } of stretches(s)) {
    const stack = rows.filter((r) => at(s, c, r)), free = rows.length - stack.length;
    if (!stack.length || !free) continue;
    let doomed = Math.min(stack.length, Math.floor(free / every)), k = 0;
    for (const r of stack) {
      const p = at(s, c, r)!;
      night.still.delete(p.id);
      s.grid[cell(c, r)] = null;
      if (doomed > 0) {
        doomed--;
        if (nets > 0) nets--, saved.push(p.id);
        else {
          const light = Math.round(LIGHT[p.lv]! * 4 * has(s, "cushion") * s.star);
          smashed.push({ id: p.id, c, from: r, to: rows[0]!, light });
          s.light += light;
          continue;
        }
      }
      const to = rows[k++]!;
      s.grid[cell(c, to)] = p;
      moves.push({ id: p.id, c, from: r, to });
    }
  }
  s.tally.smashed += smashed.length;
  if (moves.length || smashed.length) ev.push({ t: "fall", moves, smashed, saved });
  for (const p of s.grid) {
    if (!p) continue;
    p.age = p.kind === "stone" ? Math.min(MAX_AGE, p.age + smashed.length) : night.still.has(p.id) ? Math.min(MAX_AGE, p.age + 1) : 0;
    if (p.kind === "garden" && p.age === MAX_AGE) ev.push({ t: "secret", id: "tree" });
  }
  for (const m of moves) {
    const p = at(s, m.c, m.to)!, cells = Math.abs(m.to - m.from);
    night.fell.set(p.id, (night.fell.get(p.id) ?? 0) + cells);
    if (p.kind !== "bell") continue;
    ev.push({ t: "ring", id: p.id, cells });
    if (cells >= 6) ev.push({ t: "secret", id: "ring9" });
  }
  if (smashed.length >= 5) ev.push({ t: "secret", id: "smash8" });
  const standing = s.grid.reduce((n, p) => n + (p ? 1 : 0), 0);
  if (!moves.length && !smashed.length && standing >= 12) ev.push({ t: "secret", id: "twoFaces" });
}

// ---- fusing ----

/** Everything touching (c, r) that would fuse with it. Mirrors join any group of their size. */
export function family(s: State, c: number, r: number): [number, number][] {
  const seed = at(s, c, r);
  if (!seed || seed.lv >= MAX_LEVEL) return [];
  const seen = new Set([cell(c, r)]), group: [number, number][] = [[c, r]];
  for (let i = 0; i < group.length; i++) {
    const [x, y] = group[i]!;
    for (const [dx, dy] of SIDES) {
      const p = at(s, x + dx, y + dy), k = cell(x + dx, y + dy);
      if (!p || p.lv !== seed.lv || seen.has(k) || (p.kind !== seed.kind && p.kind !== "mirror")) continue;
      seen.add(k);
      group.push([x + dx, y + dy]);
    }
  }
  return group;
}

/**
 * Fuses until nothing more fits. `spot` is where the player just built; that is where the first one stands.
 * With a `night` the turning did this, and what grew out of the fall keeps the longest fall among its parts.
 */
function fuse(s: State, ev: Event[], spot: readonly [number, number] | null, night?: Night) {
  const boost = night ? NIGHT_FUSION : 1;
  let chain = 0;
  for (;;) {
    let best: { group: [number, number][]; kind: Kind; score: number; mine: boolean } | null = null;
    // The player's own family first, then the largest, and crowds of mirrors last.
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const p = at(s, c, r);
      if (!p) continue;
      const group = family(s, c, r);
      if (group.length < 3) continue;
      const mine = !!spot && group.some(([x, y]) => x === spot![0] && y === spot![1]), score = group.length * 10 + p.lv + (p.kind === "mirror" ? -100 : 0) + (mine ? 1000 : 0);
      if (score > (best?.score ?? -Infinity)) best = { group, kind: p.kind, score, mine };
    }
    if (!best) break;
    chain++;
    const { group, kind } = best, lv = at(s, ...group[0]!)!.lv, near = best.mine ? spot : null;
    // Without a player to ask, the new building stands lowest, then closest to the middle.
    const [c, r] = near ?? group.reduce((a, b) => (b[1] * s.g > a[1] * s.g || (b[1] === a[1] && Math.abs(b[0] - CENTER) < Math.abs(a[0] - CENTER)) ? b : a));
    const old = group.map(([x, y]) => at(s, x, y)!), up = group.length > 3 && has(s, "quad") ? 2 : 1;
    const piece: Piece = { id: s.next++, kind, lv: Math.min(MAX_LEVEL, lv + up), age: Math.max(...old.map((p) => p.age)) };
    for (const [x, y] of group) s.grid[cell(x, y)] = null;
    s.grid[cell(c, r)] = piece;
    night?.fell.set(piece.id, Math.max(0, ...old.map((p) => night.fell.get(p.id) ?? 0)));
    const light = Math.round((LIGHT[piece.lv]! + (group.length - 3) * LIGHT[lv]! * 2) * chain * boost * (1 + has(s, "chain")) * s.star);
    s.light += light;
    s.tally.fused++;
    s.tally.chain = Math.max(s.tally.chain, chain);
    s.tally.top = Math.max(s.tally.top, piece.lv);
    ev.push({ t: "fuse", ids: old.map((p) => p.id), piece: { ...piece }, c, r, light, chain });
    if (piece.lv === MAX_LEVEL) ev.push({ t: "secret", id: kind === "lamp" ? "sun" : "world" });
    if (piece.lv === 4 && c === CENTER && r === (ROWS - 1) / 2) ev.push({ t: "secret", id: "center" });
    if (old.filter((p) => p.kind === "mirror").length >= 3 && kind === "mirror") ev.push({ t: "secret", id: "mirror5" });
    spot = null;
    settle(s, ev);
  }
  return chain;
}

// ---- counting ----

/** How brightly every building shines tonight. Without a `night` nothing has fallen yet. */
export function lights(s: State, night?: Night, omen = omenOf(s)): { id: number; light: number }[] {
  const kinds = new Map<Kind, number>(), out: { id: number; light: number }[] = [];
  for (const p of s.grid) if (p) kinds.set(p.kind, (kinds.get(p.kind) ?? 0) + 1);
  const crowd = Math.max(0, ...kinds.values()), fair = 1 + 0.08 * has(s, "fair") * kinds.size, dusk = s.g > 0 ? 1 + 0.6 * has(s, "dusk") : 1;
  const full = Array.from({ length: COLS * 2 }, (_, i) => {
    const c = i % COLS, high = i >= COLS;
    for (let r = 0; r < ROWS; r++) if (inside(c, r) && (c === CENTER || r > ROWS / 2 === high) && !at(s, c, r)) return false;
    return true;
  });
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = at(s, c, r);
    if (!p) continue;
    const base = LIGHT[p.lv]!, near = SIDES.map(([x, y]) => at(s, c + x, r + y)), open = SIDES.filter(([x, y]) => inside(c + x, r + y) && !at(s, c + x, r + y)).length;
    let own = base, times = 1;
    switch (p.kind) {
      case "house":
        own *= 1 + 0.5 * (1 + has(s, "gossip")) * new Set(near.flatMap((q) => (q && q.kind !== "house" ? [q.kind] : []))).size;
        break;
      case "garden":
        own *= 1 + 0.5 * (1 + has(s, "roots")) * p.age;
        break;
      case "stone":
        own *= 1 + 0.5 * p.age;
        break;
      case "mill":
        own *= 1 + open;
        break;
      case "lamp":
        own = 0;
    }
    if (p.lv === 1 && has(s, "swarm")) own *= 4;
    for (const q of near) if (q?.kind === "lamp") own += LIGHT[q.lv]!;
    if (has(s, "far")) for (const [x, y] of CORNERS) if (at(s, c + x, r + y)?.kind === "lamp") own += LIGHT[at(s, c + x, r + y)!.lv]!;
    if (full[c + (r > ROWS / 2 ? COLS : 0)] && has(s, "pillar")) times *= 2;
    if (c === CENTER) times *= omen === "hollow" ? 0 : 1 + has(s, "neck");
    if (has(s, "reflect") && r !== ROWS - 1 - r && at(s, c, ROWS - 1 - r)?.kind === p.kind) times *= 2;
    if (has(s, "twin") && c !== CENTER && at(s, COLS - 1 - c, r)?.kind === p.kind) times *= 2;
    if (has(s, "lonely") && !near.some(Boolean)) times *= 3;
    if (has(s, "crowd") && !open) times *= 2;
    if (p.lv >= 4) times *= 1 + has(s, "giant");
    if (has(s, "smith") && p.kind !== "anchor" && held(s, c, r)) times *= 2;
    times *= 1 + (night?.fell.get(p.id) ?? 0) * (1 + 0.5 * has(s, "chime") + (p.kind === "bell" ? 1 + has(s, "echo") : 0));
    if (night?.still.has(p.id)) times *= 1 + 0.5 * has(s, "still");
    if (omen === "envy" && kinds.get(p.kind) === crowd) times = 0;
    out.push({ id: p.id, light: Math.round(own * times * fair * dusk * s.star) });
  }
  return out;
}

// ---- days ----

function draw(s: State) {
  if (!s.bag.length) s.bag = shuffle(s, [...s.deck]);
  return s.bag.pop()!;
}
function refill(s: State) {
  // An old city is built from bigger pieces.
  while (s.hand.length < HAND + has(s, "wide")) {
    const luck = roll(s), late = s.day - 4;
    s.hand.push({ kind: draw(s), lv: luck < 0.05 * (late - 4) ? 3 : luck < 0.09 * late ? 2 : 1 });
  }
}

function offers(s: State): Offer[] {
  const fresh = shuffle(s, KIND_IDS.filter((k) => !s.deck.includes(k)));
  const laws = shuffle(s, LAW_IDS.filter((id) => has(s, id) < LAWS[id].max && (!LAWS[id].needs || s.deck.includes(LAWS[id].needs)) && (id !== "mend" || s.cracks > 0)));
  // A cracked glass always gets the chance of a repair.
  if (s.cracks > 1 && laws.includes("mend")) laws.unshift(...laws.splice(laws.indexOf("mend"), 1));
  const out: Offer[] = laws.slice(0, 3).map((id) => ({ t: "law", id }));
  if (fresh.length && (s.day === 1 || roll(s) < 0.42)) out[Math.min(2, out.length)] = { t: "kind", id: fresh[0]! };
  return out;
}

function nightfall(s: State, ev: Event[]) {
  const left = s.sand, quiet = s.tally.smashed;
  s.sand = 0;
  const night: Night = { fell: new Map(), still: new Set(s.grid.flatMap((p) => (p ? [p.id] : []))) };
  let chain = 0;
  for (let turns = omenOf(s) === "twice" ? 2 : 1; turns > 0; turns--) {
    flip(s, ev, night);
    chain = Math.max(chain, fuse(s, ev, null, night));
  }
  const all = lights(s, night);
  ev.push({ t: "count", lights: all });
  s.light += all.reduce((n, x) => n + x.light, 0);
  if (has(s, "thrift") && left) {
    const light = Math.round(s.light * 0.15 * has(s, "thrift") * left);
    s.light += light;
    ev.push({ t: "bonus", why: "thrift", light });
  }
  const goal = need(s), ok = s.light >= goal, count = all.length;
  s.total += s.light;
  s.tally.best = Math.max(s.tally.best, s.light);
  s.tally.calm = s.tally.smashed === quiet ? s.tally.calm + 1 : 0;
  if (chain >= 4) ev.push({ t: "secret", id: "chain4" });
  if (s.tally.calm >= 5) ev.push({ t: "secret", id: "clean" });
  if (Array.from({ length: ROWS }, (_, r) => at(s, CENTER, r)).every(Boolean)) ev.push({ t: "secret", id: "wedge" });
  if (new Set(s.grid.flatMap((p) => (p ? [p.kind] : []))).size >= 7) ev.push({ t: "secret", id: "seven" });
  if (ok) {
    ev.push({ t: "dawn", light: s.light, need: goal });
    if (left >= 4) ev.push({ t: "secret", id: "early" });
    if (count <= 3 && s.day > 3) ev.push({ t: "secret", id: "lone" });
    if (s.light >= goal * 3 && s.day > 3) ev.push({ t: "secret", id: "rich" });
    if (s.day === 3 && !s.tally.fused) ev.push({ t: "secret", id: "nofuse" });
  } else {
    s.cracks++;
    ev.push({ t: "crack", light: s.light, need: goal, cracks: s.cracks });
    if (s.cracks >= CRACKS) {
      s.phase = "over";
      ev.push({ t: "over" });
      return;
    }
  }
  if (s.day === LAST_DAY && !s.endless) {
    s.phase = "won";
    ev.push({ t: "won" });
    return;
  }
  s.phase = "choose";
  s.offer = offers(s);
  ev.push({ t: "offer" });
}

function morning(s: State, ev: Event[]) {
  s.day++;
  s.light = 0;
  s.built = 0;
  s.sand = sandPerDay(s);
  s.offer = [];
  s.wager = null;
  s.phase = "build";
  refill(s);
  ev.push({ t: "day", day: s.day, omen: omenOf(s) });
}

// ---- the wager ----

/** The building a middling wager puts at risk: the brightest as the city stands, whatever omen hangs over the day. */
export function brightest(s: State): number | null {
  let top: { id: number; light: number } | null = null;
  for (const x of lights(s, undefined, null)) if (!top || x.light > top.light) top = x;
  return top?.id ?? null;
}
/** What may be staked now. Nobody is asked to bet what they do not have, nor the whole run. */
export const stakes = (s: State): StakeId[] => STAKE_IDS.filter((id) => (id === "house" ? s.grid.some(Boolean) : id === "crack" ? s.cracks + 1 < CRACKS : true));

/** Flips the small hourglass once. A loss takes the stake on the new morning, and the wager is over. */
function toss(s: State, ev: Event[], stake: StakeId, rung: number) {
  const lot = roll(s), won = lot < ODDS[rung]!;
  ev.push({ t: "toss", stake, rung: rung + 1, won, lot });
  if (won) {
    s.wager = { stake, rung: rung + 1 };
    return;
  }
  const id = brightest(s);
  morning(s, ev);
  if (stake === "sand") {
    s.sand -= STAKE_SAND;
    ev.push({ t: "paid", stake, grains: STAKE_SAND });
  } else if (stake === "crack") {
    s.cracks++;
    ev.push({ t: "paid", stake, cracks: s.cracks });
  } else if (id !== null) {
    s.grid[s.grid.findIndex((p) => p?.id === id)] = null;
    s.tally.smashed++;
    s.tally.calm = 0;
    for (const p of s.grid) if (p?.kind === "stone") p.age = Math.min(MAX_AGE, p.age + 1);
    ev.push({ t: "paid", stake, id });
    settle(s, ev);
    fuse(s, ev, null);
  }
}

/** A run that has never seen a wager. Runs saved before there were any get this filled in when they are loaded. */
const UNTRIED = { star: 1, stars: [] as number[], wager: null } as const;
export const revive = (saved: State): State => ({ ...structuredClone(UNTRIED), ...saved });

export function newGame(seed: number, rank = 0): State {
  const s: State = {
    rng: seed | 0, next: 1, rank, day: 0, g: -1, grid: Array(COLS * ROWS).fill(null), sand: 0, hand: [], bag: [],
    deck: STARTERS.flatMap((k) => Array<Kind>(BAG_COPIES).fill(k)), laws: {}, omens: [], light: 0, total: 0, cracks: 0, built: 0,
    phase: "build", offer: [], endless: false, ...structuredClone(UNTRIED), tally: { built: 0, fused: 0, smashed: 0, chain: 0, best: 0, calm: 0, top: 1 },
  };
  const omens = shuffle(s, OMEN_IDS.filter((o) => o !== "twice"));
  // The last night always turns twice.
  s.omens = [omens[0]!, omens[1]!, "twice", ...omens.slice(2)];
  morning(s, []);
  return s;
}
export const clone = (s: State): State => structuredClone(s);

/** Applies one action. Illegal ones change nothing and return no events. */
export function step(s: State, a: Action): Event[] {
  const ev: Event[] = [];
  switch (a.t) {
    case "build": {
      if (!canBuild(s, a.hand, a.c, a.r)) return ev;
      const { kind, lv } = s.hand.splice(a.hand, 1)[0]!, r = landing(s, kind, a.c, a.r);
      const piece: Piece = { id: s.next++, kind, lv: Math.min(MAX_LEVEL, lv + (s.built ? 0 : has(s, "mason"))), age: 0 };
      const razed = at(s, a.c, r)?.id ?? null;
      s.grid[cell(a.c, r)] = piece;
      s.sand--;
      s.built++;
      s.tally.built++;
      ev.push({ t: "build", piece: { ...piece }, hand: a.hand, c: a.c, from: a.r, to: r, razed });
      fuse(s, ev, [a.c, r]);
      refill(s);
      if (!s.sand) nightfall(s, ev);
      break;
    }
    case "flip":
      if (s.phase === "build") nightfall(s, ev);
      break;
    case "take": {
      const offer = s.offer[a.i];
      // A very long run learns every law there is. From then on there is nothing to choose, and the day simply begins.
      if (s.phase !== "choose" || (!offer && s.offer.length)) return ev;
      if (offer?.t === "kind") {
        s.deck.push(...Array<Kind>(BAG_COPIES).fill(offer.id));
        s.bag = shuffle(s, [...s.bag, ...Array<Kind>(BAG_COPIES).fill(offer.id)]);
      } else if (offer) {
        s.laws[offer.id] = has(s, offer.id) + 1;
        if (offer.id === "mend") s.cracks--;
      }
      if (offer) ev.push({ t: "taken", offer });
      if (s.day < WAGER_FROM || (s.day - WAGER_FROM) % WAGER_EVERY) morning(s, ev);
      else {
        s.offer = [];
        s.phase = "wager";
        s.wager = { stake: null, rung: 0 };
        ev.push({ t: "wager" });
      }
      break;
    }
    case "bet":
      if (s.phase === "wager" && !s.wager!.stake && stakes(s).includes(a.stake)) toss(s, ev, a.stake, 0);
      break;
    case "again":
      if (s.wager?.stake && s.wager.rung < ODDS.length) toss(s, ev, s.wager.stake, s.wager.rung);
      break;
    case "bank": {
      if (!s.wager?.stake) return ev;
      const { stake, rung } = s.wager, prize = STAKES[stake].prize[rung - 1]!;
      s.star *= prize;
      s.stars.push(rung);
      ev.push({ t: "banked", prize, rung });
      morning(s, ev);
      break;
    }
    case "pass":
      if (s.wager && !s.wager.stake) morning(s, ev);
      break;
    case "onward":
      if (s.phase !== "won") return ev;
      s.endless = true;
      s.phase = "choose";
      s.offer = offers(s);
      ev.push({ t: "offer" });
  }
  return ev;
}

/** What tonight would look like if the glass turned right now. */
export function forecast(s: State): { state: State; events: Event[] } {
  const next = clone(s);
  return { events: step(next, { t: "flip" }), state: next };
}
