import { createResource, createSignal, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"
import { NotesButton, NotesRow } from "./NotesRow"
import { Unfolding } from "../../primitives/unfolding"

import type { Outcome } from "../../../application/errors"
import { writtenKeepingTerms, type TermsUsed } from "../../../application/inference-terms"
import { loadRecordingContext, recordYenTally, type RecordingContext } from "../../../application/record-tally"
import type { BookId } from "../../../core/book/book"
import type { ParlorList } from "../../../core/parlor/shared"
import type { IsoDate } from "../../../core/calendar/calendar"
import { NOTHING_ASIDE } from "../../../core/tally/aside"
import type { TallyAside, YenTally } from "../../../core/tally/tally"
import type { PlayGameKind, PlayId } from "../../../core/play/play"
import { useApp } from "../../context"
import { EmptyState, Loaded } from "../../primitives/states"
import { enterLeavesField } from "../../primitives/enter-leaves"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import type { Submission as KeptSubmission } from "../../../parlors/port/submission-store"
import { bookNameOf } from "../../../core/catalog/catalog"
import type { MachineId } from "../../../core/machine/machine"
import { recalledTermsAt } from "../../../application/last-terms"
import { rememberPlayed } from "../../../application/recently-played"
import { BorrowedMachineChooser } from "./BorrowedMachineChooser"
import { machineChoosingAt, TallyHeader, type MachineChoosing } from "./MachineChoosing"
import { Withheld } from "../mummer/Withheld"
import { RECORDING, type SubmitWords } from "./form"
import { createOffered } from "../parlor-offers/offered"
import { ParlorListNote } from "../parlor-offers/ParlorListNote"
import { createYenTallyEditing } from "./yen-tally-editing"
import { DayAndHours, EntryAndSubmit, GameKindField, HALF_ON_A_WIDE_SCREEN, MachineField, ParlorField, Weighing, SidesFields } from "./YenTallyFields"
import { emptyYenTallyForm, withLastTerms, type YenTallyForm } from "./yen-tally-form"
import { recalledTallyParlor, writtenTallyParlor } from "./tally-parlor"
import { offeredIdentity, offersByKey, parlorOffers, type ParlorOffer } from "../parlor-offers/parlor-offers"

/**
 * The form a tally is typed into a book by hand with, by its totals, added
 * or set right: what it starts filled with, and what recording means, are
 * the caller's. While its machine is being chosen the form is hidden and
 * kept, the machine search shown in its place.
 */
export function YenTallyEditor(props: {
  readonly context: RecordingContext
  /** The parlor list and this device's submissions: with the book's own parlors, all a tally may be said to be at. */
  readonly list: ParlorList
  readonly submissions: readonly KeptSubmission[]
  /** The book the tally is typed into, which the survey brings the person back to. */
  readonly bookId: BookId
  readonly initial: YenTallyForm
  /** The id of the tally, given the day its play is said to have been played. */
  readonly playIdOn: (date: IsoDate) => PlayId
  /** What is written beside the tally, as its entry says where it is set right; nothing for a tally added. */
  readonly aside: TallyAside
  readonly words: SubmitWords
  /** Record the tally, with the terms of its game as the form says them, for the book to keep. */
  readonly submit: (tally: YenTally, used: TermsUsed | undefined) => Promise<Outcome<unknown>>
  /** Told the tally once it is recorded, with the catalog's id of its machine where it names one of the catalog's. */
  readonly onRecorded: (tally: YenTally, machineId: MachineId | undefined) => void
  readonly onGameSwitched?: (gameKind: PlayGameKind) => void
  readonly onParlorChosen?: (key: string) => void
  readonly choosing: MachineChoosing
}): JSX.Element {
  const editing = createYenTallyEditing({
    context: props.context,
    bookId: props.bookId,
    list: props.list,
    submissions: props.submissions,
    initial: props.initial,
    playIdOn: props.playIdOn,
    aside: () => props.aside,
    leftFrom: (game) => ({ type: "entry", game, bookId: props.bookId }),
    submit: props.submit,
    onRecorded: props.onRecorded,
    ...(props.onGameSwitched === undefined ? {} : { onGameSwitched: props.onGameSwitched }),
    ...(props.onParlorChosen === undefined ? {} : { onParlorChosen: props.onParlorChosen }),
  })
  /** Whether the tags and note are open: from the first where the tally holds some, so a tally set right shows them. */
  const [notesOpen, setNotesOpen] = createSignal(props.initial.userTags.length > 0 || props.initial.userMemo !== "")
  return (
    <>
      <form autocomplete="off" class="flex flex-col gap-5 p-4" classList={{ hidden: props.choosing.shown() }} noValidate onSubmit={(event) => void editing.submit(event)} onKeyDown={enterLeavesField}>
        <div class="flex flex-col gap-5">
          <DayAndHours editing={editing} />
          <ParlorField editing={editing} />
        </div>
        <GameKindField editing={editing} />
        <MachineField editing={editing} choosing={props.choosing} />
        <SidesFields editing={editing} notes={<NotesButton tags={editing.form().userTags} memo={editing.form().userMemo} invalid={editing.problemAt("user-memo") !== undefined} open={notesOpen()} onToggle={() => setNotesOpen((open) => !open)} />} />
        <Unfolding open={notesOpen()} gap="-mt-5">
          <div class={HALF_ON_A_WIDE_SCREEN}>
            <NotesRow tags={editing.form().userTags} onTagsChange={editing.set("userTags")} used={props.context.userTags} memo={editing.form().userMemo} onMemoChange={editing.set("userMemo")} memoError={editing.problemOf("user-memo")} />
          </div>
        </Unfolding>
        <Weighing editing={editing} />
        <EntryAndSubmit editing={editing} words={props.words} />
      </form>
      <Show when={props.choosing.shown()}>
        <BorrowedMachineChooser
          gameKind={editing.form().gameKind}
          query={props.choosing.query()}
          onQuery={props.choosing.onQuery}
          onChoose={(machine) => {
            editing.set("machine")(bookNameOf(machine))
            props.choosing.close()
          }}
        />
      </Show>
    </>
  )
}

/**
 * Adding a tally to a book by hand, by its totals: what it made, what it was
 * expected to be worth, and how much of that it earned. A machine of the
 * catalog it names is put at the head of the machines played lately once
 * it is recorded, as starting a play puts one; setting a tally right does
 * not, a tally of long ago being no machine played lately.
 */
export function AddTallyView(props: { readonly place: Place; readonly bookId: BookId; readonly choosingMachine: boolean; readonly query: string }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const machines: Place = { kind: "tally-new-machines", bookId: props.bookId }
  const choosing = machineChoosingAt(moves, machines, () => props.choosingMachine, () => props.query)
  const fresh = app.services.newPlayId()
  const [context] = createResource(
    () => ({ bookId: props.bookId, revision: app.revision() }),
    (source) => loadRecordingContext(app.services.session, source.bookId, app.services.member),
  )
  const offered = createOffered()
  /** The parlor the day's last tally typed in by hand was said to be at, by its key, where it is among those offered now: none otherwise, and none the day after. */
  const recalledParlor = (found: RecordingContext): { readonly key: string; readonly offer: ParlorOffer } | undefined => {
    const key = recalledTallyParlor(app.services.preferences.tallyParlor(), app.services.businessDay())
    const offer = key === undefined ? undefined : offersByKey(parlorOffers(found.parlors, offered.list(), offered.submissions(), undefined)).get(key)
    return key === undefined || offer === undefined ? undefined : { key, offer }
  }
  /** The form as it opens: at the day's parlor, on the terms each game was last on there. */
  const opened = (found: RecordingContext): YenTallyForm => {
    const form = { ...emptyYenTallyForm(app.services.businessDay(), found.inferenceTerms), gameKind: app.services.preferences.tallyGame() }
    const at = recalledParlor(found)
    return at === undefined ? form : withLastTerms({ ...form, parlorKey: at.key }, recalledTermsAt(app.services.preferences, offeredIdentity(at.offer)))
  }
  return (
    <MainContent header={<TallyHeader place={props.place} machines={machines} title="収支を追加" choosing={choosing} />}>
      <Withheld kind="tally">
        <div class="max-w-5xl">
          <Show when={!choosing.shown()}>
            <ParlorListNote failure={offered.failure()} age={offered.age()} onRefreshed={offered.readAgain} />
          </Show>
          <Loaded outcome={context()}>
            {(found) => (
              <Show when={found.canWrite} fallback={<EmptyState title="この帳簿は閲覧のみです">記録するには、帳簿の所有者から編集者の権限を受け取ってください。</EmptyState>}>
                <YenTallyEditor
                  context={found}
                  list={offered.list()}
                  submissions={offered.submissions()}
                  bookId={props.bookId}
                  initial={opened(found)}
                  playIdOn={(date) => app.services.playIdOn(fresh, date)}
                  aside={NOTHING_ASIDE}
                  words={RECORDING}
                  submit={(tally, used) => writtenKeepingTerms(app.services.session, props.bookId, recordYenTally(app.services.session, props.bookId, tally), used)}
                  onGameSwitched={app.services.preferences.setTallyGame}
                  onParlorChosen={(key) => app.services.preferences.setTallyParlor(writtenTallyParlor(app.services.businessDay(), key))}
                  choosing={choosing}
                  onRecorded={(tally, machineId) => {
                    if (machineId !== undefined) rememberPlayed(app.services.preferences, tally.gameKind, machineId)
                    app.wrote()
                    moves.go({ kind: "tally", bookId: props.bookId, playId: tally.id })
                  }}
                />
              </Show>
            )}
          </Loaded>
        </div>
      </Withheld>
    </MainContent>
  )
}
