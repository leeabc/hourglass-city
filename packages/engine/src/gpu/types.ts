/**
 * The little the engine asks of a graphics chip. It is shaped after WebGPU, which cannot be bent, and WebGL2 follows suit:
 * pipelines are fixed up front, resources are bound by the names the shaders use, and a frame is described before it is drawn.
 *
 * Conventions are WebGPU's on both: the first row of a texture is the top, depth runs from 0 to 1.
 */
import type { Block, Shader } from "./reflect.ts";

/** `hdr` packs three small floats into 32 bits. `depth` can be drawn to, compared against and, once resolved, read. */
export type Format = "hdr" | "rgba16f" | "rgba8" | "r8" | "depth" | "screen";

export interface TextureDesc {
  size: readonly [w: number, h: number, d?: number];
  format: Format;
  dim?: "2d" | "3d" | "cube";
  /** Smaller copies, for looking at it from afar. With `data` they are made right away, otherwise by `mips`. */
  mips?: boolean;
  samples?: number;
  filter?: "linear" | "nearest" | "compare";
  repeat?: boolean;
  data?: Uint8Array;
}
export interface Texture { readonly id: number; readonly w: number; readonly h: number; readonly desc: TextureDesc }
export interface Buffer { readonly id: number; readonly size: number }
export type Resource = Texture | Buffer;

export interface VertexLayout {
  stride: number;
  /** One step per instance instead of per vertex. */
  instanced?: boolean;
  attributes: readonly (readonly [location: number, format: "float32x3" | "float32x4" | "snorm8x4" | "unorm8x4" | "unorm16x2", offset: number])[];
}
export interface PipelineDesc {
  shader: Shader;
  vs?: string;
  /** Null where only depth is wanted. */
  fs?: string | null;
  buffers?: readonly VertexLayout[];
  targets?: readonly Format[];
  /** `add` onto what is there, `over` it by premultiplied alpha, or `mix` by plain alpha. */
  blend?: "add" | "over" | "mix";
  depth?: { write: boolean; test: boolean; bias?: readonly [constant: number, slope: number] };
  cull?: boolean;
  strip?: boolean;
  samples?: number;
}
export interface Pipeline { readonly id: number; readonly desc: PipelineDesc }

export interface Target { tex: Texture; /** Side of a cube. */ face?: number; /** To opaque black. */ clear?: boolean; /** Where the samples are averaged into afterwards. */ resolve?: Texture }
export interface PassDesc { color?: readonly Target[]; depth?: Target; /** Only these rows. */ rows?: readonly [from: number, count: number] }

export interface Pass {
  use(p: Pipeline): this;
  /** Textures and buffers by the names the shaders give them; they stay until replaced. */
  bind(name: string, r: Resource): this;
  /** Contents of a uniform block from here on. The block may change again as soon as something has been drawn with it. */
  push(name: string, b: Block): this;
  mesh(vertices: readonly Buffer[], index?: Buffer | null): this;
  draw(count: number, instances?: number): this;
}

/** The chip can be taken away at any time, and a fresh start brings it back. One that refuses what it is told will refuse it again. */
export type Loss = "gone" | "refused";
export interface Gpu {
  readonly kind: "webgl2" | "webgpu";
  /** Resolves when everything on the chip is gone, as phones do to pages left in the background. The page has to start over. */
  readonly lost: Promise<Loss>;
  /** The canvas itself, to be named as a target. */
  readonly screen: Texture;
  texture(d: TextureDesc): Texture;
  buffer(use: "vertex" | "index" | "storage", data: ArrayBufferView | number): Buffer;
  pipeline(d: PipelineDesc): Pipeline;
  write(b: Buffer, data: ArrayBufferView): void;
  /** Replaces all of a small texture of halves or bytes. */
  fill(t: Texture, data: Float32Array | Uint8Array): void;
  mips(t: Texture): void;
  drop(r: Resource): void;
  resize(w: number, h: number): void;
  /** Describes and draws one frame. */
  frame(f: (g: Gpu) => void): void;
  pass(d: PassDesc, f: (p: Pass) => void): void;
  /** Lets the chip do sums. Only where `kind` is "webgpu". */
  compute(p: Pipeline, binds: Record<string, Resource | Block>, groups: readonly [number, number?, number?]): void;
  /** Resolves once everything asked for so far is really done. */
  sync(): Promise<void>;
}
