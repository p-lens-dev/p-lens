import { candidatesAmong, type ListedParlor } from "./candidates"
import { likeliest } from "./likeness"
import type { Read } from "./reading"
import { spellingsOf } from "./spelling"
import { LEARNT } from "./weights"

export type { ListedParlor } from "./candidates"
export { readerFrom, UNREAD, type Read } from "./reading"

/** The parlor of a list a name is likeliest to be, by its id; none where nothing listed is like it. */
export type LinkParlor = (name: string) => string | undefined

/**
 * A linker of names to the parlors of a list. A parlor's name is a chain's
 * and a place's, and how either is written differs — TAMAYA, タマヤ, たまや —
 * so names are compared as they are written and as they are said: how a
 * chain's letters are said is learnt here from the names the list's parlors
 * go by, kanji are read by `read`, a reader of `model.bin`, and what each likeness counts for was
 * learnt beforehand (`train/fit`).
 */
export const parlorLinker = (listed: readonly ListedParlor[], read: Read): LinkParlor => {
  const candidates = candidatesAmong(listed, read, spellingsOf(listed.flatMap((parlor) => parlor.keywords.map((other) => ({ name: parlor.name, other })))))
  return (name) => likeliest(LEARNT, candidates(name))
}
