import { createMemo, createResource, For, Index, Show, type Accessor, type JSX } from "solid-js"

import { loadMachine } from "../../../../application/pachislot/formulas"
import { weighPlay } from "../../../../application/pachislot/weighing"
import type { FormulaId } from "../../../../core/pachislot/formula"
import { snapshotOf } from "../../../../core/pachislot/snapshot"
import { selectPrior, type PriorSelection } from "../../../../core/pachislot/prior"
import { atModesOf, hasCz, resetMatters, type AtMode } from "../../../../core/pachislot/path"
import { SETTING_CHANGES, settingChangeOf } from "../../../../core/pachislot/setting-change"
import { atToBonusOf, counterIsSinceTrigger, type AtToBonus } from "../../../../core/pachislot/at-counter"
import { counterBonusesOf, type Countable, type Weighing } from "../../../../core/pachislot/weighing"
import type { PlayTerms } from "../../../../core/parlor/terms"
import type { Checkpoint } from "../../../../core/play-log/checkpoint"
import type { Result } from "../../../../core/result/result"
import type { PachislotMachineDetail } from "../../../../core/catalog/catalog"
import { useApp } from "../../../context"
import { Select } from "../../../primitives/select"
import { Loaded } from "../../../primitives/states"
import { TextField } from "../../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import { priorName } from "../../../wording/pachislot/formula"
import { SETTING_CHANGE, SETTING_CHANGE_ASIDE, SETTING_CHANGE_TEXT } from "../../../wording/pachislot/setting-change"
import { SEAT_PROBLEM_TEXT } from "../../../wording/pachislot/play"
import { triggerWordsOf } from "../../../wording/pachislot/trigger"
import { useBookFavorites } from "../../live/book-favorites"
import { useStartForm } from "../../live/start-form"
import { createHuntSpread, HuntSpread } from "../HuntSpread"
import { OutlookPanel } from "../live/OutlookPanel"
import { useMiddle } from "../use-middle"
import { AtToBonusButton } from "../AtToBonusButton"
import { readSeat, type Seat, type SeatForm, type SeatProblem, seatLineOf } from "./seat-form"
import { distributionMeasure } from "../../../../core/pachislot/measure"
import { playable, selectFormula, type Choice } from "../../../../core/pachislot/selecting"

/** What the pachislot start form has come to for a machine from the catalog: what it is weighed by, and the seat's counter as read. */
export interface SeatState {
  readonly detail: Accessor<PachislotMachineDetail | undefined>
  readonly formulaSelection: Accessor<Choice | undefined>
  /** Whether the machine's formula waits on which of its hypotheses is the middle one. */
  readonly finding: Accessor<boolean>
  readonly priorSelection: Accessor<PriorSelection | undefined>
  readonly weighing: Accessor<Weighing | undefined>
  readonly counterBonuses: Accessor<readonly Countable[]>
  readonly seat: Accessor<Result<Seat, readonly SeatProblem[]>>
  /** Whether the formula chosen is of an AT machine, read from the games since its last AT. */
  readonly atMachine: Accessor<boolean>
  /** How the games from the last AT to the last bonus bear on the formula chosen, where a bonus that misses the AT starts its counter again; none where none does. */
  readonly atToBonus: Accessor<AtToBonus | undefined>
  /** Whether the counter itself is the games since the last trigger, which is then not asked apart. */
  readonly counterIsSinceTrigger: Accessor<boolean>
  /** The formula's modes the seat may say play is in, where it has more than one. */
  readonly modes: Accessor<readonly AtMode[]>
  /** The play's first line, from the seat as read, at a moment; none while the seat does not read. */
  readonly firstLine: (at: string) => Checkpoint | undefined
}

/** A machine with no tables, where nothing is weighed yet. */
const NO_MACHINE = { schemaVersion: 0, bet: 0, tables: [] }

const sameJson = <T,>(left: T, right: T): boolean => JSON.stringify(left) === JSON.stringify(right)

/**
 * The pachislot start form's machine from the catalog, loaded, with its formula
 * and prior chosen — by hand, or for you — and the seat's counter read. Each
 * value depends on the few fields it reads, so typing elsewhere asks nothing
 * of the catalog or the engine again.
 */
