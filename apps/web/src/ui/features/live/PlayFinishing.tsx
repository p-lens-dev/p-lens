import { createMemo, createSignal, Show, type Accessor, type JSX } from "solid-js"

import { chooseBook, finishPlay, finishPlayInYen, netCountsAtFinish, recordSentPlay, recordSentPlayInYen, theoreticalValueAtFinish, type Finishing } from "../../../application/live-play"
import type { BookId, ListedBook } from "../../../core/book/book"
import { keptSpinPerformance } from "../../../core/tally/aside"
import type { TallyAside, TokenTally, YenTally } from "../../../core/tally/tally"
import { keptIn, listedNameIn } from "../../../core/parlor/kept"
import type { ParlorList } from "../../../core/parlor/shared"
import { poolOf } from "../../../core/parlor/terms"
import type { Outcome } from "../../../application/errors"
import type { RecordingContext } from "../../../application/record-tally"
import type { Submission as KeptSubmission } from "../../../parlors/port/submission-store"
import type { PlayId } from "../../../core/play/play"
import type { PlaySender } from "../../../crossing"
import type { PlayDraft } from "../../../core/live-play/draft"
import { finishCounterOf, finishedBy, lastWrittenAt, PLAYED_ON_FOR, type Finish, type FinishCounter, type Spent } from "../../../core/play-log/finish"
import { useApp } from "../../context"
import { Select } from "../../primitives/select"
import { TextField } from "../../primitives/text-field"
import { TimeField, type TimeOfDay } from "../../primitives/time-field"
import { toast } from "../../primitives/toast"
import { useMoves } from "../../navigation/moves"
import { bookTitle } from "../../wording/book"
import { RECORDING, RECORDING_AGAIN, SEE_IN_BOOK, type PlayedSoFar, type SubmitWords } from "./finish-tally-reading"
import { finishTokenTallyFormOf, playedOnTerms, type PlayedOnTerms } from "./finish-token-tally-form"
import { finishYenTallyFormOf } from "./finish-yen-tally-form"
import { FinishTokenTallyEditor } from "./FinishTokenTallyEditor"
import { FinishYenTallyEditor } from "./FinishYenTallyEditor"
import type { WorthAt } from "./followed-worth"
import { counterStands, finishFormOf, readFinishForm, timeOf, type FinishForm } from "./finish-form"
import type { GameLook } from "./game-look"
import { createParlorChoice } from "./parlor-choice"
import { ParlorChoiceField } from "./ParlorChoiceField"
import { leftAt, leftBy, tokensKeptAfter, type TokensLeft } from "./tokens-in-hand"

/** A play of one game as its recording opens, who sent it where someone did, and the parlors it may be said to have been at. */
export type Opened<D extends PlayDraft> = Omit<Finishing, "draft"> & {
  readonly draft: D
  readonly sender: PlaySender | undefined
  readonly list: Accessor<ParlorList>
  readonly submissions: Accessor<readonly KeptSubmission[]>
}

/**
 * When the play began and how it finished, above the form it is recorded
 * with: at what time it began — when it was started, unless set
 * otherwise, which is written beside the play and changes nothing of its
 * log — at what time it finished — now, unless set otherwise; the day
 * follows from when the play began — and what its counter stood at, as it
 * was last read unless the play went on past that.
 */
function StartAndFinishFields(props: {
  readonly start: TimeOfDay
  readonly onStart: (time: TimeOfDay) => void
  readonly form: FinishForm
  readonly read: FinishCounter | undefined
  readonly counterLabel: string
  readonly onChange: (form: FinishForm) => void
}): JSX.Element {
  return (
    <div class="grid grid-cols-[6rem_6rem_7.5rem] gap-x-3 px-4 pt-4">
      <TimeField label="開始時刻" value={props.start} onChange={props.onStart} />
      <TimeField label="終了時刻" value={props.form.time} onChange={(time) => props.onChange({ ...props.form, time })} />
      <TextField
        label={props.counterLabel}
        value={props.form.counter}
        onChange={(counter) => props.onChange({ ...props.form, counter })}
        inputMode="numeric"
        error={counterStands(props.form, props.read) ? undefined : `${props.read?.count ?? 0}以上`}
        compact
      />
    </div>
  )
}

/** The form as a play recorded before is about to be recorded again: finished when it was said to have finished then, on the counter given then where one was. A play not yet recorded finishes now, or — left unrecorded a while — so long after its last line and no later. */
const finishedAs = (draft: PlayDraft, now: string, read: FinishCounter | undefined): FinishForm => {
  const form = finishFormOf(draft.recorded?.finish.at ?? finishedBy(now, lastWrittenAt(draft.log), PLAYED_ON_FOR), read)
  return draft.recorded?.finish.counter === undefined ? form : { ...form, counter: String(draft.recorded.finish.counter) }
}

