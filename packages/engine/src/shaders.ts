/**
 * The engine's shaders, in WGSL. Colours are linear HDR until the last pass.
 * A scene has its own space; "world" space holds the sky, and may turn around it.
 *
 * The first constants are building blocks. Games put their own shaders together from them.
 */
import { shader } from "./gpu/reflect.ts";
import type { Shader } from "./gpu/reflect.ts";
import { MAX_MATS, MAX_PARTS } from "./kit.ts";

export const HEAD = `diagnostic(off, derivative_uniformity);
const PI = 3.14159265;
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(.06711056, .00583715)))); }
fn h11(v: f32) -> f32 { var p = fract(v * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
fn h21(v: vec2f) -> f32 { var p = fract(v * vec2f(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
fn md(a: f32, b: f32) -> f32 { return a - b * floor(a / b); }
/* Like smoothstep, but may also run downhill. */
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); }
fn sq(x: f32) -> f32 { return x * x; }
fn most(c: vec3f) -> f32 { return max(c.r, max(c.g, c.b)); }
/* HDR is stored compressed so that averaging samples resolves bright edges cleanly. */
fn enc(c: vec3f) -> vec3f { return c / (1. + .2 * most(c)); }
fn dec(c: vec3f) -> vec3f { return c / max(1. - .2 * most(c), .02); }
/* The render targets keep six bits of red and green and five of blue. A grain of one step hides the stairs in smooth skies. */
fn grit(c: vec3f, p: vec2f) -> vec3f { return c * (1. + (ign(p) - .5) * vec3f(.016, .016, .032)); }
`;

/** What every pass may want to know about camera, sky and light. */
export const FRAME = `
struct Frame { vp: mat4x4f, inv: mat4x4f, shadowVP: mat4x4f, spin: mat3x3f,
  sunW: vec3f, low: f32, moonW: vec3f, stars: f32, zenith: vec3f, sunDisc: f32, horizon: vec3f, moonDisc: f32, nadir: vec3f, mist: f32, glare: vec3f, time: f32, cloudLit: vec3f, near: f32, cloudDark: vec3f, far: f32,
  key: vec3f, zoom: f32, keyCol: vec3f, ambUp: vec3f, ambDown: vec3f, fill: vec3f, up: vec3f, eye: vec3f, res: vec2f, view: vec2f }
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var lin: sampler;
@group(0) @binding(2) var tile: sampler;
`;
export const NOISE = `
@group(0) @binding(4) var noise: texture_3d<f32>;
fn hills(p: vec3f) -> f32 { return textureSample(noise, tile, p).w; }
`;
export const CRACK = `
@group(0) @binding(5) var crack: texture_3d<f32>;
`;

/** The heavens. Clouds are marched once into a cube map: r cover, g lit by a high sun, b by a low one, a silver lining. */
export const SKY = `
@group(0) @binding(7) var clouds: texture_cube<f32>;
fn air(w: vec3f) -> vec3f {
  let c = mix(mix(F.horizon, F.zenith, pow(saturate(w.y), .5)), F.nadir, pow(saturate(-w.y * 1.5), .5));
  let s = saturate(dot(w, F.sunW)); return c + F.glare * (pow(s, 5.) * .10 + pow(s, 40.) * .3); }
/* Clouds over air: lit side, dark side, silver lining, and haze towards the horizon. */
fn veiled(w: vec3f, k: vec4f) -> vec3f {
  let lit = mix(k.g, k.b, F.low); let s = saturate(dot(w, F.sunW)); let c = mix(F.cloudDark, F.cloudLit, ss(.02, .85, lit)) + F.glare * k.a * (pow(s, 7.) * .9 + pow(s, 60.) * 1.6);
  return mix(air(w), mix(c, F.horizon, .42 * exp(-abs(w.y + .04) * 11.)), k.r); }
fn sky(w: vec3f, lod: f32) -> vec3f { return veiled(w, textureSampleLevel(clouds, lin, w, lod)); }
`;

/** Soft shadows from the main light. */
export const SHADOW = `
@group(0) @binding(3) var cmp: sampler_comparison;
@group(0) @binding(6) var shade_map: texture_depth_2d;
/* Where a point lies in the shadow map, and how far from the light. */
fn cover(p: vec3f) -> vec3f { let s = F.shadowVP * vec4f(p, 1.); return vec3f(s.x * .5 + .5, .5 - s.y * .5, s.z); }
fn shadow(p: vec3f, n: vec3f, px: vec2f, wide: f32) -> f32 {
  let c = cover(p + n * .02); if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) { return 1.; }
  let a = ign(px) * 6.283; var r = 0.;
  for (var i = 0; i < 8; i++) { let q = f32(i) * 2.39996 + a; r += textureSampleCompareLevel(shade_map, cmp, c.xy + vec2f(cos(q), sin(q)) * sqrt((f32(i) + .5) / 8.) * wide, c.z - .0009); }
  return r / 8.; }
`;

