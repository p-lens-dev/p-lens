import { createMemo, createResource, createSignal, For, Show, type JSX } from "solid-js"

import { firstGainingRow, huntTable } from "../../../../application/pachislot/hunt"
import type { Basis } from "../../../../core/pachislot/formula"
import { isAfterReset, SETTING_CHANGES, settingChangeOf, type SettingChange } from "../../../../core/pachislot/setting-change"
import { atEndingsOf, atModesOf, deepestMisses, huntSeatsOf, huntsJustAfterMissed, resetMatters } from "../../../../core/pachislot/path"
import { atToBonusOf, atToBonusWithoutMisses, counterShiftOf } from "../../../../core/pachislot/at-counter"
import type { ChosenPrior, Prior } from "../../../../core/pachislot/prior"
import { useApp } from "../../../context"
import { bringIntoView } from "../../../primitives/bring-into-view"
import { Loaded } from "../../../primitives/states"
import { Select } from "../../../primitives/select"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import { formatCount, theoreticalFigureText } from "../../../wording/numbers"
import { aboutText, priorName, shareText } from "../../../wording/pachislot/formula"
import { SETTING_CHANGE, SETTING_CHANGE_ASIDE, SETTING_CHANGE_TEXT, UNKNOWN_CHANGE_SAYS } from "../../../wording/pachislot/setting-change"
import { missedName, sinceAtName, triggerWordsOf } from "../../../wording/pachislot/trigger"
import { TextField } from "../../../primitives/text-field"
import { readTerms } from "../../live/start-terms"
import { useStartForm } from "../../live/start-form"
import { seatCountOf } from "../start/seat-form"
import { seal } from "../../../../mummer"
import { SEAT_PROBLEM_TEXT } from "../../../wording/pachislot/play"
import { FIELD_PROBLEM_TEXT } from "../../../wording/fields"
import { AtToBonusButton } from "../AtToBonusButton"
import { chosenPriorOf, priorValue, samePrior } from "../prior-choice"
import type { SelectOption } from "../../../primitives/select"

/** The toggle's value for a last AT however it ended. */
const ANY_ENDING = "any"

/** What the mode choice holds while no mode is said: no mode's id. */
const ANY_MODE = "?any"

/** What sets an ending's toggle value apart from the one for any ending. */
const ENDING_PREFIX = "ending:"

/** The ending a toggle value names; none for any ending. */
const endingOfValue = (value: string): string | undefined => (value.startsWith(ENDING_PREFIX) ? value.slice(ENDING_PREFIX.length) : undefined)

/** Games since a side bonus as typed: none where empty or not a whole number. */
const typedSince = (text: string): number | undefined => (text.trim() === "" ? undefined : seatCountOf(text))

/**
 * 天井狙い at an AT machine down a table, by the games since the last AT
 * sat down at — or, where a bonus that misses the AT starts the counter
 * again, by the games the counter shows, the games from the AT to the last
 * such bonus said behind the [AT] button beside: what playing on to the
 * next AT's end comes to, the games it takes and how often a ceiling wins
 * it — after a setting change or not, and just after so many CZs missed
 * where a スルー天井 makes them count;
 * and, where the machine allots its modes by how an AT ended, after a last
 * AT that ended a given way, or however it ended (指定なし); and where
 * the machine has a side bonus, so many games since the last of it, or not
 * knowing how many; and where it has modes, in one known (a shortened
 * ceiling after a ceiling CZ, a 天国 told on screen), or not said. Weighed
 * by `prior`, which the screen holds and another of `priors` is chosen
 * for; on the pachislot terms the start screen holds. `brought` is a place asking for the table: its
 * first row that gains is brought to the middle of the view once it is
 * reckoned, or the table where none does.
 */
