import { candidatesAmong, type ListedParlor } from "./candidates"
import { linkedAmong, type Linked } from "./likeness"
import type { Read } from "./reading"
import { spellingsOf } from "./spelling"
import { LEARNT } from "./weights"

export type { ListedParlor } from "./candidates"
export type { Linked } from "./likeness"
export { readerFrom, UNREAD, type Read } from "./reading"

/** The parlors of a list a name may be, by their ids: the likeliest, none where nothing listed is like it, and the nearest. */
export type LinkParlor = (name: string) => Linked<string>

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
  return (name) => linkedAmong(LEARNT, candidates(name))
}
