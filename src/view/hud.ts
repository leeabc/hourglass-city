/** Everything written over the picture: the day, the light still needed, the hand, and words that hang in the city. */
import { CRACKS, GLORY, gloryOf, KINDS, LAWS, OMEN_EVERY, OMENS } from "../content.ts";
import type { LawId } from "../content.ts";
import { omenOf, sandPerDay } from "../rules.ts";
import type { Plan, State } from "../rules.ts";
import { ICON } from "./icons.ts";
import { meshOf } from "./stage.ts";
import type { Stage } from "./stage.ts";

export const $ = <T extends HTMLElement = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!;
const UNITS = "萬億兆京垓秭穰溝澗正載極";
/** A count of light. Long ones keep four figures and a unit, and are never rounded up: what falls short must not look like enough. */
export function fmt(n: number) {
  if (n < 100_000) return n.toLocaleString("zh-TW");
  let unit = 0;
  for (n /= 10_000; n >= 10_000 && unit < UNITS.length - 1; unit++) n /= 10_000;
  const fine = n < 10 ? 1000 : n < 100 ? 100 : n < 1000 ? 10 : 1;
  return (Math.floor(n * fine) / fine).toLocaleString("zh-TW") + UNITS[unit];
}
/** So many times as bright. */
export function times(n: number) {
  const fine = n < 10 ? 100 : 10;
  return `×${n < 100 ? Math.round(n * fine) / fine : fmt(Math.round(n))}`;
}
export const pips = (lv: number) => `<span class="pips" aria-label="第 ${lv} 級">${"<i></i>".repeat(lv)}</span>`;

interface Tag { el: HTMLElement; x: number; y: number; born: number; life: number }
/** What tonight would bring if the glass turned now, as far as the player may know. */
export interface Outlook { light: number; doomed: Set<number>; fused: Set<number>; lights: Map<number, number> }

export class Hud {
  private board = $("#board");
  private cards = $("#cards");
  private float = $("#float");
  private bubble = $("#bubble");
  private tags: Tag[] = [];
  private marks = new Map<number, HTMLElement>();
  private shown = { now: 0, target: 0, goal: 1, may: 0 };
  private written = "";
  /** Step of splendour the gauge stands on, and whether the note beside it looks ahead to the next. */
  private step = 0;
  private ahead = false;
  /** Place in the city the bubble points at. */
  private anchor: { x: number; y: number } | null = null;
  /** Cell of the city that is lit up for somebody who learns. */
  private beacon: readonly [number, number] | null = null;
  private clock = 0;

  constructor(private stage: Stage) {
    $("#cracks").innerHTML = Array.from({ length: CRACKS }, () => `<i>${ICON.crack}</i>`).join("");
    $("#peek").innerHTML = `${ICON.eye}<span>偷看今晚</span>`;
    $("#flip").innerHTML = `${ICON.flip}<span>翻轉</span>`;
    $("#menu").innerHTML = ICON.gear;
  }

  /** Redraws the panels from the state. */
  sync(s: State, goal: number, held: number | null) {
    const omen = omenOf(s), ahead = Math.ceil((s.day + 1) / OMEN_EVERY) * OMEN_EVERY, coming = omenOf(s, ahead);
    $("#day").textContent = `第 ${s.day} 天`;
    $("#omen").innerHTML = omen ? `<b>${OMENS[omen].name}</b>${OMENS[omen].text}` : coming && ahead - s.day <= 2 ? `第 ${ahead} 天<b>${OMENS[coming].name}</b>${OMENS[coming].text}` : "";
    $("#omen").classList.toggle("now", !!omen);
    this.cracked(s.cracks);
    $("#star").textContent = s.star > 1 ? `星光 ${times(s.star)}` : "";
    $("#laws").innerHTML = (Object.entries(s.laws) as [LawId, number][]).filter(([id]) => id !== "mend").map(([id, n]) => `<li title="${LAWS[id].text}"><b>${LAWS[id].name}</b>${n > 1 ? `<i>×${n}</i>` : ""}<span>${LAWS[id].text}</span></li>`).join("");
    this.shown.goal = goal;
    this.hand(s.hand, held);
    const all = sandPerDay(s);
    $("#sand").innerHTML = Array.from({ length: Math.max(all, s.sand) }, (_, i) => `<i class="${i < s.sand ? "on" : ""}"></i>`).join("");
    $("#sand").setAttribute("aria-label", `剩 ${s.sand} 份沙`);
    $("#left").textContent = `還能蓋 ${s.sand} 棟`;
  }
  cracked(n: number) {
    [...$("#cracks").children].forEach((e, i) => e.classList.toggle("on", i < n));
    $("#cracks").setAttribute("aria-label", `玻璃裂了 ${n} 道，第 ${CRACKS} 道就會碎`);
  }
  private hand(list: Plan[], held: number | null) {
    this.cards.innerHTML = list.map((p, i) => {
      const k = KINDS[p.kind];
      return `<button class="card${held === i ? " held" : ""}" data-i="${i}" style="--c:${k.tint}"><canvas data-mesh="${meshOf(p)}"></canvas><span class="what"><b>${k.sizes[p.lv - 1]}</b>${pips(p.lv)}<small>${k.rule}</small></span></button>`;
    }).join("");
    this.pictures(this.cards);
  }
  /** Fills in portraits as soon as they are painted. */
  pictures(from: ParentNode) {
    for (const c of from.querySelectorAll<HTMLCanvasElement>("canvas[data-mesh]")) void this.stage.portrait(c.dataset.mesh!).then((p) => ((c.width = p.width), (c.height = p.height), c.getContext("2d")!.drawImage(p, 0, 0), c.classList.add("ready")));
  }
  hold(i: number | null) {
    [...this.cards.children].forEach((e, j) => e.classList.toggle("held", i === j));
  }

