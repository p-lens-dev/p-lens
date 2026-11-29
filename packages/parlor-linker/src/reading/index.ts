import { decodeModel } from "./format"
import { readerOf, type Read } from "./read"
import { mapOk, type Result } from "./result"

export type { Read } from "./read"
export type { Result } from "./result"

/** A reader from a model's bytes, or what is wrong with them. */
export const readerFrom = (bytes: Uint8Array): Result<Read, string> => mapOk(decodeModel(bytes), readerOf)

/** What reads nothing: every text stands as it is written. */
export const UNREAD: Read = (text) => text
