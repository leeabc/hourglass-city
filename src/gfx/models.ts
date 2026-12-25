/** Every model by name. Buildings are called `<kind><size>`, sizes from 1 to 5. */
import type { Kind } from "../content.ts";
import type { Model } from "@leeabc/engine/kit";
import { ANCHOR } from "./models/anchor.ts";
import { BELL } from "./models/bell.ts";
import { GARDEN } from "./models/garden.ts";
import { HOUSE } from "./models/house.ts";
import { LAMP } from "./models/lamp.ts";
import { MILL } from "./models/mill.ts";
import { MIRROR } from "./models/mirror.ts";
import { dressed } from "./models/parts.ts";
import { SCENERY } from "./models/scenery.ts";
import { STONE } from "./models/stone.ts";
import { WAGER } from "./models/wager.ts";

/** Eight paints as far apart as paints can be, each with a wall behind that its buildings stand out against. */
const FAMILIES: Record<Kind, Model[]> = {
  house: dressed(HOUSE, "#963c20", "#bd7a56", "#ff5a30"),
  bell: dressed(BELL, "#b08a1c", "#b8942f", "#ffc22e"),
  garden: dressed(GARDEN, "#2f6b34", "#86a870", "#3ee06a"),
  lamp: dressed(LAMP, "#cfc4a6", "#263056", "#fff0c0"),
  anchor: dressed(ANCHOR, "#235a8c", "#7fa6c2", "#3aa8ff"),
  mirror: dressed(MIRROR, "#5d3f98", "#5b4590", "#b06cff"),
  stone: dressed(STONE, "#1f1e22", "#8f8a86", "#ff3a2a"),
  mill: dressed(MILL, "#11706a", "#2c7871", "#2ff0d8"),
};
export const MODELS: Record<string, Model> = {
  ...SCENERY, wager: WAGER,
  ...Object.fromEntries(Object.entries(FAMILIES).flatMap(([kind, list]) => list.map((m, i) => [`${kind}${i + 1}`, m] as const))),
};