  // ---- light ----

  gauge(now: number, goal: number) {
    this.shown.target = now;
    this.shown.goal = goal;
    if (now === 0) this.shown.now = this.step = 0;
  }
  /** Where on the screen the light is counted. */
  purse(): [number, number] {
    const r = $("#now").getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }
  /** What turning now would bring; null while fog hides it. */
  outlook(o: Outlook | null, fog: boolean) {
    this.shown.may = o?.light ?? 0;
    this.ahead = !o && !fog;
    const el = $("#may"), glory = o ? gloryOf(o.light, this.shown.goal) : 0;
    el.innerHTML = fog ? "濃霧：看不到今晚" : o ? `現在翻轉：${fmt(o.light)}${glory > 1 ? `<b>${GLORY[glory - 1]!.name}</b>` : ""}` : "";
    el.style.color = glory > 1 ? GLORY[glory - 1]!.c : glory ? "var(--good)" : "";
    for (const m of this.marks.values()) m.remove();
    this.marks.clear();
    for (const id of o?.doomed ?? []) {
      const m = document.createElement("div");
      m.className = "mark";
      m.innerHTML = ICON.crack;
      this.float.append(m);
      this.marks.set(id, m);
    }
  }
  private cheer() {
    this.board.classList.remove("cheer");
    void this.board.offsetWidth;
    this.board.classList.add("cheer");
  }
  /** A great word over the middle of the picture, or round `at`, and what it means under it. */
  herald(title: string, text: string, c: string, life: number, at?: readonly [number, number]) {
    const el = document.createElement("div");
    el.id = "herald";
    el.className = at ? "near" : "";
    el.style.cssText = `--c: ${c}; --life: ${life}s${at ? `; --x: ${at[0] - innerWidth / 2}px; --y: ${at[1]}px` : ""}`;
    el.innerHTML = `<b>${title}</b><span>${text}</span>`;
    el.addEventListener("animationend", (e) => e.target === el && el.remove());
    document.querySelector("#herald")?.remove();
    document.body.append(el);
  }
  fell(short: number) {
    this.word(0, 0, `還差 ${fmt(short)} 光`, "short", 2.4);
  }

  // ---- words in the city ----

  private hang(el: HTMLElement, x: number, y: number, life: number) {
    this.float.append(el);
    this.tags.push({ el, x, y, born: this.clock, life });
  }
  /** `glory` is the step the night stands on, `share` the light measured against what was asked for. */
  number(x: number, y: number, light: number, look: string, note: string | null, glory: number, share: number) {
    const el = document.createElement("div"), size = Math.min(2.1, 1 + 0.28 * Math.log2(1 + share * 3));
    el.className = `num ${look}${glory > 4 ? " all" : ""}`;
    el.innerHTML = `${note ? `<small>${note}</small>` : ""}<b style="--c: ${glory ? GLORY[glory - 1]!.c : "#ffe2ae"}; --size: ${size.toFixed(2)}">+${fmt(light)}</b>`;
    this.hang(el, x, y, 1.25 + 0.12 * glory);
  }
  word(x: number, y: number, text: string, look: string, life = 1.3) {
    const el = document.createElement("div");
    el.className = `word ${look}`;
    el.innerHTML = `<b>${text}</b>`;
    this.hang(el, x, y, life);
  }
  /** A note tied to one place: what the blueprint would become, or what a building is. */
  note(html: string | null, x = 0, y = 0) {
    this.anchor = html ? { x, y } : null;
    this.bubble.classList.toggle("on", !!html);
    if (html && this.bubble.innerHTML !== html) this.bubble.innerHTML = html;
  }
  /** Somebody at your side says what to do, and lights up the one thing it takes. */
  coach(o: { i: number; n: number; title: string; text: string; wants: "build" | "peek" | "flip"; card: number; at: readonly [number, number] | null } | null) {
    const el = $("#coach");
    this.beacon = o?.at ?? null;
    $("#beacon").hidden = !this.beacon;
    el.hidden = !o;
    document.body.dataset.lesson = o?.wants ?? "";
    [...this.cards.children].forEach((e, i) => e.classList.toggle("wanted", i === o?.card));
    if (o) el.innerHTML = `<div><b>${o.title}</b><span class="steps" aria-label="第 ${o.i + 1} 步，共 ${o.n} 步">${Array.from({ length: o.n }, (_, i) => `<i class="${i < o.i ? "done" : i === o.i ? "now" : ""}"></i>`).join("")}</span></div><p>${o.text}</p><button>跳過教學</button>`;
  }
  say(text: string | null) {
    const el = $("#say");
    el.classList.toggle("on", !!text);
    if (text) el.textContent = text;
  }

