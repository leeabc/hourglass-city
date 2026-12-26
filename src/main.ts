import { CRACKS, GLORY, KIND_IDS, KINDS, LAST_DAY, LAWS, MAX_LEVEL, MAX_RANK, ODDS, RANK_STEP, SECRETS, STAKE_IDS, STAKES, WAGER_FROM } from "./content.ts";
import type { Kind, SecretId, StakeId } from "./content.ts";
import { brightest, CENTER, cell, clone, COLS, forecast, inside, landing, need, newGame, omenOf, ROWS, smashEvery, stakes, step } from "./rules.ts";
import type { Action, Event, State } from "./rules.ts";
import { pauseAudio, playMood, prepareAudio, setDusk, setVolumes, sfx, unlockAudio } from "./audio.ts";
import { Director } from "./director.ts";
import { asked, firstDay, lessonOf, LESSONS } from "./lesson.ts";
import { open as openGpu } from "@leeabc/engine";
import { GLSL } from "./gfx/glsl.ts";
import { firstTime, persist, save, today } from "./save.ts";
import { $, fmt, Hud, pips, times } from "./view/hud.ts";
import type { Outlook } from "./view/hud.ts";
import { ICON } from "./view/icons.ts";
import { colX, meshOf, rowY, Stage } from "./view/stage.ts";

/** The renderer needs WebGPU or at least WebGL2; without them there is no game to show. */
function needGpu(e: unknown): never {
  $("#screen").innerHTML = `<div class="boot"><h1>沙漏城</h1><p>這個遊戲需要 WebGPU 或 WebGL2。請換一個比較新的瀏覽器，或打開硬體加速。</p></div>`;
  throw e;
}
let stage: Stage;
try {
  const canvas = $<HTMLCanvasElement>("#stage"), only = new URLSearchParams(location.search).get("gpu");
  // `?gpu=webgl2` or `?gpu=webgpu` holds the game to one way of drawing: to compare the two, and for machines the newer one fails on.
  const gpu = await openGpu(canvas, GLSL, only === "webgl2" || only === "webgpu" ? only : undefined);
  // The run is saved, so starting over loses nothing.
  void gpu.lost.then((how) => {
    if (gpu.kind === "webgpu" && (how === "refused" || performance.now() < 20_000)) location.search = "?gpu=webgl2";
    else location.reload();
  });
  stage = new Stage(canvas, gpu);
} catch (e) {
  needGpu(e);
}
const hud = new Hud(stage), director = new Director(stage, hud);
const screen = $("#screen"), toast = $("#toast"), finger = $("#finger"), canvas = stage.canvas;

type Phase = "boot" | "title" | "play" | "busy" | "night" | "choose" | "wager" | "end" | "show";
let phase: Phase = "boot";
let run: State | null = null;
let daily: string | null = null;
/** Secrets first found during this run, listed on the end screen. */
let found: SecretId[] = [];
/** Blueprint picked up, and the cell it hovers over. */
let held: number | null = null;
let over: [c: number, r: number] | null = null;
/** An order given while the last one is still being carried out. */
let queued: Action | null = null;
let outlook: Outlook | null = null;
/** The first day with somebody at your side: whether tonight has been looked at, and what comes after it. */
let lesson: { peeked: boolean; then: () => void } | null = null;

const pause = (seconds: number) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, seconds * 1000);
  return promise;
};

// ---- the frame around the picture ----

function enter(p: Phase) {
  phase = p;
  document.body.dataset.phase = p;
  frame();
}
/** Tells the camera which part of the window is free. */
function frame() {
  const W = innerWidth, H = innerHeight, wide = W > H * 1.05;
  const box = (q: string) => screen.querySelector(q)?.getBoundingClientRect();
  if (phase === "title" || phase === "boot") stage.insets = wide ? { top: 10, right: 10, bottom: 10, left: W * 0.4 } : { top: (box(".pitch")?.bottom ?? H * 0.25) + 14, right: 0, bottom: H - (box(".menu")?.top ?? H * 0.6) + 14, left: 0 };
  else if (phase === "show") stage.insets = { top: 70, right: 0, bottom: (screen.querySelector(".plaque")?.clientHeight ?? 0) + 30, left: 0 };
  else if (phase === "end") stage.insets = { top: 10, right: 0, bottom: wide ? H * 0.36 : H * 0.42, left: 0 };
  else stage.insets = hud.insets(phase === "night" || phase === "choose" || phase === "wager");
  if (lesson && (phase === "play" || phase === "busy")) stage.insets.top += $("#coach").offsetHeight + 10;
  if (phase === "choose") stage.insets.bottom = Math.min(H * 0.55, wide ? 300 : 330);
  const table = box(".table");
  if (table) wide ? (stage.insets.right = W - table.left + 14) : (stage.insets.bottom = H - table.top + 8);
}
function applySettings() {
  stage.speed = save.fast ? 1.7 : 1;
  stage.calm = save.calm;
  stage.follow = save.follow;
  setVolumes(save.sfx, save.music);
}
function open(kind: string, html: string) {
  screen.dataset.kind = kind;
  screen.classList.remove("away");
  screen.innerHTML = html;
  screen.classList.add("on");
  hud.pictures(screen);
}
/** Clears the screen, and with it whatever was folded away. */
function close() {
  screen.classList.remove("on", "away");
  screen.innerHTML = "";
}

