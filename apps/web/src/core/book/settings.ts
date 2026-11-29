import type { PlayGameKind } from "../play/play"
import { Err, Ok, andThen, mapOk, type Result } from "../result/result"

/**
 * What a book says of itself to the app that keeps it, beside its journal:
 * one JSON file among the book's files, so it is backed up and synced with
 * the book and read by nothing else — no journal includes it, so hledger
 * never opens it.
 */
export const BOOK_SETTINGS_FILE = "settings.json"

/** What a tally typed in by hand was last weighed on, at a game's corner: so many tokens for ¥1,000 rented, so many for ¥100 of prizes. */
export interface InferenceTerms {
  readonly rentedPerThousand: number
  readonly exchangedPerHundred: number
}

/** The terms kept for each game, balls and medals being no measure of each other; none kept for a game whose tallies were never weighed on any. */
export type KeptInferenceTerms = Readonly<Partial<Record<PlayGameKind, InferenceTerms>>>

/** A book's settings as this app reads them. A later version may keep more in the file; what this one does not know it leaves as it found it. */
export interface BookSettings {
  /** The terms the last tally typed in by hand of each game was weighed on (`inferenceTerms`), which the next opens on. */
  readonly inferenceTerms: KeptInferenceTerms
  /** What is noted of each parlor, by the name the book has it under; none noted of a parlor, none kept. */
  readonly parlorNotes: Readonly<Record<string, string>>
}

type Fields = Readonly<Record<string, unknown>>

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)

/** A settings file that is there and reads as none this app writes. */
export interface SettingsUnreadable {
  readonly type: "settings-unreadable"
}

const UNREADABLE: SettingsUnreadable = { type: "settings-unreadable" }

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * The objects a file holds: one, or several run together. Two devices that
 * each made the file before hearing of the other leave it as two objects
 * run together, and the later says the more lately written.
 */
const objectsIn = (text: string): readonly unknown[] | undefined => {
  const whole = parsed(text)
  if (whole !== undefined) return [whole]
  const run = parsed(`[${text.trim().replace(/}\s*{/g, "},{")}]`)
  return Array.isArray(run) ? run : undefined
}

/** The file's fields, whatever they are; none where there is no file, and unreadable where it is no object, nor objects run together. */
const fieldsOf = (text: string | undefined): Result<Fields, SettingsUnreadable> => {
  if (text === undefined) return Ok({})
  const objects = objectsIn(text)
  return objects !== undefined && objects.every(isFields) ? Ok(Object.assign({}, ...objects) as Fields) : Err(UNREADABLE)
}

/** A field read by `read`: none where it is left out, unreadable where it is there and does not read. */
const fieldOf = <T>(value: unknown, read: (given: unknown) => T | undefined): Result<T | undefined, SettingsUnreadable> =>
  value === undefined ? Ok(undefined) : ((found) => (found === undefined ? Err(UNREADABLE) : Ok(found)))(read(value))

const GAMES: readonly PlayGameKind[] = ["pachinko", "pachislot"]

const termsOf = (value: unknown): InferenceTerms | undefined => {
  if (!isFields(value)) return undefined
  const [rented, exchanged] = [value["rentedPerThousand"], value["exchangedPerHundred"]]
  return typeof rented === "number" && Number.isSafeInteger(rented) && rented > 0 && typeof exchanged === "number" && Number.isFinite(exchanged) && exchanged > 0 ? { rentedPerThousand: rented, exchangedPerHundred: exchanged } : undefined
}

/** The terms kept for each game this app knows: each that is there must read; a game it does not know it leaves as it found it. */
const inferenceTermsOf = (value: unknown): KeptInferenceTerms | undefined => {
  if (!isFields(value)) return undefined
  const read = GAMES.filter((game) => value[game] !== undefined).map((game) => [game, termsOf(value[game])] as const)
  return read.every(([, terms]) => terms !== undefined) ? Object.fromEntries(read) : undefined
}

/**
 * What a parlor's note is kept under: a field of its own for each parlor, at
 * the top of the file, since it is there that two devices' settings are
 * merged — two parlors noted on two devices never meet.
 */
const PARLOR_NOTE = "parlor-note:"

const parlorNotesOf = (fields: Fields): BookSettings["parlorNotes"] | undefined => {
  const noted = Object.entries(fields).filter(([field]) => field.startsWith(PARLOR_NOTE))
  const read = noted.filter((each): each is [string, string] => typeof each[1] === "string")
  return read.length === noted.length ? Object.fromEntries(read.map(([field, note]) => [field.slice(PARLOR_NOTE.length), note])) : undefined
}

/** A book's settings, or that its file is there and does not read: a field it has that this app reads must read as this app writes it. */
export const bookSettingsOf = (text: string | undefined): Result<BookSettings, SettingsUnreadable> =>
  andThen(fieldsOf(text), (fields) =>
    andThen(fieldOf(fields["inferenceTerms"], inferenceTermsOf), (inferenceTerms) => {
      const parlorNotes = parlorNotesOf(fields)
      return parlorNotes === undefined ? Err(UNREADABLE) : Ok({ inferenceTerms: inferenceTerms ?? {}, parlorNotes })
    }),
  )

const written = (fields: Fields): string => `${JSON.stringify(fields, undefined, 2)}\n`

/** The file with the terms a game's tally typed in by hand was weighed on written in it, every other game and field as it was; a file that does not read is not written over. */
export const withInferenceTerms = (text: string | undefined, game: PlayGameKind, terms: InferenceTerms): Result<string, SettingsUnreadable> =>
  andThen(fieldsOf(text), (fields) => {
    const kept = fieldOf(fields["inferenceTerms"], inferenceTermsOf)
    return mapOk(kept, () => written({ ...fields, inferenceTerms: { ...(isFields(fields["inferenceTerms"]) ? fields["inferenceTerms"] : {}), [game]: { rentedPerThousand: terms.rentedPerThousand, exchangedPerHundred: terms.exchangedPerHundred } } }))
  })

/** A note as it is kept: without the blank room at its end. */
export const keptNote = (typed: string): string => typed.trimEnd()

/** The file with what is noted of a parlor written in it, every other field as it was, the parlor's field gone where the note is blank; a file that does not read is not written over. */
export const withParlorNote = (text: string | undefined, parlorName: string, note: string): Result<string, SettingsUnreadable> =>
  andThen(fieldsOf(text), (fields) => {
    const { [`${PARLOR_NOTE}${parlorName}`]: _was, ...others } = fields
    return parlorNotesOf(fields) === undefined ? Err(UNREADABLE) : Ok(written(keptNote(note) === "" ? others : { ...fields, [`${PARLOR_NOTE}${parlorName}`]: keptNote(note) }))
  })