/**
 * The book a play will be recorded into, asked here and nowhere before:
 * the one said for it — chosen here, or the one it was sent to — or else
 * the book in use. Asked only of a person with more than one to write, and
 * fixed once the play is recorded.
 */
function BookField(props: { readonly draft: PlayDraft; readonly bookId: BookId; readonly books: readonly ListedBook[] }): JSX.Element {
  const app = useApp()
  const choose = async (bookId: BookId): Promise<void> => {
    const chosen = await chooseBook(app.services.drafts, props.draft, bookId)
    if (chosen.ok) app.played()
  }
  return (
    <Show when={props.draft.recorded === undefined && props.books.length > 1}>
      <div class="px-4 pt-4 @roomy:max-w-xs">
        <Select
          label="記帳する帳簿"
          options={props.books.map((book) => ({ value: book.id, label: bookTitle(book) }))}
          value={props.bookId}
          onChange={(id) => void choose(id as BookId)}
          placeholder="帳簿を選ぶ"
        />
      </div>
    </Show>
  )
}

/**
 * A play started at no parlor, as it is recorded: the parlor it may still
 * be said to have been at is chosen above the form, and the form follows
 * from it. A play with terms at a parlor chosen is recorded there as one
 * started there is, in tokens, drawing on that parlor's savings whatever
 * they hold; any other is recorded in yen, drawing on savings the book does
 * not keep.
 */
function AtNoParlor(props: {
  readonly draft: PlayDraft
  readonly played: PlayedSoFar
  readonly context: RecordingContext
  readonly list: Accessor<ParlorList>
  readonly submissions: Accessor<readonly KeptSubmission[]>
  readonly aside: () => TallyAside
  readonly words: SubmitWords
  readonly worthAt: Accessor<WorthAt>
  readonly look: GameLook
  readonly reading: JSX.Element
  readonly recordInTokens: (tally: TokenTally, spent: Spent) => Promise<Outcome<unknown>>
  readonly recordInYen: (tally: YenTally, held: number | undefined, spent: Spent) => Promise<Outcome<unknown>>
  readonly onRecordedInTokens: (tally: TokenTally) => void
  readonly onRecordedInYen: (tally: YenTally, held: number | undefined) => void
}): JSX.Element {
  const parlor = createParlorChoice({ context: props.context, list: props.list, submissions: props.submissions, gameKind: props.draft.gameKind })
  const terms = props.draft.venue.terms
  /** The parlor chosen as the book keeps the play's pool of it. */
  const keptThere = createMemo(() => ((chosen) => (chosen === undefined || terms === undefined ? undefined : keptIn(props.context.parlors, props.list())(chosen, poolOf(props.draft.gameKind, terms))))(parlor.chosen()))
  const atParlor = (): PlayedOnTerms | undefined => ((kept) => (kept === undefined || terms === undefined ? undefined : playedOnTerms(kept, terms, props.draft.gameKind)))(keptThere())
  return (
    <>
      <div class="px-4 pt-4">
        <ParlorChoiceField parlor={parlor} />
      </div>
      <Show
        when={atParlor()}
        keyed
        fallback={
          <FinishYenTallyEditor
            initial={finishYenTallyFormOf(props.draft, props.played)}
            look={props.look}
            heldLikely={props.played.heldLikely}
            outlayLikely={props.played.outlayLikely}
            gameKind={props.draft.gameKind}
            terms={terms}
            parlor={parlor}
            playId={props.draft.id}
            usedTags={props.context.userTags}
            aside={props.aside}
            words={props.words}
            worthAt={props.worthAt}
            reading={props.reading}
            submit={props.recordInYen}
            onRecorded={props.onRecordedInYen}
          />
        }
      >
        {(at) => (
          <FinishTokenTallyEditor
            context={props.context}
            at={at}
            placeName={undefined}
            initial={finishTokenTallyFormOf(props.draft, props.played)}
            look={props.look}
            heldLikely={props.played.heldLikely}
            outlayLikely={props.played.outlayLikely}
            playId={props.draft.id}
            aside={props.aside}
            words={props.words}
            worthAt={props.worthAt}
            reading={props.reading}
            submit={props.recordInTokens}
            onRecorded={props.onRecordedInTokens}
          />
        )}
      </Show>
    </>
  )
}

/**
 * The recording of a play of either game, as that game's own screen gives
 * it what is the game's: the book asked for where there is more than one,
 * when it began and how it finished, and the form filled in from the play
 * — in tokens at its parlor, or by its totals in yen when it had none —
 * the draft let go of once the book has it. Nothing of a play someone sent
 * is kept here, and what was left in hand is the sender's.
 */
