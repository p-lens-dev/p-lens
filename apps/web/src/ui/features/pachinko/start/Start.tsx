import type { PlayDto } from "@p-lens/contracts/pachinko"
import { createMemo, createResource, createSignal, Show, type JSX } from "solid-js"

import type { ApplicationError } from "../../../../application/errors"
import { startPlay } from "../../../../application/live-play"
import { recordUse } from "../../../../application/catalog"
import { rememberPlayed } from "../../../../application/recently-played"
import { playSnapshotOf } from "../../../../application/pachinko/formulas"
import { reliefDriveOf } from "../../../../application/pachinko/hyena-hunt"
import { borderOf } from "../../../../core/pachinko/theoretical-value"
import { basisOf, type Basis } from "../../../../core/pachinko/formula"
import { type Figures } from "../../../../core/pachinko/figures"
import type { PlayDraft, PlayVenue } from "../../../../core/live-play/draft"
import type { ParlorIdentity } from "../../../../core/parlor/parlor"
import type { ParlorList } from "../../../../core/parlor/shared"
import { poolOf } from "../../../../core/parlor/terms"
import { appendCheckpoint } from "../../../../core/play-log/checkpoint"
import { isWritableText } from "../../../../core/tally/validate"
import { tidyTyped } from "../../../../core/text/tidy"
import type { MachineBonus } from "../../../../core/catalog/catalog"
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
import { HyenaHuntByRate } from "../formulas/HyenaHuntByRate"
import { HyenaHuntRun } from "../formulas/HyenaHuntRun"
import { GaugeButton } from "../live/GaugeButton"
import { chosenParlorOf, EMPTY_PACHINKO_START, useStartBallValue, useStartForm } from "../../live/start-form"
import { amendAddress } from "../../live/submission-return"
import { readTerms, type TermsField } from "../../live/start-terms"
import { carriedInShown, readCarriedIn, tokensCarriedTo, tokensInHandUnreadable } from "../../live/tokens-in-hand"
import { useChosenMachine } from "./chosen-machine"
import { ParlorField } from "./ParlorField"
import { MachineAndFormula } from "./MachineAndFormula"
import { Terms } from "./Terms"
import { seal } from "../../../../mummer"
import { cabinetFieldMasked } from "../../../wording/cabinet"
import { InlineNumberInput } from "../../../primitives/inline-number-input"

/** A spin performance as typed, when it is one: spins per ¥1,000, above zero. */
const spinPerformanceOf = (text: string): number | undefined => {
  const value = Number(tidyTyped(text))
  return tidyTyped(text) !== "" && Number.isFinite(value) && value > 0 ? value : undefined
}

/**
 * 遊タイム狙い before sitting down, for a machine with a 遊タイム: from the
 * spins toward it as the seat shows them — the cabinet's own 遊 counter where
 * it was typed, else the data counter — and the terms' exchange rate, the spin rate sitting
 * down breaks even at and what it comes to around it; then, at a spin
 * performance typed in, what it comes to there, and its sampling — whose
 * button is there throughout, and marks the rate while there is none.
 */
function StartHyenaHunt(props: { readonly basis: Basis; readonly figures: Figures | undefined; readonly gauge: string; readonly ballValue: number | undefined }): JSX.Element {
  const [rate, setRate] = createSignal("")
  const unready = createNudge()
  const initialSpins = (): number => Number(tidyTyped(props.gauge) || "0")
  const play = createMemo((): PlayDto | undefined => {
    const spins = spinPerformanceOf(rate())
    return spins === undefined || props.ballValue === undefined ? undefined : { spinPerformance: spins, ballValue: props.ballValue }
  })
  return (
    <section class="flex flex-col gap-3" aria-label="遊タイム狙い">
      <h2 class="border-b border-border pb-1 text-sm font-bold text-text-primary">遊タイム狙い</h2>
      <Show when={props.ballValue} keyed fallback={<p class="text-xs text-text-muted">交換率を入れると、着席時データカウンターから打つボーダーが出ます。</p>}>
        {(ballValue) => <HyenaHuntByRate basis={props.basis} initialSpins={initialSpins()} ballValue={ballValue} usual={props.figures === undefined ? undefined : borderOf(props.figures, ballValue)} rate={spinPerformanceOf(rate())} />}
      </Show>
      <hr class="border-border" />
      <HyenaHuntRun
        basis={props.basis}
        initialSpins={initialSpins()}
        play={play()}
        onUnready={unready.nudge}
        leading={
          <div class="w-32">
            <TextField
              label="着席前予想回転率"
              value={rate()}
              onChange={setRate}
              inputMode="decimal"
              suffix="回/千円"
              invalid={unready.red() && spinPerformanceOf(rate()) === undefined}
              onFocus={unready.settle}
            />
          </div>
        }
      />
      <Show when={play() === undefined}>
        <p class="text-xs text-text-muted">着席前の予想回転率と交換率が分かると、その期待値が出て、シミュレーションできます。</p>
      </Show>
    </section>
  )
}

const COUNT = /^\d+$/

