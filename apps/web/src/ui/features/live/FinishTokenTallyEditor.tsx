import { createMemo, createSignal, Show, type Accessor, type JSX } from "solid-js"

import type { ApplicationError, Outcome } from "../../../application/errors"
import type { RecordingContext } from "../../../application/record-tally"
import { renderEntry } from "../../../core/journal/entry"
import { composeTokenTallyEntry } from "../../../core/tally/compose"
import { tokenTallyResultOf } from "../../../core/tally/result"
import { withAside } from "../../../core/tally/aside"
import type { TallyAside, TokenTally } from "../../../core/tally/tally"
import { tokenKindOf, type PlayId } from "../../../core/play/play"
import { mapOk } from "../../../core/result/result"
import { createNudge } from "../../primitives/nudge"
import { settleTyping } from "../../primitives/text-field"
import { describeTallyError } from "../../wording/errors"
import { FIELD_PROBLEM_TEXT, VALUE_FROM_GAMES } from "../../wording/fields"
import { formatSignedYen, formatTokens, toneOf, tokenUnit, UNSEEN_ACTUAL } from "../../wording/numbers"
import { type FieldProblem, type FormField, type SubmitWords } from "./finish-tally-reading"
import { FinishTallyForm, type FinishTallyEditing } from "./FinishTallyForm"
import { pricesPlayedOn, readFinishTokenTallyForm, type FinishTokenTallyForm, type PlayedOnTerms } from "./finish-token-tally-form"
import type { Spent } from "../../../core/play-log/finish"
import type { GameLook } from "./game-look"
import { createFollowedWorth, heldTyped, type WorthAt } from "./followed-worth"
import { seal } from "../../../mummer"
import { bookNameText, parlorNameText } from "../../wording/parlor"

/** Where a submission is: being typed, being written, or refused with why. */
type Submission =
  | { readonly type: "editing" }
  | { readonly type: "saving" }
  | { readonly type: "failed"; readonly error: ApplicationError }

/**
 * The form a play followed live at a parlor is recorded with, in tokens:
 * where and on what terms are its play's and shown as such; the tokens
 * rented and the savings a replay took are worked out from those terms as
 * the sums are typed. Its machine is chosen from the catalog, never typed: a name that
 * chose none stays, in red, and nothing is recorded on it.
 */
