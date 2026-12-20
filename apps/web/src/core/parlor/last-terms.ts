import type { InferenceTerms } from "../book/settings"
import type { IsoDate } from "../calendar/calendar"
import type { PlayGameKind } from "../play/play"
import { identityKey, type ParlorIdentity } from "./parlor"
import { reportedRateAt, type ReportedRates } from "./reported-rates"
import type { SharedParlorId } from "./shared"
import { statedExchangeOf, tierOfRental, type PlayTerms } from "./terms"

/**
 * The terms a game was last on at a parlor, whether its play was followed
 * live or its tally typed in by hand, with the day it was on them. A replay's
 * counts are known only from a play followed live, and what players reported
 * of the corner then only where they had.
 */
export interface LastTerms {
  readonly on: IsoDate
  readonly terms: InferenceTerms
  readonly replay: PlayTerms["replay"] | undefined
  readonly reported: ReportedTerms | undefined
}

/** What players reported of a corner, as terms are stated, each where any did. */
export type ReportedTerms = { readonly [K in keyof InferenceTerms]?: InferenceTerms[K] | undefined }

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

const amountOf = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined)

const reportedOf = (value: unknown): ReportedTerms | undefined => (isFields(value) ? { rentedPerThousand: amountOf(value["rentedPerThousand"]), exchangedPerHundred: amountOf(value["exchangedPerHundred"]) } : undefined)

const lastTermsOf = (value: unknown): LastTerms | undefined => {
  if (!isFields(value)) return undefined
  const { on, rentedPerThousand, replay, reported } = value
  const exchangedPerHundred = amountOf(value["exchangedPerHundred"])
  return typeof on === "string" && isCount(rentedPerThousand) && exchangedPerHundred !== undefined
    ? { on: on as IsoDate, terms: { rentedPerThousand, exchangedPerHundred }, replay: replayOf(replay), reported: reportedOf(reported) }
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
 * replay's counts, and what was reported, where not said stay as they were
 * kept while the rental is the same, and are let go of where it is another
 * corner's.
 */
export const withLastTerms = (written: string | undefined, parlor: ParlorIdentity, game: PlayGameKind, last: LastTerms): string => {
  const kept = lastTermsAt(written, parlor)
  const was = kept[game]
  const fields = fieldsIn(written)
  if (was !== undefined && was.on > last.on) return JSON.stringify(fields)
  const same = was?.terms.rentedPerThousand === last.terms.rentedPerThousand ? was : undefined
  const [replay, reported] = [last.replay ?? same?.replay, last.reported ?? same?.reported]
  const at = fields[identityKey(parlor)]
  return JSON.stringify({ ...fields, [identityKey(parlor)]: { ...(isFields(at) ? at : {}), [game]: { on: last.on, ...last.terms, replay, reported } } })
}

/** What players report of the corner a game's terms are at, by its rental; none of a parlor the list lacks, nor of a corner nobody reported. */
export const reportedTermsAt = (rates: ReportedRates, parlor: ParlorIdentity, game: PlayGameKind, terms: InferenceTerms): ReportedTerms | undefined => {
  const rate = parlor.type === "listed" ? reportedRateAt(rates, parlor.id as string as SharedParlorId, game, tierOfRental(game, { yen: 1000, tokens: terms.rentedPerThousand })) : undefined
  return rate === undefined || (rate.rentalTokens === undefined && rate.exchange === undefined)
    ? undefined
    : { rentedPerThousand: rate.rentalTokens, exchangedPerHundred: rate.exchange === undefined ? undefined : Number(statedExchangeOf(game, rate.exchange)) }
}

/** One of a corner's terms as it was reported when last used, and as it is now. */
export interface TermMoved {
  readonly from: number
  readonly to: number
}

/** What of a corner's reports moved since a game was last on it: at least one of the two. */
export type ReportMoved = { readonly [K in keyof InferenceTerms]?: TermMoved | undefined }

/**
 * What players report otherwise of a corner than they did when a game was
 * last on it. It is the reports that are set against each other and never
 * the terms against a report: terms with a broker's fee in them differ from
 * the board's for good, and nothing moved. Terms that are what is reported
 * now already have nothing to be told.
 */
export const reportMoved = (last: LastTerms, now: ReportedTerms | undefined): ReportMoved | undefined => {
  const movedIn = (term: keyof InferenceTerms): TermMoved | undefined => {
    const [from, to] = [last.reported?.[term], now?.[term]]
    return from === undefined || to === undefined || from === to || last.terms[term] === to ? undefined : { from, to }
  }
  const moved = { rentedPerThousand: movedIn("rentedPerThousand"), exchangedPerHundred: movedIn("exchangedPerHundred") }
  return moved.rentedPerThousand === undefined && moved.exchangedPerHundred === undefined ? undefined : moved
}
