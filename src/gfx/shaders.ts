/** What only this city needs to draw: its sky, the glass, the sand, the mist between, and the people. The rest comes with the engine. */
import { CRACK, DEPTH, ENGINE, FRAME, FULL, HEAD, LIGHT, library, NOISE, PAINT, SHADOW, SKY, swarmShaders } from "@leeabc/engine";
import { WAIST } from "./glass.ts";
import { HIPS, WEARERS, stuff } from "./models/scenery.ts";

/** Marches the clouds: a sea far below, towers on the horizon, thin veils above. Rounded cells carve the billows. */
const CLOUDS = `${HEAD}${FULL}
@group(0) @binding(2) var tile: sampler;${NOISE}${CRACK}
struct Face { m: mat3x3f, sunA: vec3f, sunB: vec3f }
@group(1) @binding(0) var<uniform> C: Face;
/* Towers stand to both sides so that the middle of the sky stays open. */
fn tower(p: vec2f, c: vec2f, r: f32, h: f32) -> f32 { let d = (p - c) / r; return h * exp(-dot(d, d)); }
fn puffs(p: vec3f) -> f32 { return textureSample(crack, tile, p).w; }
fn dens(p: vec3f) -> f32 {
  let far = length(p.xz); let hill = hills(vec3f(p.xz * .011, .4)); let swell = hills(vec3f(p.xz * .045, .8));
  let rise = tower(p.xz, vec2f(-9.6, -15.), 3.9, 6.2) + tower(p.xz, vec2f(-14.5, -18.), 4.5, 8.) + tower(p.xz, vec2f(-5.4, -21.), 3.6, 3.) + tower(p.xz, vec2f(11.2, -16.), 3.6, 5.2) + tower(p.xz, vec2f(16.5, -19.), 4.6, 8.5) + tower(p.xz, vec2f(6.8, -24.), 4.6, 3.1) + ss(-6., 4., p.z) * ss(7., 16., far) * pow(ss(.40, .85, hill), 1.4) * 8.5;
  let shape = -1.25 + swell * .9 + rise * (.75 + .5 * swell) - p.y; let veil = ss(4.6, 5.2, p.y) * ss(6.6, 5.8, p.y);
  if (shape < -1. && veil <= 0.) { return 0.; }
  let e = p * (1. - .52 * ss(5., 15., far)); let puff = puffs(e * .055) * .50 + puffs(e * .131 + .3) * .28 + puffs(e * .31 + .7) * .14 + puffs(e * .71 + .1) * .08;
  let wisp = hills(p * vec3f(.020, .05, .011) + .2) * .6 + hills(p * vec3f(.07, .12, .031)) * .4;
  let k = saturate((shape * mix(.55, .40, ss(5., 15., far)) + (puff - .52) * 2.1) * 2.4) * ss(-4.2, -2.8, p.y); return max(k, veil * saturate((wisp - .56) * 3.) * .28); }
fn light(p: vec3f, l: vec3f) -> f32 { var t = 0.; let s = 1. + .11 * length(p.xz); for (var i = 1; i <= 6; i++) { t += dens(p + l * f32(i * i) * .085 * s) * f32(i) * .17; } return exp(-t * 1.9) * .8 + exp(-t * .32) * .2; }
@fragment fn fs(u: U) -> @location(0) vec4f {
  let d = normalize(C.m * vec3f(u.uv * 2. - 1., 1.)); var T = 1.; var g = 0.; var b = 0.; var silver = 0.; var t = .6 + .4 * h21(u.at.xy);
  for (var i = 0; i < 128 && T > .02; i++) { let p = d * t; let k = dens(p); let st = .08 + t * .023;
    if (k > .01) { let a = 1. - exp(-k * st * 3.2); let A = light(p, C.sunA); let B = light(p, C.sunB); let edge = .45 + .55 * (1. - exp(-k * 3.)); g += T * a * A * edge; b += T * a * B * edge; silver += T * a * (1. - k) * B; T *= 1. - a; }
    t += st; }
  let c = 1. - T; if (c <= 0.) { return vec4f(0.); } return vec4f(c, g / c, b / c, silver / c); }`;

