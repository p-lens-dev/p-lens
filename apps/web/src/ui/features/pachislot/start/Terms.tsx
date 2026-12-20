import { createSignal, Show, type JSX } from "solid-js"

import type { ReportMoved } from "../../../../core/parlor/last-terms"
import { REPORTED_TIER } from "../../../../core/parlor/reported-rates"
import { tierOf, UNKNOWN_TIER } from "../../../../core/parlor/terms"
import { Button } from "../../../primitives/button"
import { CloseIcon } from "../../../primitives/icons"
import { ChangeMenuButton, type MenuChoice } from "../../../primitives/menu-button"
import { createNudge } from "../../../primitives/nudge"
import { CautionNote, ChipPopover } from "../../../primitives/popover"
import { TextField } from "../../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import { stayWhileOffline } from "../../../primitives/leaving"
import { RATE_REQUEST, SURVEY_OFFLINE } from "../../../wording/parlor"
import { ReportMovedNote } from "../../parlor-offers/ReportMovedNote"
import { exchangeLessFeeTyped, readTerms, USUAL_EXCHANGE_FEE, replayFeeOf, replayPaysMoreThanItTakes, type TermsField, type TermsForm } from "../../live/start-terms"

/** How a name over one of the terms is written: a size under the app's small one and never broken, so that six characters stay on one line over a cell a quarter of the narrowest phone wide. */
const TERM_NAME = "whitespace-nowrap text-[11px] font-bold leading-4 tracking-wide text-text-secondary"

/** One of a corner's numbers under its own short name. The name is drawn here, in the terms' own size, and the field keeps it only for a screen reader. */
function TermField(props: {
  readonly label: string
  readonly field: TermsField
  readonly suffix: string
  readonly inputMode?: "numeric" | "decimal"
  readonly form: TermsForm
  readonly invalid: readonly TermsField[]
  readonly onChange: (field: TermsField, text: string) => void
  readonly onFocus: () => void
}): JSX.Element {
  return (
    <div class="flex min-w-0 flex-col gap-1.5">
      <span aria-hidden="true" class={TERM_NAME}>
        {props.label}
      </span>
      <TextField
        label={props.label}
        labelHidden
        value={props.form[props.field]}
        onChange={(text) => props.onChange(props.field, text)}
        inputMode={props.inputMode ?? "numeric"}
        suffix={props.suffix}
        invalid={props.invalid.includes(props.field)}
        onFocus={props.onFocus}
        required
        compact
      />
    </div>
  )
}

/**
 * The exchange fee calculator: the fee a broker takes off the exchange the
 * terms hold, and the exchange they come to, put into the terms by 上書き.
 * It opens on the usual fee, laid out and worded as a hand-typed tally's
 * rate allows for one.
 */
function ExchangeFeeCalculator(props: { readonly exchange: string; readonly onEnter: (exchange: string) => void }): JSX.Element {
  return (
    <ChipPopover label="交換手数料を加算">
      {(close) => {
        const [fee, setFee] = createSignal(USUAL_EXCHANGE_FEE)
        const less = (): ReturnType<typeof exchangeLessFeeTyped> => exchangeLessFeeTyped({ exchange: props.exchange, fee: fee() }, "pachislot")
        const feeNudge = createNudge()
        const enter = (): void => {
          const found = less()
          if (found.ok) {
            props.onEnter(found.value)
            close()
            return
          }
          if (found.error.includes("fee")) feeNudge.nudge()
        }
        return (
          <div class="flex flex-col gap-2">
            <div class="flex justify-end">
              <div class="w-[5.25rem]">
                <TextField label="手数料" value={fee()} onChange={setFee} inputMode="decimal" suffix="%" invalid={feeNudge.red()} onFocus={feeNudge.settle} compact />
              </div>
            </div>
            <div class="flex items-center justify-end gap-2">
              <p class="text-sm tabular-nums text-text-primary">
                <span class="block text-xs text-text-secondary">手数料込み</span>
                {((found) => (found.ok ? found.value : "--"))(less())}
                枚
              </p>
              <Button size="small" onClick={enter}>
                上書き
              </Button>
            </div>
          </div>
        )
      }}
    </ChipPopover>
  )
}

/** What is said under the terms where they point to no rate. */
const RATE_UNKNOWN = "レート不明。ご確認ください。"

/** What is said under the terms where they point to a rate: `4円コーナーとして記録します。`. */
const recordedAs = (tier: string): string => `${tier}コーナーとして記録します。`

/** What a corner that takes a fee on a replay usually takes, to start from: 23 paid out for 25 off the savings. */
const USUAL_FEE = { replayPaidOut: "23", replayDeducted: "25" } as const

/**
 * The form with a replay said to take a fee or none: the counts are what
 * says it, so the switch writes them — the same count twice for none, the
 * usual pair for a fee — and they are typed over like any others.
 */
const withReplayFee = (form: TermsForm, fee: "none" | "charged"): TermsForm => {
  const paidOut = form.replayPaidOut === "" ? USUAL_FEE.replayPaidOut : form.replayPaidOut
  return fee === "charged" ? { ...form, ...USUAL_FEE } : { ...form, replayPaidOut: paidOut, replayDeducted: paidOut }
}

/**
 * The corner's pachislot terms: what renting costs, what exchanging pays, and
 * what a replay takes, with the rate they come to. A replay is first only
 * asked about — a fee or none — since few corners take one; said to take
 * one, the question gives its place to the replay's two counts and a cross,
 * which says none again and brings the question back. The rental and the
 * exchange keep one half of the width and the replay the other, whichever
 * of the two it shows. Under them, beside the rate they come to, is the
 * exchange fee calculator, for a broker that pays less than the board.
 */
