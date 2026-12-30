import { createSignal, Show, type JSX } from "solid-js"

import type { PlayGameKind } from "../../../core/play/play"
import { Button } from "../../primitives/button"
import { DetailButton } from "../../primitives/detail-button"
import { ChipButton } from "../../primitives/chip-button"
import { Unfolding } from "../../primitives/unfolding"
import { exchangeLessFeeTyped, USUAL_EXCHANGE_FEE } from "../live/start-terms"
import { retypedKeepingSign, typedNegative, unsignedOf } from "../../primitives/flipped-sign"
import { SignFlip } from "../../primitives/sign-flip"
import { CloseIcon, ScaleIcon } from "../../primitives/icons"
import { createNudge, type Nudge } from "../../primitives/nudge"
import { TextField } from "../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../primitives/toggle-group"
import { OUTLAY_LIKELY } from "../../wording/fields"
import type { YenTallyEditing } from "./yen-tally-editing"
import { returnedOf, yenSidesOf, type YenSides } from "./yen-tally-form"
import { isNegative, isZero, toPlainString, type Decimal } from "../../../core/decimal/decimal"
import { actualLook } from "../../theme/emphasis"
import { amountText, formatYen } from "../../wording/numbers"
import { useApp } from "../../context"
import { seal } from "../../../mummer"
import { HALF_ON_A_WIDE_SCREEN } from "./half-width"

/** Whether a signed count typed is a rise: some count other than none, with no minus before it. */
const risen = (typed: string | undefined): boolean => ((plain) => plain !== "" && !typedNegative(plain) && /[1-9１-９]/.test(plain))((typed ?? "").trim())

/** The sign drawn before a signed count's field, outside what is typed: a minus once it falls, a plus once it rises. */
const signShownOf = (typed: string | undefined): { readonly prefix?: string } =>
  typedNegative(typed ?? "") ? { prefix: "−" } : risen(typed) ? { prefix: "+" } : {}

/**
 * Savings drawn on, or how far they rose or fell, none (なし) until said: a
 * toggle, and once said, the count — with a sign before it where it may
 * fall (`signed`), drawn beside the digits as a plus or a minus and never
 * among them, so that the field selected whole on a tap and typed over
 * keeps its sign — and a cross that
 * says none again and empties it. What
 * does not read is marked red, with no words under it to push the row
 * apart, as the other narrow fields of signed figures are. Its
 * name is drawn on one line over all three, never wrapped into the narrow
 * field alone. What the cross empties is held while the screen is open, and
 * あり brings it back: a cross brushed by mistake loses nothing.
 */
function SavingsCell(props: { readonly label: string; readonly unit: string; readonly value: string | undefined; readonly onChange: (value: string | undefined) => void; readonly invalid: boolean; readonly signed?: boolean }): JSX.Element {
  const [setAside, setSetAside] = createSignal("")
  const clear = (): void => {
    setSetAside(props.value ?? "")
    props.onChange(undefined)
  }
  return (
    <Show
      when={props.value !== undefined}
      fallback={
        <div class="flex flex-col gap-1.5">
          <span class="whitespace-nowrap text-xs font-bold uppercase tracking-wide text-text-secondary">{props.label}</span>
          <ToggleGroup
            value="none"
            onChange={(value: string | null) => {
              if (value === "some") props.onChange(setAside())
            }}
            aria-label={props.label}
          >
            <ToggleGroupItem value="none">なし</ToggleGroupItem>
            <ToggleGroupItem value="some">あり</ToggleGroupItem>
          </ToggleGroup>
        </div>
      }
    >
      <div class="flex flex-col gap-1.5">
        <span aria-hidden="true" class="whitespace-nowrap text-xs font-bold uppercase tracking-wide text-text-secondary">{props.label}</span>
        <div class="flex items-start gap-x-0.5">
          <Show when={props.signed === true}>
            <SignFlip value={props.value ?? ""} onChange={props.onChange} label={`${props.label}の符号を切り替える`} />
          </Show>
          <div class="min-w-0 flex-1">
            <Show
              when={props.signed === true}
              fallback={<TextField label={props.label} value={props.value ?? ""} onChange={props.onChange} inputMode="numeric" suffix={props.unit} invalid={props.invalid} compact labelHidden />}
            >
              <TextField
                label={props.label}
                value={unsignedOf(props.value ?? "")}
                onChange={(typed) => props.onChange(retypedKeepingSign(props.value ?? "", typed))}
                inputMode="numeric"
                suffix={props.unit}
                {...signShownOf(props.value)}
                invalid={props.invalid}
                compact
                labelHidden
              />
            </Show>
          </div>
          <button type="button" onClick={clear} class="flex h-10 w-5 items-center justify-center self-start rounded-[3px] text-text-secondary hover:bg-surface-3 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring [&_svg]:size-4">
            <CloseIcon label={`${props.label}をなしにする`} />
          </button>
        </div>
      </div>
    </Show>
  )
}