/** What the glass, the sand and the sky are up to. */
const HALL = `
struct Hall { level: vec4f, g: vec2f, z: f32, flow: f32, aura: vec3f, drop: f32, spread: f32, steps: f32, wounds: array<vec4f, 3> }
@group(1) @binding(2) var<uniform> H: Hall;
`;
/** How far the painted backdrop reaches, and how much wider than the lens the sky is shown. */
export const BACKDROP = 1.25;
const BACK = `${HEAD}${FRAME}${NOISE}${SKY}${FULL}${HALL}
@group(1) @binding(0) var backdrop: texture_2d<f32>;
/* Northern lights: folded curtains with a sharp hem and rays that climb and fade. */
fn aurora(w: vec3f) -> vec3f { let p = w.xy / max(-w.z, .25); var c = vec3f(0.);
  for (var i = 0; i < 2; i++) { let f = f32(i); let n = hills(vec3f(p.x * .13 + f * .37, F.time * .006 + f * .3, F.time * .004)); let m = hills(vec3f(p.x * .42 + n, .6 - f * .2, F.time * .011)); let h = p.y - (.02 + f * .30 + (n - .5) * 1.5 + (m - .5) * .35);
    let ray = hills(vec3f(p.x * 2.1 + m * .9, f * .5 + .1, F.time * .03)); let a = ss(-.03, .05, h) * exp(-max(h, 0.) * (2.1 + 2.6 * ray)) * (.12 + 2.6 * ray * ray * ray); c += mix(vec3f(.10, .95, .55), vec3f(.50, .22, 1.05), saturate(h * 1.7 + f * .25)) * a * (1. - .35 * f); }
  return c; }
fn stars(w: vec3f) -> f32 { var s = 0.; for (var k = 0; k < 2; k++) { let q = w * (38. + f32(k) * 37.); let c = floor(q); let h = h21(c.xy + c.z * 17.3 + f32(k) * 5.); if (h > .86) { let d = length(fract(q) - .5 - (vec3f(h11(h * 91.), h11(h * 37.), h11(h * 53.)) - .5) * .6); s += exp(-d * d * 300.) * (.5 + pow(h11(h * 777.), 5.) * 7.) * (.75 + .25 * sin(F.time * 2. + h * 900.)); } } return s; }
fn near(p: vec2f) -> vec4f { return textureSampleLevel(backdrop, lin, p, 0.); }
@fragment fn fs(u: U) -> @location(0) vec4f {
  let a = F.inv * vec4f(u.uv.x * 2. - 1., 1. - u.uv.y * 2., 1., 1.); let d = normalize(a.xyz / a.w - F.eye); let w = normalize(F.spin * vec3f(d.xy * 2.1, d.z));
  var q = w.xy / max(-w.z, .05); q += (textureSample(noise, tile, vec3f(q * .9, F.time * .006)).xy - .5) * .010; let p = q * ${(0.5 / BACKDROP).toFixed(3)} + .5; let t = .9 / vec2f(textureDimensions(backdrop));
  let k = mix(textureSampleLevel(clouds, lin, w, 0.), (near(p + t * vec2f(1., .4)) + near(p + t * vec2f(-.4, 1.)) + near(p + t * vec2f(-1., -.4)) + near(p + t * vec2f(.4, -1.))) * .25, step(max(abs(q.x), abs(q.y)), ${(BACKDROP - 0.01).toFixed(2)}) * step(w.z, 0.));
  var c = veiled(w, k); let clear = 1. - k.r;
  if (F.stars > .001) { let band = sq(saturate(1. - abs(dot(w, normalize(vec3f(.5, .35, -.8)))) * 1.9)); let r = w * 1.3; let milk = band * pow(hills(r * .8) * .6 + hills(r * 2.3) * .4, 2.6) * 2.4;
    c += F.stars * clear * (stars(w) * vec3f(.85, .92, 1.1) * 1.5 + milk * vec3f(.30, .34, .62) + band * milk * vec3f(.5, .22, .3) * .6) * ss(-.25, .15, w.y + .2); if (w.z < 0.) { c += aurora(w) * F.stars * H.aura * (.30 + .70 * clear); } }
  let s = dot(w, F.sunW); c += F.glare * F.sunDisc * clear * (ss(.99955, .99985, s) * 26. + pow(saturate(s), 900.) * 3.);
  /* Measured on the picture plane, so that the disc stays round wherever it hangs. */
  let m = (w.xy / max(-w.z, .05) + F.moonW.xy / F.moonW.z) / .062; let r = dot(m, m);
  if (w.z < 0. && F.moonDisc > 0.) { let crater = hills(vec3f(m * .21, .3)) * .6 + hills(vec3f(m * .55, .7)) * .4; c = mix(c, vec3f(.78, .82, .90) * (.30 + 1.1 * crater) * (1.15 - .5 * r), F.moonDisc * ss(1.04, .97, r) * (clear * .7 + .3)); c += F.moonDisc * vec3f(.35, .42, .62) * exp(-r * .16) * .30 * (.5 + .5 * clear); }
  return vec4f(grit(enc(max(c, vec3f(0.))), u.at.xy), 1.); }`;