let guide: Animation | null = null;
/** A fingertip that shows one drag, over and over, until the player does something. */
function point(card: number | null, c = CENTER, r = 0) {
  guide?.cancel();
  guide = null;
  const from = card === null ? null : $("#cards").children[card]?.getBoundingClientRect();
  finger.hidden = !from;
  if (!from) return;
  const at = () => stage.spot(colX(c), rowY(r)), a = `translate(${from.x + from.width / 2}px, ${from.y + from.height / 2}px)`, b = `translate(${at()[0]}px, ${at()[1]}px)`;
  guide = finger.animate([
    { transform: `${a} scale(1.4)`, opacity: 0 }, { transform: `${a} scale(1)`, opacity: 1, offset: 0.16 },
    { transform: `${b} scale(1)`, opacity: 1, offset: 0.62, easing: "ease-in-out" }, { transform: `${b} scale(1.4)`, opacity: 0, offset: 0.85 }, { transform: `${b} scale(1.4)`, opacity: 0 },
  ], { duration: 2100, iterations: Infinity });
}

/** The same fingertip on a button. */
function tapOn(button: HTMLElement) {
  guide?.cancel();
  const r = button.getBoundingClientRect(), at = `translate(${r.x + r.width / 2}px, ${r.y + r.height / 2}px)`;
  finger.hidden = false;
  guide = finger.animate([{ transform: `${at} scale(1.5)`, opacity: 0 }, { transform: `${at} scale(1.2)`, opacity: 1, offset: 0.3 }, { transform: `${at} scale(0.85)`, opacity: 1, offset: 0.5 }, { transform: `${at} scale(1.2)`, opacity: 1, offset: 0.7 }, { transform: `${at} scale(1.5)`, opacity: 0 }], { duration: 1500, iterations: Infinity });
}

let toasts = Promise.resolve();
/** Records new secrets at once and announces them one by one without holding up play. */
function reveal(events: Event[]) {
  for (const e of events) {
    if (e.t !== "secret" || save.secrets.includes(e.id)) continue;
    save.secrets.push(e.id);
    found.push(e.id);
    const { id } = e, n = save.secrets.length;
    toasts = toasts.then(async () => {
      toast.innerHTML = `<small>發現祕密 ${n}／${Object.keys(SECRETS).length}</small><b>${SECRETS[id].name}</b><span>${SECRETS[id].done}</span>`;
      toast.classList.add("on");
      sfx.secret();
      director.secret();
      await pause(2.2);
      toast.classList.remove("on");
      await pause(0.4);
    });
  }
}

// ---- knowing what tonight brings ----

function read(events: Event[]): Outlook {
  const out: Outlook = { light: 0, doomed: new Set(), fused: new Set(), lights: new Map() };
  for (const e of events) {
    if (e.t === "fall") e.smashed.forEach((x) => out.doomed.add(x.id));
    else if (e.t === "fuse") e.ids.forEach((id) => out.fused.add(id));
    else if (e.t === "count") e.lights.forEach((l) => out.lights.set(l.id, l.light));
    else if (e.t === "dawn" || e.t === "crack") out.light = e.light;
  }
  return out;
}
const foggy = (s: State) => omenOf(s) === "fog";

/** Loads what the next moves may need, so that nothing pops in late. */
function foresee(s: State) {
  for (const kind of new Set(s.deck)) {
    const top = Math.max(1, ...s.grid.map((p) => (p?.kind === kind ? p.lv : 0)));
    for (let lv = 1; lv <= Math.min(MAX_LEVEL, top + 1); lv++) void stage.g.load(`${kind}${lv}`);
  }
  if (s.day >= WAGER_FROM) void stage.g.load("wager");
}
function meet(s: State) {
  for (const p of s.grid) if (p && !save.met.includes(meshOf(p))) save.met.push(meshOf(p));
}
function remember() {
  // What is built while learning is not a run to come back to.
  if (lesson) return;
  save.run = run && run.phase !== "over" ? run : null;
  save.runDaily = daily;
  persist();
}

// ---- playing ----

/** Hands control to the player. */
function ready() {
  if (!run) return;
  outlook = foggy(run) ? null : read(forecast(run).events);
  hud.sync(run, need(run), held);
  hud.outlook(outlook, foggy(run));
  director.promise(outlook?.light ?? 0, need(run));
  foresee(run);
  enter("play");
  if (lesson) coach(run);
  else hud.say(advice(run));
  if (queued) {
    const a = queued;
    queued = null;
    void act(a);
  }
}

// ---- the first day ----

/** Nobody has ever played here, as far as anyone remembers. */
const newcomer = () => !save.tips.length && !save.bestDay && !save.run;
/** One day with somebody at your side, and then whatever was wanted in the first place. */
function teach(then: () => void) {
  lesson = { peeked: false, then };
  daily = null;
  run = firstDay();
  close();
  void raise(run);
}
/** Says what to do now, lights up where, and leaves everything else in the dark. */
function coach(s: State) {
  const i = lessonOf(s, lesson!.peeked), { title, say, build, press } = LESSONS[i]!, card = build ? s.hand.findIndex((p) => p.kind === build.kind) : -1;
  hud.coach({ i, n: LESSONS.length, title, text: say(fmt(outlook?.light ?? 0), fmt(need(s))), wants: press ?? "build", card, at: build ? [colX(build.c), rowY(build.r)] : null });
  point(null);
  frame();
  // The camera is still settling into the frame.
  setTimeout(() => {
    if (phase !== "play" || held !== null || !lesson || run !== s || lessonOf(s, lesson.peeked) !== i) return;
    if (build) point(card, build.c, build.r);
    else tapOn($(`#${press}`));
  }, 700);
}
/** The day is over, whether it was seen to the end or not. */
function unlearn() {
  lesson = null;
  hud.coach(null);
  point(null);
}
function graduate() {
  // What has been shown need not be said again.
  for (const id of ["lesson", "build", "fuse", "goal", "doomed", "peek", "far"]) firstTime(id);
  hud.coach(null);
  hud.say(null);
  enter("end");
  sfx.offer();
  open("sheet", `<div class="sheet"><h2>你會了！</h2><ol class="how"><li>每天有 7 份沙，能蓋 7 棟。沙用完，城就翻過去。</li><li>每晚要的光越來越多。不夠亮，玻璃就裂一道；裂三道，沙漏就碎了。</li><li>每天早上選一樣新東西，帶進下一天。撐過十二天就贏了！</li></ol>
    <div class="foot"><button class="btn big" data-do="lesson">再看一次</button><button class="btn go big" data-do="learned">開始玩</button></div></div>`);
}