/**
 * A broker's fee allowed for in the exchange: opened by its chip under the
 * exchange, the fee unfolds beneath it, 2% to start, with the exchange less
 * the fee under it, put in place of the exchange by 上書き, which folds the
 * fee away again and leaves the rate open, so that the exchange is seen to
 * change.
 */
function FeeAllowance(props: { readonly gameKind: PlayGameKind; readonly exchange: string; readonly unit: string; readonly onEnter: (exchange: string) => void; readonly exchangeNudge: Nudge }): JSX.Element {
  const [open, setOpen] = createSignal(false)
  const [fee, setFee] = createSignal(USUAL_EXCHANGE_FEE)
  const feeNudge = createNudge()
  const less = (): ReturnType<typeof exchangeLessFeeTyped> => exchangeLessFeeTyped({ exchange: props.exchange, fee: fee() }, props.gameKind)
  const enter = (): void => {
    const found = less()
    if (found.ok) {
      props.onEnter(found.value)
      setOpen(false)
      return
    }
    if (found.error.includes("exchange")) props.exchangeNudge.nudge()
    if (found.error.includes("fee")) feeNudge.nudge()
  }
  return (
    <div class="col-span-2 flex flex-col gap-2">
      <div class="flex justify-end">
        <ChipButton label="交換手数料を加算" pressed={open()} onPress={() => setOpen((was) => !was)} />
      </div>
      <Unfolding open={open()} gap="-mt-2">
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <div class="col-start-2">
            <TextField label="手数料" value={fee()} onChange={setFee} inputMode="decimal" suffix="%" invalid={feeNudge.red()} onFocus={feeNudge.settle} compact />
          </div>
          <div class="col-span-2 flex items-center justify-end gap-2">
            <p class="tabular-nums text-sm text-text-primary">
              <span class="text-xs text-text-secondary">手数料込み </span>
              {((found) => (found.ok ? found.value : "--"))(less())}
              {props.unit}
            </p>
            <Button size="small" onClick={enter}>
              上書き
            </Button>
          </div>
        </div>
      </Unfolding>
    </div>
  )
}

/** The rate savings are weighed at: the rental and the exchange, shared with 条件, and a broker's fee allowed for in the exchange. */
function RateButton(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  const pachinko = (): boolean => editing.form().gameKind === "pachinko"
  const exchangeNudge = createNudge()
  const exchange = (): string => (pachinko() ? editing.form().weighingTerms.exchangedPerHundred : editing.form().medalTerms.exchangedPerHundred)
  const enterExchange = (exchangedPerHundred: string): void =>
    pachinko() ? editing.set("weighingTerms")({ ...editing.form().weighingTerms, exchangedPerHundred }) : editing.set("medalTerms")({ ...editing.form().medalTerms, exchangedPerHundred })
  return (
    <DetailButton label="レート" says="レート設定（貸玉と交換）" face={<ScaleIcon />} marked={false} invalid={false} placement="bottom-end" fitted>
      <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
        <Show
          when={pachinko()}
          fallback={
            <>
              <TextField label="貸枚(千円)" value={editing.form().medalTerms.rentedPerThousand} onChange={(rentedPerThousand) => editing.set("medalTerms")({ ...editing.form().medalTerms, rentedPerThousand })} inputMode="numeric" suffix="枚" compact />
              <TextField label="交換(100円)" value={editing.form().medalTerms.exchangedPerHundred} onChange={enterExchange} inputMode="decimal" suffix="枚" invalid={exchangeNudge.red()} onFocus={exchangeNudge.settle} compact />
            </>
          }
        >
          <TextField label="貸玉(千円)" value={editing.form().weighingTerms.rentedPerThousand} onChange={(rentedPerThousand) => editing.set("weighingTerms")({ ...editing.form().weighingTerms, rentedPerThousand })} inputMode="numeric" suffix="玉" compact />
          <TextField label="交換(100円)" value={editing.form().weighingTerms.exchangedPerHundred} onChange={enterExchange} inputMode="decimal" suffix="玉" invalid={exchangeNudge.red()} onFocus={exchangeNudge.settle} compact />
        </Show>
        <FeeAllowance gameKind={editing.form().gameKind} exchange={exchange()} unit={pachinko() ? "玉" : "枚"} onEnter={enterExchange} exchangeNudge={exchangeNudge} />
      </div>
    </DetailButton>
  )
}

/** What a tally typed comes to with its savings, part by part in the order they are typed, each in yen: what went in and the savings drawn on taken off, what came back added, and the savings put in added or those redeemed taken off. */
const partsText = (sides: YenSides): string =>
  [
    `−${formatYen(seal.tally(sides.outlay))}`,
    ...(isZero(sides.drawn) ? [] : [`− ${formatYen(seal.tally(sides.drawn))}`]),
    `+ ${formatYen(seal.tally(sides.takings))}`,
    ...(isZero(sides.deposited) ? [] : [`+ ${formatYen(seal.tally(sides.deposited))}`]),
    ...(isZero(sides.redeemed) ? [] : [`− ${formatYen(seal.tally(sides.redeemed))}`]),
  ].join(" ")

