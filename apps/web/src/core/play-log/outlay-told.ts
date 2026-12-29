import type { Checkpoint } from "./checkpoint"

/**
 * The yen a play's log says were put in so far, where a person has said it:
 * the last line that gives an outlay, the seat's nothing aside. A play is
 * begun with that nothing written before a yen could be spent, so it says
 * only where the count starts, and a play nobody typed an outlay into is one
 * whose outlay is not known, not one that cost nothing.
 */
export const outlayToldOf = (ordered: readonly Checkpoint[]): number | undefined =>
  ordered.findLast((checkpoint, index) => checkpoint.outlay !== undefined && (index > 0 || checkpoint.outlay !== 0))?.outlay