function advice(s: State): string | null {
  point(null);
  if (s.day === 1 && !s.tally.built && !save.tips.includes("build")) {
    // The camera is still settling into the frame on the first morning.
    setTimeout(() => phase === "play" && held === null && !run?.tally.built && point(0, CENTER, 0), 900);
    return "把藍圖拖進沙漏，蓋第一棟。";
  }
  if (s.day === 1 && s.tally.built === 1 && firstTime("build")) return "同樣的三棟靠在一起，會合併變大。";
  if (s.tally.fused && firstTime("fuse")) return "變大了，光也更亮。";
  if (s.day === 1 && s.tally.built >= 3 && firstTime("goal")) return `今晚要亮 ${need(s)} 光，不夠的話玻璃會裂。`;
  if (s.day === 1 && s.sand <= 3 && firstTime("sand")) return "沙流完，整座城就會翻過去。";
  if (outlook?.doomed.size && firstTime("doomed")) return `掉 ${smashEvery(s)} 格以上，最前面那棟會撞碎。紅色記號就是它。`;
  if (s.day === 2 && firstTime("peek")) return "按住「偷看今晚」，看翻過去會怎樣。";
  if (s.day === 2 && s.sand < 6 && firstTime("far")) return "掉得越遠，光越亮。";
  if (s.day === 3 && firstTime("raze")) return "蓋在舊的上面，就是拆掉重蓋。";
  if (s.day === 3 && s.sand < 6 && firstTime("early")) return "光夠了，沙還沒流完也能翻。";
  return null;
}

/** Shows where the blueprint would land and what would come of it. */
function aim(at: [number, number] | null, tapped = false) {
  if (over && at && over[0] === at[0] && over[1] === at[1] && stage.hint) return;
  over = at;
  const s = run;
  if (!s || held === null || !at || !s.hand[held] || s.phase !== "build") {
    stage.hint = null;
    if (held !== null || !at) hud.note(null);
    return;
  }
  const plan = s.hand[held]!, [c, r0] = at, r = landing(s, plan.kind, c, r0), next = clone(s), events = step(next, { t: "build", hand: held, c, r: r0 });
  const built = events[0], fuses = events.slice(0, events.findIndex((e) => e.t === "flip") + 1 || undefined).filter((e) => e.t === "fuse"), razed = built?.t === "build" ? built.razed : null;
  const mine = built?.t === "build" ? built.piece.id : 0, first = fuses.find((f) => f.ids.includes(mine));
  stage.hint = { ...plan, c, r, group: new Set(first?.ids), razed, ok: razed === null || !!first };
  const last = fuses.at(-1), name = last ? `合併成<b> ${KINDS[last.piece.kind].sizes[last.piece.lv - 1]}</b>${pips(last.piece.lv)}` : razed !== null ? "<b>拆掉重蓋</b>" : `<b>${KINDS[plan.kind].sizes[plan.lv - 1]}</b>`;
  let tail = fuses.length > 1 ? `<p class="now">連鎖 ${fuses.length} 次</p>` : "";
  if (outlook) {
    const night = read(next.phase === "build" ? forecast(next).events : events), d = night.light - outlook.light;
    if (night.doomed.has(mine)) tail += `<p class="down">今晚會撞碎</p>`;
    tail += `<p class="${d < 0 ? "down" : d ? "up" : ""}">今晚 ${d ? `${fmt(outlook.light)} → ` : ""}${fmt(night.light)} 光</p>`;
  }
  if (tapped) tail += `<p class="now">再點一次就蓋</p>`;
  hud.note(name + tail, colX(c), rowY(r));
}
/** Tells about the building under the pointer. */
function inspect(id: number | null) {
  if (stage.hover === id) return;
  stage.hover = id;
  const p = run?.grid.find((q) => q?.id === id), b = id === null ? undefined : stage.bodies.get(id);
  if (!p || !b || id === null) return void (held === null && hud.note(null));
  const k = KINDS[p.kind], aged = p.age && p.kind === "garden" ? `<p>站穩了 ${p.age} 天</p>` : p.age && p.kind === "stone" ? `<p>記得 ${p.age} 棟</p>` : "";
  const fate = !outlook ? "" : outlook.doomed.has(id) ? `<p class="down">今晚會撞碎</p>` : outlook.fused.has(id) ? `<p class="up">今晚會合併</p>` : `<p class="now">今晚 +${fmt(outlook.lights.get(id) ?? 0)}</p>`;
  hud.note(`<b>${k.sizes[p.lv - 1]}</b>${pips(p.lv)}<p>${k.rule}</p>${aged}${fate}`, b.x, b.y);
}
function pick(i: number | null) {
  if (i === held) return;
  held = i;
  stage.hand = (i !== null && run?.hand[i]) || null;
  hud.hold(i);
  inspect(null);
  stage.hint = null;
  over = null;
  hud.note(null);
  if (i !== null) sfx.pick();
}
function peek(on: boolean) {
  const s = run;
  if (!s || phase !== "play") on = false;
  if (on && s && foggy(s)) return void (sfx.nope(), hud.say("濃霧裡看不到今晚。"));
  if (on === (stage.omen !== null)) return;
  $("#peek").classList.toggle("go", on);
  stage.omen = on && s ? forecast(s).state : null;
  if (lesson && s && !on && !lesson.peeked && LESSONS[lessonOf(s, false)]!.press === "peek") (lesson.peeked = true), coach(s);
  void stage.tween(0.4, ((from) => (k: number) => (stage.wide = from + ((on ? 1 : 0) - from) * k))(stage.wide));
  if (on) sfx.page();
}

