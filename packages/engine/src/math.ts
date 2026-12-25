/** Just enough linear algebra. Matrices are column-major Float32Array(16). */
export type M4 = Float32Array;
export type P3 = [number, number, number];

export const ident = (): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function mul(a: M4, b: M4, o: M4 = new Float32Array(16)): M4 {
  for (let c = 0; c < 16; c += 4) {
    const x = b[c]!, y = b[c + 1]!, z = b[c + 2]!, w = b[c + 3]!;
    for (let r = 0; r < 4; r++) o[c + r] = a[r]! * x + a[r + 4]! * y + a[r + 8]! * z + a[r + 12]! * w;
  }
  return o;
}

/** Translate, rotate (Y then X then Z, radians), scale. */
export function trs(t: readonly number[], r: readonly number[], s: number | readonly number[] = 1): M4 {
  const [x = 0, y = 0, z = 0] = r, sx = Math.sin(x), cx = Math.cos(x), sy = Math.sin(y), cy = Math.cos(y), sz = Math.sin(z), cz = Math.cos(z);
  const [a, b, c] = typeof s === "number" ? [s, s, s] : (s as [number, number, number]);
  return new Float32Array([
    (cy * cz + sy * sx * sz) * a, sz * cx * a, (-sy * cz + cy * sx * sz) * a, 0,
    (-cy * sz + sy * sx * cz) * b, cz * cx * b, (sy * sz + cy * sx * cz) * b, 0,
    sy * cx * c, -sx * c, cy * cx * c, 0,
    t[0]!, t[1]!, t[2]!, 1,
  ]);
}

export function invert(m: M4): M4 {
  const o = new Float32Array(16), a = m;
  const b00 = a[0]! * a[5]! - a[1]! * a[4]!, b01 = a[0]! * a[6]! - a[2]! * a[4]!, b02 = a[0]! * a[7]! - a[3]! * a[4]!;
  const b03 = a[1]! * a[6]! - a[2]! * a[5]!, b04 = a[1]! * a[7]! - a[3]! * a[5]!, b05 = a[2]! * a[7]! - a[3]! * a[6]!;
  const b06 = a[8]! * a[13]! - a[9]! * a[12]!, b07 = a[8]! * a[14]! - a[10]! * a[12]!, b08 = a[8]! * a[15]! - a[11]! * a[12]!;
  const b09 = a[9]! * a[14]! - a[10]! * a[13]!, b10 = a[9]! * a[15]! - a[11]! * a[13]!, b11 = a[10]! * a[15]! - a[11]! * a[14]!;
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o[0] = (a[5]! * b11 - a[6]! * b10 + a[7]! * b09) * d; o[1] = (a[2]! * b10 - a[1]! * b11 - a[3]! * b09) * d;
  o[2] = (a[13]! * b05 - a[14]! * b04 + a[15]! * b03) * d; o[3] = (a[10]! * b04 - a[9]! * b05 - a[11]! * b03) * d;
  o[4] = (a[6]! * b08 - a[4]! * b11 - a[7]! * b07) * d; o[5] = (a[0]! * b11 - a[2]! * b08 + a[3]! * b07) * d;
  o[6] = (a[14]! * b02 - a[12]! * b05 - a[15]! * b01) * d; o[7] = (a[8]! * b05 - a[10]! * b02 + a[11]! * b01) * d;
  o[8] = (a[4]! * b10 - a[5]! * b08 + a[7]! * b06) * d; o[9] = (a[1]! * b08 - a[0]! * b10 - a[3]! * b06) * d;
  o[10] = (a[12]! * b04 - a[13]! * b02 + a[15]! * b00) * d; o[11] = (a[9]! * b02 - a[8]! * b04 - a[11]! * b00) * d;
  o[12] = (a[5]! * b07 - a[4]! * b09 - a[6]! * b06) * d; o[13] = (a[0]! * b09 - a[1]! * b07 + a[2]! * b06) * d;
  o[14] = (a[13]! * b01 - a[12]! * b03 - a[14]! * b00) * d; o[15] = (a[8]! * b03 - a[9]! * b01 + a[10]! * b00) * d;
  return o;
}

/** Both projections put depth between 0 at the near plane and 1 at the far one. */
export function perspective(fov: number, aspect: number, near: number, far: number): M4 {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, far / (near - far), -1, 0, 0, (far * near) / (near - far), 0]);
}
export function ortho(w: number, h: number, near: number, far: number): M4 {
  return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 1 / (near - far), 0, 0, 0, near / (near - far), 1]);
}

export const norm = (v: readonly number[]): P3 => {
  const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
  return [v[0]! / l, v[1]! / l, v[2]! / l];
};
export const cross = (a: readonly number[], b: readonly number[]): P3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];

export function lookAt(eye: P3, to: P3, up: P3 = [0, 1, 0]): M4 {
  const z = norm([eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]]), x = norm(cross(up, z)), y = cross(z, x);
  const d = (a: P3) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]);
}

export const apply = (m: M4, p: readonly number[]): P3 => [
  m[0]! * p[0]! + m[4]! * p[1]! + m[8]! * p[2]! + m[12]!,
  m[1]! * p[0]! + m[5]! * p[1]! + m[9]! * p[2]! + m[13]!,
  m[2]! * p[0]! + m[6]! * p[1]! + m[10]! * p[2]! + m[14]!,
];

/** The rotation `r` performed about point p. */
export function about(r: M4, p: readonly number[]): M4 {
  const o = new Float32Array(r), q = apply(r, p);
  o[12] = o[12]! + p[0]! - q[0] ; o[13] = o[13]! + p[1]! - q[1]; o[14] = o[14]! + p[2]! - q[2];
  return o;
}

/** sRGB hex to linear RGB. */
export function rgb(hex: string, gain = 1): P3 {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => (v / 255) ** 2.2 * gain;
  return [f(n >> 16), f((n >> 8) & 255), f(n & 255)];
}