export function FinishTokenTallyEditor(props: {
  readonly context: RecordingContext
  readonly at: PlayedOnTerms
  /** What the form calls the parlor the play was at, the list's name for it: none where the parlor was chosen above it as the play was recorded. */
  readonly placeName: string | undefined
  readonly initial: FinishTokenTallyForm
  readonly look: GameLook
  /** Whether the tokens in hand open on what is likely in hand rather than a count, which is said under them. */
  readonly heldLikely: boolean
  /** Whether the play opens with its outlay said by nobody, its value told from its games, which is said under the outlay until it is typed. */
  readonly outlayLikely: boolean
  readonly playId: PlayId
  /** What is written beside the tally that the form does not ask. */
  readonly aside: () => TallyAside
  readonly words: SubmitWords
  /** What the play comes to finished as said above the form, asked again as what is typed here changes. */
  readonly worthAt: Accessor<WorthAt>
  /** What the play says beyond its figures, drawn at the form's end. */
  readonly reading: JSX.Element
  readonly submit: (tally: TokenTally, spent: Spent) => Promise<Outcome<unknown>>
  readonly onRecorded: (tally: TokenTally) => void
}): JSX.Element {
  const [form, setForm] = createSignal<FinishTokenTallyForm>(props.initial)
  const [submission, setSubmission] = createSignal<Submission>({ type: "editing" })
  const fill =
    <K extends keyof FinishTokenTallyForm>(key: K) =>
    (value: FinishTokenTallyForm[K]): void => {
      setForm((current) => ({ ...current, [key]: value }))
    }
  const worth = createFollowedWorth({ worthAt: props.worthAt, held: () => heldTyped(form().payout), outlay: () => form().outlay, replay: () => form().replayPaidOut, fill: fill("theoreticalValue") })
  const set =
    <K extends keyof FinishTokenTallyForm>(key: K) =>
    (value: FinishTokenTallyForm[K]): void => {
      worth.typedByPerson(key)
      fill(key)(value)
    }

  const read = createMemo(() => mapOk(readFinishTokenTallyForm(form(), props.at, props.playId), (tally) => withAside(tally, props.aside())))
  const problemAt = (field: FormField): FieldProblem | undefined => {
    const found = read()
    return found.ok ? undefined : found.error.find((candidate) => candidate.field === field)
  }
  const problemOf = (field: FormField): string | undefined => {
    const problem = problemAt(field)
    return problem === undefined || problem.reason === "required" ? undefined : FIELD_PROBLEM_TEXT[problem.reason]
  }
  const tally = (): TokenTally | undefined => {
    const found = read()
    return found.ok ? found.value : undefined
  }
  const preview = createMemo(() => {
    const found = tally()
    return found === undefined ? undefined : composeTokenTallyEntry(found, pricesPlayedOn(props.at, found.date, props.context.prices))
  })
  const result = createMemo(() => {
    const found = tally()
    return found === undefined ? undefined : tokenTallyResultOf(found, props.at.exchangeRate)
  })
  const resultTone = (): ReturnType<typeof toneOf> | undefined => {
    const yen = result()
    return yen === undefined ? undefined : toneOf(seal.play(yen))
  }
  const previewText = (): string | undefined => {
    const entry = preview()
    return entry?.ok === true ? renderEntry(entry.value) : undefined
  }
  const previewProblem = (): string | undefined => {
    const entry = preview()
    return entry?.ok === false ? describeTallyError(entry.error) : undefined
  }
  const nudge = createNudge()
  /** Red for a while after a press that a problem here stopped. */
  const nudged = (field: FormField): boolean => nudge.red() && problemAt(field) !== undefined
  const machineMissing = (): boolean => form().machine.trim() === ""
  const failure = (): ApplicationError | undefined => {
    const current = submission()
    return current.type === "failed" ? current.error : undefined
  }
  const kind = () => tokenKindOf(props.at.gameKind)
  const unit = (): string => tokenUnit(kind())

  const submit = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    settleTyping()
    if (submission().type === "saving") return
    if (!read().ok || preview()?.ok !== true || machineMissing()) {
      nudge.nudge()
      return
    }
    setSubmission({ type: "saving" })
    await worth.settled()
    const found = read()
    if (!found.ok) {
      setSubmission({ type: "editing" })
      nudge.nudge()
      return
    }
    const recorded = await props.submit(found.value, worth.spent())
    if (!recorded.ok) {
      setSubmission({ type: "failed", error: recorded.error })
      return
    }
    props.onRecorded(found.value)
  }

  const editing: FinishTallyEditing = {
    value: (field) => form()[field],
    set: (field) => set(field),
    handing: () => form().handing,
    setHanding: set("handing"),
    userTags: () => form().userTags,
    setUserTags: (tags) => setForm((current) => ({ ...current, userTags: tags })),
    userMemo: () => form().userMemo,
    setUserMemo: (memo) => setForm((current) => ({ ...current, userMemo: memo })),
    usedTags: props.context.userTags,
    problemAt,
    problemOf,
    nudge,
    nudged,
    machineLacked: () => nudge.red() && machineMissing(),
    resultText: () => ((yen) => (yen === undefined ? UNSEEN_ACTUAL : formatSignedYen(seal.play(yen))))(result()),
    resultTone,
    previewText,
    previewProblem,
    failure,
    saving: () => submission().type === "saving",
    submit,
  }
  return (
    <FinishTallyForm
      editing={editing}
      gameKind={props.at.gameKind}
      look={props.look}
      parlor={props.at.parlor.identity}
      heldLikely={props.heldLikely}
      words={props.words}
      reading={props.reading}
      place={
        <Show when={props.placeName}>
          {(name) => (
            <div>
              <p class="text-sm text-text-secondary">
                {parlorNameText(seal.parlor(name()))}・{props.at.pool.tier}
                {props.look.game}
              </p>
              <Show when={name() !== props.at.parlor.name}>
                <p class="text-xs text-text-muted">{bookNameText(seal.parlor(props.at.parlor.name))}</p>
              </Show>
            </div>
          )}
        </Show>
      }
      outlayBeside={
        <Show when={tally()?.rental} keyed fallback={<Show when={props.outlayLikely && worth.byPlay() && worth.spent().outlay === undefined}><span class="text-xs text-text-muted">{VALUE_FROM_GAMES}</span></Show>}>
          {(rental) => <span class="text-xs text-text-muted">貸{unit()} {formatTokens(seal.play(rental.tokens), kind())}</span>}
        </Show>
      }
      savings={{ deducted: () => tally()?.replay.deducted }}
    />
  )
}