/** Lighting shared by everything solid. Needs SKY. */
export const LIGHT = `
@group(0) @binding(8) var glow: texture_2d<f32>;
/* Light that lit windows throw on their surroundings, one soft texel per cell of a board eleven wide. */
fn glowAt(p: vec3f) -> vec3f { return textureSampleLevel(glow, lin, p.xy / 11. + .5, 0.).rgb * exp(-max(0., abs(p.z) - .3) * 1.5); }
fn ambient(n: vec3f) -> vec3f { let h = dot(n, F.up) * .5 + .5; return mix(F.ambDown, F.ambUp, h * h * (3. - 2. * h)); }
fn ggx(N: vec3f, V: vec3f, L: vec3f, F0: vec3f, r: f32) -> vec3f { let H = normalize(V + L); let a = max(r * r, .003); let nl = saturate(dot(N, L)); let nv = max(dot(N, V), 1e-3); let nh = saturate(dot(N, H)); let k = a * .5;
  let b = nh * nh * (a * a - 1.) + 1.; let D = a * a / (PI * b * b + 1e-6); let f = F0 + (1. - F0) * pow(1. - saturate(dot(V, H)), 5.); return min(D * f / (4. * (nl * (1. - k) + k) * (nv * (1. - k) + k)), vec3f(24.)) * nl; }
fn shade(p: vec3f, N: vec3f, V: vec3f, alb: vec3f, rough: f32, metal: f32, ao: f32, bent: vec3f, sh: f32, trans: f32, warm: vec3f) -> vec3f {
  let F0 = mix(vec3f(.04), alb, metal); let dif = alb * (1. - metal); let nl = dot(N, F.key);
  var c = (dif / PI * saturate(nl) + ggx(N, V, F.key, F0, rough)) * F.keyCol * sh;
  c += dif * trans * F.keyCol * saturate(-nl * .7 + .3) * (.35 + .65 * sh) * .30;
  c += dif * ambient(normalize(mix(N, bent, .35))) * ao;
  c += (dif * .32 * saturate(dot(N, normalize(vec3f(-.25, .1, 1.))) * .6 + .4) + ggx(N, V, normalize(vec3f(-.4, .35, 1.)), F0, max(rough, .35)) * .5) * F.fill * ao;
  c += dif * warm * (.3 + .7 * ao); let fr = pow(1. - saturate(dot(N, V)), 5.); let E = F0 + (max(vec3f(1. - rough), F0) - F0) * fr;
  c += (sky(normalize(F.spin * reflect(-V, N)), rough * 7.) * .9 + warm * .6) * E * mix(ao, 1., metal * .4) * (1. - rough * .55);
  return c; }
`;

/** One triangle that covers the picture. The first row is the top. */
export const FULL = `
struct U { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> U { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return U(vec4f(p.x * 2. - 1., 1. - p.y * 2., 1., 1.), p); }
`;
/** Depth as it was drawn, and as a distance. Needs FRAME. */
export const DEPTH = `
@group(1) @binding(0) var depth: texture_2d<f32>;
fn deep(uv: vec2f) -> f32 { return textureLoad(depth, clamp(vec2i(uv * F.res), vec2i(0), vec2i(F.res) - 1), 0).r; }
fn away(d: f32) -> f32 { return F.near * F.far / (F.far - d * (F.far - F.near)); }
fn place(uv: vec2f, d: f32) -> vec3f { let h = F.inv * vec4f(uv.x * 2. - 1., 1. - uv.y * 2., d, 1.); return h.xyz / h.w; }
`;

/** Colour and roughness of every material, then metalness, surface, glow and scale. */
export const PAINT = `
struct Paint { a: array<vec4f, ${MAX_MATS}>, b: array<vec4f, ${MAX_MATS}>, aoMin: vec3f, aoSize: vec3f }
@group(1) @binding(1) var<uniform> P: Paint;
`;
const BODY = (cut: boolean) => `
struct Body { model: mat4x4f, parts: array<mat4x4f, ${MAX_PARTS}>, tint: vec3f, lit: f32, flash: vec3f, ghost: f32, rim: vec3f, rise: f32, breaks: f32 }
@group(1) @binding(0) var<uniform> B: Body;
${cut ? `struct Shards { m: array<mat4x4f, 12>, seeds: array<vec4f, 12> }
@group(1) @binding(2) var<uniform> S: Shards;` : ""}
struct V { @builtin(position) at: vec4f, @location(0) pos: vec3f, @location(1) nrm: vec3f, @location(2) rest: vec3f, @location(3) restN: vec3f, @location(4) view: vec3f, @location(5) uv: vec2f, @location(6) seed: f32, @location(7) shardF: f32, @location(8) @interpolate(flat, either) mat: u32, @location(9) @interpolate(flat, either) shard: u32 }
/* Parts move by matrix; a smashed body moves by shard, each vertex following its nearest seed. */
@vertex fn vs(@location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) uv: vec2f, @location(3) tag: vec4f) -> V {
  let P4 = B.parts[u32(tag.y * 255. + .5)]; let q = P4 * vec4f(pos, 1.); var M = B.model; var shard = 0u;
  ${cut ? "if (B.breaks > 0.) { var best = 9.; for (var i = 0u; i < 12u; i++) { let e = q.xyz - S.seeds[i].xyz; let d = dot(e, e); if (d < best) { best = d; shard = i; } } M = S.m[shard]; }" : ""}
  let p = M * q; let R = mat3x3f(M[0].xyz, M[1].xyz, M[2].xyz); let A = R * mat3x3f(P4[0].xyz, P4[1].xyz, P4[2].xyz);
  /* The eye as the piece itself sees it, for rooms behind windows. */
  let view = (F.eye - p.xyz) * A / dot(A[0], A[0]);
  return V(F.vp * p, p.xyz, A * nrm.xyz, pos, nrm.xyz, view, uv, tag.x, f32(shard), u32(nrm.w * 127. + .5), shard); }
`;