/** The people and their animals: one model drawn many times. What someone does not wear is folded away, and limbs, tails and umbrellas are posed here. */
const FOLK = `${HEAD}${FRAME}
struct V { @builtin(position) at: vec4f, @location(0) pos: vec3f, @location(1) nrm: vec3f, @location(2) rest: vec3f, @location(3) @interpolate(flat, either) who: vec2u, @location(4) @interpolate(flat, either) look: vec4f, @location(5) @interpolate(flat, either) orb: f32 }
const WHO = array<u32, ${WEARERS.length}>(${WEARERS.map((n) => `${n}u`).join(", ")});
fn rx(a: f32) -> mat3x3f { let s = sin(a); let c = cos(a); return mat3x3f(1., 0., 0., 0., c, s, 0., -s, c); }
fn turned(p: vec3f, h: vec3f, m: mat3x3f) -> vec3f { return m * (p - h) + h; }
/* at: xyz, scale. pose: yaw, roll, stride, umbrella. look: coat, trousers, lantern, walk phase. mood: left arm up, right arm up, crouch, lean. own: trade, tail, nod, light in the staff. */
@vertex fn vs(@location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) uv: vec2f, @location(3) tag: vec4f, @location(4) at: vec4f, @location(5) pose: vec4f, @location(6) look: vec4f, @location(7) mood: vec4f, @location(8) own: vec4f) -> V {
  var p = pos; var n = nrm.xyz; let part = u32(tag.y * 255. + .5); let job = u32(own.x + .5); let stuff_ = u32(nrm.w * 127. + .5); let w = sin(look.w) * pose.z; var who = WHO;
  let coat = vec4f(look.xyz, pose.w); if (((who[stuff_] >> job) & 1u) == 0u) { return V(vec4f(2., 2., 2., 1.), vec3f(0.), vec3f(0.), pos, vec2u(stuff_, job), coat, own.w); }
  let beast = job > 7u; let hip = select(select(${HIPS.rabbit}, ${HIPS.dog.toFixed(2)}, job == 9u), ${HIPS.cat}, job == 8u);
  if (beast && part != 5u) { var h = vec3f(0.); var m = mat3x3f(1., 0., 0., 0., 1., 0., 0., 0., 1.); let paw = part == 7u || part == 8u;
    if (paw) { h = vec3f(0., hip, select(-.13, .13, p.z > 0.)); m = rx(select(-w, w, part == 7u) * .55); }
    else if (part == 9u) { h = vec3f(0., hip + .1, -.16); let s = sin(own.y); let c = cos(own.y); m = mat3x3f(c, s, 0., -s, c, 0., 0., 0., 1.); }
    else if (part == 10u) { h = vec3f(0., hip + .1, .12); m = rx(own.z); }
    p = turned(p, h, m); n = m * n;
    /* Sitting: the front stays up, the back goes down. */
    if (!paw || p.z < 0.) { p.y = max(p.y - mood.z * select(saturate(.6 - p.z * 2.), 1., paw) * hip * .62, 0.); } }
  else if (part == 1u || part == 2u) { let m = rx(select(-w, w, part == 1u) * .7); p = turned(p, vec3f(0., .42, 0.), m); n = m * n; }
  else if (part == 3u) { let m = rx(mix(-w * .6, -2.75, mood.x)); p = turned(p, vec3f(0., .74, 0.), m); n = m * n; }
  else if (part == 4u) { let m = rx(mix(mix(w * .6, -2.5, saturate(pose.w * 2. + look.z * .35)), -2.75, mood.y)); p = turned(p, vec3f(0., .74, 0.), m); n = m * n; }
  else if (part == 5u) { let u = saturate(pose.w); let h = vec3f(.13, 1.12, .06); var e = p - h; e = e * vec3f(.06 + 1.34 * u, mix(1.5, 1.15, u), .06 + 1.34 * u) * select(0., 1., u > 0.); p = h + e; n.y = mix(.1, n.y, u); if (beast) { p -= vec3f(.13, .95 - hip * 1.6, .06); } }
  else if (part == 6u) { p = mix(vec3f(.13, .62, .1), p, look.z); }
  if (!beast) { if (part != 1u && part != 2u) { let m = rx(mood.w); p = turned(p, vec3f(0., .36, 0.), m); n = m * n; } p.y *= 1. - .34 * mood.z; }
  p.y += abs(cos(look.w)) * pose.z * .03; let s = sin(pose.x); let c = cos(pose.x); let a = sin(pose.y); let b = cos(pose.y); let M = mat3x3f(b, a, 0., -a, b, 0., 0., 0., 1.) * mat3x3f(c, 0., -s, 0., 1., 0., s, 0., c);
  let q = at.xyz + M * p * at.w; return V(F.vp * vec4f(q, 1.), q, M * n, pos, vec2u(stuff_, job), coat, own.w); }
`;
const FOLK_DRESSED = `${FOLK}${NOISE}${SKY}${SHADOW}${LIGHT}${PAINT}
/* Umbrella silk, lit from inside like a lantern while it carries someone. */
fn silk(h: f32) -> vec3f { if (h < .2) { return vec3f(1., .42, .12); } if (h < .4) { return vec3f(.10, .75, .80); } if (h < .6) { return vec3f(1., .72, .20); } if (h < .8) { return vec3f(.95, .25, .42); } return vec3f(.55, .36, 1.); }
fn dye(h: f32) -> vec3f { if (h < .2) { return vec3f(.42, .10, .07); } if (h < .4) { return vec3f(.10, .17, .24); } if (h < .55) { return vec3f(.46, .30, .10); } if (h < .7) { return vec3f(.12, .22, .15); } if (h < .85) { return vec3f(.36, .33, .28); } return vec3f(.24, .10, .20); }
/* Coats of fur by tone \`h\`, in one, two or three colours. */
fn fur(job: u32, h: f32, p: vec3f) -> vec3f { let patchy = step(.18, sin(p.z * 19. + h * 40.) * sin(p.x * 21. + p.y * 15. + h * 17.)); let stripe = ss(.1, .5, sin(p.z * 62. + p.y * 18.)); let pale = vec3f(.62, .56, .47);
  if (job == 8u) { if (h < .34) { return mix(vec3f(.58, .25, .06), vec3f(.30, .10, .02), stripe); } if (h < .52) { return vec3f(.035, .033, .04); } if (h < .74) { return mix(vec3f(.26, .25, .24), vec3f(.09, .085, .085), stripe); } return mix(pale, mix(vec3f(.50, .20, .05), vec3f(.05, .04, .04), step(0., p.z)), patchy); }
  if (job == 9u) { if (h < .36) { return vec3f(.52, .30, .10); } if (h < .58) { return vec3f(.17, .075, .03); } if (h < .8) { return mix(pale, vec3f(.22, .10, .04), patchy); } return mix(pale, vec3f(.10, .10, .11), step(.33, p.y)); }
  if (h < .45) { return vec3f(.70, .66, .60); } if (h < .75) { return vec3f(.32, .20, .11); } return mix(vec3f(.24, .23, .23), pale, patchy); }
@fragment fn fs(v: V, @builtin(front_facing) front: bool) -> @location(0) vec4f { let N = normalize(v.nrm) * select(-1., 1., front); let V_ = normalize(F.eye - v.pos); let mat = v.who.x; let job = v.who.y; let A = P.a[mat]; var alb = A.rgb; var emi = vec3f(0.); var trans = .2;
  switch mat {
    case ${stuff("coat")}u: { switch job { case 1u: { alb = vec3f(.30, .25, .19); } case 3u: { alb = vec3f(.05, .10, .24); } case 4u: { alb = vec3f(.05, .035, .14); } case 6u: { alb = silk(v.look.y) * .45; } default: { alb = dye(v.look.x) * .62; } } }
    case ${stuff("trousers")}u, ${stuff("hat")}u: { alb = dye(v.look.y) * .55; }
    case ${stuff("cat")}u, ${stuff("dog")}u, ${stuff("rabbit")}u: { alb = fur(job, v.look.y, v.rest); }
    case ${stuff("catCollar")}u, ${stuff("dogCollar")}u: { alb = silk(v.look.x) * .5; }
    case ${stuff("balloon")}u: { alb = silk(v.look.x) * .6; trans = 1.2; emi = alb * .12; }
    case ${stuff("orb")}u: { emi = A.rgb * (1.2 + 5. * v.orb); }
    case ${stuff("paper")}u: { alb = silk(v.look.x) * .55 * (.55 + .45 * ss(0., .2, abs(sin(atan2(v.rest.z - .06, v.rest.x - .13) * 4.)))); trans = 1.8; emi = alb * v.look.w * 1.3; }
    case ${stuff("lamp")}u: { emi = A.rgb * P.b[mat].z * (.15 + v.look.z); }
    default: {}
  }
  return vec4f(enc(max(shade(v.pos, N, V_, alb, .75, 0., .9, N, shadow(v.pos, N, v.at.xy, .0013), trans, glowAt(v.pos + N * .2)) + emi, vec3f(0.))), 1.); }`;

