import { everHad, recordPostedTally } from "../../application/record-tally"
import { correctPostedTally } from "../../application/revise-tally"
import type { Services } from "../../application/services"
import type { Parlor } from "../../core/parlor/parlor"
import { EMPTY_PARLOR_LIST, type ParlorList } from "../../core/parlor/shared"
import { createCrossing, type CrossingNeeds, type CrossingServices } from "../../crossing"
import { given, givenAddress } from "./build-environment"
import { freshUuidV7 } from "./ids"

/**
 * The relay what crosses devices goes by, named at build time as a
 * `wss://` address (or `ws://`, for a relay run on this machine). A build
 * that names none makes nothing that crosses devices, and the app plays alone.
 */
const RELAY_URL: string | undefined = import.meta.env.VITE_RELAY_URL

const isRelayAddress = (url: string | undefined): url is string => url !== undefined && /^wss?:\/\/\S+$/.test(url)

/** Whether the build carries what a program posts a tally with, which settles names among the catalog's machines and the listed parlors (`scripts/build-poster.ts`). */
const CARRIES_POSTER: boolean = given(import.meta.env.VITE_CATALOG_URL) !== undefined && givenAddress(import.meta.env.VITE_PARLORS_URL) !== undefined

/** How a tally posted, or a correction to one, is written into a book: at its parlor as the book and the list know it, the list read only where there is a parlor. */
const postedInto = ({ session, parlors }: Pick<Services, "session" | "parlors">): NonNullable<CrossingNeeds["posted"]> => {
  const listFor = async (parlor: Parlor | undefined): Promise<ParlorList> => {
    const list = parlor === undefined ? undefined : await parlors.list()
    return list?.ok === true ? list.value : EMPTY_PARLOR_LIST
  }
  return {
    everHad: (bookId, ids) => everHad(session, bookId, ids),
    record: async (bookId, tally) => recordPostedTally(session, bookId, tally, await listFor(tally.parlor)),
    correct: async (bookId, correction) => correctPostedTally(session, bookId, correction, await listFor(correction.changes.parlor)),
  }
}

/** What crosses devices, made where the build names a relay, out of what the app keeps: a book joined from another device belongs here to whoever uses this one, as a book put back from a backup does. */
export const crossingOf = (services: Services): CrossingServices | undefined =>
  isRelayAddress(RELAY_URL) ? createCrossing(RELAY_URL.replace(/\/+$/, ""), { preferences: services.preferences, session: services.session, drafts: services.drafts, me: services.backup.me, businessDay: services.businessDay, newId: freshUuidV7, posted: CARRIES_POSTER ? postedInto(services) : undefined }) : undefined