async function act(a: Action) {
  const s = run;
  if (!s) return;
  if (phase === "busy") return void (queued = a);
  if (phase !== "play") return;
  if (lesson && !asked(s, lesson.peeked, a)) {
    sfx.nope();
    aim(null);
    pick(null);
    return coach(s);
  }
  peek(false);
  const goal = need(s), cracks = s.cracks, events = step(s, a), night = events.some((e) => e.t === "flip");
  if (!events.length) return void sfx.nope();
  stage.hint = stage.hand = null;
  over = held = null;
  inspect(null);
  hud.note(null);
  // The first night is worth watching; from the second on it may be hurried.
  hud.say(lesson ? (night ? "掉得越遠，光越亮！" : null) : night && s.day > 1 && firstTime("hurry") ? "點一下畫面，夜晚會走快一點。" : null);
  if (lesson && night) hud.coach(null);
  point(null);
  meet(s);
  remember();
  enter(night ? "night" : "busy");
  hud.outlook(null, false);
  hud.sync(s, goal, null);
  // The rules already know how the night ends; the player should not.
  hud.cracked(cracks);
  await director.play(events, s, goal);
  if (run !== s) return;
  if (lesson && s.phase !== "build") return graduate();
  if (!lesson) reveal(events);
  switch (s.phase) {
    case "build": return ready();
    case "choose": return choose(s);
    default: return finish(s, goal);
  }
}

// ---- mornings ----

function choose(s: State) {
  queued = null;
  hud.say(null);
  enter("choose");
  playMood("choose", s.day);
  const cracked = s.light < need(s), left = CRACKS - s.cracks;
  open("choose", `
    <h2 class="${cracked ? "bad" : ""}">${cracked ? "玻璃裂了" : "天亮了"}</h2>
    <p class="sub">${cracked ? `再裂 ${left} 次就會碎。` : ""}${s.offer.length ? `選一樣，帶進第 ${s.day + 1} 天。` : "法則都學完了。"}</p>
    ${s.offer.length ? "" : `<button class="btn go big" data-do="take" data-i="0">迎接第 ${s.day + 1} 天</button>`}
    <div class="choices">${s.offer.map((o, i) => {
      if (o.t === "law") return `<button class="choice" data-do="take" data-i="${i}"><span class="seal" aria-hidden="true">${LAWS[o.id].name[0]}</span><b>${LAWS[o.id].name}</b><p>${LAWS[o.id].text}</p></button>`;
      const k = KINDS[o.id];
      return `<button class="choice" data-do="take" data-i="${i}" style="--c:${k.tint}"><canvas width="240" height="240" data-mesh="${o.id}2"></canvas><b>新建築：${k.name}</b><p>${k.rule}</p></button>`;
    }).join("")}</div>`);
  sfx.offer();
  void stage.pace.adapt();
}
async function take(i: number) {
  const s = run;
  if (!s || phase !== "choose") return;
  const offer = s.offer[i];
  if (!step(s, { t: "take", i }).length) return;
  sfx.take();
  close();
  remember();
  // A mended crack closes again before the day begins.
  if (offer?.t === "law" && offer.id === "mend") void stage.tween(0.9, (k) => (stage.cracks[s.cracks] = 1 - k));
  if (offer) director.blessing(offer, s.cracks);
  if (s.phase !== "wager") return dawnOf(s);
  enter("wager");
  hud.cracked(s.cracks);
  tossing = true;
  await stage.wait(1.1);
  if (run === s) await deal(s);
}

// ---- the wager ----

/** The stake that lies on the table until the first flip. */
let staking: StakeId = "sand";
/** The small hourglass is on the move, and nobody may touch anything. */
let tossing = false;
/** A finger that came down before this moment meant something else, perhaps the button that was there before. */
let armed = 0;
let pressed = 0;
/** Said once in a lifetime, for as long as the first wager is on the table. */
let news = false;

