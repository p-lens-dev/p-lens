import { createSignal, For, Index, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { exchangedWorthOf, stagesLessFee, stagesOf, STAGE_STEPS, stepLessFee, type Stage, type StageStep } from "../../../../core/savings/odd-prize-reckoning"
import { toPlainString, ZERO, type Decimal } from "../../../../core/decimal/decimal"
import { useApp } from "../../../context"
import { Button } from "../../../primitives/button"
import { createNudge } from "../../../primitives/nudge"
import { ChipButton } from "../../../primitives/chip-button"
import { ChipPopover } from "../../../primitives/popover"
import { TextField } from "../../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import type { Place } from "../../../navigation/place"
import { amountText, formatCount, formatYen } from "../../../wording/numbers"
import { OPENING, readCalculator, readFee, USUAL_FEE, type CalculatorField, type CalculatorForm } from "../../odd-prize-calculator/calculator-form"
import { ViewHeader } from "../../shell/ViewHeader"
import { seal } from "../../../../mummer"

/** What each figure shows before the medals and the corner's rates read, in the shape it would have. */
const UNREAD = { yen: "¥-,---", medals: "---枚" } as const

/** How a name over one of the fields is written, as over a corner's terms at the start of a play. */
const FIELD_NAME = "whitespace-nowrap text-[11px] font-bold leading-4 tracking-wide text-text-secondary"

function Field(props: {
  readonly label: string
  readonly field: CalculatorField
  readonly inputMode: "numeric" | "decimal"
  readonly form: CalculatorForm
  readonly invalid: readonly CalculatorField[]
  readonly onChange: (field: CalculatorField, text: string) => void
}): JSX.Element {
  return (
    <div class="flex min-w-0 flex-col">
      <span aria-hidden="true" class={FIELD_NAME}>
        {props.label}
      </span>
      <TextField
        label={props.label}
        labelHidden
        value={props.form[props.field]}
        onChange={(text) => props.onChange(props.field, text)}
        inputMode={props.inputMode}
        suffix="枚"
        invalid={props.invalid.includes(props.field)}
        compact
      />
    </div>
  )
}

/**
 * The exchange fee reckoned in or left out: a chip that opens on the usual
 * fee and reckons in the one typed on its button. Once one is, the chip
 * says which, and a press on it leaves it out again, with nothing to open.
 */
function ExchangeFee(props: { readonly fee: Decimal | undefined; readonly onChange: (fee: Decimal | undefined) => void }): JSX.Element {
  return (
    <Show
      when={props.fee}
      fallback={
        <ChipPopover label="交換手数料を控除">
          {(close) => {
            const [typed, setTyped] = createSignal(USUAL_FEE)
            const nudge = createNudge()
            const reckonIn = (): void => {
              const fee = readFee(typed())
              if (fee === undefined) return nudge.nudge()
              props.onChange(fee)
              close()
            }
            return (
              <div class="flex flex-col gap-3">
                <div class="w-[5.25rem]">
                  <TextField label="手数料" value={typed()} onChange={setTyped} inputMode="decimal" suffix="%" invalid={nudge.red()} onFocus={nudge.settle} compact />
                </div>
                <div class="flex justify-end gap-2">
                  <Button size="small" onClick={reckonIn}>
                    控除計算する
                  </Button>
                </div>
              </div>
            )
          }}
        </ChipPopover>
      }
    >
      {(fee) => <ChipButton label={`手数料${toPlainString(fee())}%を控除中`} pressed onPress={() => props.onChange(undefined)} />}
    </Show>
  )
}

/** Rows of dashes in the shape of the stages, before the medals and the corner's rates read. */
const UNREAD_STAGES = [undefined, undefined, undefined, undefined] as const

/** The counts of medals to stop at, the nearest first and none left last: how many to keep, the special prizes they come to, and how many to play first. */
function Stages(props: { readonly stages: readonly Stage[] | undefined }): JSX.Element {
  const rows = (): readonly (Stage | undefined)[] => props.stages ?? UNREAD_STAGES
  return (
    <table class="w-full whitespace-nowrap text-sm tabular-nums">
      <thead>
        <tr class="text-left text-xs text-text-muted">
          <th class="py-1 font-normal">メダル数</th>
          <th class="py-1 pl-3 text-right font-normal">特殊景品</th>
          <th class="py-1 pl-3 text-right font-normal">端数</th>
        </tr>
      </thead>
      <tbody>
        <Index each={rows()}>
          {(stage) => (
            <tr class="border-t border-border">
              <td class="py-1.5 text-base font-semibold text-text-primary">{((found) => (found === undefined ? UNREAD.medals : `${amountText(seal.play(found.kept))}枚`))(stage())}</td>
              <td class="py-1.5 pl-3 text-right">
                {((found) => (found === undefined ? UNREAD.yen : formatYen(seal.play(found.specialPrizes))))(stage())}
              </td>
              <td class="py-1.5 pl-3 text-right text-base font-semibold text-text-primary">{((found) => (found === undefined ? UNREAD.medals : `${amountText(seal.play(found.toPlay))}枚`))(stage())}</td>
            </tr>
          )}
        </Index>
      </tbody>
    </table>
  )
}

/**
 * The medals typed, at the corner's exchange: what they are worth at it, and
 * below, the counts to stop at that exchange for special prizes
 * and as little else as can be, by the step last chosen on the device — a
 * person who would rather play on than stop at the odd few sees how far
 * each is. A broker's fee may be reckoned in, for as long as the screen is
 * open: the exchange typed stays the board's, and every sum of yen is what
 * is left of it.
 */
function Calculator(): JSX.Element {
  const [form, setForm] = createSignal<CalculatorForm>(OPENING.pachislot)
  const read = () => readCalculator(form(), "pachislot")
  const [fee, setFee] = createSignal<Decimal | undefined>()
  const feePercent = (): Decimal => fee() ?? ZERO
  const stepPaid = (each: StageStep): number => Number(toPlainString(stepLessFee(each, feePercent())))
  const exchanged = (): Decimal | undefined => ((found) => (found.ok ? exchangedWorthOf(found.value.tokens, found.value.exchange, feePercent()) : undefined))(read())
  const app = useApp()
  const [step, setStep] = createSignal<StageStep>(app.services.preferences.stageStep())
  const stages = (): readonly Stage[] | undefined => ((found) => (found.ok ? stagesLessFee(stagesOf(found.value.tokens, found.value.exchange, step()), feePercent()) : undefined))(read())
  const invalid = (): readonly CalculatorField[] => ((found) => (found.ok ? [] : found.error))(read())
  const change = (field: CalculatorField, text: string): void => void setForm({ ...form(), [field]: text })
  return (
    <div class="flex max-w-md flex-col gap-5 p-4">
      <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-end gap-x-1.5">
        <Field label="持ちメダル枚数" field="tokens" inputMode="numeric" form={form()} invalid={invalid()} onChange={change} />
        <Field label="交換(100円)" field="exchange" inputMode="decimal" form={form()} invalid={invalid()} onChange={change} />
      </div>
      <dl class="flex flex-col gap-0.5">
        <dt class="text-xs text-text-muted">交換で</dt>
        <dd class="text-lg font-semibold tabular-nums text-text-primary">{((found) => (found === undefined ? UNREAD.yen : formatYen(seal.play(found))))(exchanged())}</dd>
      </dl>
      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <ToggleGroup
            value={String(step())}
            onChange={(value: string | null) => {
              const chosen = STAGE_STEPS.find((each) => String(each) === value)
              if (chosen === undefined) return
              setStep(chosen)
              app.services.preferences.setStageStep(chosen)
            }}
            aria-label="区切り"
          >
            <For each={STAGE_STEPS}>{(each) => <ToggleGroupItem value={String(each)} class="px-2 @roomy:px-3">{`${formatCount(stepPaid(each))}円`}</ToggleGroupItem>}</For>
          </ToggleGroup>
          <ExchangeFee fee={fee()} onChange={setFee} />
        </div>
        <Stages stages={stages()} />
      </div>
    </div>
  )
}

/** The pachislot odd-prize calculator. It opens the same whatever was played, and keeps nothing but the step last chosen. */
export function OddPrizeCalculator(props: { readonly place: Place }): JSX.Element {
  return (
    <MainContent header={<ViewHeader place={props.place} title="スロットの端玉計算" />}>
      <Calculator />
    </MainContent>
  )
}