  /** Runs every frame: whatever hangs in the city follows the camera. */
  place(dt: number) {
    this.clock += dt;
    const st = this.stage, up = -st.floor * (st.follow ? Math.sign(Math.cos(st.spin)) || 1 : 1);
    this.tags = this.tags.filter((t) => {
      const k = (this.clock - t.born) / t.life;
      if (k >= 1) return t.el.remove(), false;
      const [x, y] = st.spot(t.x, t.y, 0.5), rise = 46 * (1 - (1 - k) ** 3), pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.55 : k < 0.24 ? 1.15 - ((k - 0.12) / 0.12) * 0.15 : 1;
      t.el.style.transform = `translate(${x}px, ${y - rise * Math.max(0.35, up)}px) translate(-50%, -50%) scale(${pop})`;
      t.el.style.opacity = String(Math.min(1, (1 - k) * 3.2));
      return true;
    });
    for (const [id, el] of this.marks) {
      const b = st.bodies.get(id);
      el.hidden = !b || st.omen !== null;
      if (!b) continue;
      const [x, y] = st.spot(b.x + 0.36, b.y + 0.36), cell = Math.abs(st.spot(b.x + 1.36, b.y + 0.36)[0] - x);
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${Math.min(1.1, cell / 90)})`;
    }
    if (this.beacon) {
      const [x, y] = st.spot(...this.beacon), unit = Math.abs(st.spot(this.beacon[0] + 1, this.beacon[1])[0] - x), el = $("#beacon");
      el.style.width = el.style.height = `${unit * 0.94}px`;
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    }
    if (this.anchor) {
      const [x, y] = st.spot(this.anchor.x, this.anchor.y), r = this.bubble.getBoundingClientRect(), unit = Math.abs(st.spot(this.anchor.x + 1, this.anchor.y)[0] - x), above = y - unit * 0.62 - r.height > 8;
      const left = Math.min(innerWidth - r.width - 8, Math.max(8, x - r.width / 2)), top = above ? y - unit * 0.62 - r.height : Math.min(innerHeight - r.height - 8, y + unit * 0.62);
      this.bubble.style.transform = `translate(${left}px, ${top}px)`;
    }
    const s = this.shown, d = s.target - s.now;
    s.now = Math.abs(d) < 0.6 ? s.target : s.now + d * Math.min(1, dt * 9);
    // Touching the page only when a number has changed leaves the frame to the picture.
    const seen = `${s.now},${s.goal},${s.may},${this.ahead}`;
    if (seen === this.written) return;
    this.written = seen;
    $("#now").textContent = fmt(Math.round(s.now));
    $("#goal").textContent = `／${fmt(s.goal)} 光`;
    // The bar fills towards the next step, then begins again in that step's colour.
    const step = gloryOf(s.now, s.goal), next = GLORY[step], from = step ? GLORY[step - 1]!.at * s.goal : 0, to = next ? next.at * s.goal : from * 2, pct = (v: number) => `${Math.max(0, Math.min(100, ((v - from) / (to - from)) * 100)).toFixed(2)}%`;
    $("#got").style.width = pct(s.now);
    $("#maybe").style.width = pct(Math.max(s.may, s.now));
    if (this.ahead) $("#may").textContent = next ? `再 ${fmt(Math.ceil(to - s.now))} 光：${next.name}` : "";
    this.board.style.setProperty("--g", step ? GLORY[step - 1]!.c : "");
    this.board.classList.toggle("near", !!next && s.now > from + (to - from) * 0.72);
    if (step > this.step) this.cheer();
    this.step = step;
  }

  /** Folds away what lies over the picture, for a moment that needs all of it. */
  fold() {
    $("#screen").classList.add("away");
    this.stage.insets = this.insets(true);
  }
  /** Parts of the window the panels cover, for the camera to stay clear of. */
  insets(night: boolean): Stage["insets"] {
    const W = innerWidth, H = innerHeight, b = this.board.getBoundingClientRect(), h = $("#hand").getBoundingClientRect();
    if (W > H * 1.05) return { top: 6, bottom: 6, left: b.width + 28, right: night ? 28 : h.width + 28 };
    return { top: b.height + 14, bottom: night ? 14 : h.height + 14, left: 4, right: 4 };
  }
}
