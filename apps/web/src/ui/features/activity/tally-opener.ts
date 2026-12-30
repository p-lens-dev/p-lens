import type { ActivityLine } from "../../../core/activity/activity"
import type { BookId } from "../../../core/book/book"
import { useMoves } from "../../navigation/moves"

/** The way to the tally a line of a book's activity is of, where it is of one: 開く. */
export const createTallyOpener = (bookId: BookId): ((line: ActivityLine) => (() => void) | undefined) => {
  const moves = useMoves()
  return (line) => {
    const tally = line.parts.play
    return tally === undefined ? undefined : () => moves.go({ kind: "tally", bookId, playId: tally.id })
  }
}
