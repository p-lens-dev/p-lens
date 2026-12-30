import { For, Index, Show, type JSX } from "solid-js"

import { hasCz, resetMatters } from "../../../../core/pachislot/path"
import { SETTING_CHANGES, settingChangeOf } from "../../../../core/pachislot/setting-change"
import { Select } from "../../../primitives/select"
import { TextField } from "../../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import { SEAT_PROBLEM_TEXT } from "../../../wording/pachislot/play"
import { SETTING_CHANGE, SETTING_CHANGE_ASIDE, SETTING_CHANGE_TEXT } from "../../../wording/pachislot/setting-change"
import { triggerWordsOf } from "../../../wording/pachislot/trigger"
import { useStartForm } from "../../live/start-form"
import { AtToBonusButton } from "../AtToBonusButton"
import type { SeatProblem } from "./seat-form"
import type { SeatState } from "./use-seat"

/** A machine with no tables, where nothing is weighed yet. */
const NO_MACHINE = { schemaVersion: 0, bet: 0, tables: [] }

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
export function SeatCounter(props: { readonly state: SeatState; readonly nudged: boolean; readonly onFocus: () => void; readonly beside: JSX.Element }): JSX.Element {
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
