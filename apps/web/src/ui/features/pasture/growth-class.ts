import type { Growth } from "../../../core/pasture/pasture"

export const GROWTH_CLASS: Readonly<Record<Growth, string>> = {
  unplayed: "bg-pasture-unplayed",
  "walked-away": "bg-pasture-walked-away",
  "played-and-walked-away": "bg-pasture-played-and-walked-away",
  played: "bg-pasture-played",
  bare: "bg-pasture-bare",
  growing: "bg-pasture-growing",
}