export function PlayFinishing(props: {
  readonly opened: Opened<PlayDraft>
  readonly played: PlayedSoFar
  readonly look: GameLook
  /** What the play says beyond its figures, finished as the form says; none where the game says nothing. */
  readonly reading: (finish: Accessor<Finish>) => JSX.Element
}): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const { draft, bookId, books, context, sender, list, submissions } = props.opened
  const played = props.played
  const read = finishCounterOf(draft.log, draft.gameKind)
  const [finish, setFinish] = createSignal(finishedAs(draft, app.services.now(), read))
  const [start, setStart] = createSignal<TimeOfDay>(timeOf(draft.startedAt))
  const aside = (): TallyAside => ({
    clock: { started: start(), finished: finish().time },
    spinPerformance: played.spinPerformance === undefined ? undefined : keptSpinPerformance(played.spinPerformance),
    realBorder: played.realBorder === undefined || !Number.isFinite(played.realBorder) ? undefined : keptSpinPerformance(played.realBorder),
    sender,
    posted: undefined,
    netCounts: netCountsAtFinish(draft, readFinishForm(finish(), draft.startedAt)),
  })
  const words = draft.recorded === undefined ? RECORDING : RECORDING_AGAIN
  const finished = (): Finish => readFinishForm(finish(), draft.startedAt)
  /** What the play comes to finished as the form above now says, for the tokens in hand the form below says. */
  const worthAt = (): WorthAt => ((at) => (held, spent) => theoreticalValueAtFinish(app.services.pachislot, draft, { ...at, ...spent }, held))(readFinishForm(finish(), draft.startedAt))
  /** Keeps what the play left in hand for the day's next at its place. */
  const keepInHand = (left: TokensLeft | undefined): void => {
    if (left === undefined || sender !== undefined) return
    app.services.preferences.setTokensInHand(tokensKeptAfter(app.services.preferences.tokensInHand(), app.services.businessDay(), { id: draft.id, recordedBefore: draft.recorded !== undefined }, left))
  }
  const recorded = (playId: PlayId): void => {
    app.wrote()
    moves.replace({ kind: "live" })
    toast({ title: words.done, stays: "offer", action: { label: SEE_IN_BOOK, onPress: () => moves.go({ kind: "tally", bookId, playId }) } })
  }
  return (
    <>
      <BookField draft={draft} bookId={bookId} books={books} />
      <StartAndFinishFields start={start()} onStart={setStart} form={finish()} read={read} counterLabel={props.look.counter} onChange={setFinish} />
      <Show
        when={draft.venue.type === "parlor" ? draft.venue : undefined}
        keyed
        fallback={
          <AtNoParlor
            draft={draft}
            played={played}
            context={context}
            list={list}
            submissions={submissions}
            aside={aside}
            words={words}
            recordInTokens={(record, spent) => (sender === undefined ? finishPlay(app.services.session, app.services.drafts, draft, bookId, record, { ...finished(), ...spent }, app.services.now()) : recordSentPlay(app.services.session, draft, bookId, record, { ...finished(), ...spent }))}
            recordInYen={(play, inHand, spent) =>
              sender === undefined ? finishPlayInYen(app.services.session, app.services.drafts, draft, bookId, play, { ...finished(), ...spent }, app.services.now(), inHand) : recordSentPlayInYen(app.services.session, draft, bookId, play, { ...finished(), ...spent }, inHand)
            }
            worthAt={worthAt}
            look={props.look}
            reading={props.reading(finished)}
            onRecordedInTokens={(record) => {
              keepInHand(leftBy(record))
              recorded(record.id)
            }}
            onRecordedInYen={(play, held) => {
              if (held !== undefined && play.settlement?.type !== "off-book-exchanged") keepInHand(leftAt(draft.venue, draft.gameKind, play.date, held))
              recorded(play.id)
            }}
          />
        }
      >
        {(venue) => {
          const at = createMemo(() => playedOnTerms(keptIn(context.parlors, list())(venue.parlor, poolOf(draft.gameKind, venue.terms)), venue.terms, draft.gameKind))
          return (
            <FinishTokenTallyEditor
              context={context}
              at={at()}
              placeName={listedNameIn(list(), venue.parlor.identity) ?? venue.parlor.name}
              initial={finishTokenTallyFormOf(draft, played)}
              heldLikely={played.heldLikely}
              outlayLikely={played.outlayLikely}
              playId={draft.id}
              aside={aside}
              words={words}
              worthAt={worthAt}
              look={props.look}
              reading={props.reading(finished)}
              submit={(record, spent) => (sender === undefined ? finishPlay(app.services.session, app.services.drafts, draft, bookId, record, { ...finished(), ...spent }, app.services.now()) : recordSentPlay(app.services.session, draft, bookId, record, { ...finished(), ...spent }))}
              onRecorded={(record) => {
                keepInHand(leftBy({ ...record, parlor: venue.parlor }))
                recorded(record.id)
              }}
            />
          )
        }}
      </Show>
    </>
  )
}
