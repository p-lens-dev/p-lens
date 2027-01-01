import { carriedInOf } from "../../../core/play-log/carried-in"
import { parsePlayLog, type Checkpoint } from "../../../core/play-log/checkpoint"
import { liveSummary } from "../../../core/play-log/live"
import { inPlayOrder } from "../../../core/play-log/performance"
import type { PlayedSoFar } from "./finish-tally-reading"

/** What a play comes to by its log that each game tells its own way. */
export type PlayedByGame = Pick<PlayedSoFar, "outlayLikely" | "held" | "heldLikely" | "spinPerformance" | "realBorder">

const UNREAD: PlayedSoFar = { outlay: undefined, outlayLikely: false, replay: undefined, carriedIn: undefined, handed: undefined, held: undefined, heldLikely: false, spinPerformance: undefined, realBorder: undefined }

/** What a play comes to by its log, its game telling what is the game's from the readings in order. A log that does not read leaves the form to the draft alone. What was handed between players is the log's running total at its last. */
export const playedByLog = (log: string, byGame: (ordered: readonly Checkpoint[]) => PlayedByGame): PlayedSoFar => {
  const parsed = parsePlayLog(log)
  if (!parsed.ok) return UNREAD
  const ordered = inPlayOrder(parsed.value)
  return {
    outlay: liveSummary(ordered).outlay,
    replay: ordered.findLast((checkpoint) => checkpoint.replay !== undefined)?.replay,
    carriedIn: carriedInOf(ordered),
    handed: ordered.findLast((checkpoint) => checkpoint.handed !== undefined)?.handed,
    ...byGame(ordered),
  }
}