/** Sand behind the city, seen through an inner pane. Everything beyond \`level\` along gravity is sand, in both bulbs. */
const SAND = `${HEAD}${FRAME}${WAIST}${NOISE}${SKY}${SHADOW}${LIGHT}${HALL}
struct V { @builtin(position) at: vec4f, @location(0) pos: vec3f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { let p = vec3f((f32(i & 1u) * 2. - 1.) * 4.2, (f32(i >> 1u) * 2. - 1.) * 4.55, H.z); return V(F.vp * vec4f(p, 1.), p); }
@fragment fn fs(v: V) -> @location(0) vec4f { let p = v.pos; let g = H.g;
  let w = waist(p.y); let reach = w.x * sqrt(max(0., 1. - (p.z * p.z) / (w.y * w.y))) - .01; if (abs(p.x) > reach) { discard; }
  let high = p.y > 0.; let along = dot(p.xy, g); var lv = select(H.level.x, H.level.y, high); let down = select(-g.y, g.y, high); let side = dot(p.xy, vec2f(g.y, -g.x));
  /* The bulb being emptied has a funnel in its surface, the one being filled a heap. */
  let funnel = select(-1., 1., down < 0.); let tip = min(H.level.w * .42, select(1., max(0., 4.5 - lv) * .8, funnel < 0.)); lv += funnel * (tip * select(0., sq(1. - abs(side) / 1.8), abs(side) < 1.8) - abs(side) * .05 * min(1., tip * 8.));
  let d = along - lv + (hills(p * .4) - .5) * .10; var stream = 0.;
  if (d < 0.) { if (H.level.z <= 0. || abs(side) > .055 + .012 * sin(F.time * 9. + along * 4.) + .03 * hills(vec3f(along * .7 - F.time * 1.6, side * 2., .5)) + abs(p.y) * .006 || (along < -.05 && funnel > 0. && high) || (along < 0. && !high && funnel > 0.)) { discard; } stream = 1.; }
  let run = F.time * select(.25 * H.level.z * exp(-abs(side) * 1.4) * select(.3, 1., funnel > 0.), 3.2, stream > 0.); let q = vec3f(side, along - run, .3);
  let a = hills(q * vec3f(1.3, .42, 1.)); let b = hills(q * vec3f(6., 2.2, 1.)); let n = h21(floor(q.xy * 150.)); let slope = textureSample(noise, tile, q * vec3f(2.6, 1.1, 1.)).xyz * 2. - 1.;
  let lay = .5 + .5 * sin((along * 7. + a * 5.) * 1.6); let alb = mix(vec3f(.25, .12, .035), vec3f(.60, .34, .115), a * .55 + lay * .3 + b * .15) * (.80 + .40 * n); let N = normalize(vec3f(slope.xy * .35, 1.)); let V_ = normalize(F.eye - p);
  let rim = exp(-max(d, 0.) * 9.); var col = shade(p, N, V_, alb, .8, 0., .75 + .25 * rim, N, shadow(p, vec3f(0., 0., 1.), v.at.xy, .003), 1.1, glowAt(p) * .8);
  col *= mix(.55, 1., ss(.0, .55, reach - abs(p.x))); col += alb * rim * (F.keyCol * .10 + F.ambUp * .35);
  let grain = floor(p.xy * 170.); let glint = step(.996, h21(grain + floor(run * 3.))) * pow(saturate(dot(reflect(-V_, normalize(vec3f(h21(grain) - .5, h21(grain + 9.) - .5, .9))), F.key)), 6.); col += vec3f(1., .8, .5) * glint * F.keyCol * .9;
  return vec4f(enc(max(col * (1. + .15 * stream), vec3f(0.))), 1.); }`;