/** The small golden hourglass comes, and with it the table. */
async function deal(s: State) {
  tossing = true;
  enter("wager");
  playMood("wager");
  await director.table(s);
  tossing = false;
  if (run !== s) return;
  news = firstTime("wager");
  if (!stakes(s).includes(staking)) staking = "sand";
  table(s, true);
}
/** Stakes, ladder and the two ways to go on. `fresh` buttons take a moment before they obey. */
function table(s: State, fresh = false) {
  const { stake, rung } = s.wager!, id = stake ?? staking, { prize, cost } = STAKES[id], best = s.grid.find((p) => p?.id === brightest(s)), open_ = stakes(s);
  const price = id === "house" && best ? `碎掉最亮的「${KINDS[best.kind].sizes[best.lv - 1]}」` : cost, odds = ODDS[rung];
  if (fresh) armed = performance.now() + 650;
  open("wager", `<div class="table sheet${fresh ? " fresh" : ""}" style="--c:${GLORY[Math.max(0, rung - 1)]!.c}">
    <h2>翻沙賭局${s.star > 1 ? `<small>星光 ${times(s.star)}</small>` : ""}</h2>
    ${news ? `<p class="news">翻贏了，這一局的光永遠變亮；翻輸了，就付代價。</p>` : ""}
    ${stake ? "" : `<div class="stakes">${STAKE_IDS.map((x, i) => `<button class="btn" data-do="stake" data-id="${x}" aria-pressed="${x === id}"${open_.includes(x) ? "" : " disabled"}>${STAKES[x].name}<small>${open_.includes(x) ? `最高 ${times(STAKES[x].prize[4])}` : x === "crack" ? "玻璃撐不住" : "還沒有房子"}</small><kbd>${i + 1}</kbd></button>`).join("")}</div>`}
    <ol class="rungs">${prize.map((p, i) => `<li class="${i < rung ? "won" : i === rung ? "next" : ""}" style="--c:${GLORY[i]!.c};--i:${i}"><b>${times(p)}</b><small>${Math.round(ODDS[i]! * 100)}%</small></li>`).join("")}</ol>
    <p class="price">${!odds ? "到頂了，帶它回家吧。" : rung ? `輸了：${times(prize[rung - 1]!)} 沒了，${price}` : `輸了：${price}`}</p>
    <div class="ways"><button class="btn big" data-do="stop">${rung ? `收手<small>帶走 ${times(prize[rung - 1]!)}</small>` : "不賭<small>直接天亮</small>"}</button>${odds ? `<button class="btn go big" data-do="toss">${rung ? "再翻一次" : "翻！"}<small>${Math.round(odds * 100)}% 會贏</small></button>` : ""}</div>
  </div>`);
  if (!tossing) director.threaten(id, s);
  frame();
}
function lay(id: StakeId) {
  if (!run || tossing || run.wager?.stake || !stakes(run).includes(id)) return;
  staking = id;
  table(run);
  screen.querySelector<HTMLElement>(`[data-id="${id}"]`)!.focus();
}
/** Carries out one decision at the table and shows what comes of it. */
async function gamble(on: boolean) {
  const s = run;
  if (!s?.wager || phase !== "wager" || tossing || pressed < armed || screen.dataset.kind !== "wager") return;
  const events = step(s, on ? (s.wager.stake ? { t: "again" } : { t: "bet", stake: staking }) : { t: s.wager.stake ? "bank" : "pass" });
  if (!events.length) return void sfx.nope();
  meet(s);
  remember();
  tossing = true;
  news = false;
  screen.querySelector(".table")!.classList.add("busy");
  await director.play(events, s, need(s));
  applySettings();
  tossing = false;
  reveal(events);
  if (run !== s) return;
  if (s.phase === "wager") return table(s, true);
  close();
  dawnOf(s);
}

/** Starts the day the state is standing in. */
function dawnOf(s: State) {
  playMood("day", s.day);
  setDusk(0);
  enter("busy");
  director.begin(s, need(s));
  void director.daylight(s, 0.8);
  ready();
  const omen = omenOf(s);
  // The omen speaks once what was chosen has had its moment.
  if (omen) void stage.wait(0.9).then(() => run === s && s.phase === "build" && director.omen(omen));
}

function finish(s: State, goal: number) {
  queued = null;
  hud.say(null);
  const won = s.phase === "won";
  void (won ? director.triumph() : director.shatter()).then(() => {
    if (run !== s) return;
    enter("end");
    const best = s.day > save.bestDay || (s.day === save.bestDay && s.total > save.bestLight);
    if (best) (save.bestDay = s.day), (save.bestLight = s.total);
    const opened = won && !daily && s.rank === save.open && save.open < MAX_RANK ? `<p class="sub">難度 ${++save.open} 開放了。</p>` : "";
    if (daily && (!save.daily || save.daily.date !== daily || s.total > save.daily.light)) save.daily = { date: daily, day: s.day, light: s.total, won };
    persist();
    playMood(won ? "title" : "end");
    const sky = s.stars.length ? `<p class="sub">天上多了 ${s.stars.length} 顆星，星光 ${times(s.star)}</p>` : "";
    const days = won ? s.day : s.day - 1;
    open("end", `
      <h2>${won ? (s.day > LAST_DAY ? `第 ${s.day} 天，城還在` : "十二天，城還在") : days ? `沙漏碎了。這座城撐了 ${days} 天` : "沙漏碎了"}</h2>
      ${opened || (won ? "" : `<p class="sub">最後一晚 ${fmt(s.light)}／${fmt(goal)} 光</p>`)}
      <div class="tally"><div><b>${fmt(s.total)}</b><span>一共的光</span></div><div><b>${fmt(s.tally.best)}</b><span>最亮的一夜</span></div><div><b>${fmt(s.tally.built)}</b><span>蓋了幾棟</span></div><div><b>${fmt(s.tally.smashed)}</b><span>碎了幾棟</span></div></div>
      ${sky}
      ${found.length ? `<p class="sub">這局發現：${found.map((id) => SECRETS[id].name).join("、")}</p>` : ""}
      <div class="ends">${won ? `<button class="btn go big" data-do="onward">繼續蓋下去</button>` : `<button class="btn go big" data-do="again">再蓋一座</button>`}<button class="btn big" data-do="title">回標題</button></div>`);
  });
}
function onward() {
  const s = run;
  if (!s) return;
  close();
  stage.wide = 0;
  step(s, { t: "onward" });
  remember();
  choose(s);
}

function begin(date: string | null) {
  unlearn();
  daily = date;
  found = [];
  queued = held = stage.hand = null;
  const seed = date ? [...`沙漏城${date}`].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619), 2166136261) : (Math.random() * 2 ** 31) | 0;
  run = newGame(seed, date ? 0 : save.rank);
  remember();
  close();
  void raise(run);
}
/** Brings a city on stage out of the dark. */
async function raise(s: State) {
  enter("busy");
  stage.exhibit = stage.omen = stage.hint = null;
  stage.wide = 0;
  stage.lamps = stage.chill = 0;
  await stage.tween(0.25, (k) => (stage.fade = 1 - k));
  stage.show(s);
  stage.hour = 0.35;
  stage.sand = 1;
  void stage.tween(0.7, (k) => (stage.fade = k));
  hud.outlook(null, false);
  if (s.phase === "choose") {
    hud.sync(s, need(s), null);
    director.begin(s, need(s));
    return choose(s);
  }
  if (s.phase === "won") return finish(s, need(s));
  if (s.phase === "wager") {
    hud.sync(s, need(s), null);
    director.begin(s, need(s));
    return deal(s);
  }
  dawnOf(s);
}