const SCENE = (cut: boolean) => `${HEAD}${FRAME}${NOISE}${SKY}${SHADOW}${LIGHT}${PAINT}${BODY(cut)}
@group(1) @binding(3) var open: texture_3d<f32>;
/* Pattern coordinates on whichever plane the surface faces. */
fn plane(p: vec3f, n: vec3f) -> vec2f { let a = abs(n); if (a.y > max(a.x, a.z)) { return p.xz; } if (a.x > a.z) { return p.zy; } return p.xy; }
/* Courses of brick: how much of the brick is here, and which one it is. */
fn rows(v: vec2f, size: vec2f, gap: f32) -> vec3f { let r = floor(v.y / size.y); let u = vec2f(v.x + md(r, 2.) * size.x * .5, v.y); let e = size * .5 - abs(fract(u / size) - .5) * size; let w = fwidth(u.x) + fwidth(u.y); return vec3f(ss(gap * .3, gap + w, min(e.x, e.y)), floor(u.x / size.x), r); }
/* A furnished room behind the glass: the view ray is followed to the walls of a unit box. */
fn room(uv: vec2f, v: vec3f, seed: f32) -> vec3f {
  let d = normalize(vec3f(-v.xy, max(abs(v.z), .05))); let p = vec3f(uv, 0.); let t = (step(vec3f(0.), d) * vec3f(1., 1., .9) - p) / d; let k = min(t.x, min(t.y, t.z)); let h = p + d * k;
  let hue = h11(seed * 91.7); let wall = mix(vec3f(1., .62, .28), mix(vec3f(1., .78, .5), vec3f(.95, .45, .25), h11(seed * 13.)), hue);
  let e = h - vec3f(.5, .86, .45); var c = wall / (.35 + 4. * dot(e, e)) * (.55 + .45 * h11(seed * 37.1)) * select(.72, 1., k == t.z);
  if (k == t.z) { let shelf = step(.12, abs(fract(h.y * 3.) - .5)) * .35 + .65; let mx = h.x - .3 - .4 * h11(seed * 7.); let man = ss(.10, .06, abs(mx)) * step(h.y, .52) + ss(.09, .07, length(vec2f(mx, h.y - .58))); c *= mix(shelf, 1., step(.5, hue)); c *= 1. - .82 * saturate(man) * step(.72, h11(seed * 61.)); }
  if (k == t.y && d.y < 0.) { c *= vec3f(.8, .55, .4); } let cur = ss(.0, .03, abs(uv.x - .5) - .30 - .12 * h11(seed * 5.)); return mix(c, wall * .32 * (.7 + .3 * sin(uv.x * 70.)), cur * step(.45, h11(seed * 23.))); }
@fragment fn fs(v: V, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  ${cut ? "if (B.breaks > 0. && abs(v.shardF - f32(v.shard)) > .01) { discard; } let top = B.rise - (v.rest.y + .5); if (top < 0.) { discard; }" : ""}
  let A = P.a[v.mat]; let M = P.b[v.mat]; let ty = u32(M.y + .5); let sc = M.w; var metal = M.x; var rough = A.a; var alb = A.rgb; var emi = vec3f(0.); let seed = v.seed;
  let side = select(-1., 1., front); let Nv = normalize(v.nrm); var N = Nv * side; let V_ = normalize(F.eye - v.pos); let rn = normalize(v.restN) * side;
  let q = v.rest * sc; let n1 = hills(q * .9); let n2 = hills(q * 4.1 + .3); let n3 = hills(q * 13. + .7); let cell = most(P.aoSize) / 40.; let occ = textureSampleLevel(open, lin, (v.rest + rn * max(.045, cell * 1.3) - P.aoMin) / P.aoSize, 0.);
  var ao = saturate(occ.a * 1.75 - .12); let bend = normalize(occ.rgb * 2. - 1. + rn * .4); let bent = normalize(N + (bend - rn) * .6); ao *= ao * .35 + .65;
  var trans = 0.; var bumpy = 0.; let foot = length(fwidth(v.rest)) * sc; let u = plane(v.rest, rn); let tone = seed - .5;
  switch ty {
    case 1u: { let g = rows(u, vec2f(.17, .085) / sc, .006); let k = h21(g.yz + floor(seed * 99.)); alb *= (.82 + .3 * k + .18 * (n2 - .5)) * mix(.55, 1., g.x); alb = mix(alb, alb * vec3f(.72, .74, .62), ss(.55, .8, n1 + (1. - ao) * .35) * .6); bumpy = .5; }
    case 2u: { let g = rows(u, vec2f(.078, .034) / sc, .0045); let k = h21(g.yz * 1.7 + 3.); alb *= .62 + .66 * k; alb = mix(vec3f(.36, .31, .26) * (.7 + .3 * n2), alb, g.x); alb = mix(alb, vec3f(.62, .57, .5), ss(.62, .85, n1) * .35); bumpy = .6; }
    case 3u: { alb *= .86 + .24 * n1 + .08 * (n3 - .5); let dirt = ss(.35, .0, ao) + ss(.62, .9, n2) * .35; alb = mix(alb, alb * vec3f(.62, .54, .45), saturate(dirt) * .7); bumpy = .35; }
    case 4u: { let g = v.rest * 9. * sc; let r = select(hills(vec3f(g.x * 1.6, g.y * .16, g.z * 1.6) + seed), hills(vec3f(g.x * .16, g.y * 1.6, g.z * 1.6) + seed * 2.), abs(rn.y) > .7); alb *= (.62 + .62 * r) * (1. + tone * .5); rough += .12 * (r - .5); bumpy = .4; }
    case 5u: { alb *= (1. + tone * .7) * (1. - .35 * step(.9, h11(seed * 53.))); alb = mix(alb, vec3f(dot(alb, vec3f(.4))), .3 * h11(seed * 17.)); alb *= .80 + .36 * n2; alb = mix(alb, vec3f(.13, .15, .08), ss(.58, .86, n1 + (1. - ao) * .25) * .6); rough += .14 * (n2 - .5); bumpy = .35; }
    case 6u: { let pat = ss(.34, .72, n1 * .75 + n2 * .35 + (1. - ao) * .30 + tone * .2); alb = mix(alb * .8, vec3f(.17, .42, .36) * (.75 + .5 * n2), pat); metal = mix(.95, .1, pat); rough = mix(rough, .72, pat); bumpy = .3; }
    case 7u: { let w = ss(.35, .8, n2 * .6 + n3 * .4 + (1. - ao) * .35); alb *= mix(1.06, .52, w * .75) * (1. + tone * .14); rough = saturate(rough + (n3 - .5) * .2 + w * .22); bumpy = .16; }
    case 8u: { let X = normalize(select(cross(vec3f(0., 1., 0.), rn), vec3f(1., 0., 0.), abs(rn.y) > .8)); let r = room(v.uv, vec3f(dot(v.view, X), dot(v.view, cross(rn, X)), dot(v.view, rn)), seed); let on = ss(seed * .8, seed * .8 + .2, B.lit) * step(.06, seed); emi = r * B.tint * on * (3.6 + .35 * sin(F.time * 3. + seed * 70.)); alb = r * .035 + vec3f(.012, .018, .022); rough = .07; metal = 0.; ao = max(ao, .5); }
    case 9u: { emi = A.rgb * M.z * (.12 + B.lit) * (.9 + .1 * sin(F.time * 4. + seed * 40.)) * (.7 + .5 * pow(saturate(dot(N, V_)), 1.5)); alb *= .4; rough = .3; }
    case 10u: { alb *= (.62 + .75 * seed) * (.8 + .4 * n1); alb = mix(alb, alb * vec3f(1.5, 1.12, .5), step(.86, h11(seed * 61.)) * .7); trans = 1.; rough = .62; ao = ao * .7 + .3; }
    case 11u: { let e = sky(normalize(F.spin * refract(-V_, N, .68)), 1.5 + 3. * n2); let nv = dot(N, V_); let f = abs(sin((nv * 5. + n1 * 4. + seed * 6.) * 2.)); let ir = .5 + .5 * cos(6.283 * (nv * 1.4 + vec3f(0., .33, .67) + seed)); emi = e * A.rgb * (.40 + .22 * f) + ir * A.rgb * .10 * (F.keyCol * .12 + .35) + A.rgb * B.tint * B.lit * M.z * (.35 + .65 * f); alb *= .08; rough = .05; }
    case 12u: { alb *= (.9 + .1 * sin(u.x * 420. * sc) * sin(u.y * 420. * sc) * saturate(1. - foot * 160.)) * (.82 + .36 * n1); trans = 1.2; rough = .9; }
    case 13u: { let ve = abs(sin(q.x * 3. + q.y * 5. + q.z * 2. + n1 * 9. + n2 * 2.5)); alb = mix(alb * .62, alb, ss(.0, .16, ve)) * (.92 + .14 * n2); bumpy = .05; }
    case 14u: { let c = u * sc * 13.; let i = floor(c); let f = fract(c); var a = 9.; var b = 9.; var w = vec2f(0.); for (var y = -1; y < 2; y++) { for (var x = -1; x < 2; x++) { let g = vec2f(f32(x), f32(y)); let d = length(g + vec2f(h21(i + g), h21(i + g + 7.)) * .7 + .15 - f); if (d < a) { b = a; a = d; w = i + g; } else if (d < b) { b = d; } } } let blur = saturate(foot * 9.); let e = mix(ss(.03, .19, b - a), .86, blur); alb *= mix(.7 + .55 * h21(w + 3.), .97, blur) * mix(.42, 1., e) * (.8 + .4 * n1); rough -= .12 * e; bumpy = .3; }
    case 15u: { alb *= .7 + .5 * n2; }
    case 16u: { alb *= .80 + .30 * n1 + .08 * (n2 - .5);
      if (M.z > .5 && rn.z > .5) { /* an ornate wall: threads of gold on silk, then gold rosettes, then night-blue enamel with a sun and living stars */
        let w = v.rest.xy; let px = fwidth(w.x) + fwidth(w.y); var au = 0.;
        if (M.z < 1.5) { au = ss(.0016 + px, .0010, abs(fract(w.x * 10.8) - .5) / 10.8) * .75; }
        else if (M.z < 2.5) { let g = fract(vec2f(w.x * 6.6 + .5 * md(floor(w.y * 6.6), 2.), w.y * 6.6)) - .5; let an = atan2(g.y, g.x); let r = length(g); let e = px * 6.6; alb *= .72; au = max(ss(.022 + e, .0, abs(r - .30 - .11 * cos(an * 4.))), ss(.018 + e, .0, abs(r - .12 - .05 * cos(an * 8.)))); }
        else { let p = w + vec2f(0., .06); let an = atan2(p.y, p.x); let r = length(p); let ray = abs(fract(an * 5.0930) - .5); alb *= .34; au = min(ss(.11 + px / max(r, .05) * 2.5, .07, ray) * ss(.215, .225, r) * (.55 + .45 * step(.5, fract(an * 2.5465))) + ss(.003 + px, .0015, abs(r - .21)) + ss(.002 + px, .001, abs(r - .19)), 1.);
          let f = fract(w * 30.) - .5; let h = h21(floor(w * 30.) + 7.); let star = step(.86, h) * exp(-dot(f, f) * 70.) * (.55 + .45 * sin(F.time * 2.4 + h * 90.)); emi += vec3f(2.6, 1.9, 1.) * star * (1. - au) + vec3f(1., .66, .22) * au * (.05 + .30 * B.lit) * (.7 + .3 * sin(F.time * 1.6 - r * 16.)); }
        alb = mix(alb, vec3f(.86, .60, .22), au); metal = mix(metal, 1., au); rough = mix(rough, .26, au); } }
    default: {}
  }
  if (bumpy > 0.) { let g = ((textureSample(noise, tile, q * 4.1 + .3).xyz * 2. - 1.) * .55 + (textureSample(noise, tile, q * 13. + .7).xyz * 2. - 1.) * .45 * saturate(1. - foot * 26.)) * bumpy * .55; N = normalize(N - (g - N * dot(g, N))); }
  let dN = fwidth(N); rough = sqrt(saturate(rough * rough + min(dot(dN, dN) * .35, .18)));
  let sh = shadow(v.pos, Nv, v.at.xy, .0017); var col = shade(v.pos, N, V_, max(alb, vec3f(0.)), clamp(rough, .05, 1.), metal, ao, bent, sh, trans, glowAt(v.pos + N * .35)) + emi;
  let fr = sq(1. - saturate(dot(Nv * side, V_))); col += B.rim * (fr * 1.2 + .12) + B.flash * (.3 + fr);
  ${cut ? `if (B.breaks > 0. && !front) { col *= .35; } if (B.rise < 1.1) { col += vec3f(3.4, 1.9, .7) * exp(-top * 26.); }
  if (B.ghost > 0.) { /* a blueprint: pale lines on tinted air */
    let g = max(ss(.94, .99, abs(fract(v.rest.y * 12.) - .5) * 2.), ss(.94, .99, abs(fract(v.rest.x * 12.) - .5) * 2.)); let lum = dot(col, vec3f(.3, .5, .2));
    col = mix(col, B.tint * (.25 + lum * 1.1 + fr * 1.6 + g * .22), .72); if (ign(v.at.xy) > B.ghost * select(.80 + .4 * fr + .25 * g, .18, ty == 16u)) { discard; } }` : ""}
  return vec4f(enc(max(col, vec3f(0.))), 1.); }`;