/** Loose grains falling through the neck: thousands of sparks whose whole life is a function of time. */
const GRAIN = `${HEAD}${FRAME}${DEPTH}${HALL}
struct V { @builtin(position) at: vec4f, @location(0) q: vec2f, @location(1) a: f32, @location(2) h: f32 }
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> V { let id = f32(n); let k = h11(id * 1.37 + 3.); let t = fract(F.time * (.75 + .5 * h11(id * 2.1)) * .62 + h11(id * .731)); let s = vec2f(H.g.y, -H.g.x);
  let b = H.g * (t * t * H.drop - .12) + s * (k - .5) * (.13 + H.spread * t * t * h11(id * .731) * .9); let c = F.vp * vec4f(b, -.62 - .35 * h11(id * 3.3), 1.); let q = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; let r = .004 + .007 * h11(id * 5.7);
  return V(vec4f(c.xy + (H.g * q.y * r * (1. + t * 7.) + s * q.x * r) * vec2f(F.view.y / F.view.x, 1.) * 2.6 * c.w * .09, c.zw), q, H.flow * ss(1., .9, t) * step(h11(id * 9.1), H.flow), k); }
@fragment fn fs(v: V) -> @location(0) vec4f { if (v.at.z > textureLoad(depth, vec2i(v.at.xy), 0).r) { discard; } let a = exp(-dot(v.q, v.q) * 2.6) * v.a * .55; return vec4f(mix(vec3f(.72, .42, .14), vec3f(.95, .70, .36), v.h) * (F.keyCol * .12 + F.ambUp * .6 + .04) * a, a); }`;

