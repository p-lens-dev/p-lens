import { ACTIVITY_LOG, activityOfText, type ActivityId } from "../core/activity/activity"
import { recordedSavingsOf, type RecordedSavings } from "../core/activity/recorded-savings"
import { undoneIn } from "../core/activity/undone"
import type { BookId } from "../core/book/book"
import type { BookFiles } from "../core/journal/layout"
import { Err, Ok, andThen } from "../core/result/result"
import { withoutSavingsEntry } from "../core/savings/in-journal"
import type { CommitId } from "../history/port/history-port"
import type { BookSession, ProposedChange } from "./book-session"
import type { Outcome } from "./errors"

/** What a line of a book's activity did to savings, read back from the book's files; refused where there is no such line, it cannot be read back, or it was undone already. */
const recordedIn = (files: BookFiles, line: ActivityId): Outcome<RecordedSavings> => {
  const lines = activityOfText(files[ACTIVITY_LOG] ?? "")
  const found = lines.find((each) => each.id === line)
  const recorded = found === undefined ? undefined : recordedSavingsOf(found)
  if (recorded === undefined) return Err({ type: "undoing", problem: { type: "entry-unreadable" } })
  return undoneIn(lines).has(line) ? Err({ type: "undoing", problem: { type: "already-undone" } }) : Ok(recorded)
}

/** The book's files without the entry a line recorded; refused where the entry stands no longer as it was recorded. */
const undone = (files: BookFiles, line: ActivityId, { undone: type, pool, savings, prizes, path, entry }: RecordedSavings): Outcome<ProposedChange> => {
  const text = withoutSavingsEntry(files[path] ?? "", entry)
  return text === undefined
    ? Err({ type: "undoing", problem: { type: "entry-changed" } })
    : Ok({
        files: { ...files, [path]: text },
        intent: { type, line, parlor: pool.parlor, tier: pool.tier, date: savings.date, kind: savings.kind, tokens: savings.tokens, specialPrizes: prizes?.specialPrizes },
      })
}

/**
 * Undo an opening balance, an adjustment, a prize exchange or a
 * forfeiture, as one commit: its entry taken out of the book, as if it had
 * never been made, and no entry written against it. An opening balance
 * undone may be registered anew. What the pool then holds is whatever the
 * rest of the book says, below nothing if need be; an adjustment made
 * since keeps the difference it was written as. Only while the line of
 * activity that recorded it still holds what it put in, and once: the line
 * this writes says which it undid.
 */
export const undoSavings = (session: BookSession, bookId: BookId, line: ActivityId): Promise<Outcome<CommitId>> =>
  session.write(bookId, async (_journal, stored) => andThen(recordedIn(stored.files, line), (recorded) => undone(stored.files, line, recorded)))