/** Shadows only need places. Whole things go without fragments, so that the hardware can skip what is hidden; those half built or in pieces cannot. */
const CASTER = (cut: boolean) => `${HEAD}${FRAME}${BODY(cut)}
@fragment fn hollow(v: V) { ${cut ? "if (B.breaks > 0. && abs(v.shardF - f32(v.shard)) > .01) { discard; } if (v.rest.y + .5 > B.rise) { discard; }" : ""} }`;

/** Screen-space occlusion from depth alone, at reduced size. */
const SSAO = `${HEAD}${FRAME}${DEPTH}${FULL}
fn spot(uv: vec2f) -> vec3f { return place(uv, deep(uv)); }
@fragment fn fs(u: U) -> @location(0) vec4f { let uv = u.uv; let p = spot(uv); if (p.z < -3.) { return vec4f(1.); } let t = 1. / F.res;
  let a = spot(uv + vec2f(t.x, 0.)) - p; let b = p - spot(uv - vec2f(t.x, 0.)); let c = spot(uv - vec2f(0., t.y)) - p; let e = p - spot(uv + vec2f(0., t.y));
  let n = normalize(cross(select(b, a, abs(a.z) < abs(b.z)), select(e, c, abs(c.z) < abs(e.z)))); let r = ign(u.at.xy) * 6.283; var s = 0.;
  for (var i = 0; i < 12; i++) { let f = (f32(i) + .6) / 12.; let k = f32(i) * 2.39996 + r; var v = vec3f(cos(k) * sqrt(f), sin(k) * sqrt(f), h11(f32(i) + r) - .5); v = v * sign(dot(v, n)) * (.04 + .26 * f * f) + n * .012; let q = F.vp * vec4f(p + v, 1.); let x = spot(vec2f(q.x / q.w * .5 + .5, .5 - q.y / q.w * .5)); let dz = length(p + v - F.eye) - length(x - F.eye); s += ss(.0, .02, dz) * ss(.55, .15, dz); }
  return vec4f(1. - s / 12.); }`;

