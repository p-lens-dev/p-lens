import type { PlayId } from "../../core/play/play"
import { correctionJson, readCorrection, type Correction } from "../core/correction"
import { isRecord, postingJson, readPosting, type Fields, type Posting } from "../core/posting"

/** A tally the program posted from here: to which postbox, and as it stands with every correction it posted since. What a person did to it in the app is not known here. */
export interface NotedTally {
  readonly postbox: string
  readonly posting: Posting
}

/** What a program posted: a tally, or a correction to one. */
export type Posted = { readonly type: "posting"; readonly posting: Posting } | { readonly type: "correction"; readonly correction: Correction }

/**
 * Where the poster notes what it posted, beside itself, a line each: the
 * one thing that knows a tally's `playId` once the talk it was posted in
 * is gone, since a postbox gives nothing back. It may be gone too, and
 * then what was posted is set right in the app.
 */
export interface Notebook {
  readonly read: () => Promise<string>
  readonly note: (line: string) => Promise<void>
}

/** What was posted as the notebook's line of it. */
export const noteOf = (postbox: string, posted: Posted): string =>
  `${JSON.stringify({ postbox, ...(posted.type === "posting" ? { tally: postingJson(posted.posting) } : { correction: correctionJson(posted.correction) }) })}\n`

const parsed = (line: string): Fields => {
  try {
    const value: unknown = JSON.parse(line)
    return isRecord(value) ? value : {}
  } catch {
    return {}
  }
}

/** A posting with what a correction says put in its place. */
export const withCorrection = (posting: Posting, { correctionId: _id, corrects: _corrects, ...changes }: Correction): Posting => ({ ...posting, ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) })

/** The tallies a notebook holds, the first posted first; a line that does not read is passed over, and a tally or a correction noted twice is one. */
export const notedIn = (text: string): readonly NotedTally[] => {
  const noted = new Map<PlayId, NotedTally>()
  for (const { postbox, tally, correction } of text.split("\n").map(parsed)) {
    const posting = readPosting(tally)
    const read = readCorrection(correction)
    const corrects = read.ok ? noted.get(read.value.corrects) : undefined
    if (posting.ok && typeof postbox === "string" && !noted.has(posting.value.playId)) noted.set(posting.value.playId, { postbox, posting: posting.value })
    if (read.ok && corrects !== undefined) noted.set(read.value.corrects, { ...corrects, posting: withCorrection(corrects.posting, read.value) })
  }
  return [...noted.values()]
}
