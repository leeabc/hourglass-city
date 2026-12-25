/**
 * Shaders are written once, in WGSL. Everything else that has to agree with them, on either backend, is read out of their text here:
 * where each field of a uniform block lies, and what is bound where.
 */
export interface Field { index: number; offset: number; /** Numbers per element, elements, and bytes from one element to the next. */ width: number; count: number; stride: number; whole: boolean; mat3: boolean }
export interface Struct { size: number; fields: Map<string, Field> }
export interface Binding {
  group: number; slot: number; name: string;
  kind: "uniform" | "storage" | "sampler" | "compare" | "texture";
  /** Uniform blocks: the struct they hold. */
  struct?: string;
  dim?: "2d" | "3d" | "cube";
  /** `plain` textures are only ever read texel by texel. */
  sample?: "float" | "plain" | "depth";
  writes?: boolean;
}
export interface Shader { name: string; code: string; structs: Map<string, Struct>; bindings: Binding[] }

const TYPES: Record<string, [size: number, align: number, width: number]> = {
  f32: [4, 4, 1], u32: [4, 4, 1], vec2f: [8, 8, 2], vec3f: [12, 16, 3], vec4f: [16, 16, 4], mat3x3f: [48, 16, 9], mat4x4f: [64, 16, 16],
};
const up = (n: number, to: number) => Math.ceil(n / to) * to;

function structs(code: string) {
  const out = new Map<string, Struct>();
  for (const [, name, body] of code.matchAll(/struct\s+(\w+)\s*\{([^}]*)\}/g)) {
    const fields: Struct["fields"] = new Map();
    let at = 0, most = 4, known = true;
    for (const [, field, list, type_, n] of body!.matchAll(/(\w+)\s*:\s*(?:(array)<\s*)?(\w+)(?:\s*,\s*(\d+)\s*>)?/g)) {
      const type = TYPES[type_!];
      if (!type) { known = false; break; }
      const [size, align, width] = type, step = list ? up(size, 16) : size, edge = list ? 16 : align, count = list ? Number(n) : 1;
      at = up(at, edge);
      most = Math.max(most, edge);
      fields.set(field!, { index: fields.size, offset: at, width, count, stride: step, whole: type_ === "u32", mat3: type_ === "mat3x3f" });
      at += step * count;
    }
    if (known) out.set(name!, { size: up(at, Math.max(16, most)), fields });
  }
  return out;
}

export function shader(name: string, code: string): Shader {
  const text = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ""), bindings: Binding[] = [];
  for (const [, group, slot, space, id, type] of text.matchAll(/@group\((\d+)\)\s*@binding\((\d+)\)\s*var(?:<([^>]+)>)?\s+(\w+)\s*:\s*([^;]+);/g)) {
    const base = { group: Number(group), slot: Number(slot), name: id! };
    if (space?.startsWith("uniform")) bindings.push({ ...base, kind: "uniform", struct: type!.trim() });
    else if (space?.startsWith("storage")) bindings.push({ ...base, kind: "storage", writes: space.includes("read_write") });
    else if (type!.startsWith("sampler")) bindings.push({ ...base, kind: type!.trim() === "sampler" ? "sampler" : "compare" });
    else bindings.push({ ...base, kind: "texture", dim: type!.includes("_3d") ? "3d" : type!.includes("_cube") ? "cube" : "2d", sample: type!.includes("depth") ? "depth" : new RegExp(`textureSample\\w*\\(\\s*${id}\\b`).test(text) ? "float" : "plain" });
  }
  return { name, code, structs: structs(text), bindings };
}

let changes = 0;
/** The contents of one uniform block, filled in by name. */
export class Block {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly f: Float32Array;
  /** The same bytes, for whole numbers. */
  readonly u: Uint32Array;
  /** For every field the number of its last change, counted over all blocks: two fields with the same number hold the same. */
  readonly stamps: number[];
  constructor(readonly of: Struct) {
    const raw = new ArrayBuffer(of.size);
    this.bytes = new Uint8Array(raw);
    this.f = new Float32Array(raw);
    this.u = new Uint32Array(raw);
    this.stamps = Array.from({ length: of.fields.size }, () => ++changes);
  }
  /** Takes over everything another block of the same kind holds. */
  copy(from: Block): this {
    this.bytes.set(from.bytes);
    from.stamps.forEach((n, i) => (this.stamps[i] = n));
    return this;
  }
  set(name: string, value: number | ArrayLike<number>): this {
    const at = this.of.fields.get(name);
    if (!at) throw new Error(`no field ${name}`);
    const o = at.offset >> 2;
    this.stamps[at.index] = ++changes;
    if (typeof value === "number") at.whole ? (this.u[o] = value) : (this.f[o] = value);
    // Columns of three and elements narrower than four are padded to four.
    else if (at.mat3) for (let i = 0; i < 9; i++) this.f[o + i + Math.floor(i / 3)] = value[i]!;
    else if (at.count === 1 || at.width * 4 === at.stride) this.f.set(value, o);
    else for (let i = 0; i < value.length; i++) this.f[o + Math.floor(i / at.width) * (at.stride >> 2) + (i % at.width)] = value[i]!;
    return this;
  }
}