/** Lays occlusion and mist over the resolved scene, twice: once to look through glass at, once to draw on. */
const MERGE = `${HEAD}${FRAME}${DEPTH}${FULL}
@group(1) @binding(1) var scene: texture_2d<f32>; @group(1) @binding(2) var mist: texture_2d<f32>; @group(1) @binding(3) var hush: texture_2d<f32>;
struct O { @location(0) a: vec4f, @location(1) b: vec4f }
@fragment fn fs(u: U) -> O { let uv = u.uv; let coarse = 1. / vec2f(textureDimensions(mist)); let fine = 1. / vec2f(textureDimensions(hush)); var f = textureSampleLevel(mist, lin, uv, 0.) * 2.; let me = away(deep(uv)); var a = textureSampleLevel(hush, lin, uv, 0.).r * .02; var n = .02;
  /* Shade only spreads between points at the same depth, or outlines would smear. */
  for (var i = 0; i < 4; i++) { let d = vec2f(f32(i & 1), f32(i >> 1u)) * 2. - 1.; f += textureSampleLevel(mist, lin, uv + d * coarse, 0.); let q = uv + d * fine * .75; let w = 1. / (1. + 60. * abs(away(deep(q)) - me)); a += textureSampleLevel(hush, lin, q, 0.).r * w; n += w; } f /= 6.; a /= n;
  let c = dec(textureLoad(scene, vec2i(u.at.xy), 0).rgb); let o = vec4f(grit(c * mix(vec3f(.08, .055, .05), vec3f(1.), saturate(a * 1.25 - .12)) * f.a + f.rgb, u.at.yx + 37.), 1.); return O(o, o); }`;

const LENS = `
struct Lens { focus: f32, aperture: f32, texel: vec2f }
@group(1) @binding(2) var<uniform> L: Lens;
`;
/** Lens blur: a disc of samples whose size follows how far each point is from the plane in focus. */
const BOKEH = `${HEAD}${FRAME}${DEPTH}${FULL}${LENS}
@group(1) @binding(1) var tex: texture_2d<f32>;
fn coc(q: vec2f) -> f32 { let d = away(deep(q)); return clamp((d - L.focus) / d * L.aperture, -1., 1.); }
@fragment fn fs(u: U) -> @location(0) vec4f { let me = abs(coc(u.uv)); var c = textureSampleLevel(tex, lin, u.uv, 0.).rgb; var w = 1.;
  for (var i = 1; i <= 18; i++) { let r = sqrt(f32(i) / 18.); let t = f32(i) * 2.39996; let q = u.uv + vec2f(cos(t), -sin(t)) * r * L.texel * 13.; let k = abs(coc(q)); let m = ss(r - .12, r + .02, max(k, min(me, k + .25))); let s = min(textureSampleLevel(tex, lin, q, 0.).rgb, vec3f(30.)); let b = 1. + max(0., dot(s, vec3f(.33)) - 1.2) * .5; c += s * m * b; w += m * b; }
  return vec4f(c / w, 1.); }`;
