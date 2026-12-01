import type { LineStanding } from "../../../crossing"

/** How a sync a person asked for goes: under way, done, or ended with a line that could not be synced, as it stands. */
export type SyncNow = { readonly type: "under-way"; readonly standing: LineStanding } | { readonly type: "done" } | { readonly type: "not-synced"; readonly standing: LineStanding }

/** Whether a line is on its way, or one that will go no further on its own, or is as far as this device takes it. */
const stageOf = (standing: LineStanding): SyncNow["type"] => {
  switch (standing.type) {
    case "opening":
    case "sending":
    case "merging":
      return "under-way"
    case "unreachable":
    case "refused":
    case "conflict":
    case "lacking":
    case "stopped":
      return "not-synced"
    case "awaiting":
    case "synced":
      return "done"
  }
}

/** How a sync goes by how every book's line stands: under way while any is, then whichever could not be synced. */
export const syncNowOf = (standings: readonly LineStanding[]): SyncNow => {
  const underWay = standings.find((standing) => stageOf(standing) === "under-way")
  if (underWay !== undefined) return { type: "under-way", standing: underWay }
  const not = standings.find((standing) => stageOf(standing) === "not-synced")
  return not === undefined ? { type: "done" } : { type: "not-synced", standing: not }
}