// ---- title ----

/** A city worth looking at: something of everything, and nothing that would break. */
function showcase(): State {
  const s = newGame(5), put = (kind: Kind, lv: number, c: number, r: number) => (s.grid[cell(c, r)] = { id: s.next++, kind, lv, age: 0 });
  s.laws.soft = 9;
  const rows: [Kind, number][][] = [
    [["garden", 2], ["house", 2], ["mill", 3], ["house", 4], ["bell", 3], ["garden", 3], ["house", 1]],
    [["mill", 1], ["bell", 2], ["house", 3], ["bell", 5], ["garden", 4], ["house", 2], ["lamp", 2]],
    [["house", 1], ["lamp", 3], ["mirror", 3], ["garden", 2], ["house", 3], ["bell", 1]],
  ];
  rows.forEach((row, r) => row.forEach(([kind, lv], i) => put(kind, lv, r < 2 ? i : i + 1, r)));
  // Third row has no room at the edges.
  for (const c of [0, COLS - 1]) s.grid[cell(c, 2)] = null;
  put("lamp", 4, CENTER, 3);
  return s;
}
let shown: State = showcase();
let turning = false;

function title() {
  unlearn();
  run = null;
  held = queued = stage.hand = null;
  hud.say(null);
  hud.note(null);
  point(null);
  stage.exhibit = stage.omen = stage.hint = null;
  stage.wide = 1;
  shown = showcase();
  stage.show(shown);
  stage.hour = 1.9;
  stage.sand = 0.55;
  stage.flow = 0.5;
  stage.lamps = stage.chill = 0;
  stage.fade = 1;
  for (const b of stage.bodies.values()) b.lit = 0.25;
  enter("title");
  playMood("title");
  welcome();
}
function welcome() {
  const kept = save.run, done = save.daily?.date === today() ? save.daily : null;
  open("title", `
    <div><h1 class="logo">沙漏城</h1><p class="pitch">城市住在沙漏裡。<br>每天傍晚，都要翻一次。</p></div>
    <div><div class="menu">
      ${kept ? `<button class="btn go big" data-do="resume">繼續第 ${kept.day} 天</button><button class="btn" data-do="start">重新開始</button>` : `<button class="btn go big" data-do="start">開始</button>`}
      ${save.open ? `<div class="rank"><button class="btn round" data-do="easier" aria-label="降低難度">−</button><span>難度 <b>${save.rank}</b><small>${save.rank ? `每晚要的光多 ${Math.round((RANK_STEP ** save.rank - 1) * 100)}%` : "原本的樣子"}</small></span><button class="btn round" data-do="harder" aria-label="提高難度">＋</button></div>` : ""}
      <button class="btn" data-do="daily">今日挑戰${done ? `<small>最好：${done.won ? "撐過十二天" : `第 ${done.day} 天`}</small>` : ""}</button>
      <button class="btn" data-do="lesson">怎麼玩</button>
      <div class="two"><button class="btn" data-do="gallery">${ICON.book}圖鑑</button><button class="btn" data-do="settings">${ICON.gear}設定</button></div>
    </div>
    <p class="best">${save.bestDay ? `最遠到過 <b>第 ${save.bestDay} 天</b>` : "點一下沙漏，把它翻過去。"}</p></div>`);
  frame();
}
/** Turning the glass on the title is the whole idea of the game in one move. */
async function turnTitle() {
  if (turning || phase !== "title") return;
  turning = true;
  const s = shown, events = step(s, { t: "flip" }).filter((e) => e.t === "flip" || e.t === "fall" || e.t === "fuse" || e.t === "settle" || e.t === "ring" || e.t === "count" || e.t === "dawn");
  director.begin(s, Infinity);
  await director.play(events, s, Infinity);
  turning = false;
  Object.assign(s, { phase: "build", day: 1, light: 0, cracks: 0 });
  if (phase !== "title" || shown !== s) return;
  stage.wide = 1;
  playMood("title");
  void stage.tween(3, (k) => ((stage.hour = 0.35 + 1.5 * k), (stage.sand = 1 - 0.4 * k)));
}

// ---- collection and settings ----

let look: { kind: Kind; lv: number; night: boolean } = { kind: "house", lv: 1, night: false };
let back: () => void = title;