/** Lays the blur over whatever is out of focus. Depth is read at full resolution, so what stands in focus keeps a clean outline. */
const FOCUS = `${HEAD}${FRAME}${DEPTH}${FULL}${LENS}
@group(1) @binding(1) var tex: texture_2d<f32>;
@fragment fn fs(u: U) -> @location(0) vec4f { let d = away(textureLoad(depth, vec2i(u.at.xy), 0).r); let k = ss(.05, .3, abs(d - L.focus) / d * L.aperture); if (k <= 0.) { discard; } return vec4f(textureSampleLevel(tex, lin, u.uv, 0.).rgb, k); }`;

const STEP = `
struct Step { texel: vec2f, gain: f32, first: f32 }
@group(1) @binding(0) var<uniform> Q: Step; @group(1) @binding(1) var tex: texture_2d<f32>; @group(0) @binding(1) var lin: sampler;
`;
const DOWN = `${HEAD}${FULL}${STEP}
fn s(uv: vec2f, x: f32, y: f32) -> vec3f { return min(textureSampleLevel(tex, lin, uv + vec2f(x, y) * Q.texel, 0.).rgb, vec3f(80.)); }
@fragment fn fs(u: U) -> @location(0) vec4f { let t = u.uv; let b = s(t, -1., -1.) + s(t, 1., -1.) + s(t, -1., 1.) + s(t, 1., 1.); let c = s(t, -2., 0.) + s(t, 2., 0.) + s(t, 0., -2.) + s(t, 0., 2.); let d = s(t, -2., -2.) + s(t, 2., -2.) + s(t, -2., 2.) + s(t, 2., 2.);
  var r = s(t, 0., 0.) * .125 + b * .125 + c * .0625 + d * .03125; if (Q.first > .5) { r *= .03 + .97 * ss(1., 3.2, most(r)); } return vec4f(max(r, vec3f(0.)), 1.); }`;
const UP = `${HEAD}${FULL}${STEP}
@fragment fn fs(u: U) -> @location(0) vec4f { var c = textureSampleLevel(tex, lin, u.uv, 0.).rgb * 4.; for (var i = 0; i < 4; i++) { let d = vec2f(f32(i & 1), f32(i >> 1u)) * 2. - 1.; c += textureSampleLevel(tex, lin, u.uv + d * Q.texel, 0.).rgb; let e = select(vec2f(0., d.x), vec2f(d.x, 0.), i < 2); c += 2. * textureSampleLevel(tex, lin, u.uv + e * Q.texel, 0.).rgb; } return vec4f(c / 16. * Q.gain, 1.); }`;

/** Sharpening, bloom, tone, grade, grain. */
const FINAL = `${HEAD}${FULL}
struct Look { res: vec2f, time: f32, hit: f32, tintHi: vec3f, fade: f32, tintLo: vec3f, gain: f32, chill: f32, sharp: f32, shock: array<vec4f, 3> }
@group(1) @binding(0) var<uniform> K: Look; @group(1) @binding(1) var tex: texture_2d<f32>; @group(1) @binding(2) var bloom: texture_2d<f32>; @group(0) @binding(1) var lin: sampler;
fn raw(q: vec2f) -> vec3f { return textureSampleLevel(tex, lin, q, 0.).rgb; }
/* Brings out fine detail without ever leaving the range of the neighbours, so edges grow no halos. */
fn crisp(q: vec2f) -> vec3f { let t = 1. / K.res; let n = enc(raw(q - vec2f(0., t.y))); let s = enc(raw(q + vec2f(0., t.y))); let w = enc(raw(q - vec2f(t.x, 0.))); let e = enc(raw(q + vec2f(t.x, 0.))); let x = enc(raw(q)); let lo = min(x, min(min(n, s), min(e, w))); let hi = max(x, max(max(n, s), max(e, w))); let give = (hi - lo) * .1; return dec(clamp(x + (x - (n + s + e + w) * .25) * K.sharp, max(lo - give, vec3f(0.)), hi + give)); }
fn aces(c: vec3f) -> vec3f { let v = mat3x3f(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c; let a = v * (v + .0245786) - .000090537; let b = v * (v * .983729 + .4329510) + .238081; return saturate(mat3x3f(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (a / b)); }
@fragment fn fs(u: U) -> @location(0) vec4f { var p = u.uv; let asp = vec2f(K.res.x / K.res.y, 1.);
  for (var i = 0; i < 3; i++) { let s = K.shock[i]; if (s.w <= 0.) { continue; } let d = (p - s.xy) * asp; p -= normalize(d + 1e-5) / asp * exp(-sq((length(d) - s.z) * 18.)) * s.w * .03; }
  let c = p - .5; var col = crisp(p); if (K.hit > .01) { let ca = .004 * K.hit * dot(c, c) * 4.; col = vec3f(raw(p - c * ca).r, col.g, raw(p + c * ca).b); }
  col += textureSampleLevel(bloom, lin, p, 0.).rgb * .34; col *= 1. - dot(c, c) * .8; col = aces(col * K.gain); col = mix(col, col * col * (3. - 2. * col), .42); let l = dot(col, vec3f(.2126, .7152, .0722)); col = mix(vec3f(l), col, mix(1., .35, K.chill)); col *= mix(K.tintLo, K.tintHi, ss(0., .75, l));
  col = pow(max(col, vec3f(0.)), vec3f(1. / 2.2)); col += (ign(u.at.xy + fract(K.time * 7.) * 97.) - .5) * .022 * (1. - l * .6); return vec4f(col * K.fade, 1.); }`;

