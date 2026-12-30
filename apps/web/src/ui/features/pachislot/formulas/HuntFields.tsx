import { createMemo, For, Show, type JSX } from "solid-js"

import { atToBonusOf, atToBonusWithoutMisses } from "../../../../core/pachislot/at-counter"
import type { Basis } from "../../../../core/pachislot/formula"
import { atModesOf } from "../../../../core/pachislot/at-modes"
import { atEndingsOf, deepestMisses, resetMatters } from "../../../../core/pachislot/path"
import type { ChosenPrior, Prior } from "../../../../core/pachislot/prior"
import { isAfterReset, SETTING_CHANGES, settingChangeOf } from "../../../../core/pachislot/setting-change"
import { Select, type SelectOption } from "../../../primitives/select"
import { TextField } from "../../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import { FIELD_PROBLEM_TEXT } from "../../../wording/fields"
import { SEAT_PROBLEM_TEXT } from "../../../wording/pachislot/play"
import { SETTING_CHANGE, SETTING_CHANGE_ASIDE, SETTING_CHANGE_TEXT } from "../../../wording/pachislot/setting-change"
import { triggerWordsOf } from "../../../wording/pachislot/trigger"
import { AtToBonusButton } from "../AtToBonusButton"
import { chosenPriorOf, priorValue } from "../prior-choice"
import { sideBonusLabel, typedSince, type HuntConditions } from "./hunt-conditions"

/** The toggle's value for a last AT however it ended. */
const ANY_ENDING = "any"

/** What the mode choice holds while no mode is said: no mode's id. */
const ANY_MODE = "?any"

/** What sets an ending's toggle value apart from the one for any ending. */
const ENDING_PREFIX = "ending:"

/** The ending a toggle value names; none for any ending. */
const endingOfValue = (value: string): string | undefined => (value.startsWith(ENDING_PREFIX) ? value.slice(ENDING_PREFIX.length) : undefined)

/** What a 天井狙い table is asked under, each field there only where the machine has what it asks of. */
export function HuntFields(props: {
  readonly basis: Basis
  readonly conditions: HuntConditions
  readonly prior: Prior | undefined
  readonly priors: readonly SelectOption[]
  readonly onChoosePrior: (prior: ChosenPrior) => void
}): JSX.Element {
  const afterReset = (): boolean => isAfterReset(props.conditions.settingChange())
  const modes = createMemo(() => atModesOf(props.basis.normalized, props.basis.spec.components.label ?? {}))
  const endings = createMemo(() => atEndingsOf(props.basis.normalized, props.basis.spec.components.label ?? {}))
  const side = (): string | undefined => sideBonusLabel(props.basis)
  const limit = (): number | undefined => ((rules) => (rules === undefined ? undefined : deepestMisses(rules)))(props.basis.normalized.atRules)
  const counting = (): boolean => atToBonusOf(props.basis.normalized) !== undefined
  const atToBonusError = (): string | undefined =>
    props.conditions.atToBonus().trim() !== "" && typedSince(props.conditions.atToBonus()) === undefined
      ? FIELD_PROBLEM_TEXT["not-a-count"]
      : limit() !== undefined && atToBonusWithoutMisses(props.basis.normalized, typedSince(props.conditions.atToBonus()), props.conditions.misses())
        ? SEAT_PROBLEM_TEXT["no-misses"]
        : undefined
  return (
    <div class="flex flex-wrap items-end gap-3">
      <Show when={resetMatters(props.basis.normalized)}>
        <div class="flex flex-col gap-1.5">
          <span class="text-xs text-text-muted">{SETTING_CHANGE}</span>
          <ToggleGroup class="flex-nowrap gap-0" value={props.conditions.settingChange()} onChange={(value: string | null) => ((said) => said !== undefined && props.conditions.setSettingChange(said))(settingChangeOf(value))} aria-label={SETTING_CHANGE}>
            <For each={SETTING_CHANGES}>{(change) => <ToggleGroupItem value={change} class="px-1.5 max-[22rem]:px-1 @roomy:px-2.5">{SETTING_CHANGE_TEXT[change]}<span class="text-[0.625rem] @roomy:text-xs">{SETTING_CHANGE_ASIDE[change]}</span></ToggleGroupItem>}</For>
          </ToggleGroup>
        </div>
      </Show>
      <Show when={endings().length > 0 && !afterReset()}>
        <div class="flex flex-col gap-1.5">
          <span class="text-xs text-text-muted">前のAT</span>
          <ToggleGroup value={props.conditions.ending() === undefined ? ANY_ENDING : `${ENDING_PREFIX}${props.conditions.ending() ?? ""}`} onChange={(value: string | null) => value !== null && props.conditions.setEnding(endingOfValue(value))} aria-label="前のAT">
            <ToggleGroupItem value={ANY_ENDING}>指定なし</ToggleGroupItem>
            <For each={endings()}>{(each) => <ToggleGroupItem value={`${ENDING_PREFIX}${each.id}`}>{each.label}</ToggleGroupItem>}</For>
          </ToggleGroup>
        </div>
      </Show>
      <div class="flex w-full gap-3 @roomy:w-auto">
        <Show when={modes().length > 0}>
          <div class="min-w-0 flex-1 @roomy:w-44 @roomy:flex-none">
            <Select
              label="モード"
              placeholder="指定なし"
              options={[{ value: ANY_MODE, label: "指定なし" }, ...modes().map((each) => ({ value: each.id, label: each.label }))]}
              value={props.conditions.mode() ?? ANY_MODE}
              onChange={(value) => props.conditions.setMode(value === ANY_MODE ? undefined : value)}
            />
          </div>
        </Show>
        <div class="min-w-0 max-w-56 flex-[2] @roomy:w-56 @roomy:flex-none">
          <Select
            label="設定配分"
            placeholder="--"
            options={props.priors}
            value={((weighed) => (weighed === undefined ? undefined : priorValue(weighed)))(props.prior)}
            onChange={(value) => props.onChoosePrior(chosenPriorOf(value))}
          />
        </div>
      </div>
      <Show when={side()}>
        {(label) => (
          <div class="w-40">
            <TextField label={`${label()}後のG数`} value={props.conditions.sinceSide()} onChange={props.conditions.setSinceSide} inputMode="numeric" suffix="G" placeholder="不明" />
          </div>
        )}
      </Show>
      <Show when={limit() !== undefined || counting()}>
        <div class="flex items-end gap-1">
          <Show when={limit()} keyed>
            {(most) => (
              <div class="w-36">
                <Select
                  label={`${triggerWordsOf(props.basis.normalized).name}スルー`}
                  placeholder="0回"
                  options={Array.from({ length: most + 1 }, (_, count) => ({ value: String(count), label: `${String(count)}回` }))}
                  value={String(props.conditions.misses())}
                  onChange={(value) => props.conditions.setMisses(Number(value))}
                />
              </div>
            )}
          </Show>
          <Show when={counting()}>
            <AtToBonusButton value={props.conditions.atToBonus()} onChange={props.conditions.setAtToBonus} error={atToBonusError()} invalid={atToBonusError() !== undefined} placement="bottom-end" />
          </Show>
        </div>
      </Show>
    </div>
  )
}