function gallery() {
  back = title;
  enter("show");
  const { kind, lv, night } = look, k = KINDS[kind], known = save.met.includes(`${kind}${lv}`);
  void stage.g.load(`${kind}${lv}`, true);
  stage.exhibit = { mesh: `${kind}${lv}`, turn: stage.exhibit?.turn ?? 0.5, lit: night ? 1 : 0, hour: night ? 4 : 1.5, close: true };
  open("show", `
    <div class="tabs"><button class="btn" aria-selected="true">建築</button><button class="btn" data-do="secrets">祕密 ${save.secrets.length}／${Object.keys(SECRETS).length}</button><button class="btn round" data-do="lamp" aria-label="${night ? "看白天" : "看晚上"}">${night ? ICON.sun : ICON.moon}</button><button class="btn round" data-do="back" aria-label="關閉">${ICON.close}</button></div>
    <div class="plaque sheet">
      <div class="tabs"><button class="btn round" data-do="smaller" aria-label="小一級">${ICON.prev}</button><h2>${known ? k.sizes[lv - 1] : "還沒蓋過"}</h2><button class="btn round" data-do="larger" aria-label="大一級">${ICON.next}</button></div>
      <p style="--c:${k.tint}">${pips(lv)}　${k.rule}</p>
      <div class="kinds">${KIND_IDS.map((id) => `<button class="btn${id === kind ? " on" : ""}" data-do="kind" data-kind="${id}">${KINDS[id].name}</button>`).join("")}</div>
    </div>`);
  frame();
}
function secrets() {
  open("sheet", `<div class="sheet"><button class="btn round x" data-do="gallery" aria-label="關閉">${ICON.close}</button><h2>祕密</h2><ul class="secrets">${(Object.keys(SECRETS) as SecretId[]).map((id) => (save.secrets.includes(id) ? `<li class="got"><b>${SECRETS[id].name}</b>${SECRETS[id].done}</li>` : `<li><b>？</b>${SECRETS[id].hint}</li>`)).join("")}</ul></div>`);
}
const SWITCHES = { sfx: "音效", music: "音樂", fast: "動作快一點", follow: "畫面跟著沙漏轉", calm: "減少晃動" } as const;
function settings() {
  const playing = run !== null;
  open("sheet", `<div class="sheet"><button class="btn round x" data-do="back" aria-label="關閉">${ICON.close}</button><h2>設定</h2>
    <div>${(Object.keys(SWITCHES) as (keyof typeof SWITCHES)[]).map((id) => `<button class="toggle" data-do="switch" data-id="${id}" aria-pressed="${save[id]}">${SWITCHES[id]}</button>`).join("")}</div>
    <ol class="how"><li>每蓋一棟，用掉一份沙。沙流完，城就翻過去。</li><li>同樣的三棟靠在一起，合併變大。</li><li>每掉 1 格，光多一倍。每掉 3 格，最前面多碎一棟。</li><li>每晚的光要夠，不夠玻璃就裂。裂三次就碎。</li></ol>
    ${lesson ? `<div class="foot"><button class="btn" data-do="title">離開教學，回標題</button></div>` : playing ? `<div class="foot"><button class="btn" data-do="title">存檔，回標題</button><button class="btn" data-do="again">放棄，重新開始</button></div>` : ""}</div>`);
}

const DO: Record<string, (e: HTMLElement) => void> = {
  start: () => (newcomer() ? teach(() => begin(null)) : begin(null)),
  again: () => begin(daily),
  daily: () => (newcomer() ? teach(() => begin(today())) : begin(today())),
  lesson: () => teach(lesson?.then ?? (save.run ? title : () => begin(null))),
  learned: () => (firstTime("lesson"), lesson!.then()),
  resume: () => ((run = save.run), (daily = save.runDaily), (found = []), close(), void raise(run!)),
  title,
  onward,
  gallery,
  secrets,
  settings: () => ((back = welcome), settings()),
  back: () => (!run ? back() : phase === "wager" ? table(run) : close()),
  easier: () => ((save.rank = Math.max(0, save.rank - 1)), persist(), welcome()),
  harder: () => ((save.rank = Math.min(save.open, save.rank + 1)), persist(), welcome()),
  take: (e) => void take(Number(e.dataset.i)),
  stake: (e) => lay(e.dataset.id as StakeId),
  toss: () => void gamble(true),
  stop: () => void gamble(false),
  lamp: () => ((look.night = !look.night), gallery()),
  smaller: () => ((look.lv = look.lv > 1 ? look.lv - 1 : MAX_LEVEL), gallery()),
  larger: () => ((look.lv = (look.lv % MAX_LEVEL) + 1), gallery()),
  kind: (e) => ((look.kind = e.dataset.kind as Kind), gallery()),
  switch: (e) => {
    const id = e.dataset.id as keyof typeof SWITCHES;
    save[id] = !save[id];
    e.setAttribute("aria-pressed", String(save[id]));
    persist();
    applySettings();
  },
};

// ---- input ----

/** A blueprint being dragged: which, where it was picked up, and whether it has really moved. */
let drag: { i: number; x: number; y: number; moved: boolean; was: boolean } | null = null;
/** A finger put down on the city with a blueprint in hand: where, whether it has moved, and whether it touched the very place already shown. */
let press: { x: number; y: number; moved: boolean; sure: boolean } | null = null;
/** Under a fingertip nothing can be seen, so a blueprint that is dragged floats above it. A tap means exactly what it touches. */
const under = (e: PointerEvent, dragged: boolean) => stage.cellAt(e.clientX, e.clientY - (dragged && e.pointerType !== "mouse" ? 58 : 0));
const playing = () => (phase === "play" || phase === "busy") && !screen.classList.contains("on");