/** Sparks, dust, spell circles and other light, placed in the scene and facing the camera. */
const SPRITE = `${HEAD}${FRAME}${NOISE}${DEPTH}
struct V { @builtin(position) at: vec4f, @location(0) q: vec2f, @location(1) c: vec4f, @location(2) @interpolate(flat, either) e: vec2f, @location(3) d: f32 }
/* Place and turn; colour; half width, half height, kind and seed. */
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) at: vec4f, @location(1) col: vec4f, @location(2) etc: vec4f) -> V {
  let q = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; let c = F.vp * vec4f(at.xyz, 1.); let p = q * etc.xy; let s = sin(at.w); let k = cos(at.w);
  return V(vec4f(c.xy + vec2f(k * p.x - s * p.y, s * p.x + k * p.y) * F.zoom * vec2f(F.view.y / F.view.x, 1.), c.zw), q, col, etc.zw, c.w); }
fn line(d: f32, wide: f32, w: f32) -> f32 { return ss(wide + w * 1.3, wide * .4, abs(d)); }
/* One sign of an old script: an upright, and strokes chosen by lot. \`w\` is the width of a pixel. */
fn glyph(g: vec2f, h: f32, w: f32) -> f32 { if (abs(g.y) > .045 || abs(g.x) > .045) { return 0.; } let v = g.y / .045; var s = line(g.x + .018, .0020, w); s = max(s, line(g.x - .012 - v * select(-.012, .012, h > .5), .0018, w) * step(.3, h)); s = max(s, line((g.y - (h - .5) * .05 - g.x * .9) * .74, .0018, w) * step(abs(g.x), .024)); return max(s, line((g.y + (fract(h * 7.) - .5) * .06 + g.x * .7) * .82, .0018, w) * step(abs(g.x - .004), .022) * step(.5, fract(h * 3.))); }
fn seg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let e = b - a; return length(p - a - e * saturate(dot(p - a, e) / dot(e, e))); }
/* Small pictures to think in: heart, note, alarm, tear, star, and three dots of talk. */
fn icon(v: vec2f, i: i32) -> f32 {
  if (i == 0) { let p = vec2f(abs(v.x), v.y + .62) * .76; let e = p - vec2f(.25, .75); let f = p - vec2f(0., 1.); let g = p - .5 * max(p.x + p.y, 0.); return select(sqrt(min(dot(f, f), dot(g, g))) * sign(p.x - p.y), length(e) - .3536, p.y + p.x > 1.) * 1.3; }
  if (i == 1) { return min(length((v - vec2f(-.22, -.45)) * vec2f(.85, 1.1)) - .24, min(seg(v, vec2f(0., -.4), vec2f(0., .6)), seg(v, vec2f(0., .6), vec2f(.4, .28))) - .07); }
  if (i == 2) { return min(seg(v, vec2f(0., .62), vec2f(0., -.08)) - .13, length(v + vec2f(0., .5)) - .15); }
  if (i == 3) { let t = saturate((v.y + .25) / .95); return length(vec2f(v.x, max(0., abs(v.y + .25) * step(v.y, -.25)))) - .36 * (1. - t * t); }
  if (i == 4) { let m = 1.2566; let a = abs(md(atan2(v.x, v.y) + m * .5, m) - m * .5); return dot(length(v) * vec2f(cos(a), sin(a)) - vec2f(.68, 0.), vec2f(.588, .809)); }
  return min(length(v + vec2f(.42, 0.)), min(length(v), length(v - vec2f(.42, 0.)))) - .14; }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let k = i32(v.e.x + .5); let seed = v.e.y; let q = v.q; let r = length(q); let T = F.time; if (v.c.a < .004 || ((k == 8 || k == 15 || k == 16 || k == 4) && r > 1.)) { discard; }
  let soft = saturate((away(textureLoad(depth, vec2i(v.at.xy), 0).r) - v.d) * 5. + .6); var a = 0.; var add = 1.; var c = v.c.rgb;
  switch k {
    case 0: { a = (exp(-r * r * 5.) * .35 + exp(-r * r * 60.) * 2.) * ss(1., .8, r); }
    case 1: { a = exp(-q.x * q.x * 28.) * pow(1. - abs(q.y), 1.5) * 1.6; }
    case 2: { let n = hills(vec3f(q * .22 + seed, seed * .3 + T * .02)); a = ss(1., .15, r + (n - .5) * 1.1) * ss(.25, .7, n); add = 0.; }
    case 3: { a = (exp(-r * 3.2) * .9 + exp(-abs(q.y) * 40.) * sq(1. - abs(q.x)) * 1.4 + exp(-abs(q.x) * 40.) * sq(1. - abs(q.y)) * .7) * ss(1., .6, r); }
    case 4: { a = ss(.10, .0, abs(r - .9)) * ss(1., .97, r) + exp(-sq((r - .86) * 9.)) * .35; }
    case 5: { a = step(abs(q.x) + abs(q.y) * .6, 1.) * .9; add = 0.; }
    case 7: { /* a splinter of glass: three to a side, clear inside, bright along its edges, flashing as it tumbles */
      let A = vec2f(-.95, -.9 + .5 * h11(seed * 13.)); let B = vec2f(.9 * h11(seed * 29.) + .05, .95); let C = vec2f(.7, -.95 + .6 * h11(seed * 47.)); let s = vec3f((B.x - A.x) * (q.y - A.y) - (B.y - A.y) * (q.x - A.x), (C.x - B.x) * (q.y - B.y) - (C.y - B.y) * (q.x - B.x), (A.x - C.x) * (q.y - C.y) - (A.y - C.y) * (q.x - C.x)); let m = min(-s.x, min(-s.y, -s.z)); let aa = fwidth(m) + 1e-4;
      let flash = pow(abs(sin(T * (1.5 + 4. * h11(seed * 7.)) + seed * 90.)), 18.); a = ss(-aa, aa, m) * (.10 + .75 * ss(.16 + aa, 0., m) + flash * .9); }
    case 8: { /* a spell circle that draws itself: rings, a scale, a band of signs and a star, turning against each other */
      let w = fwidth(r); let an = atan2(q.y, q.x); let turn = T * .45 * select(-1., 1., seed < .5); let sweep = ss(0., .12, v.c.a * 1.12 - fract(an / 6.2832 + seed));
      var s = line(r - .968, .0022, w) + line(r - .945, .0008, w) * .6 + line(r - .80, .0022, w) + line(r - .782, .0008, w) * .6 + line(r - .36, .0014, w); s += line(abs(fract((an + turn) * 11.459) - .5) / 11.459 * r, .0010, w) * step(.945, r) * step(r, .968);
      let cell = (an - turn * .6) * 5.0930; s += glyph(vec2f((fract(cell) - .5) * .171, r - .872), h11(md(floor(cell), 32.) + floor(seed * 31.) * 7.), w);
      /* A star polygon with as many points as the lot says. */
      let n = 5. + floor(seed * 3.99); let R = .762; let d = R * cos(3.14159 * select(3., 2., n < 6.5) / n); var st = 0.; for (var i = 0; i < 8; i++) { if (f32(i) >= n) { break; } let b = 6.2832 * f32(i) / n - turn * .5; st = max(st, line(dot(q, vec2f(cos(b), sin(b))) - d, .0014, w)); } s += st * step(r, R) * .8;
      /* Drawn half as light, half as ink, so that it keeps its colour against a bright sky. */
      a = min(s, 1.4) * sweep * .8 + (exp(-abs(r - .872) * 16.) * .16 + exp(-r * r * 5.) * .05) * v.c.a * ss(1., .96, r); add = .62; }
    case 9: { a = (exp(-r * r * 70.) * 2. + (exp(-abs(q.y) * 34. - abs(q.x) * 3.5) + exp(-abs(q.x) * 34. - abs(q.y) * 3.5)) * .9) * ss(1., .4, r) * (.6 + .4 * sin(T * 11. + seed * 50.)); }
    case 10: { let t = abs(cos(T * (1.6 + seed * 2.) + seed * 40.)); a = ss(1., .8, length(vec2f(q.x / max(.22, t) * 1.7, q.y + .3 * q.x * q.x))) * .9; c *= .7 + .5 * t; add = 0.; }
    case 11: { a = (exp(-r * r * 26.) * 2.6 + exp(-r * 4.) * .55) * ss(1., .6, r); }
    case 12: { /* a pillar: a white core, light streaming along it, two strands winding round */
      let n = hills(vec3f(q.x * .5 + seed * 5., q.y * .55 - T * .9, .2)); let m = hills(vec3f(q.x * 1.7, q.y * 1.3 - T * 2.1, seed)); let x = q.x * (1. + .25 * (n - .5));
      a = exp(-x * x * 160.) * .75 + exp(-x * x * 9.) * (.03 + .75 * n * n * n) + exp(-x * x * 4.) * ss(.58, .8, m) * .28; for (var i = 0; i < 2; i++) { let t = q.y * 7. + T * 5. + f32(i) * 3.14159; a += exp(-sq((q.x - .42 * sin(t)) * 24.)) * (.3 + .7 * step(0., cos(t))) * .6; } a *= ss(1., .55, abs(q.y)) * ss(1., .7, abs(q.x)); }
    case 13: { /* lightning between two points, never twice the same */
      let t = floor(T * 17. + seed * 9.); let n = ((hills(vec3f(q.y * .33 + seed * 7., t * .137, .3)) - .5) * 2.6 + (hills(vec3f(q.y * 1.4 + seed * 3., t * .211, .7)) - .5) * .9) * (1. - q.y * q.y); let d = abs(q.x - n);
      a = (exp(-d * 55.) * 2.6 + exp(-d * 8.) * .4) * (.65 + .35 * h11(t + seed * 31.)) * ss(1., .8, abs(q.x)); }
    case 14: { let d = icon(q * 1.18, i32(seed * 6.)); let w = fwidth(q.x) * 1.3; a = ss(.15 + w, .15, d) * .92; c = mix(vec3f(.05, .025, .03), c, ss(w, -w, d)); add = 0.; }
    case 15: { /* a wave of force: a torn ring with threads streaming outward behind it */
      let e = q / max(r, 1e-4); let n = hills(vec3f(e * .55 + seed * 9., r * .35 - T * .25)); let m = hills(vec3f(e * 2.3 + seed * 3., r * .12)); let d = r - .80 - (n - .5) * .22; a = exp(-d * d * 2600.) * (.15 + 1.7 * n * n) + exp(-d * d * 90.) * .09 + ss(.60, .88, m) * ss(.25, .78, r) * ss(.86, .76, r) * .34; a *= ss(1., .92, r); }
    case 16: { /* rays, two sheaves turning against each other */
      let e = q / max(r, 1e-4); let s = sin(T * .12); let o = cos(T * .12); let n = hills(vec3f(vec2f(o * e.x - s * e.y, s * e.x + o * e.y) * .9, seed)); let m = hills(vec3f(vec2f(o * e.x + s * e.y, o * e.y - s * e.x) * 2.1, seed + .4)); a = (ss(.42, .84, n * .62 + m * .42) * exp(-r * 2.1) * ss(.02, .16, r) * .95 + exp(-r * r * 26.) * .35) * ss(1., .55, r); }
    case 17: { /* darkness with an eye in it, so that the spell inside is all there is to look at */ a = mix(.5, 1., ss(.035, .13, r)) * ss(1., .85, max(abs(q.x), abs(q.y))); add = 0.; }
    case 18: { a = (glyph(q * .05, h11(seed * 97.), fwidth(q.x) * .05) * 1.5 + exp(-r * r * 3.5) * .22) * ss(1., .7, r); }
    default: { a = sq(ss(1., .0, r)); }
  }
  a *= v.c.a * soft; return vec4f(c * a, a * (1. - add)); }`;

/** Shaders by name, from their WGSL. */
export const library = <K extends string>(o: Record<K, string>) => Object.fromEntries(Object.entries<string>(o).map(([name, code]) => [name, shader(name, code)])) as Record<K, Shader>;
export const ENGINE = library({
  scene: SCENE(false), sceneCut: SCENE(true), caster: CASTER(false), casterCut: CASTER(true), ssao: SSAO, merge: MERGE, bokeh: BOKEH, focus: FOCUS, down: DOWN, up: UP, final: FINAL, sprite: SPRITE,
});
