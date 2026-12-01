import type { SavingsUndone } from "../change/journal-change"
import { isTransactionsFile } from "../journal/filing"
import type { SavingsEntryKind } from "../savings/balance"
import { isSavingsEntry } from "../savings/in-journal"
import type { ActivityId, ActivityLine, Parts } from "./activity"
import { undoneIn } from "./undone"

/** A thing done to savings as a line of activity says it was recorded: what its undoing is told as, what the line said of it, the file its entry was put in, and the entry's text. */
export interface RecordedSavings {
  readonly undone: SavingsUndone
  readonly pool: NonNullable<Parts["pool"]>
  readonly savings: NonNullable<Parts["savings"]>
  readonly prizes: Parts["prizes"]
  readonly path: string
  readonly entry: string
}

/** What a thing done to savings is undone as, and the kind of entry it wrote; none for anything else done. */
const undoingOf = (did: string): { readonly undone: SavingsUndone; readonly kind: SavingsEntryKind } | undefined => {
  switch (did) {
    case "savings-opened":
      return { undone: "savings-opening-undone", kind: "opening" }
    case "savings-adjusted":
      return { undone: "savings-adjustment-undone", kind: "adjustment" }
    case "savings-exchanged":
      return { undone: "savings-exchange-undone", kind: "prize-exchange" }
    case "savings-forfeited":
      return { undone: "savings-forfeiture-undone", kind: "forfeiture" }
    default:
      return undefined
  }
}

const isBlank = (line: string): boolean => line.trim() === ""

const opensEntry = (line: string): boolean => /^\d/.test(line)

/**
 * Lines put in, as the entry they are. An entry put before another that
 * opens with the same header — a second opening balance of one parlor on
 * one day — differs from what was there from its second line on, and so is
 * held as its postings and then a header: the header is put back first.
 */
const entryOf = (added: readonly string[]): string => {
  const lines = added.filter((line) => !isBlank(line))
  const header = lines.findIndex(opensEntry)
  return header === -1 ? "" : [...lines.slice(header), ...lines.slice(0, header)].join("\n")
}

/**
 * What a line of activity did to savings, read back from the lines it put
 * in: an opening balance, an adjustment, a prize exchange or a forfeiture
 * whose line still holds its changes, which put one entry in one file of
 * transactions and took nothing but blank lines away there. What else it
 * did — accounts declared, a year included — is no part of it. None for
 * any other line, or one whose changes have been pruned.
 */
export const recordedSavingsOf = (line: ActivityLine): RecordedSavings | undefined => {
  const { pool, savings, prizes, changes } = line.parts
  const undoing = undoingOf(line.did)
  const patches = (changes?.files ?? []).filter((patch) => isTransactionsFile(patch.path))
  const [patch] = patches
  if (undoing === undefined || pool === undefined || savings === undefined || patch === undefined || patches.length !== 1) return undefined
  if (patch.hunks.some((hunk) => !hunk.removed.every(isBlank))) return undefined
  const entry = entryOf(patch.hunks.flatMap((hunk) => hunk.added))
  return isSavingsEntry(entry, undoing.kind) ? { undone: undoing.undone, pool, savings, prizes, path: patch.path, entry } : undefined
}

/** The things done to savings among a book's activity that can be undone, each by its line: one whose entry can be read back from it, and that no line says was undone. */
export const undoableSavings = (lines: readonly ActivityLine[]): ReadonlyMap<ActivityId, SavingsUndone> => {
  const undone = undoneIn(lines)
  return new Map(
    lines.flatMap((line) => {
      const recorded = undone.has(line.id) ? undefined : recordedSavingsOf(line)
      return recorded === undefined ? [] : [[line.id, recorded.undone] as const]
    }),
  )
}
