import type { Coordinates, SharedParlor } from "./shared"

const EARTH_RADIUS_METRES = 6_371_000

const radians = (degrees: number): number => (degrees * Math.PI) / 180

/** How far apart two places are along the earth's surface, in metres. */
export const distanceInMetres = (from: Coordinates, to: Coordinates): number => {
  const latitude = radians(to.latitude - from.latitude)
  const longitude = radians(to.longitude - from.longitude)
  const along = Math.sin(latitude / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(longitude / 2) ** 2
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.min(1, Math.sqrt(along)))
}

/** Where a parlor is told to be for how far it is: its position, or about where its address is until it has one. */
export const whereabouts = (parlor: Pick<SharedParlor, "location" | "approximate">): Coordinates | undefined => parlor.location ?? parlor.approximate

/** A parlor and how far it is from here, or about how far where only its address says where it is. */
export interface NearParlor {
  readonly parlor: SharedParlor
  readonly metres: number | undefined
}

const far = (near: NearParlor): number => near.metres ?? Number.POSITIVE_INFINITY

/**
 * The parlors nearest first, each with its distance from here; those with
 * no whereabouts come after them all, in the order they were given.
 * Worked out on the device; here goes nowhere.
 */
export const nearestFirst = (parlors: readonly SharedParlor[], here: Coordinates): readonly NearParlor[] =>
  parlors
    .map((parlor) => ({ parlor, at: whereabouts(parlor) }))
    .map(({ parlor, at }) => ({ parlor, metres: at === undefined ? undefined : distanceInMetres(here, at) }))
    .toSorted((left, right) => (far(left) === far(right) ? 0 : far(left) - far(right)))
