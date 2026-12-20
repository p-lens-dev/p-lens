import type { InferenceTerms } from "../core/book/settings"
import type { IsoDate } from "../core/calendar/calendar"
import { parlorOf, type PlayDraft } from "../core/live-play/draft"
import { lastTermsAt, reportedTermsAt, withLastTerms, type LastTerms, type LastTermsByGame } from "../core/parlor/last-terms"
import type { ParlorIdentity } from "../core/parlor/parlor"
import type { ReportedRates } from "../core/parlor/reported-rates"
import { statedExchangeOf } from "../core/parlor/terms"
import type { PlayGameKind } from "../core/play/play"
import type { Preferences } from "../preferences/port/preferences"

type Kept = Pick<Preferences, "lastTerms" | "setLastTerms">

/** The terms each game was last on at a parlor on this device, followed live or typed in by hand alike. */
export const recalledTermsAt = (preferences: Pick<Kept, "lastTerms">, parlor: ParlorIdentity): LastTermsByGame => lastTermsAt(preferences.lastTerms(), parlor)

/** Terms kept as a parlor's last, with what players report of their corner now, where the reports are read. */
const remember = (preferences: Kept, rates: ReportedRates | undefined, parlor: ParlorIdentity, game: PlayGameKind, last: Omit<LastTerms, "reported">): void =>
  preferences.setLastTerms(withLastTerms(preferences.lastTerms(), parlor, game, { ...last, reported: rates === undefined ? undefined : reportedTermsAt(rates, parlor, game, last.terms) }))

/** The terms a play followed live is on, kept as its parlor's last; nothing for a play at no parlor, or on no terms. */
export const rememberPlayTerms = (preferences: Kept, rates: ReportedRates | undefined, play: Pick<PlayDraft, "venue" | "gameKind" | "date">): void => {
  const [parlor, terms] = [parlorOf(play), play.venue.terms]
  if (parlor === undefined || terms === undefined) return
  remember(preferences, rates, parlor.identity, play.gameKind, {
    on: play.date,
    terms: { rentedPerThousand: Math.round((terms.rental.tokens * 1000) / terms.rental.yen), exchangedPerHundred: Number(statedExchangeOf(play.gameKind, terms.exchange)) },
    replay: terms.replay,
  })
}

/** A tally typed in by hand, as far as its parlor's last terms go. */
export interface TallyOnTerms {
  readonly parlor: ParlorIdentity
  readonly gameKind: PlayGameKind
  readonly date: IsoDate
  readonly terms: InferenceTerms
}

/** The terms a tally typed in by hand was on, kept as its parlor's last: as of today where it is dated later, so that a day mistyped does not hold them for good. */
export const rememberTallyTerms = (preferences: Kept, rates: ReportedRates | undefined, today: IsoDate, tally: TallyOnTerms): void =>
  remember(preferences, rates, tally.parlor, tally.gameKind, { on: tally.date > today ? today : tally.date, terms: tally.terms, replay: undefined })
