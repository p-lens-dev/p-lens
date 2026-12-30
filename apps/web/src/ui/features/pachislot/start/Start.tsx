import { createResource, createSignal, Show, type JSX } from "solid-js"

import type { ApplicationError } from "../../../../application/errors"
import { startPlay } from "../../../../application/live-play"
import { recordUse } from "../../../../application/catalog"
import { rememberPlayed } from "../../../../application/recently-played"
import type { PlayDraft, PlayVenue } from "../../../../core/live-play/draft"
import type { ParlorIdentity } from "../../../../core/parlor/parlor"
import type { ParlorList } from "../../../../core/parlor/shared"
import type { Weighing } from "../../../../core/pachislot/weighing"
import { poolOf, type PlayTerms } from "../../../../core/parlor/terms"
import { appendCheckpoint } from "../../../../core/play-log/checkpoint"
import { isWritableText } from "../../../../core/tally/validate"
import type { Submission } from "../../../../parlors/port/submission-store"
import { useApp } from "../../../context"
import { Button } from "../../../primitives/button"
import { holdsTypedOnly } from "../../../primitives/combobox"
import { DetailButton } from "../../../primitives/detail-button"
import { createNudge } from "../../../primitives/nudge"
import { settleTyping, TextField } from "../../../primitives/text-field"
import { useMoves } from "../../../navigation/moves"
import { describeError } from "../../../wording/errors"
import { FIELD_PROBLEM_TEXT, UNWRITABLE_TEXT } from "../../../wording/fields"
import { chosenParlorText } from "../../../wording/parlor"
import { FormulaPicker, PriorPicker } from "./ChoiceFields"
import { SeatFields } from "./Seat"
import { useSeat } from "./use-seat"
import { chosenParlorOf, EMPTY_PACHISLOT_START, type PachislotMachineChoice, useStartForm } from "../../live/start-form"
import { amendAddress } from "../../live/submission-return"
import { readTerms, type TermsField } from "../../live/start-terms"
import { carriedInShown, readCarriedIn, tokensCarriedTo, tokensInHandUnreadable } from "../../live/tokens-in-hand"
import { MachineField } from "./MachineField"
import { ParlorField } from "./ParlorField"
import { Terms } from "./Terms"
import { registerNewMachine } from "../formulas/new-machine"
import { seal } from "../../../../mummer"
import { cabinetFieldMasked } from "../../../wording/cabinet"
import { InlineNumberInput } from "../../../primitives/inline-number-input"

/** Why a field's text cannot be written, if it cannot. Leaving a field empty is not one of these. */
const unwritable = (text: string): string | undefined => (isWritableText(text) ? undefined : UNWRITABLE_TEXT)

/**
 * Starting a pachislot play, in three parts: the parlor with its corner's
 * terms, the machine with its formula chosen beside it and its 設定配分,
 * and the cabinet as it was found — its data counter and what the seat
 * looks like. The machine and the terms are required; what
 * is missing turns red when the button is pressed, fading back after a
 * moment, and nothing is said before.
 */
