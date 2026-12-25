/** Halves a picture or a volume of four bytes per texel again and again, down to a single texel. */
export function shrink(w: number, h: number, d: number, data: Uint8Array) {
  const out: { w: number; h: number; d: number; data: Uint8Array }[] = [];
  let from = { w, h, d, data };
  while (from.w > 1 || from.h > 1 || from.d > 1) {
    const to = { w: Math.max(1, from.w >> 1), h: Math.max(1, from.h >> 1), d: Math.max(1, from.d >> 1), data: new Uint8Array(0) };
    to.data = new Uint8Array(to.w * to.h * to.d * 4);
    const [sx, sy, sz] = [from.w > 1 ? 1 : 0, from.h > 1 ? 1 : 0, from.d > 1 ? 1 : 0];
    for (let z = 0; z < to.d; z++) for (let y = 0; y < to.h; y++) for (let x = 0; x < to.w; x++) for (let c = 0; c < 4; c++) {
      let sum = 0;
      for (let i = 0; i < 8; i++) sum += from.data[(((x << sx) + (i & sx)) + from.w * (((y << sy) + ((i >> 1) & sy)) + from.h * ((z << sz) + ((i >> 2) & sz)))) * 4 + c]!;
      to.data[(x + to.w * (y + to.h * z)) * 4 + c] = Math.round(sum / 8);
    }
    out.push(to);
    from = to;
  }
  return out;
}
