import type { ActivityId } from "../activity/activity"
import type { BookId, MemberId } from "../book/book"
import type { IsoDate } from "../calendar/calendar"
import type { TokenKind } from "../commodity/commodity"
import type { Decimal } from "../decimal/decimal"
import type { BookFiles } from "../journal/layout"
import type { PlayGameKind, PlayId } from "../play/play"
import { type FilePatch, patchBetween } from "./patch"

/** One file's text before and after a change; `before` is absent for a new file. */
export interface FileChange {
  readonly path: string
  readonly before: string | undefined
  readonly after: string
}

/** What was undone of a pool's savings. */
export type SavingsUndone = "savings-opening-undone" | "savings-adjustment-undone" | "savings-exchange-undone" | "savings-forfeiture-undone"

/**
 * Why a book changed, in terms a person reads. What the history shows as an
 * activity is drawn from this, so the files never have to be diffed to say it.
 */
export type ChangeIntent =
  | { readonly type: "book-created" }
  | { readonly type: "book-renamed"; readonly title: string }
  /** The terms a tally of a game typed in by hand was weighed on, written in the book's settings for the next to open on: no change to what the book records. */
  | { readonly type: "inference-terms-set"; readonly game: PlayGameKind }
  /** What is noted of a parlor, written in the book's settings: no change to what the book records, and the note itself never said here. */
  | { readonly type: "parlor-note-set"; readonly parlor: string }
  /** The book's activity rid of what was done longer ago than it is kept: no change to what the book records. */
  | { readonly type: "activity-pruned" }
  | { readonly type: "file-edited"; readonly path: string }
  /** A pool's savings registered as they stood on a day: so many tokens. */
  | { readonly type: "savings-opened"; readonly parlor: string; readonly tier: string; readonly date: IsoDate; readonly kind: TokenKind; readonly tokens: Decimal }
  /** A pool's savings put right as of a day: to so many tokens, whatever the book had said. */
  | { readonly type: "savings-adjusted"; readonly parlor: string; readonly tier: string; readonly date: IsoDate; readonly kind: TokenKind; readonly tokens: Decimal }
  /** So many of a pool's tokens exchanged on a day, for special prizes worth so many yen. */
  | { readonly type: "savings-exchanged"; readonly parlor: string; readonly tier: string; readonly date: IsoDate; readonly kind: TokenKind; readonly tokens: Decimal; readonly specialPrizes: Decimal }
  /** A thing done to a pool's savings undone, its entry taken out of the book: the line of activity that recorded it, and what that line said of it. */
  | { readonly type: SavingsUndone; readonly line: ActivityId; readonly parlor: string; readonly tier: string; readonly date: IsoDate; readonly kind: TokenKind; readonly tokens: Decimal; readonly specialPrizes: Decimal | undefined }
  /** So many of a pool's tokens taken back by the parlor on a day. */
  | { readonly type: "savings-forfeited"; readonly parlor: string; readonly tier: string; readonly date: IsoDate; readonly kind: TokenKind; readonly tokens: Decimal }
  /** A pool made ready in the book, exchanging at a rate from a day. */
  | { readonly type: "pool-opened"; readonly parlor: string; readonly tier: string; readonly date: IsoDate; readonly rate: Decimal }
  /** A pool's exchange rate set from a day. */
  | { readonly type: "rate-changed"; readonly parlor: string; readonly tier: string; readonly date: IsoDate; readonly rate: Decimal }
  /** A change of a pool's exchange rate undone, its price line taken out of the book: the line of activity that recorded it, and what that line said of it. */
  | { readonly type: "rate-change-undone"; readonly line: ActivityId; readonly parlor: string; readonly tier: string; readonly date: IsoDate; readonly rate: Decimal }
  | { readonly type: "parlors-linked"; readonly names: readonly string[] }
  | { readonly type: "conflict-settled"; readonly paths: readonly string[] }
  | {
      readonly type: "play-recorded"
      readonly playId: PlayId
      readonly description: string
      readonly theoreticalValue: Decimal | undefined
    }
  | {
      readonly type: "play-revised"
      readonly playId: PlayId
      readonly description: string
      readonly theoreticalValue: Decimal | undefined
      /** The correction a program posted that set it right, where one did. */
      readonly correctionId?: string
    }
  | { readonly type: "play-removed"; readonly playId: PlayId; readonly description: string }
  /** A tally taken out of the book put back as it was, from the lines its removal took away. */
  | { readonly type: "play-restored"; readonly playId: PlayId; readonly description: string }
  | { readonly type: "plays-imported"; readonly from: string; readonly count: number }
  /** Days' 収支 typed in a month at a time (まとめて入力), a tally a day: so many of them. */
  | { readonly type: "days-entered"; readonly count: number }
  /** Tallies taken in from another app, given afterwards what each was taken to be worth: so many of them. */
  | { readonly type: "imported-weighed"; readonly from: string; readonly count: number }
  /** A year's entries moved, as they were written, from the transactions not filed by year into that year's file: so many of them. */
  /** A formula or a 設定配分 kept handy in the book, or let go: written in the book's favourites, which is its own record of it. */
  | { readonly type: "favorite-kept"; readonly target: "formula" | "distribution"; readonly id: string }
  | { readonly type: "favorite-let-go"; readonly target: "formula" | "distribution"; readonly id: string }
  /** A mark given in the shared catalog, or taken back: written in the book's marks, which is its own record of it. */
  | { readonly type: "mark-pressed"; readonly did: string; readonly target: "formula" | "distribution"; readonly id: string }
  /** A day said to be one its person walked away on, or that taken back: written in the book's walk-aways, which is its own record of it. */
  | { readonly type: "walk-away-pressed"; readonly did: string; readonly day: string }
  /** What is noted of a day of the pasture, or a note cleared: written in the book's walk-aways, which is its own record of it. */
  | { readonly type: "walk-away-noted"; readonly day: string }
  /** Its person's mood on a day, or that taken back: written in the book's walk-aways, which is its own record of it. */
  | { readonly type: "walk-away-mood-set"; readonly day: string }

/**
 * Every change to a book, as one value: who, when, why, and what it did to
 * each file it touched — the lines replaced, not the files whole, so a
 * commit stays small however long a journal grows. Whatever keeps history
 * records one of these as one commit.
 */
export interface JournalChange {
  readonly bookId: BookId
  readonly author: MemberId
  /** ISO 8601, read off the clock at the boundary that made the change. */
  readonly at: string
  readonly intent: ChangeIntent
  readonly files: readonly FilePatch[]
}

/** The files that differ between two versions of a book, in path order. */
export const fileChangesBetween = (before: BookFiles, after: BookFiles): readonly FileChange[] =>
  Object.keys(after)
    .toSorted()
    .flatMap((path) => {
      const previous = before[path]
      const next = after[path] ?? ""
      return previous === next ? [] : [{ path, before: previous, after: next }]
    })

/** What a change did to each file, as it is kept in a commit. */
export const patchesOf = (changes: readonly FileChange[]): readonly FilePatch[] => changes.map((change) => patchBetween(change.path, change.before, change.after))
