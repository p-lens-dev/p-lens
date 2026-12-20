import { asParlorId, keptIn } from "../../../core/parlor/kept"
import { identityKey, sameIdentity, type Parlor, type ParlorIdentity } from "../../../core/parlor/parlor"
import { parlorMatches } from "../../../core/parlor/search"
import { nearestFirst, whereabouts, type NearParlor } from "../../../core/parlor/distance"
import type { Coordinates, ParlorList, SharedParlor, SharedParlorId } from "../../../core/parlor/shared"
import { foundBy } from "../../../core/text/search-key"
import type { Submission } from "../../../parlors/port/submission-store"
import { seal } from "../../../mummer"
import { bookNameText, parlorNote } from "../../wording/parlor"

/**
 * A parlor a tally added by hand may be said to be at: one the book keeps,
 * one on the parlor list, or one this device submitted that the list has
 * not taken yet. Never a name typed: a book's parlors are the list's.
 */
export interface ParlorOffer {
  /** The parlor as the book keeps it where it does, whatever the list calls it now: what is written at a pool of it is written at the one that has the pool (`keptIn`). */
  readonly parlor: Parlor
  /** The name it is offered by: the list's, which a book's may no longer be. */
  readonly name: string
  /** The id it is listed under now, where it is. */
  readonly listedId: SharedParlorId | undefined
  /** What a list to choose from says of it beside its name. */
  readonly note: string
  /** The parlor as the list has it, where the list has not placed it on the map: what its position is reported for. */
  readonly unplaced: Pick<SharedParlor, "id" | "name" | "approximate"> | undefined
  /** Whether it comes ahead of the rest among what a search finds: it has no whereabouts, so a list ordered nearest first never brings it up. */
  readonly foundFirst: boolean
  readonly matches: (typed: string) => boolean
}

const named = (name: string) => (typed: string) => foundBy([name], typed)

/** What a list to choose from says of a listed parlor: where it is, and the name the book keeps it under where that is another. */
const noteOf = (shared: SharedParlor, metres: number | undefined, parlor: Parlor): string => (parlor.name === shared.name ? parlorNote(shared, metres) : `${parlorNote(shared, metres)}・${bookNameText(seal.parlor(parlor.name))}`)

/** Who an offered parlor is now: as the list has it where it is listed, whatever a book still names it by. */
export const offeredIdentity = (offer: ParlorOffer): ParlorIdentity => (offer.listedId === undefined ? offer.parlor.identity : { type: "listed", id: asParlorId(offer.listedId) })

/** A listed parlor as it is offered, found by any name the book keeps it under as by the list's. */
const listedOffer = (shared: SharedParlor, metres: number | undefined, parlor: Parlor, names: readonly string[]): ParlorOffer => ({
  parlor,
  name: shared.name,
  listedId: shared.id,
  note: noteOf(shared, metres, parlor),
  unplaced: shared.location === undefined ? { id: shared.id, name: shared.name, approximate: shared.approximate } : undefined,
  foundFirst: whereabouts(shared) === undefined,
  matches: (typed) => parlorMatches(shared, typed) || names.some((name) => named(name)(typed)),
})

/** The list's parlors as they are offered: nearest first, each with how far it is, where the device said where it is; as the list orders them where it did not. */
const inOfferOrder = (parlors: readonly SharedParlor[], here: Coordinates | undefined): readonly NearParlor[] =>
  here === undefined ? parlors.map((parlor) => ({ parlor, metres: undefined })) : nearestFirst(parlors, here)

/**
 * Every parlor on offer: the list's, nearest first where the device said
 * where it is, each as the book keeps it where it does; this device's submissions still waiting on the list; then whatever
 * the book keeps that neither names any more.
 */
export const parlorOffers = (book: readonly Parlor[], list: ParlorList, submissions: readonly Submission[], here: Coordinates | undefined): readonly ParlorOffer[] => {
  const kept = keptIn(book, list)
  const namesOf = (parlor: Parlor): readonly string[] => book.filter((each) => sameIdentity(each.identity, parlor.identity)).map((each) => each.name)
  const listed: readonly ParlorOffer[] = inOfferOrder(list.parlors, here).map(({ parlor: shared, metres }) =>
    ((parlor) => listedOffer(shared, metres, parlor, namesOf(parlor)))(kept({ identity: { type: "listed", id: asParlorId(shared.id) }, name: shared.name, pools: [] })),
  )
  const waiting: readonly ParlorOffer[] = submissions
    .filter((submission) => !list.parlors.some((parlor) => parlor.submissions.includes(submission.submission)))
    .map((submission) => ({
      parlor: kept({ identity: { type: "submitted", submission: submission.submission }, name: submission.name, pools: [] }),
      name: submission.name,
      listedId: undefined,
      note: list.rejections.some((rejection) => rejection.submission === submission.submission) ? "申請は却下" : "申請中",
      unplaced: undefined,
      foundFirst: false,
      matches: named(submission.name),
    }))
  const offered = [...listed, ...waiting]
  const others: readonly ParlorOffer[] = book
    .filter((parlor, index) => book.findIndex((each) => sameIdentity(each.identity, parlor.identity)) === index)
    .filter((parlor) => !offered.some((offer) => identityKey(offer.parlor.identity) === identityKey(parlor.identity)))
    .map((parlor) => ({ parlor, name: parlor.name, listedId: undefined, note: "帳簿の店舗", unplaced: undefined, foundFirst: false, matches: (typed: string) => namesOf(parlor).some((name) => named(name)(typed)) }))
  return [...offered, ...others]
}

/**
 * The offers by the key each is chosen by. A list to choose from asks about
 * every offer in turn, and looking each up among them all would be the
 * whole list times itself.
 */
export const offersByKey = (offers: readonly ParlorOffer[]): ReadonlyMap<string, ParlorOffer> => new Map(offers.map((offer) => [identityKey(offer.parlor.identity), offer]))