export function Start(props: {
  readonly list: ParlorList
  readonly submissions: readonly Submission[]
}): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const start = useStartForm()
  const [failure, setFailure] = createSignal<ApplicationError | undefined>(undefined)
  /** What the parlor field holds, chosen or only typed: a name typed that chose no parlor stops the play starting. */
  const [parlorTyped, setParlorTyped] = createSignal("")
  const machineNudge = createNudge()
  const formulaNudge = createNudge()
  const termsNudge = createNudge()
  const seatNudge = createNudge()
  const seat = useSeat()
  const [starting, setStarting] = createSignal(false)
  const [here] = createResource(() => app.services.locate())
  /** The chosen parlor as the book will know it — its identity and name — or none. */
  /**
   * Where to report the chosen parlor's rates, where the list has it placed,
   * there is a survey to report them at, and players' reports leave its
   * corner's unsaid. A parlor the list has not placed is asked for its
   * position alone: a person is led to report one thing at a time, the
   * position on a first visit and the rates on a later one.
   */
  const rateAsking = (): string | undefined => {
    const choice = start.form().parlor
    const name = chosenParlor()?.name
    const placed = choice.type === "listed" && props.list.parlors.find((parlor) => parlor.id === choice.id)?.location !== undefined
    return choice.type === "listed" && placed && name !== undefined && app.services.surveyUrl !== undefined && start.rateUnreported("pachislot")
      ? amendAddress(app.services.surveyUrl, window.location.origin, { type: "start", game: "pachislot" }, { id: choice.id, name })
      : undefined
  }
  const chosenParlor = (): { readonly identity: ParlorIdentity; readonly name: string } | undefined => chosenParlorOf(start.form().parlor, props.list, props.submissions)
  const chosenMachine = (): (PachislotMachineChoice & { readonly type: "catalog" }) | undefined => {
    const machine = start.form().pachislot.machine
    return machine.type === "catalog" ? machine : undefined
  }
  const machineMissing = (): boolean => chosenMachine() === undefined
  /** Where the play is: the chosen parlor on the corner's terms, with the pool they make, or none. No book hears of it until the play is recorded. */
  const venue = (): PlayVenue => {
    const read = readTerms(start.form().terms.pachislot, "pachislot")
    const terms = read.ok ? read.value : undefined
    const parlor = chosenParlor()
    return parlor === undefined || terms === undefined ? { type: "none", terms } : { type: "parlor", parlor: { ...parlor, pools: [poolOf("pachislot", terms)] }, terms }
  }
  /** The terms' fields that do not read: a play is not started without its corner's terms, at a parlor or at none. */
  const termsProblems = (): readonly TermsField[] => {
    const read = readTerms(start.form().terms.pachislot, "pachislot")
    return read.ok ? [] : read.error
  }
  /** The medals the play is begun with in hand: what the day's play before left at this place, unless typed over. */
  const carriedShown = (): string => carriedInShown(start.form().carriedIn, tokensCarriedTo(app.services.preferences.tokensInHand(), app.services.businessDay(), venue(), "pachislot"))
  const carriedUnread = (): boolean => readCarriedIn(carriedShown()).type === "unread"
  const textProblems = (): readonly (string | undefined)[] => [carriedUnread() ? FIELD_PROBLEM_TEXT["not-a-count"] : undefined, unwritable(start.form().cabinetNumber)]
  /** The corner's terms as read, for weighing the seat: none until they read. */
  const terms = (): PlayTerms | undefined => {
    const read = readTerms(start.form().terms.pachislot, "pachislot")
    return read.ok ? read.value : undefined
  }

  /** Nudges whatever starting is waiting on, and says whether anything stops it. */
  const nudgeWhatIsMissing = (): boolean => {
    const seatUnread = !seat.seat().ok
    if (machineMissing()) machineNudge.nudge()
    if (seat.finding()) formulaNudge.nudge()
    if (termsProblems().length > 0) termsNudge.nudge()
    if (seatUnread) seatNudge.nudge()
    return holdsTypedOnly(parlorTyped(), chosenParlorText(chosenParlor()?.name)) || machineMissing() || seat.finding() || termsProblems().length > 0 || seatUnread || textProblems().some((problem) => problem !== undefined)
  }

  /** The formula and the 設定配分 the play starts with each count one more use. */
  const recordUses = async (weighing: Weighing): Promise<void> => {
    await recordUse(app.services.catalog, { type: "formula", id: weighing.formula.id })
    if (weighing.prior.type === "distribution") await recordUse(app.services.catalog, { type: "distribution", id: weighing.prior.id })
  }

  const begin = async (): Promise<void> => {
    settleTyping()
    if (starting() || nudgeWhatIsMissing()) return
    const first = seat.firstLine(app.services.now())
    if (first === undefined) return
    setStarting(true)
    const form = start.form()
    const weighing = seat.weighing()
    const startedAt = app.services.now()
    const kept = tokensCarriedTo(app.services.preferences.tokensInHand(), app.services.businessDay(), venue(), "pachislot")
    const said = readCarriedIn(carriedShown())
    const carriedIn = said.type === "count" ? said.count : undefined
    const draft: PlayDraft = {
      id: app.services.newPlayId(),
      date: app.services.businessDay(),
      venue: venue(),
      gameKind: "pachislot",
      machine: chosenMachine()?.name ?? "",
      ...(weighing === undefined ? {} : { pachislot: weighing }),
      cabinetNumber: form.cabinetNumber.trim() === "" ? undefined : form.cabinetNumber.trim(),
      startedAt,
      log: appendCheckpoint("", { ...first, at: startedAt, ...(carriedIn === undefined ? {} : { held: carriedIn }) }),
    }
    const started = await startPlay(app.services.drafts, draft)
    setStarting(false)
    if (!started.ok) {
      setFailure(started.error)
      return
    }
    start.keepTerms(draft)
    if (kept !== undefined) app.services.preferences.setTokensInHand(undefined)
    if (weighing !== undefined) await recordUses(weighing)
    const played = chosenMachine()
    if (played !== undefined) rememberPlayed(app.services.preferences, "pachislot", played.machineId)
    start.update({ cabinetNumber: "", startCounter: "", carriedIn: undefined, pachislot: EMPTY_PACHISLOT_START })
    app.played()
    moves.replace({ kind: "live-play", playId: draft.id })
  }

  return (
    <div class="flex flex-col gap-5">
      <section class="flex flex-col gap-4" aria-labelledby="start-parlor">
        <h2 id="start-parlor" class="border-b border-border pb-1 text-sm font-bold text-text-primary">店舗設定</h2>
        <ParlorField
          list={props.list}
          submissions={props.submissions}
          here={here()}
          choice={start.form().parlor}
          surveyUrl={app.services.surveyUrl}
          asksPosition
        typedOnly={holdsTypedOnly(parlorTyped(), chosenParlorText(chosenParlor()?.name))}
        typed={parlorTyped()}
        onTyped={setParlorTyped}
          onChoose={start.chooseParlor}
        />
        <Terms
          form={start.form().terms.pachislot}
          asking={rateAsking()}
          moved={start.reportMoved("pachislot")}
          onApplyMoved={() => start.applyReportMoved("pachislot")}
          corners={start.corners("pachislot").map((tier) => ({ label: tier, onPress: () => start.chooseCorner("pachislot", tier) }))}
          invalid={termsNudge.red() ? termsProblems() : []}
          onFocus={termsNudge.settle}
          onChange={(form) => start.update({ terms: { ...start.form().terms, pachislot: form } })}
        />
      </section>
      <section class="flex flex-col gap-4" aria-labelledby="start-machine">
        <div class="flex items-center justify-between gap-2 border-b border-border pb-1">
          <h2 id="start-machine" class="text-sm font-bold text-text-primary">
            機種設定
          </h2>
          <div class="flex h-6 shrink-0 items-center gap-1 text-xs font-bold" classList={{ "text-text-primary": unwritable(start.form().cabinetNumber) === undefined, "text-negative": unwritable(start.form().cabinetNumber) !== undefined }}>
            <InlineNumberInput label="台番号" value={start.form().cabinetNumber} onInput={(cabinetNumber) => start.update({ cabinetNumber })} invalid={unwritable(start.form().cabinetNumber) !== undefined} title={unwritable(start.form().cabinetNumber)} masked={cabinetFieldMasked(seal.cabinet(start.form().cabinetNumber))} />
            番台
          </div>
        </div>
        <div class="grid grid-cols-1 items-start gap-5 @roomy:grid-cols-2 @roomy:gap-2">
          <MachineField
            machine={start.form().pachislot.machine}
            invalid={machineNudge.red()}
            onOpen={() => moves.go({ kind: "pachislot-machine-search" })}
            onRegister={() => registerNewMachine(start, moves, "")}
            onFocus={machineNudge.settle}
          />
          <FormulaPicker
            detail={seat.detail()}
            machineChosen={!machineMissing()}
            selection={seat.formulaSelection()}
            finding={seat.finding()}
            nudge={formulaNudge}
            onOpenMachine={(machineId) => moves.go({ kind: "pachislot-machine", machineId })}
            onWaitingOnMachine={machineNudge.nudge}
          />
          <PriorPicker detail={seat.detail()} selection={seat.priorSelection()} onChoose={(prior) => start.updatePachislot({ prior })} onWaitingOnMachine={machineNudge.nudge} />
        </div>
      </section>
      <section class="flex flex-col gap-4" aria-labelledby="start-seat">
        <h2 id="start-seat" class="border-b border-border pb-1 text-sm font-bold text-text-primary">開始時データ</h2>
        <SeatFields
          state={seat}
          terms={terms()}
          nudged={seatNudge.red()}
          onFocus={seatNudge.settle}
          beside={
            <DetailButton label="詳細" says={carriedShown() === "" ? "詳細（開始時の持ちメダル）" : `詳細（開始時の持ちメダル ${carriedShown()}枚）`} marked={carriedShown() !== ""} invalid={carriedUnread()} placement="bottom-end">
              <div class="min-w-0 flex-1">
                <TextField
                  label="開始時の持ちメダル"
                  value={carriedShown()}
                  onChange={(carriedIn) => start.update({ carriedIn })}
                  inputMode="numeric"
                  suffix="枚"
                  invalid={carriedUnread()}
                  error={tokensInHandUnreadable(app.services.preferences.tokensInHand(), app.services.businessDay()) ? "この端末に残した持ちメダルの控えが壊れていて読めません。手で入れてください。" : undefined}
                  compact
                />
              </div>
            </DetailButton>
          }
        />
      </section>
      <Show when={failure()} keyed>
        {(error) => (
          <div role="alert" class="rounded-md border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-text-primary">
            {describeError(error)}
          </div>
        )}
      </Show>
      <div>
        <Button onClick={() => void begin()}>
          打ち始める
        </Button>
      </div>
    </div>
  )
}