/** Mist inside the glass, lit by the sun and by the windows, at reduced size. */
const MIST = `${HEAD}${FRAME}${NOISE}${SHADOW}${DEPTH}${FULL}${WAIST}${HALL}
@group(0) @binding(8) var glow: texture_2d<f32>;
@fragment fn fs(u: U) -> @location(0) vec4f { let ray = place(u.uv, deep(u.uv)) - F.eye; let L = length(ray); let d = ray / L; let n = (2.3 - F.eye.z) / d.z; let f = min(L, (-2.3 - F.eye.z) / d.z); let steps = i32(H.steps); if (f <= n || steps == 0) { return vec4f(0., 0., 0., 1.); }
  let st = (f - n) / H.steps; var t = n + st * ign(u.at.xy); var T = 1.; let ph = .11 + .5 * pow(saturate(dot(d, F.key) * .5 + .5), 7.); var acc = vec3f(0.);
  for (var i = 0; i < 16; i++) { if (i >= steps) { break; } let p = F.eye + d * t; let w = waist(p.y); let m = 1. - (p.x * p.x) / (w.x * w.x) - (p.z * p.z) / (w.y * w.y); if (m > 0. && abs(p.y) < 4.5) { let den = F.mist * ss(0., .35, m) * (.55 + .9 * textureSampleLevel(noise, tile, p * .13 + vec3f(F.time * .008, 0., F.time * .005), 0.).w);
      let c = cover(p); let sh = textureSampleCompareLevel(shade_map, cmp, c.xy, c.z - .001); let g = textureSampleLevel(glow, lin, p.xy / 11. + .5, 0.).rgb * exp(-abs(p.z) * 1.2);
      let a = 1. - exp(-den * st); acc += T * a * (F.keyCol * ph * sh + F.ambUp * .16 + g * .42); T *= 1. - a; } t += st; }
  return vec4f(acc, T); }`;

