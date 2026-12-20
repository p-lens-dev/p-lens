import type { InferenceTerms } from "../book/settings"
import type { IsoDate } from "../calendar/calendar"
import type { PlayGameKind } from "../play/play"
import { identityKey, type ParlorIdentity } from "./parlor"
import type { PlayTerms } from "./terms"

/**
 * The terms a game was last on at a parlor, whether its play was followed
 * live or its tally typed in by hand, with the day it was on them. A replay's
 * counts are known only from a play followed live.
 */
export interface LastTerms {
  readonly on: IsoDate
  readonly terms: InferenceTerms
  readonly replay: PlayTerms["replay"] | undefined
}

/** The last terms of each game at one parlor; none of a game never on any there. */
export type LastTermsByGame = Readonly<Partial<Record<PlayGameKind, LastTerms>>>

type Fields = Readonly<Record<string, unknown>>

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)

const isCount = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0

const fieldsIn = (written: string | undefined): Fields => {
  if (written === undefined) return {}
  try {
    const kept: unknown = JSON.parse(written)
    return isFields(kept) ? kept : {}
  } catch {
    return {}
  }
}

const replayOf = (value: unknown): PlayTerms["replay"] | undefined => {
  if (!isFields(value)) return undefined
  const { paidOut, deducted } = value
  return isCount(paidOut) && isCount(deducted) ? { paidOut, deducted } : undefined
}

const lastTermsOf = (value: unknown): LastTerms | undefined => {
  if (!isFields(value)) return undefined
  const { on, rentedPerThousand, exchangedPerHundred, replay } = value
  return typeof on === "string" && isCount(rentedPerThousand) && typeof exchangedPerHundred === "number" && Number.isFinite(exchangedPerHundred) && exchangedPerHundred > 0
    ? { on: on as IsoDate, terms: { rentedPerThousand, exchangedPerHundred }, replay: replayOf(replay) }
    : undefined
}

/** The last terms of each game at a parlor, from what is kept of every parlor; what does not read is none. */
export const lastTermsAt = (written: string | undefined, parlor: ParlorIdentity): LastTermsByGame => {
  const kept = fieldsIn(written)[identityKey(parlor)]
  if (!isFields(kept)) return {}
  const [pachinko, pachislot] = [lastTermsOf(kept["pachinko"]), lastTermsOf(kept["pachislot"])]
  return { ...(pachinko === undefined ? {} : { pachinko }), ...(pachislot === undefined ? {} : { pachislot }) }
}

/**
 * What is kept of every parlor, with the terms a game was on at one of them
 * put in; as it was where that game was on others there on a later day, so
 * that a tally of long ago typed in today is not taken for the last. A
 * replay's counts not said stay as they were kept while the rental is the
 * same, and are let go of where it is another corner's.
 */
export const withLastTerms = (written: string | undefined, parlor: ParlorIdentity, game: PlayGameKind, last: LastTerms): string => {
  const kept = lastTermsAt(written, parlor)
  const was = kept[game]
  const fields = fieldsIn(written)
  if (was !== undefined && was.on > last.on) return JSON.stringify(fields)
  const replay = last.replay ?? (was?.terms.rentedPerThousand === last.terms.rentedPerThousand ? was.replay : undefined)
  const at = fields[identityKey(parlor)]
  return JSON.stringify({ ...fields, [identityKey(parlor)]: { ...(isFields(at) ? at : {}), [game]: { on: last.on, ...last.terms, replay } } })
}
