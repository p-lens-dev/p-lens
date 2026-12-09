import type { IsoDate } from "../../../core/calendar/calendar"

/**
 * The parlor a tally typed in by hand was last said to be at, as it is kept
 * on the device: its key, with the business day it was chosen on. The
 * day's next tally starts at it, and the day after starts at none. It is
 * the hand-typed form's own, apart from a play's parlor setting.
 */
export const writtenTallyParlor = (day: IsoDate, key: string): string => JSON.stringify({ day, key })

/** The parlor key kept, where it was chosen on the day given: none where nothing is kept, it was kept another day, or it does not read. */
export const recalledTallyParlor = (written: string | undefined, day: IsoDate): string | undefined => {
  if (written === undefined) return undefined
  try {
    const kept: unknown = JSON.parse(written)
    return typeof kept === "object" && kept !== null && !Array.isArray(kept) && (kept as Record<string, unknown>)["day"] === day && typeof (kept as Record<string, unknown>)["key"] === "string" ? ((kept as Record<string, unknown>)["key"] as string) : undefined
  } catch {
    return undefined
  }
}
