import type { TokenKind } from "../commodity/commodity"
import { BOOK_FILES } from "../journal/layout"
import { rateLineOf, type RateChange } from "../savings/rate-change"
import type { ActivityId, ActivityLine } from "./activity"
import { undoneIn } from "./undone"

/** A pool's exchange rate set, as a line of activity says it was recorded: the change, and the price line written. */
export interface RecordedRateChange {
  readonly change: RateChange
  readonly priceLine: string
}

const TOKEN_KINDS: readonly TokenKind[] = ["ball", "medal"]

/** The lines a line of activity put in the book's prices, and whether it took any but blank ones away. */
const pricesWritten = (line: ActivityLine): { readonly added: readonly string[]; readonly tookAway: boolean } => {
  const hunks = (line.parts.changes?.files ?? []).filter((patch) => patch.path === BOOK_FILES.prices).flatMap((patch) => patch.hunks)
  return { added: hunks.flatMap((hunk) => hunk.added).filter((text) => text.trim() !== ""), tookAway: hunks.some((hunk) => hunk.removed.some((text) => text.trim() !== "")) }
}

/**
 * The exchange rate a line of activity set, read back from the one price
 * line it put in the book's prices: balls' or medals', whichever pool's
 * line it is, since its parts name the pool by its tier alone. None for
 * any other line, or one whose changes have been pruned.
 */
export const recordedRateChangeOf = (line: ActivityLine): RecordedRateChange | undefined => {
  const { pool, rate } = line.parts
  const { added, tookAway } = pricesWritten(line)
  const [priceLine] = added
  if (line.did !== "rate-changed" || pool === undefined || rate === undefined || priceLine === undefined || added.length !== 1 || tookAway) return undefined
  const change = TOKEN_KINDS.map((kind): RateChange => ({ parlorName: pool.parlor, pool: { kind, tier: pool.tier }, date: rate.date, rate: rate.rate })).find((each) => rateLineOf(each).trim() === priceLine)
  return change === undefined ? undefined : { change, priceLine }
}

/** The changes of an exchange rate among a book's activity that can be undone: each whose price line can be read back from it, and that no line says was undone. */
export const undoableRateChanges = (lines: readonly ActivityLine[]): ReadonlySet<ActivityId> => {
  const undone = undoneIn(lines)
  return new Set(lines.flatMap((line) => (undone.has(line.id) || recordedRateChangeOf(line) === undefined ? [] : [line.id])))
}

/** How many times a price line was written again after a line of activity wrote it, oldest first, and not undone: the line it wrote is as many from the last that reads the same. */
export const writtenAgainSince = (oldestFirst: readonly ActivityLine[], id: ActivityId, priceLine: string): number => {
  const undone = undoneIn(oldestFirst)
  const since = oldestFirst.slice(oldestFirst.findIndex((line) => line.id === id) + 1)
  return since.filter((line) => !undone.has(line.id) && pricesWritten(line).added.includes(priceLine)).length
}