export const useSeat = (): SeatState => {
  const app = useApp()
  const start = useStartForm()
  const machineId = createMemo(() => {
    const machine = start.form().pachislot.machine
    return machine.type === "catalog" ? machine.machineId : undefined
  })
  const [loaded] = createResource(
    () => {
      const id = machineId()
      return id === undefined ? undefined : { machineId: id, revision: app.revision() }
    },
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  const detail = (): PachislotMachineDetail | undefined => {
    const found = loaded()
    return found?.ok === true && found.value.machine.id === machineId() ? found.value : undefined
  }
  const favorites = useBookFavorites()
  const chosenFormula = createMemo(() => start.form().pachislot.formulaId)
  const chosenPrior = createMemo(() => start.form().pachislot.prior)
  const middle = useMiddle(detail)
  const formulaSelection = createMemo((): Choice | undefined => {
    const found = detail()
    const chosen = chosenFormula()
    const kept = found === undefined ? undefined : favorites.keptAmong(playable(found).map((listing) => listing.formula.id))
    if (found === undefined || kept === undefined) return undefined
    const between = middle()
    const selected = selectFormula(found, chosen, kept, between.type === "found" ? between.id : undefined)
    return selected?.by === "ranking" && between.type === "finding" ? undefined : selected
  })
  const finding = (): boolean => middle().type === "finding" && formulaSelection() === undefined
  const priorSelection = createMemo((): PriorSelection | undefined => {
    const found = detail()
    const kept = found === undefined ? undefined : favorites.keptAmong(found.distributions.map((listing) => listing.formula.id))
    return found === undefined || kept === undefined ? undefined : selectPrior(found.distributions, distributionMeasure, chosenPrior(), kept)
  })
  const weighing = createMemo((): Weighing | undefined => {
    const formula = formulaSelection()?.listing.formula
    const prior = priorSelection()?.prior
    return formula === undefined || prior === undefined ? undefined : { formula: snapshotOf(formula), prior }
  })
  const atMachine = createMemo((): boolean => weighing()?.formula.normalized.atRules !== undefined)
  const atToBonus = createMemo((): AtToBonus | undefined => ((found) => (found === undefined ? undefined : atToBonusOf(found.formula.normalized)))(weighing()))
  const sinceTrigger = createMemo((): boolean => ((found) => found !== undefined && counterIsSinceTrigger(found.formula.normalized))(weighing()))
  const counterBonuses = createMemo((): readonly Countable[] => {
    const found = weighing()
    return found === undefined || atMachine() ? [] : counterBonusesOf(found.formula)
  })
  /** The machine's modes the seat may say play is in, where it has more than one. */
  const modes = createMemo((): readonly AtMode[] => ((found) => (found === undefined ? [] : atModesOf(found.formula.normalized, found.formula.labels)))(weighing()))
  const seatForm = createMemo(
    (): SeatForm => ({
      total: start.form().pachislot.seatTotal,
      bonuses: start.form().pachislot.seatBonuses,
      sinceBonus: start.form().startCounter,
      sinceCz: sinceTrigger() ? "" : start.form().pachislot.seatSinceCz,
      misses: start.form().pachislot.seatMisses,
      held: start.form().pachislot.seatHeld,
      atToBonus: atToBonus() === undefined ? "" : start.form().pachislot.seatAtToBonus,
      mode: modes().some((mode) => mode.id === start.form().pachislot.seatMode) ? start.form().pachislot.seatMode : "",
    }),
    undefined,
    { equals: sameJson },
  )
  const seat = createMemo(() => readSeat(seatForm(), counterBonuses().map((bonus) => bonus.id), weighing()?.formula.normalized))
  const firstLine = (at: string): Checkpoint | undefined => {
    const read = seat()
    return read.ok ? seatLineOf(weighing()?.formula.normalized, read.value, start.form().pachislot.seatSettingChange, at) : undefined
  }
  return { detail, formulaSelection, finding, priorSelection, weighing, counterBonuses, seat, atMachine, atToBonus, counterIsSinceTrigger: sinceTrigger, modes, firstLine }
}

/**
 * Whether the cabinet's settings were changed before the play, for an AT
 * machine whose ceiling is then shorter: not known until it is said.
 */
function ResetChoice(): JSX.Element {
  const start = useStartForm()
  return (
    <div class="flex flex-col gap-1.5">
      <span class="text-xs font-bold uppercase tracking-wide text-text-secondary">{SETTING_CHANGE}</span>
      <ToggleGroup class="flex-nowrap gap-0"
        value={start.form().pachislot.seatSettingChange}
        onChange={(value: string | null) => ((said) => said !== undefined && start.updatePachislot({ seatSettingChange: said }))(settingChangeOf(value))}
        aria-label={SETTING_CHANGE}
      >
        <For each={SETTING_CHANGES}>{(change) => <ToggleGroupItem value={change} class="px-1.5 max-[22rem]:px-1 @roomy:px-2.5">{SETTING_CHANGE_TEXT[change]}<span class="text-[0.625rem] @roomy:text-xs">{SETTING_CHANGE_ASIDE[change]}</span></ToggleGroupItem>}</For>
      </ToggleGroup>
    </div>
  )
}

/** What the mode choice holds while the mode is not known: no mode's id. */
const UNKNOWN_MODE = "?unknown"

const isField = (problem: SeatProblem, field: SeatProblem["field"]): boolean => JSON.stringify(problem.field) === JSON.stringify(field)

/**
 * The seat's data counter: the day's games, each bonus the formula's counter
 * shows, and the games it shows since the last bonus — and, where a bonus
 * that misses the AT starts the counter again, the games from the AT to the
 * last such bonus behind the [AT] button beside it, so that the counter is
 * typed as it is seen. A count that cannot be read says so; a bonus left
 * empty is only nudged when starting is pressed.
 */
function SeatCounter(props: { readonly state: SeatState; readonly nudged: boolean; readonly onFocus: () => void; readonly beside: JSX.Element }): JSX.Element {
  const start = useStartForm()
  const problems = (): readonly SeatProblem[] => {
    const read = props.state.seat()
    return read.ok ? [] : read.error
  }
  const errorOf = (field: SeatProblem["field"]): string | undefined =>
    problems()
      .flatMap((problem) => (isField(problem, field) && problem.reason !== "required" ? [SEAT_PROBLEM_TEXT[problem.reason]] : []))
      .at(0)
  const invalid = (field: SeatProblem["field"]): boolean => props.nudged && problems().some((problem) => isField(problem, field))
  /** Whether the counter's games are the games since the last AT: on an AT machine where nothing short of the AT starts the counter again. Elsewhere they are what the counter shows now. */
  const sinceAtCounted = (): boolean => props.state.atMachine() && props.state.atToBonus() === undefined
  const counterName = (): string => (sinceAtCounted() ? "AT間のゲーム数" : "現在ゲーム数")
  const counterShortName = (): string => (sinceAtCounted() ? "AT間" : "現在")
  return (
    <fieldset class="flex flex-col gap-1.5">
      <legend class="sr-only">着席時のデータ</legend>
      <div class="flex items-start gap-1.5">
        <div class="grid min-w-0 flex-1 grid-cols-2 gap-2 @roomy:grid-cols-4">
          <Show when={!props.state.atMachine()}>
            <TextField
              label="累計ゲーム数"
              value={start.form().pachislot.seatTotal}
              onChange={(seatTotal) => start.updatePachislot({ seatTotal })}
              inputMode="numeric"
              suffix="G"
              placeholder="0"
              error={errorOf("total")}
              invalid={invalid("total")}
              onFocus={props.onFocus}
              compact
            />
          </Show>
          <Index each={props.state.counterBonuses()}>
            {(bonus) => (
              <TextField
                label={bonus().label}
                value={start.form().pachislot.seatBonuses[bonus().id] ?? ""}
                onChange={(count) => start.updatePachislot({ seatBonuses: { ...start.form().pachislot.seatBonuses, [bonus().id]: count } })}
                inputMode="numeric"
                suffix="回"
                placeholder="0"
                error={errorOf({ bonus: bonus().id })}
                invalid={invalid({ bonus: bonus().id })}
                onFocus={props.onFocus}
                compact
              />
            )}
          </Index>
          <div class="flex min-w-0 items-start gap-1">
            <div class="min-w-0 flex-1">
              <TextField
                label={counterName()}
                value={start.form().startCounter}
                onChange={(startCounter) => start.update({ startCounter })}
                inputMode="numeric"
                suffix="G"
                placeholder="0"
                error={errorOf("sinceBonus")}
                onFocus={props.onFocus}
                compact
              />
            </div>
            <Show when={props.state.atToBonus() !== undefined}>
              <AtToBonusButton
                value={start.form().pachislot.seatAtToBonus}
                onChange={(seatAtToBonus) => start.updatePachislot({ seatAtToBonus })}
                error={errorOf("atToBonus")}
                invalid={problems().some((problem) => isField(problem, "atToBonus") && problem.reason !== "required")}
                placement="bottom-end"
                onFocus={props.onFocus}
              />
            </Show>
          </div>
          <Show when={hasCz(props.state.weighing()?.formula.normalized ?? NO_MACHINE)}>
            <Show when={!props.state.counterIsSinceTrigger()}>
              <TextField
                label={`${triggerWordsOf(props.state.weighing()?.formula.normalized).name}間のゲーム数`}
                value={start.form().pachislot.seatSinceCz}
                onChange={(seatSinceCz) => start.updatePachislot({ seatSinceCz })}
                inputMode="numeric"
                suffix="G"
                placeholder={start.form().startCounter === "" ? `${counterShortName()}と同じ` : start.form().startCounter}
                error={errorOf("sinceCz")}
                invalid={invalid("sinceCz")}
                onFocus={props.onFocus}
                compact
              />
            </Show>
            <TextField
              label={`${triggerWordsOf(props.state.weighing()?.formula.normalized).name}スルー回数`}
              value={start.form().pachislot.seatMisses}
              onChange={(seatMisses) => start.updatePachislot({ seatMisses })}
              inputMode="numeric"
              suffix="回"
              placeholder="0"
              error={errorOf("misses")}
              invalid={invalid("misses")}
              onFocus={props.onFocus}
              compact
            />
          </Show>
          <Show when={props.state.weighing()?.formula.normalized.atRules?.window !== undefined}>
            <TextField
              label="引き戻し中の獲得"
              value={start.form().pachislot.seatHeld}
              onChange={(seatHeld) => start.updatePachislot({ seatHeld })}
              inputMode="numeric"
              suffix="枚"
              placeholder="引き戻し外"
              error={errorOf("held")}
              invalid={invalid("held")}
              onFocus={props.onFocus}
              compact
            />
          </Show>
          <Show when={props.state.modes().length > 0}>
            <Select
              label="モード（分かれば）"
              options={[{ value: UNKNOWN_MODE, label: "わからない" }, ...props.state.modes().map((mode) => ({ value: mode.id, label: mode.label }))]}
              value={start.form().pachislot.seatMode === "" ? UNKNOWN_MODE : start.form().pachislot.seatMode}
              onChange={(chosen) => start.updatePachislot({ seatMode: chosen === UNKNOWN_MODE ? "" : chosen })}
              placeholder="わからない"
              onFocus={props.onFocus}
            />
          </Show>
        </div>
        {props.beside}
      </div>
      <Show when={props.state.atMachine() && resetMatters(props.state.weighing()?.formula.normalized ?? NO_MACHINE)}>
        <ResetChoice />
      </Show>
    </fieldset>
  )
}

/**
 * What the seat looks like before a game is played: the setting levels'
 * odds from the counter as found, under the prior chosen, and what an hour's
 * play there is worth in theory on the corner's terms.
 */
function SeatOutlook(props: { readonly weighing: Weighing; readonly line: Checkpoint; readonly terms: PlayTerms | undefined; readonly onUse: (id: FormulaId) => void }): JSX.Element {
  const app = useApp()
  const [outlook] = createResource(
    () => ({ weighing: props.weighing, line: props.line, terms: props.terms }),
    (source) => weighPlay(app.services.pachislot, source.weighing, [source.line], source.terms),
  )
  const spread = createHuntSpread(
    () => ({ weighing: props.weighing, ordered: [props.line], terms: props.terms }),
    () => !outlook.loading,
  )
  return (
    <section class="flex flex-col gap-2">
      <h3 class="text-xs font-bold uppercase tracking-wide text-text-secondary">この台の今</h3>
      <Loaded outcome={outlook()}>{(found) => <OutlookPanel outlook={found} prior={priorName(props.weighing.prior)} spread={<HuntSpread state={spread} current={props.weighing.formula.id} priced={found.priced} onUse={props.onUse} />} />}</Loaded>
    </section>
  )
}

/**
 * The part of starting a pachislot play below its machine, formula and
 * prior — which are what it is weighed by, and stand together above: the
 * seat's counter as it was read, and what the seat looks like. Until a
 * machine is chosen the seat has its games alone.
 */
export function SeatFields(props: {
  readonly state: SeatState
  readonly terms: PlayTerms | undefined
  readonly nudged: boolean
  readonly onFocus: () => void
  /** What stands at the end of the seat's row, beside its counts: the small button for what few seats have. */
  readonly beside: JSX.Element
}): JSX.Element {
  const start = useStartForm()
  const terms = createMemo(() => props.terms, undefined, { equals: sameJson })
  const line = createMemo(() => props.state.firstLine(""), undefined, { equals: sameJson })
  return (
    <div class="flex flex-col gap-4">
      <SeatCounter state={props.state} nudged={props.nudged} onFocus={props.onFocus} beside={props.beside} />
      <Show when={props.state.weighing()}>
        {(weighing) => <Show when={line()}>{(found) => <SeatOutlook weighing={weighing()} line={found()} terms={terms()} onUse={(formulaId) => start.updatePachislot({ formulaId })} />}</Show>}
      </Show>
    </div>
  )
}