function release(e: PointerEvent) {
  const at = drag && !drag.moved ? null : under(e, true);
  if (held !== null && at && playing()) return void (sfx.drop(), act({ t: "build", hand: held, c: at[0], r: at[1] }));
  aim(null);
  if (lesson && run && phase === "play") pick(null), coach(run);
}
$("#cards").addEventListener("pointerdown", (e) => {
  const card = (e.target as HTMLElement).closest<HTMLElement>(".card");
  if (!card || !playing()) return;
  const i = Number(card.dataset.i);
  drag = { i, x: e.clientX, y: e.clientY, moved: false, was: held === i };
  hud.say(null);
  point(null);
  pick(i);
});
window.addEventListener("pointermove", (e) => {
  if (!playing()) return;
  if (drag) {
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 10) return;
    drag.moved = true;
    return aim(under(e, true));
  }
  if (press) {
    if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) return;
    if (!press.moved) aim(null);
    press.moved = true;
    return aim(under(e, true));
  }
  if (e.target !== canvas) return void (held === null && e.pointerType === "mouse" && inspect(null));
  if (held !== null) aim(e.pointerType === "mouse" ? under(e, false) : null);
  else if (e.pointerType === "mouse") inspect(stage.at(e.clientX, e.clientY));
});
window.addEventListener("pointerup", (e) => {
  if (!drag) return;
  const { moved, was } = drag;
  if (moved) release(e);
  // A second tap on the same card puts it back.
  else if (was) pick(null);
  drag = null;
});
window.addEventListener("pointercancel", () => ((drag = press = null), aim(null)));
canvas.addEventListener("pointerdown", (e) => {
  if (phase === "title") return void turnTitle();
  if (phase === "night" || tossing) return void (stage.speed = (save.fast ? 1.7 : 1) * 2.6);
  if (!playing()) return;
  if (held !== null) {
    const at = under(e, false), h = stage.hint;
    if (e.pointerType === "mouse") return aim(at);
    // Anywhere from which it would come to rest in the same place counts as the same place.
    press = { x: e.clientX, y: e.clientY, moved: false, sure: !!at && !!h && !!run && at[0] === h.c && landing(run, h.kind, at[0], at[1]) === h.r };
    if (!press.sure) aim(at, true);
    return;
  }
  const at = stage.g.pick(e.clientX, e.clientY, 1.2);
  const who = stage.crowd.greet(at[0], at[1]);
  if (who) return sfx.chirp(who);
  const id = stage.at(e.clientX, e.clientY);
  if (e.pointerType !== "mouse") inspect(id === stage.hover ? null : id);
});
canvas.addEventListener("pointerup", (e) => {
  applySettings();
  const p = press;
  press = null;
  if (held === null || drag) return;
  if (e.pointerType === "mouse" || p?.moved) return release(e);
  // There is no taking back a building, so a tap first shows what it would do.
  if (p?.sure && over && playing()) sfx.drop(), void act({ t: "build", hand: held, c: over[0], r: over[1] });
});
screen.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-do]");
  if (!el) return void (phase === "title" && screen.dataset.kind === "title" && turnTitle());
  sfx.click();
  DO[el.dataset.do!]!(el);
});
$("#menu").addEventListener("click", () => tossing || (sfx.page(), settings()));
$("#coach").addEventListener("click", (e) => (e.target as HTMLElement).closest("button") && (sfx.click(), DO.learned!(screen)));
$("#flip").addEventListener("click", () => phase === "play" && void act({ t: "flip" }));
const peeker = $("#peek");
peeker.addEventListener("pointerdown", (e) => (peeker.setPointerCapture(e.pointerId), peek(true)));
for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) peeker.addEventListener(t, () => peek(false));

/** Cell steered with the arrow keys. */
let cursor: [number, number] = [CENTER, 0];
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (phase === "wager") return void (tossing || (screen.dataset.kind === "wager" ? settings() : DO.back!(screen)));
    if (screen.classList.contains("on") && (run || phase === "show") && phase !== "choose" && phase !== "end") return DO.back!(screen);
    if (held !== null) return pick(null);
    if (playing()) settings();
    return;
  }
  if (phase === "wager" && !e.repeat) {
    const id = STAKE_IDS[Number(e.key) - 1];
    if (id) lay(id);
    else if (e.key === "f" || e.key === "F") void gamble(true);
    else if (e.key === "Enter" && document.activeElement?.tagName !== "BUTTON") void gamble(false);
    return;
  }
  if (!playing() || !run) return;
  const step_ = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key];
  const n = Number(e.key);
  if (n >= 1 && n <= run.hand.length) pick(n - 1);
  else if (e.key === "f" || e.key === "F") return void act({ t: "flip" });
  else if (e.key === "p" || e.key === "P") return void (e.repeat || peek(true));
  else if ((e.key === "Enter" || e.key === " ") && held !== null && document.activeElement?.tagName !== "BUTTON") return void act({ t: "build", hand: held, c: cursor[0], r: cursor[1] });
  else if (!step_) return;
  if (step_) {
    const c = Math.max(0, Math.min(COLS - 1, cursor[0] + step_[0]));
    let r = Math.max(0, Math.min(ROWS - 1, cursor[1] + step_[1]));
    while (!inside(c, r)) r += r > (ROWS - 1) / 2 ? 1 : -1;
    cursor = [c, r];
    e.preventDefault();
  }
  if (held !== null) aim(cursor);
});
window.addEventListener("keyup", (e) => (e.key === "p" || e.key === "P") && peek(false));
window.addEventListener("blur", () => peek(false));
window.addEventListener("resize", () => (stage.resize(), frame()));
window.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("visibilitychange", () => pauseAudio(document.hidden));
for (const t of ["pointerdown", "pointerup", "keydown"] as const) window.addEventListener(t, unlockAudio);
for (const t of ["pointerdown", "keydown"] as const) window.addEventListener(t, () => (pressed = performance.now()), true);

// ---- opening ----

stage.onFrame = (dt) => hud.place(dt);
stage.crowd.onDrop = sfx.tumble;
stage.crowd.onOpen = sfx.umbrella;
applySettings();
stage.resize();
{
  const bar = $("#load i"), meshes = ["plate", "ledge", "frame", "clock", "folk", ...new Set(showcase().grid.flatMap((p) => (p ? [meshOf(p)] : [])))];
  let built = 0, sky = 0;
  const progress = () => (bar.style.width = `${(sky * 0.45 + (built / meshes.length) * 0.55) * 100}%`);
  await Promise.all([stage.g.open((k) => ((sky = k), progress())), ...meshes.map((m) => stage.g.load(m).then(() => (built++, progress())))]);
}
prepareAudio();
// Measuring takes a moment and looks odd, so the loading screen stays until it is over: whoever sees the title can play.
stage.show(showcase());
stage.update(0);
await stage.tune();
title();
stage.update(0);
stage.start();