/** Why a field's text cannot be written, if it cannot. Leaving a field empty is not one of these. */
const unwritable = (text: string): string | undefined => (isWritableText(text) ? undefined : UNWRITABLE_TEXT)

/** A count as typed at the seat, none typed being none yet. */
const countTyped = (text: string): number => Number(tidyTyped(text) || "0")

/** The spins toward the 遊タイム as typed at the seat: the 遊 counter where one was typed, else the data counter. */
const seatGaugeTyped = (counter: string, gauge: string): string => (tidyTyped(gauge) === "" ? counter : gauge)

const notACount = (text: string): string | undefined => (tidyTyped(text) === "" || COUNT.test(tidyTyped(text)) ? undefined : FIELD_PROBLEM_TEXT["not-a-count"])

/**
 * Starting a pachinko play, in three parts: the parlor with its corner's
 * terms, the machine with its formula chosen beside it, and the cabinet as
 * it was found. The machine and the terms are required;
 * what is missing turns red once the button is pressed, fading back after a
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
  const [starting, setStarting] = createSignal(false)
  const [here] = createResource(() => app.services.locate())
  /** What the parlor field holds, chosen or only typed: a name typed that chose no parlor stops the play starting. */
  const [parlorTyped, setParlorTyped] = createSignal("")
  const machineNudge = createNudge()
  const termsNudge = createNudge()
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
    return choice.type === "listed" && placed && name !== undefined && app.services.surveyUrl !== undefined && start.rateUnreported("pachinko")
      ? amendAddress(app.services.surveyUrl, window.location.origin, { type: "start", game: "pachinko" }, { id: choice.id, name })
      : undefined
  }
  const chosenParlor = (): { readonly identity: ParlorIdentity; readonly name: string } | undefined => chosenParlorOf(start.form().parlor, props.list, props.submissions)
  const ballValue = useStartBallValue()
  const { chosenMachine, machineDetail, selection } = useChosenMachine()
  const machineMissing = (): boolean => chosenMachine() === undefined
  /** The chosen formula's bonuses, for the play to choose its jackpots from. */
  const listedBonuses = (): readonly MachineBonus[] => selection()?.listing.formula.bonuses ?? []
  /** The chosen formula's basis, when its machine has a 遊タイム to hyena hunt for. */
  const hyenaHuntBasis = createMemo((): Basis | undefined => {
    const formula = selection()?.listing.formula
    const basis = formula === undefined ? undefined : basisOf(formula)
    return basis !== undefined && reliefDriveOf(basis) !== undefined ? basis : undefined
  })
  /** Where the play is: the chosen parlor on the corner's terms, with the pool they make, or none. No book hears of it until the play is recorded. */
  const venue = (): PlayVenue => {
    const read = readTerms(start.form().terms.pachinko, "pachinko")
    const terms = read.ok ? read.value : undefined
    const parlor = chosenParlor()
    return parlor === undefined || terms === undefined ? { type: "none", terms } : { type: "parlor", parlor: { ...parlor, pools: [poolOf("pachinko", terms)] }, terms }
  }
  /** The terms' fields that do not read: a play is not started without its corner's terms, at a parlor or at none. */
  const termsProblems = (): readonly TermsField[] => {
    const read = readTerms(start.form().terms.pachinko, "pachinko")
    return read.ok ? [] : read.error
  }
  /** The balls the play is begun with in hand: what the day's play before left at this place, unless typed over. */
  const carriedShown = (): string => carriedInShown(start.form().carriedIn, tokensCarriedTo(app.services.preferences.tokensInHand(), app.services.businessDay(), venue(), "pachinko"))
  const carriedUnread = (): boolean => readCarriedIn(carriedShown()).type === "unread"
  const textProblems = (): readonly (string | undefined)[] => [
    carriedUnread() ? FIELD_PROBLEM_TEXT["not-a-count"] : undefined,
    unwritable(start.form().cabinetNumber),
    notACount(start.form().startCounter),
    notACount(start.form().pachinko.seatJackpots),
    hyenaHuntBasis() === undefined ? undefined : notACount(start.form().pachinko.seatGauge),
  ]

  /** Nudges whatever starting is waiting on, and says whether anything stops it. */
  const nudgeWhatIsMissing = (): boolean => {
    if (machineMissing()) machineNudge.nudge()
    if (termsProblems().length > 0) termsNudge.nudge()
    return holdsTypedOnly(parlorTyped(), chosenParlorText(chosenParlor()?.name)) || machineMissing() || termsProblems().length > 0 || textProblems().some((problem) => problem !== undefined)
  }

  const begin = async (): Promise<void> => {
    settleTyping()
    if (starting() || nudgeWhatIsMissing()) return
    setStarting(true)
    const form = start.form()
    const formula = selection()?.listing.formula
    const startedAt = app.services.now()
    const kept = tokensCarriedTo(app.services.preferences.tokensInHand(), app.services.businessDay(), venue(), "pachinko")
    const said = readCarriedIn(carriedShown())
    const carriedIn = said.type === "count" ? said.count : undefined
    const gauge = hyenaHuntBasis() === undefined || tidyTyped(form.pachinko.seatGauge) === "" ? {} : { gauge: countTyped(form.pachinko.seatGauge) }
    const draft: PlayDraft = {
      id: app.services.newPlayId(),
      date: app.services.businessDay(),
      venue: venue(),
      gameKind: "pachinko",
      machine: chosenMachine()?.name ?? "",
      pachinko: formula === undefined ? undefined : await playSnapshotOf(app.services.pachinko, formula),
      bonuses: listedBonuses(),
      cabinetNumber: form.cabinetNumber.trim() === "" ? undefined : form.cabinetNumber.trim(),
      startedAt,
      log: appendCheckpoint("", { spins: 0, outlay: 0, at: startedAt, counter: { spins: countTyped(form.startCounter), jackpots: countTyped(form.pachinko.seatJackpots), ...gauge }, ...(carriedIn === undefined ? {} : { held: carriedIn }) }),
    }
    const started = await startPlay(app.services.drafts, draft)
    setStarting(false)
    if (!started.ok) {
      setFailure(started.error)
      return
    }
    start.keepTerms(draft)
    if (kept !== undefined) app.services.preferences.setTokensInHand(undefined)
    if (formula !== undefined) await recordUse(app.services.catalog, { type: "formula", id: formula.id })
    const played = chosenMachine()
    if (played !== undefined) rememberPlayed(app.services.preferences, "pachinko", played.machineId)
    start.update({ cabinetNumber: "", startCounter: "", carriedIn: undefined, pachinko: { ...EMPTY_PACHINKO_START, remakeFrom: start.form().pachinko.remakeFrom } })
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
          form={start.form().terms.pachinko}
          asking={rateAsking()}
          moved={start.reportMoved("pachinko")}
          onApplyMoved={() => start.applyReportMoved("pachinko")}
          corners={start.corners("pachinko").map((tier) => ({ label: tier, onPress: () => start.chooseCorner("pachinko", tier) }))}
          invalid={termsNudge.red() ? termsProblems() : []}
          onFocus={termsNudge.settle}
          onChange={(form) => start.update({ terms: { ...start.form().terms, pachinko: form } })}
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
        <MachineAndFormula machine={chosenMachine()} detail={machineDetail()} selection={selection()} ballValue={ballValue()} nudge={machineNudge} />
      </section>
      <section class="flex flex-col gap-4" aria-labelledby="start-seat">
        <h2 id="start-seat" class="border-b border-border pb-1 text-sm font-bold text-text-primary">開始時データ</h2>
        <div class="grid grid-cols-1 gap-x-2 @roomy:grid-cols-2">
          <div class="grid grid-cols-[repeat(2,minmax(0,1fr))_auto] items-start gap-1.5">
            <TextField
              label="ゲーム数"
              value={start.form().startCounter}
              onChange={(startCounter) => start.update({ startCounter })}
              inputMode="numeric"
              placeholder="0"
              error={notACount(start.form().startCounter)}
              compact
            />
            <div class="flex min-w-0 items-start gap-1">
              <Show when={hyenaHuntBasis() !== undefined}>
                <GaugeButton
                  gauge={start.form().pachinko.seatGauge}
                  following={undefined}
                  invalid={notACount(start.form().pachinko.seatGauge) !== undefined}
                  placement="bottom-end"
                  onGauge={(seatGauge) => start.updatePachinko({ seatGauge })}
                />
              </Show>
              <div class="min-w-0 flex-1">
                <TextField
                  label="大当り数"
                  value={start.form().pachinko.seatJackpots}
                  onChange={(seatJackpots) => start.updatePachinko({ seatJackpots })}
                  inputMode="numeric"
                  placeholder="0"
                  error={notACount(start.form().pachinko.seatJackpots)}
                  compact
                />
              </div>
            </div>
            <DetailButton label="詳細" says={carriedShown() === "" ? "詳細（開始時の持ち玉）" : `詳細（開始時の持ち玉 ${carriedShown()}玉）`} marked={carriedShown() !== ""} invalid={carriedUnread()} placement="bottom-end">
              <div class="min-w-0 flex-1">
                <TextField
                  label="開始時の持ち玉"
                  value={carriedShown()}
                  onChange={(carriedIn) => start.update({ carriedIn })}
                  inputMode="numeric"
                  suffix="玉"
                  invalid={carriedUnread()}
                  error={tokensInHandUnreadable(app.services.preferences.tokensInHand(), app.services.businessDay()) ? "この端末に残した持ち玉の控えが壊れていて読めません。手で入れてください。" : undefined}
                  compact
                />
              </div>
            </DetailButton>
          </div>
        </div>
      </section>
      <Show when={hyenaHuntBasis()}>
        {(basis) => <StartHyenaHunt basis={basis()} figures={selection()?.listing.formula.figures} gauge={seatGaugeTyped(start.form().startCounter, start.form().pachinko.seatGauge)} ballValue={ballValue()} />}
      </Show>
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
