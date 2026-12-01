import type { ActivityId, ActivityLine } from "./activity"

/** The lines of a book's activity that a line of it says were undone. */
export const undoneIn = (lines: readonly ActivityLine[]): ReadonlySet<ActivityId> => new Set(lines.flatMap((line) => (line.parts.undone === undefined ? [] : [line.parts.undone.id])))