/**
 * What is said above the two sides to a person typing one machine of a day
 * after another, tokens carried on between them: that the day's other
 * tallies left savings this one has not taken back, or that something came
 * back of nothing. Either way the difference goes in the savings change.
 * Nothing is filled in for them: only they know what went where.
 */
function CarriedTokensNote(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const app = useApp()
  const editing = props.editing
  const pachislot = (): boolean => editing.form().gameKind === "pachislot"
  const savings = (): string => (pachislot() ? "貯メダル" : "貯玉")
  const hand = (): string => (pachislot() ? "持ちメダル" : "持玉")
  const unit = (): string => (pachislot() ? "枚" : "玉")
  const day = (): string => `${editing.form().date === app.services.businessDay() ? "本日" : "この日"}${editing.atParlor() ? "この店で" : ""}`
  const leftText = (left: Decimal): string => `${day()}、${savings()}の増加が ${amountText(seal.savings(Number(toPlainString(left))))}${unit()} あります。${hand()}を移したなら、${savings()}の増減は差で入れてください。`
  return (
    <Show when={editing.savingsLeftOver()} fallback={<Show when={editing.cameOfNothing()}><p class="col-span-3 text-xs text-warning">投資がないのに回収があります。前の台から{hand()}を移したなら、移した数を引いた差だけを{savings()}の増減に入れてください。</p></Show>}>
      {(left) => <p class="col-span-3 text-xs text-warning">{leftText(left())}</p>}
    </Show>
  )
}

/**
 * The two sides of a tally in yen with the savings beside them — the cash
 * put in beside the savings drawn on to play, and the special prizes taken
 * home beside how far the savings rose or fell, a fall being savings
 * redeemed among those prizes — the rate the savings are weighed at and the
 * note's button at the ends, and what it all comes to under them: its parts
 * in yen, where savings are typed, and a word where what came back falls
 * below nothing.
 */
export function SidesFields(props: { readonly editing: YenTallyEditing; readonly notes: JSX.Element }): JSX.Element {
  const editing = props.editing
  const pachislot = (): boolean => editing.form().gameKind === "pachislot"
  const unit = (): string => (pachislot() ? "枚" : "玉")
  const savings = (): string => (pachislot() ? "貯メダル" : "貯玉")
  const parts = (): string | undefined => ((sides) => (sides === undefined || (isZero(sides.drawn) && isZero(sides.deposited) && isZero(sides.redeemed)) ? undefined : partsText(sides)))(yenSidesOf(editing.form()))
  /** Whether what came back falls below nothing: savings said to be redeemed that the takings do not hold. */
  const returnedShort = (): boolean => ((sides) => sides !== undefined && isNegative(returnedOf(sides)))(yenSidesOf(editing.form()))
  return (
    <div class={`grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-x-3 gap-y-3 ${HALF_ON_A_WIDE_SCREEN}`}>
      <CarriedTokensNote editing={editing} />
      <TextField
        label="投資額"
        value={editing.form().outlay}
        onChange={editing.set("outlay")}
        inputMode="decimal"
        suffix="円"
        error={editing.problemOf("outlay")}
        invalid={editing.nudged("outlay") || editing.lacked("outlay")}
        onFocus={() => {
          editing.nudge.settle()
          editing.weighNudge.settle()
        }}
        required
      />
      <SavingsCell label={`${savings()}利用`} unit={unit()} value={editing.form().savingsDrawn} onChange={editing.set("savingsDrawn")} invalid={editing.problemAt("savings-drawn") !== undefined} />
      <RateButton editing={editing} />
      <TextField label="回収額" aside="（特殊景品額）" value={editing.form().takings} onChange={editing.set("takings")} inputMode="decimal" suffix="円" error={editing.problemOf("takings")} invalid={editing.nudged("takings")} onFocus={editing.nudge.settle} />
      <SavingsCell label={`${savings()}の増減`} unit={unit()} value={editing.form().savingsChange} onChange={editing.set("savingsChange")} invalid={editing.problemAt("savings-deposited") !== undefined} signed />
      {props.notes}
      <p class="col-span-3 -mt-1.5 text-xs text-text-secondary">
        収支{" "}
        <output class={`font-bold tabular-nums ${((tone) => (tone === undefined ? "text-text-muted" : actualLook(tone)))(editing.resultTone())}`}>
          {editing.resultText()}
        </output>
        <Show when={parts()}>{(text) => <span class="tabular-nums"> ＝ {text()}</span>}</Show>
      </p>
      <Show when={editing.outlayLikely()}>
        <p class="col-span-3 -mt-2 text-xs text-text-muted">{OUTLAY_LIKELY}</p>
      </Show>
      <Show when={returnedShort()}>
        <p class="col-span-3 -mt-2 text-xs text-warning">回収額が、替えた{savings()}より少なくなっています。前からの{savings()}を替えた分も回収額に入れてください。</p>
      </Show>
    </div>
  )
}
