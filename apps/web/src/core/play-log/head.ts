import type { IsoDate } from "../calendar/calendar"
import type { ParlorIdentity } from "../parlor/parlor"
import type { PlayTerms } from "../parlor/terms"
import type { PlayGameKind, PlayId } from "../play/play"

/**
 * What a recorded play's log says of the play itself, in its first line:
 * where it was played and on what terms, on which cabinet of which
 * machine, and what it was weighed by. The lines after it are readings,
 * all of one shape, to be read as columns; this one is not a reading and
 * says so itself, so whoever reads the file by its lines knows to set the
 * first aside, as a table's header is.
 *
 * Only a recorded play's log has one. A play still being played is the
 * device's, and says all this beside its log, where it can still be set
 * right; the head is written from that as the play is recorded.
 */
export interface PlayLogHead {
  readonly playId: PlayId
  readonly gameKind: PlayGameKind
  readonly date: IsoDate
  /** When the play began, as an ISO 8601 timestamp. */
  readonly startedAt: string
  readonly parlor: { readonly name: string; readonly identity: ParlorIdentity } | undefined
  /** The corner's terms: the book keeps a pool and a day's rate, and this is where the rest of them is kept. */
  readonly terms: PlayTerms | undefined
  readonly machine: string
  readonly cabinetNumber: string | undefined
  /** The formula the play was weighed by, by its id in the catalog; none for a play weighed by none. */
  readonly formulaId: string | undefined
  /** The 設定配分 a pachislot play was weighed with, by its id, a stock spread by its key, or an even spread; none for a pachinko play. */
  readonly prior: { readonly type: "even" } | { readonly type: "distribution"; readonly id: string } | { readonly type: "stock"; readonly key: string } | undefined
  /** The setting level a pachislot play was diagnosed at by the player, its theoretical value worked out at it; none where none was said, and for a pachinko play. */
  readonly diagnosedSettingLevel: number | undefined
}

const ABOUT = "P-Lens play log. This first line is its header and says what the play was; every line after it is one reading of the play. The format is described at https://github.com/p-lens-dev/p-lens."

/**
 * The version of the play log's schema — the head's shape and a reading's
 * together — as the README describes it. It goes up when either changes
 * so that a reader of the version before would misread the file.
 */
const SCHEMA_VERSION = 1

const parlorFields = (parlor: NonNullable<PlayLogHead["parlor"]>): Readonly<Record<string, string>> =>
  parlor.identity.type === "listed" ? { name: parlor.name, id: parlor.identity.id } : { name: parlor.name, submission: parlor.identity.submission }

const headLine = (head: PlayLogHead): string =>
  JSON.stringify({
    header: true,
    about: ABOUT,
    v: SCHEMA_VERSION,
    playId: head.playId,
    gameKind: head.gameKind,
    date: head.date,
    startedAt: head.startedAt,
    parlor: head.parlor === undefined ? undefined : parlorFields(head.parlor),
    terms: head.terms,
    machine: head.machine,
    cabinetNumber: head.cabinetNumber,
    formulaId: head.formulaId,
    prior: head.prior,
    diagnosedSettingLevel: head.diagnosedSettingLevel,
  })

/** A play's readings with its head before them, as a book keeps the log. */
export const withHead = (log: string, head: PlayLogHead): string => `${headLine(head)}\n${log}`

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

type Fields = Readonly<Record<string, unknown>>

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)

/** A line's fields where it says it is a log's head. */
const headFields = (text: string): Fields | undefined => {
  const fields = parsed(text)
  return isFields(fields) && fields["header"] === true ? fields : undefined
}

/**
 * A recorded play's log with its head saying the parlor its tally now says,
 * a tally moved to the parlor it was played at. Its readings are left as they
 * are, and a log with no head has nothing to say it in.
 */
export const withParlorInHead = (log: string, parlor: PlayLogHead["parlor"]): string => {
  const end = log.indexOf("\n")
  const first = end < 0 ? log : log.slice(0, end)
  const fields = headFields(first)
  if (fields === undefined) return log
  const line = JSON.stringify({ ...fields, parlor: parlor === undefined ? undefined : parlorFields(parlor) })
  return end < 0 ? line : `${line}${log.slice(end)}`
}

/** Whether a line says it is a log's head, and so is no reading. */
export const isHeadLine = (text: string): boolean => headFields(text) !== undefined

const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0

const isStated = (value: unknown): value is { readonly yen: number; readonly tokens: number } => isFields(value) && isCount(value["yen"]) && isCount(value["tokens"])

const isReplay = (value: unknown): value is PlayTerms["replay"] => isFields(value) && isCount(value["paidOut"]) && isCount(value["deducted"])

/** What a log's head says of its corner's terms: none, the terms, or terms that are there and do not read as terms. */
export type HeadTerms = { readonly type: "none" } | { readonly type: "stated"; readonly terms: PlayTerms } | { readonly type: "unreadable" }

/**
 * The corner's terms a recorded play's log says in its head: the only
 * place a book keeps them whole. None for a log with no head, or a head
 * that states none — a play at no corner.
 */
export const termsInHead = (log: string): HeadTerms => {
  const terms = headFields(log.split("\n").find((line) => line.trim() !== "") ?? "")?.["terms"]
  if (terms === undefined) return { type: "none" }
  if (!isFields(terms)) return { type: "unreadable" }
  const { rental, exchange, replay } = terms
  return isStated(rental) && isStated(exchange) && isReplay(replay)
    ? { type: "stated", terms: { rental: { yen: rental.yen, tokens: rental.tokens }, exchange: { yen: exchange.yen, tokens: exchange.tokens }, replay: { paidOut: replay.paidOut, deducted: replay.deducted } } }
    : { type: "unreadable" }
}

/** What a recorded pachislot play was weighed by, as its log's head names it: its machine as its entry says it, its formula and its prior by their ids, and the setting level the player diagnosed. */
export interface HeadWeighed {
  readonly machine: string
  readonly formulaId: string
  readonly prior: NonNullable<PlayLogHead["prior"]>
  readonly diagnosedSettingLevel: number | undefined
}

const priorIn = (said: unknown): PlayLogHead["prior"] => {
  if (!isFields(said)) return undefined
  if (said["type"] === "even") return { type: "even" }
  if (said["type"] === "distribution" && typeof said["id"] === "string") return { type: "distribution", id: said["id"] }
  return said["type"] === "stock" && typeof said["key"] === "string" ? { type: "stock", key: said["key"] } : undefined
}

/** What a recorded play's log says in its head it was weighed by: none for a log with no head, or a play weighed by no formula. */
export const weighedInHead = (log: string): HeadWeighed | undefined => {
  const fields = headFields(log.split("\n").find((line) => line.trim() !== "") ?? "")
  const prior = priorIn(fields?.["prior"])
  const [machine, formulaId, diagnosed] = [fields?.["machine"], fields?.["formulaId"], fields?.["diagnosedSettingLevel"]]
  return typeof machine !== "string" || typeof formulaId !== "string" || prior === undefined ? undefined : { machine, formulaId, prior, diagnosedSettingLevel: typeof diagnosed === "number" ? diagnosed : undefined }
}
