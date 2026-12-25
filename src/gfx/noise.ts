/** Tileable noise volumes for the shader: rgb = slope, a = value. Smooth hills, or cracks between cells. */
const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function volume(size: number, kind: "fbm" | "crack"): Uint8Array {
  const v = new Float32Array(size ** 3), id = (x: number, y: number, z: number) => ((x + size) % size) + size * (((y + size) % size) + size * ((z + size) % size));
  const lattice = (x: number, y: number, z: number, p: number, s: number) => hash(((x % p) + p) % p + s, ((y % p) + p) % p, ((z % p) + p) % p);
  if (kind === "fbm") {
    for (let oct = 0, p = 5, amp = 0.5; oct < 4; oct++, p *= 2, amp *= 0.55) {
      for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = (x / size) * p, fy = (y / size) * p, fz = (z / size) * p, X = Math.floor(fx), Y = Math.floor(fy), Z = Math.floor(fz);
        let a = fx - X, b = fy - Y, c = fz - Z;
        a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
        let t = 0;
        for (let q = 0; q < 8; q++) t += lattice(X + (q & 1), Y + ((q >> 1) & 1), Z + (q >> 2), p, oct * 57) * (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b) * (q & 4 ? c : 1 - c);
        v[id(x, y, z)]! += t * amp;
      }
    }
  } else {
    const p = 5;
    for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * p, fy = (y / size) * p, fz = (z / size) * p, X = Math.floor(fx), Y = Math.floor(fy), Z = Math.floor(fz);
      let a = 9, b = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const dx = X + i + lattice(X + i, Y + j, Z + k, p, 11) - fx, dy = Y + j + lattice(X + i, Y + j, Z + k, p, 23) - fy, dz = Z + k + lattice(X + i, Y + j, Z + k, p, 37) - fz;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < a) (b = a), (a = d);
        else if (d < b) b = d;
      }
      v[id(x, y, z)] = Math.min(1, (b - a) * 1.7);
    }
  }
  let lo = 1e9, hi = -1e9;
  for (const q of v) (lo = Math.min(lo, q)), (hi = Math.max(hi, q));
  const out = new Uint8Array(size ** 3 * 4), scale = 1 / (hi - lo), g = size * 0.055 * scale;
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = id(x, y, z) * 4, enc = (d: number) => Math.min(255, Math.max(0, 127.5 + d * g * 127.5));
    out[o] = enc(v[id(x + 1, y, z)]! - v[id(x - 1, y, z)]!);
    out[o + 1] = enc(v[id(x, y + 1, z)]! - v[id(x, y - 1, z)]!);
    out[o + 2] = enc(v[id(x, y, z + 1)]! - v[id(x, y, z - 1)]!);
    out[o + 3] = (v[id(x, y, z)]! - lo) * scale * 255;
  }
  return out;
}
