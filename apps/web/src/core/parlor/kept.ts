import { identityKey, samePool, type Parlor, type ParlorId, type ParlorIdentity, type SavingsPool } from "./parlor"
import type { ParlorList, SharedParlorId } from "./shared"

/** What of the list tells which of its parlors an identity is: the submissions its parlors were made from, and the ids it has let go of. */
type Told = Pick<ParlorList, "parlors" | "merged">

/** The id a parlor is listed under now, followed through every id the list let go of for another; an id going round to itself is followed no further. */
const followed = (into: ReadonlyMap<string, SharedParlorId>, id: SharedParlorId, passed: readonly SharedParlorId[] = []): SharedParlorId => {
  const next = into.get(id)
  return next === undefined || passed.includes(next) ? id : followed(into, next, [...passed, id])
}

/** Which of the list's ids an identity stands under now: a listed parlor's own, or the one it was merged into, and a submission's once the list has taken it; none while it waits. */
export const listedIdIn = (list: Told): ((identity: ParlorIdentity) => SharedParlorId | undefined) => {
  const into = new Map<string, SharedParlorId>(list.merged.map((merged) => [merged.id, merged.into]))
  const takenOf = (identity: Extract<ParlorIdentity, { readonly type: "submitted" }>): SharedParlorId | undefined => list.parlors.find((shared) => shared.submissions.includes(identity.submission))?.id
  return (identity) => {
    const id = identity.type === "listed" ? (identity.id as string as SharedParlorId) : takenOf(identity)
    return id === undefined ? undefined : followed(into, id)
  }
}

/** Parlors by what a key says of each, in the order they came. */
const groupedBy = <K>(parlors: readonly Parlor[], keyOf: (parlor: Parlor) => K): ReadonlyMap<K, readonly Parlor[]> => new Map(parlors.map(keyOf).map((key) => [key, parlors.filter((parlor) => keyOf(parlor) === key)] as const))

/** A parlor as a book keeps it, for one pool of its savings where a pool is named. */
export type KeptIn = (parlor: Parlor, pool?: SavingsPool) => Parlor

/**
 * A parlor as a book that keeps these has it. A parlor is renamed on the list
 * and not in a book, and the list merges two ids a book may keep both of, so
 * a book may keep one parlor more than once: the one that has the pool named
 * is the one, since what is written at a pool goes on under the name its
 * savings already have. Among those that have it, or where none has, the one
 * of the same identity and name comes first, then of the same identity, then
 * of an id merged into the same parlor or a submission taken for it; the
 * parlor as it was given where the book keeps none.
 */
export const keptIn = (book: readonly Parlor[], list: Told): KeptIn => {
  const listedId = listedIdIn(list)
  const byIdentity = groupedBy(book, (parlor) => identityKey(parlor.identity))
  const byListedId = groupedBy(book, (parlor) => listedId(parlor.identity))
  const alike = (parlor: Parlor): readonly Parlor[] => {
    const same = byIdentity.get(identityKey(parlor.identity)) ?? []
    const id = listedId(parlor.identity)
    const merged = id === undefined ? [] : (byListedId.get(id) ?? [])
    return [...same.filter((each) => each.name === parlor.name), ...same, ...merged]
  }
  return (parlor, pool) => {
    const found = alike(parlor)
    return found.find((each) => pool !== undefined && each.pools.some((kept) => samePool(kept, pool))) ?? found[0] ?? parlor
  }
}

/** The name the list has for a parlor now; none where it no longer lists it, or has not taken it yet. */
export const listedNameIn = (list: Told, identity: ParlorIdentity): string | undefined => ((id) => (id === undefined ? undefined : list.parlors.find((shared) => shared.id === id)?.name))(listedIdIn(list)(identity))

/** A list's id as a book writes it. */
export const asParlorId = (id: SharedParlorId): ParlorId => id as string as ParlorId
