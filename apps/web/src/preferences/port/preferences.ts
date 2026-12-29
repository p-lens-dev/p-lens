import type { DraftKey } from "../../core/catalog/draft"
import type { BookId } from "../../core/book/book"
import type { BusinessDayTurn, IsoDate } from "../../core/calendar/calendar"
import type { GameKind } from "../../core/catalog/catalog"
import type { MachineId } from "../../core/machine/machine"
import type { PlayGameKind, PlayId } from "../../core/play/play"
import type { StageStep } from "../../core/savings/odd-prize-reckoning"

/**
 * What a person has set for this device, beyond how it looks: kept on the
 * device and read whenever it is needed, so a change takes hold at once.
 * It is this device's alone, and is not carried to a person's others.
 */
export interface Preferences {
  /** The hour of the morning a business day turns over at. */
  readonly businessDayTurn: () => BusinessDayTurn
  readonly setBusinessDayTurn: (turn: BusinessDayTurn) => void
  /** The day's parlor setting, as the start form and a reading's buttons wrote it, or none yet. */
  readonly parlorSetting: () => string | undefined
  readonly setParlorSetting: (written: string) => void
  /** The terms each game was last on at each parlor, followed live or typed in by hand, as written (`core/parlor/last-terms`), or none yet. */
  readonly lastTerms: () => string | undefined
  readonly setLastTerms: (written: string) => void
  /** What a press of a live play's buttons adds at each corner, as written (`core/live-play/presses`), or none yet. */
  readonly presses: () => string | undefined
  readonly setPresses: (written: string) => void
  /** The machines of a game plays were lately started on, latest first; none yet, none. */
  readonly recentlyPlayed: (game: PlayGameKind) => readonly MachineId[]
  readonly setRecentlyPlayed: (game: PlayGameKind, ids: readonly MachineId[]) => void
  /** The tokens in hand between two plays of a day, as the play that left them wrote them, or none. */
  readonly tokensInHand: () => string | undefined
  readonly setTokensInHand: (written: string | undefined) => void
  /** The huddle this device is in, as it was written when it was joined, or none. */
  readonly huddle: () => string | undefined
  readonly setHuddle: (written: string | undefined) => void
  /** A formula the shared catalog did not take, by what it is kept as, as it was written to be sent again, or none. */
  readonly formulaDraft: (key: DraftKey) => string | undefined
  readonly setFormulaDraft: (key: DraftKey, written: string | undefined) => void
  /** Whether a game's play in progress shows all its figures, unfolded; not, until it is unfolded: a play shows the few figures anyone reads first. */
  readonly figuresUnfolded: (gameKind: GameKind) => boolean
  readonly setFiguresUnfolded: (gameKind: GameKind, unfolded: boolean) => void
  /** Whether the consolidation of several books is shown on the rail; not, until it is turned on. */
  readonly consolidationShown: () => boolean
  readonly setConsolidationShown: (shown: boolean) => void
  /** The step the odd-prize calculator's stages go by, as last chosen, either game alike: the calculator's alone. */
  readonly stageStep: () => StageStep
  readonly setStageStep: (step: StageStep) => void
  /** The game a tally typed in by hand was last switched to, which the next one begins at: pachinko, until one is chosen. */
  readonly tallyGame: () => PlayGameKind
  readonly setTallyGame: (game: PlayGameKind) => void
  /** The parlor a tally typed in by hand was last said to be at, as written with the business day it was chosen on (`record-tally/tally-parlor`), or none yet. */
  readonly tallyParlor: () => string | undefined
  readonly setTallyParlor: (written: string) => void
  /** How many tokens one box held at each parlor, as last used to count by the box there, as written, or none yet. */
  readonly boxSizes: () => string | undefined
  readonly setBoxSizes: (written: string) => void
  /** A book's tallies taken in from a file that were weighed here and not written with what they were worth: taking the same file in again leaves them be. */
  /** The books in the order a person put them in on this device, by id, or none yet: theirs and those they were let into alike. */
  readonly bookOrder: () => readonly BookId[] | undefined
  readonly setBookOrder: (ids: readonly BookId[]) => void
  readonly weighedUnwritten: (bookId: BookId) => ReadonlySet<PlayId>
  readonly addWeighedUnwritten: (bookId: BookId, ids: readonly PlayId[]) => void
  /** The business day a book's pasture was last opened on, on this device, or none yet: what its next opening asks about the days since. */
  readonly pastureSeen: (bookId: BookId) => IsoDate | undefined
  readonly setPastureSeen: (bookId: BookId, day: IsoDate) => void
  /** Whether the pasture is among a book's views on this device: shown, until a person hides it. */
  readonly pastureShown: () => boolean
  readonly setPastureShown: (shown: boolean) => void
  /** The day every pasture on this device begins on, as a person chose it, in place of each book's own beginning; none until one is chosen. */
  readonly pastureBegan: () => IsoDate | undefined
  readonly setPastureBegan: (day: IsoDate | undefined) => void
}