const PANE = `
struct V { @builtin(position) at: vec4f, @location(0) pos: vec3f, @location(1) nrm: vec3f }
@vertex fn vs(@location(0) pos: vec3f, @location(1) nrm: vec3f) -> V { return V(F.vp * vec4f(pos, 1.), pos, nrm); }
`;
/** The glass itself, bending what is behind it and mirroring the sky. Cracks spread from three wounds. */
const GLASS = `${HEAD}${FRAME}${NOISE}${SKY}${DEPTH}${PANE}${HALL}
@group(1) @binding(1) var scene: texture_2d<f32>;
fn behind(uv: vec2f) -> vec3f { return textureSampleLevel(scene, lin, uv, 0.).rgb; }
@fragment fn fs(v: V) -> @location(0) vec4f { let N = normalize(v.nrm); let V_ = normalize(F.eye - v.pos); let nv = dot(N, V_); if (nv < 0. || v.at.z > textureLoad(depth, vec2i(v.at.xy), 0).r) { discard; }
  let wave = (hills(v.pos * .11) - .5) * .5; var M = normalize(N + (textureSample(noise, tile, v.pos * .14).xyz * 2. - 1.) * .035); var scar = vec3f(0.); var line = 0.;
  /* Each wound splits the glass into wedges: jagged rays, a few broken rings between them, and every splinter tilted its own way. */
  for (var i = 0; i < 3; i++) { let w = H.wounds[i]; let e = (v.pos - w.xyz).xy; let r = length(e); let grow = w.w * 3.1; if (w.w <= 0. || r > grow || v.pos.z < 0.) { continue; } let seed = f32(i) * 31.7;
    for (var k = 0; k < 2; k++) { let big = k == 0; let n = select(27., 11., big); let s = (atan2(e.y, e.x) / 6.28319 + .5) * n + (hills(vec3f(e * .3, seed * .1 + f32(k) * .3)) - .5) * select(.9, .55, big); let id = md(floor(s), n) + seed + f32(k) * 57.; let f = fract(s);
      let len = grow * select(.20 + .34 * h11(id * 3.1), .42 + .58 * h11(id * 3.1), big); let d = abs(f - .5 - (h11(id * 1.7) - .5) * .55) * r * 6.28319 / n; line = max(line, ss(.012, .002, d) * ss(len, len * .5, r) * ss(0., .12, r) * select(.45, 1., big));
      if (big) { for (var j = 0; j < 3; j++) { let R = (.26 + .42 * f32(j) + .16 * (h11(id * 5.3 + f32(j)) - .5)) * w.w; line = max(line, ss(.010, .002, abs(r * cos((f - .5) * 6.28319 / n) - R)) * step(.5, h11(id * 7.9 + f32(j) * 3.)) * .6); }
        scar += vec3f(h11(id * 2.3) - .5, h11(id * 4.9) - .5, 0.) * ss(len * .9, .1, r) * .55; } }
    line = max(line, ss(.09, .0, r) * .7); }
  M = normalize(M + scar * .9); /* Less mirror than real glass has face on: a true four percent would lie over the city like milk. */ let fr = .008 + .992 * pow(1. - nv, 4.6); let mirror = sky(normalize(F.spin * reflect(-V_, M)), 1.);
  /* Two tall soft lights, as in a studio: one down the left shoulder, a thin one on the right. */
  let side = N.x / max(length(N.xz), .01); let spec = (exp(-sq((side + .74) * 18.)) * .12 + exp(-sq((side - .84) * 30.)) * .10) * ss(.0, .9, abs(v.pos.y)) * (.75 + wave * 1.2); let uv = v.at.xy / F.res;
  var off = (M.xy * pow(1. - nv, 2.2) * .05 + scar.xy * .02 + wave * .0006) * vec2f(F.res.y / F.res.x, -1.); /* A shift of less than a pixel only blurs. */ off *= ss(.6, 1.8, length(off * F.res));
  let T = vec3f(behind(uv - off * .92).r, behind(uv - off).g, behind(uv - off * 1.1).b); var c = T * mix(vec3f(1.), vec3f(.72, .86, .84), saturate(pow(1. - nv, 3.) * 1.4)) * (1. - fr * .85);
  c += mirror * fr + (F.keyCol * .10 + F.ambUp) * spec + ss(.52, .9, hills(v.pos * .5)) * .006 * (F.keyCol * .12 + F.ambUp);
  /* The rim of a thick vessel: a dark line inside a bright one. */
  let rim = 1. - nv; c *= 1. - .55 * ss(.62, .86, rim) * ss(1., .9, rim); c += (F.keyCol * .10 + F.ambUp * .75 + mirror * .35) * ss(.86, .99, rim);
  return vec4f(max(mix(c, c * .45 + mirror * .4 + F.keyCol * .045 + F.ambUp * .45, line * .85), vec3f(0.)), 1.); }`;