export function Terms(props: {
  readonly form: TermsForm
  readonly invalid: readonly TermsField[]
  readonly onChange: (form: TermsForm) => void
  readonly onFocus: () => void
  /** Where to report the chosen parlor's rates, where its corner's are not wholly reported. */
  readonly asking: string | undefined
  /** What players report otherwise of the corner than when it was last used, and the press that puts it in. */
  readonly moved: ReportMoved | undefined
  readonly onApplyMoved: () => void
  /** The chosen parlor's corners to put into the terms instead, each a press; none where reports give none. */
  readonly corners: readonly MenuChoice[]
}): JSX.Element {
  /** Whether the replay's counts are set out to stay: asked for, or typed into once they were there — so they stay out even at the moment the two read the same. */
  const [setOut, setSetOut] = createSignal(replayFeeOf(props.form) === "charged")
  const counted = (): boolean => setOut() || replayFeeOf(props.form) === "charged"
  const change = (field: TermsField, text: string): void => {
    setSetOut(counted())
    props.onChange({ ...props.form, [field]: text })
  }
  const sayFee = (fee: "none" | "charged"): void => {
    setSetOut(fee === "charged")
    props.onChange(withReplayFee(props.form, fee))
  }
  const tier = (): string | undefined => {
    const read = readTerms(props.form, "pachislot")
    return read.ok ? tierOf("pachislot", read.value) : undefined
  }
  return (
    <div class="grid grid-cols-1 gap-x-2 @roomy:grid-cols-2">
      <div class="flex flex-col gap-2">
        <div class="grid grid-cols-2 items-end gap-x-1.5">
          <div class="grid grid-cols-[minmax(0,9fr)_minmax(0,11fr)] gap-x-1.5">
            <TermField label="貸枚(千円)" field="rentalTokens" suffix="枚" form={props.form} invalid={props.invalid} onChange={change} onFocus={props.onFocus} />
            <TermField label="交換(100円)" field="exchange" suffix="枚" inputMode="decimal" form={props.form} invalid={props.invalid} onChange={change} onFocus={props.onFocus} />
          </div>
          <Show
            when={counted()}
            fallback={
              <div class="flex flex-col gap-1.5">
                <span class={TERM_NAME}>再プレイ手数料</span>
                <ToggleGroup
                  value="none"
                  onChange={(value: string | null) => {
                    if (value === "charged") sayFee("charged")
                  }}
                  aria-label="再プレイ手数料"
                >
                  <ToggleGroupItem value="none">なし</ToggleGroupItem>
                  <ToggleGroupItem value="charged">あり</ToggleGroupItem>
                </ToggleGroup>
              </div>
            }
          >
            <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-x-1">
              <TermField label="再プレイ払出" field="replayPaidOut" suffix="枚" form={props.form} invalid={props.invalid} onChange={change} onFocus={props.onFocus} />
              <TermField label="再プレイ減数" field="replayDeducted" suffix="枚" form={props.form} invalid={props.invalid} onChange={change} onFocus={props.onFocus} />
              <button type="button" onClick={() => sayFee("none")} class="flex h-10 w-5 items-center justify-center rounded-[3px] text-text-secondary hover:bg-surface-3 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring [&_svg]:size-4">
                <CloseIcon label="再プレイ手数料をなしにする" />
              </button>
            </div>
          </Show>
        </div>
        <div class="flex min-h-4 flex-col items-start gap-2">
          <Show when={replayPaysMoreThanItTakes(props.form)}>
            <CautionNote hint="再プレイは、払い出す枚数と同じか、それより多い数を貯枚から引くのがふつうです。払出と減数が逆になっていないか確かめてください。このままでも記録できます。">再プレイ払出が減数より多くなっています。ご確認ください。</CautionNote>
          </Show>
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <div class="grid items-center [&>*]:col-start-1 [&>*]:row-start-1">
              <div aria-hidden="true" class="invisible flex items-center gap-x-2">
                <span class="text-xs font-semibold">{RATE_UNKNOWN}</span>
                <Show when={props.corners.length > 0}>
                  <ChangeMenuButton label="変更" choices={props.corners} />
                </Show>
              </div>
              <div aria-hidden="true" class="invisible flex items-center gap-x-2">
                <span class="text-xs">{recordedAs(REPORTED_TIER.pachislot)}</span>
                <Show when={props.corners.length > 0}>
                  <ChangeMenuButton label="変更" choices={props.corners} />
                </Show>
              </div>
              <div class="flex items-center gap-x-2">
                <Show when={tier()} keyed>
                  {(found) => (
                    <Show when={found === UNKNOWN_TIER} fallback={<p class="text-xs text-text-muted">{recordedAs(found)}</p>}>
                      <CautionNote hint="貸枚は1,000円あたり、交換は100円あたりの枚数に換算して入力してください。このままでも記録できます。">{RATE_UNKNOWN}</CautionNote>
                    </Show>
                  )}
                </Show>
                <Show when={props.corners.length > 0}>
                  <ChangeMenuButton label="変更" choices={props.corners} />
                </Show>
              </div>
            </div>
            <ExchangeFeeCalculator exchange={props.form.exchange} onEnter={(exchange) => change("exchange", exchange)} />
          </div>
          <ReportMovedNote gameKind="pachislot" moved={props.moved} onApply={props.onApplyMoved} />
          <Show when={props.asking} keyed>
            {(address) => (
              <a href={address} onClick={(event) => stayWhileOffline(event, SURVEY_OFFLINE)} class="animate-[emerge_1.6s_ease-out] text-xs text-text-secondary underline underline-offset-2 hover:text-text-primary">
                {RATE_REQUEST}
              </a>
            )}
          </Show>
        </div>
      </div>
    </div>
  )
}