export function HuntTable(props: {
  readonly basis: Basis
  /** The prior the table is weighed by; none until it is known, and the table waits on it. */
  readonly prior: Prior | undefined
  /** The priors that may be chosen in its place, as `priorOptions` lists them. */
  readonly priors: readonly SelectOption[]
  readonly onChoosePrior: (prior: ChosenPrior) => void
  readonly brought: boolean
}): JSX.Element {
  const app = useApp()
  const start = useStartForm()
  const [settingChange, setSettingChange] = createSignal<SettingChange>("unknown")
  const afterReset = (): boolean => isAfterReset(settingChange())
  const [misses, setMisses] = createSignal(0)
  const [ending, setEnding] = createSignal<string | undefined>(undefined)
  const [sinceSide, setSinceSide] = createSignal("")
  const [mode, setMode] = createSignal<string | undefined>(undefined)
  const [atToBonus, setAtToBonus] = createSignal("")
  const prior = createMemo(() => props.prior, undefined, { equals: samePrior })
  const modes = createMemo(() => atModesOf(props.basis.normalized, props.basis.spec.components.label ?? {}))
  const modeLabel = (): string | undefined => ((id) => (id === undefined ? undefined : modes().find((each) => each.id === id)?.label))(mode())
  const side = (): string | undefined => ((rules) => (rules?.sideBonus === undefined ? undefined : props.basis.spec.components.label?.[rules.sideBonus.id] || "別枠ボーナス"))(props.basis.normalized.atRules)
  const endings = createMemo(() => atEndingsOf(props.basis.normalized, props.basis.spec.components.label ?? {}))
  const endingLabel = (): string | undefined => ((id) => (id === undefined || afterReset() ? undefined : endings().find((each) => each.id === id)?.label))(ending())
  const limit = (): number | undefined =>
    ((rules) => (rules === undefined ? undefined : deepestMisses(rules)))(props.basis.normalized.atRules)
  const terms = createMemo(() => ((read) => (read.ok ? read.value : undefined))(readTerms(start.form().terms.pachislot, "pachislot")))
  const counting = (): boolean => atToBonusOf(props.basis.normalized) !== undefined
  const typedAtToBonus = (): number | undefined => typedSince(atToBonus())
  const atToBonusError = (): string | undefined =>
    atToBonus().trim() !== "" && typedAtToBonus() === undefined
      ? FIELD_PROBLEM_TEXT["not-a-count"]
      : limit() !== undefined && atToBonusWithoutMisses(props.basis.normalized, typedAtToBonus(), misses())
        ? SEAT_PROBLEM_TEXT["no-misses"]
        : undefined
  const shift = (): number => counterShiftOf(props.basis.normalized, typedAtToBonus())
  const seats = createMemo(() => huntSeatsOf(props.basis.normalized, afterReset(), misses(), ending(), typedSince(sinceSide()), mode(), typedAtToBonus()))
  const justAfterMissed = (): boolean => huntsJustAfterMissed(props.basis.normalized, misses(), typedAtToBonus())
  const [rows] = createResource(
    () => ((found, weighed) => (found === undefined || weighed === undefined ? undefined : { terms: found, prior: weighed, seats: seats(), shift: shift() }))(terms(), prior()),
    (asked) => huntTable(app.services.pachislot, props.basis, asked.prior, asked.terms, asked.seats, asked.shift),
  )
  const line = (): number | undefined => ((found) => (found?.ok === true ? firstGainingRow(found.value)?.seat.sinceAt : undefined))(rows.latest)
  const bring = bringIntoView(
    () => props.brought,
    () => rows.latest?.ok === true,
  )
  return (
    <section ref={bring.fallback} class="flex flex-col gap-3" aria-label="天井狙い">
      <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">天井狙い（AT終了まで）</h2>
      <div class="flex flex-wrap items-end gap-3">
        <Show when={resetMatters(props.basis.normalized)}>
          <div class="flex flex-col gap-1.5">
            <span class="text-xs text-text-muted">{SETTING_CHANGE}</span>
            <ToggleGroup class="flex-nowrap gap-0" value={settingChange()} onChange={(value: string | null) => ((said) => said !== undefined && setSettingChange(said))(settingChangeOf(value))} aria-label={SETTING_CHANGE}>
              <For each={SETTING_CHANGES}>{(change) => <ToggleGroupItem value={change} class="px-1.5 max-[22rem]:px-1 @roomy:px-2.5">{SETTING_CHANGE_TEXT[change]}<span class="text-[0.625rem] @roomy:text-xs">{SETTING_CHANGE_ASIDE[change]}</span></ToggleGroupItem>}</For>
            </ToggleGroup>
          </div>
        </Show>
        <Show when={endings().length > 0 && !afterReset()}>
          <div class="flex flex-col gap-1.5">
            <span class="text-xs text-text-muted">前のAT</span>
            <ToggleGroup value={ending() === undefined ? ANY_ENDING : `${ENDING_PREFIX}${ending() ?? ""}`} onChange={(value: string | null) => value !== null && setEnding(endingOfValue(value))} aria-label="前のAT">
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
                value={mode() ?? ANY_MODE}
                onChange={(value) => setMode(value === ANY_MODE ? undefined : value)}
              />
            </div>
          </Show>
          <div class="min-w-0 max-w-56 flex-[2] @roomy:w-56 @roomy:flex-none">
            <Select
              label="設定配分"
              placeholder="--"
              options={props.priors}
              value={((weighed) => (weighed === undefined ? undefined : priorValue(weighed)))(prior())}
              onChange={(value) => props.onChoosePrior(chosenPriorOf(value))}
            />
          </div>
        </div>
        <Show when={side()}>
          {(label) => (
            <div class="w-40">
              <TextField label={`${label()}後のG数`} value={sinceSide()} onChange={setSinceSide} inputMode="numeric" suffix="G" placeholder="不明" />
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
                    value={String(misses())}
                    onChange={(value) => setMisses(Number(value))}
                  />
                </div>
              )}
            </Show>
            <Show when={counting()}>
              <AtToBonusButton value={atToBonus()} onChange={setAtToBonus} error={atToBonusError()} invalid={atToBonusError() !== undefined} placement="bottom-end" />
            </Show>
          </div>
        </Show>
      </div>
      <Show when={terms()} fallback={<p class="text-xs text-text-muted">スロット開始で貸枚と交換を入れると、天井狙いの表が出ます。</p>}>
        <Loaded outcome={rows()}>
          {(found) => (
            <table class="w-full max-w-xl text-sm tabular-nums">
              <thead>
                <tr class="text-left text-xs text-text-muted">
                  <th class="py-1 font-normal">打ち始め</th>
                  <th class="py-1 text-right font-normal">期待値</th>
                  <th class="py-1 text-right font-normal">ATまで</th>
                  <th class="py-1 text-right font-normal">天井で当選</th>
                </tr>
              </thead>
              <tbody>
                <For each={found}>
                  {(row) => (
                    <tr ref={(element) => line() === row.seat.sinceAt && bring.target(element)} class="border-t border-border">
                      <td class="py-1.5">
                        <Show when={counting()} fallback={<>{sinceAtName(props.basis.normalized)} {formatCount(row.seat.sinceAt)}G</>}>
                          現在 {formatCount(row.counter)}G
                          <Show when={((fromAt) => (fromAt === row.counter ? undefined : fromAt))(row.seat.sinceAtAcrossBonuses ?? row.seat.sinceAt)}>
                            {(fromAt) => <span class="block text-xs text-text-muted">ATから{formatCount(fromAt())}G</span>}
                          </Show>
                        </Show>
                      </td>
                      <td class="py-1.5 text-right font-semibold">{theoreticalFigureText(seal.formula(row.hunt.yen))}</td>
                      <td class="py-1.5 text-right">{aboutText(row.hunt.games, "G")}</td>
                      <td class="py-1.5 text-right">{shareText(row.hunt.byCeiling)}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          )}
        </Loaded>
      </Show>
      <p class="text-xs text-text-muted">
        設定配分「{((weighed) => (weighed === undefined ? "--" : priorName(weighed)))(prior())}」のもとで、通常時は現金で打ち、次のATが終わるまでの平均です。
        {resetMatters(props.basis.normalized) ? UNKNOWN_CHANGE_SAYS : ""}
        {justAfterMissed() ? ((trigger) => `${trigger.name}スルーは、${missedName("cz-missed", trigger)}の直後として出しています。`)(triggerWordsOf(props.basis.normalized)) : ""}
        {((label) => (label === undefined ? "" : `前のATが${label}だった場合の値です。`))(endingLabel())}
        {((label) => (label === undefined ? "" : `モードが「${label}」と分かっている場合の値です。`))(modeLabel())}
        {((label) => (label === undefined || typedSince(sinceSide()) !== undefined ? "" : `${label}は、前回からのG数が分からないものとして平均の確率で入れています。`))(side())}
      </p>
    </section>
  )
}