/** The far wall: only what it mirrors at its edges, added to the scene. */
const FAR = `${HEAD}${FRAME}${SKY}${PANE}
@fragment fn fs(v: V) -> @location(0) vec4f { let N = -normalize(v.nrm); let V_ = normalize(F.eye - v.pos); let nv = dot(N, V_); if (nv < 0.) { discard; } return vec4f(enc(sky(normalize(F.spin * reflect(-V_, N)), 2.5) * pow(1. - nv, 4.6) * .35), 1.); }`;

/** What grains bounce off: the houses, the glass, and the plate at either end. */
const WORLD = `${WAIST}
struct World { cells: array<vec4f, 16> }
@group(1) @binding(0) var<uniform> W: World;
fn meet(p: ptr<function, vec3f>, v: ptr<function, vec3f>, bounce: f32) { var a = *p; var b = *v; let c = floor(a.x + 3.5); let r = floor(a.y + 4.5);
  if (abs(a.z) < .45 && c >= 0. && c < 7. && r >= 0. && r < 9.) { let i = u32(c + r * 7.); if (W.cells[i / 4u][i % 4u] > .5) { let l = a.xy - vec2f(c - 3., r - 4.); let away = (roll() - .5) * abs(b.y) * .7;
    if (abs(l.y) > abs(l.x)) { a.y = r - 4. + sign(l.y) * .501; b = vec3f(b.x * .7 + away, -b.y * bounce, b.z + roll() * .5); } else { a.x = c - 3. + sign(l.x) * .501; b.x = -b.x * bounce; } } }
  let w = waist(a.y) - .06; let e = sqrt((a.x * a.x) / (w.x * w.x) + (a.z * a.z) / (w.y * w.y)); if (e > 1.) { a = vec3f(a.x / e, a.y, a.z / e); let n = normalize(vec3f(a.x / (w.x * w.x), 0., a.z / (w.y * w.y))); b -= n * dot(b, n) * (1. + bounce); }
  if (abs(a.y) > 4.46) { a.y = sign(a.y) * 4.46; b = vec3f(b.x * .6, -b.y * bounce, b.z * .6); }
  *p = a; *v = b; }
`;
export const GRAINS = swarmShaders(WORLD);

export const OWN = library({ clouds: CLOUDS, back: BACK, folk: FOLK_DRESSED, folkCaster: FOLK, sand: SAND, grain: GRAIN, mist: MIST, glass: GLASS, far: FAR });
/** Everything the game draws with, for `bun run shaders`. */
export const SHADERS = { ...ENGINE, ...OWN, ...GRAINS };
