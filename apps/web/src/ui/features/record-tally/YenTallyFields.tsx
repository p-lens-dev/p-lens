import { createSignal, For, Index, Show, type JSX } from "solid-js"

import { identityKey } from "../../../core/parlor/parlor"
import * as Pachislot from "../../../core/pachislot"
import type { PlayGameKind } from "../../../core/play/play"
import { Button } from "../../primitives/button"
import { Combobox } from "../../primitives/combobox"
import { DetailButton } from "../../primitives/detail-button"
import { ChipButton } from "../../primitives/chip-button"
import { Unfolding } from "../../primitives/unfolding"
import { exchangeLessFeeTyped, USUAL_EXCHANGE_FEE } from "../live/start-terms"
import { minusShownOf, retypedKeepingSign, typedNegative, unsignedOf } from "../../primitives/flipped-sign"
import { SignFlip } from "../../primitives/sign-flip"
import { CloseIcon, PlusIcon, InfoMarkIcon, ScaleIcon, TrashIcon } from "../../primitives/icons"
import { createNudge, redText, type Nudge } from "../../primitives/nudge"
import { Select } from "../../primitives/select"
import { TextField } from "../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../primitives/toggle-group"
import { describeError } from "../../wording/errors"
import { OUTLAY_LIKELY } from "../../wording/fields"
import * as PachinkoWording from "../../wording/pachinko/inference"
import { leaveFor, stayWhileOffline } from "../../primitives/leaving"
import { InlineNumberInput } from "../../primitives/inline-number-input"
import { locateFailedText, PARLOR_DETAIL_OFFLINE, parlorChoiceText, SHOW_LISTED_PARLOR, SUBMIT_PARLOR, SURVEY_OFFLINE, TYPED_PARLOR_REFUSED } from "../../wording/parlor"
import * as PachinkoViews from "../pachinko"
import * as PachislotViews from "../pachislot"
import * as PachislotWording from "../../wording/pachislot/inference"
import { SETTING_CHANGE, SETTING_CHANGE_ASIDE, SETTING_CHANGE_TEXT } from "../../wording/pachislot/setting-change"
import { triggerWordsOf } from "../../wording/pachislot/trigger"
import type { SubmitWords } from "./form"
import { ReportMovedNote } from "../parlor-offers/ReportMovedNote"
import type { YenTallyEditing } from "./yen-tally-editing"
import { ChosenMachineField, type MachineChoosing } from "./MachineChoosing"
import { HOUR_CHOICES, hoursOfMinutes, MINUTE_CHOICES, minutesToldIn, NEW_AT_WON, returnedOf, savingsTypedAny, yenSidesOf, type AtHistoryForm, type AtWonForm, type YenSides } from "./yen-tally-form"
import { isNegative, isZero, toPlainString, type Decimal } from "../../../core/decimal/decimal"
import { amountText, formatYen } from "../../wording/numbers"
import { useApp } from "../../context"
import { seal } from "../../../mummer"
import { Unhatched } from "../../../unhatched-egg"
import { cabinetFieldMasked } from "../../wording/cabinet"
import { JournalText } from "../mummer/JournalText"
import { ALL_PARLORS_FOUND_UP_TO } from "../../../core/parlor/search"

const ROUND_BUTTON = "mb-1 flex size-8 shrink-0 items-center justify-center rounded-full border-[1.333px] border-current text-text-secondary hover:text-text-primary [&_svg]:size-4"

/** What a form's rows are kept to on a screen with room: half the form's width, as a play started live gives its parlor — a name, or a pair of sums with what they come to under them, being read better short of a whole row. */
export const HALF_ON_A_WIDE_SCREEN = "@roomy:w-[calc(50%-0.25rem)]"

const isGameKind = (value: string | null): value is PlayGameKind => value === "pachinko" || value === "pachislot"

/** The day a play is said to have been played, and how long it lasted, in hours and five minutes. */
export function DayAndHours(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <div class="flex items-end gap-3">
      <div class="w-40">
        <TextField label="日付" type="date" value={editing.form().date} onChange={editing.set("date")} error={editing.problemOf("date")}
          invalid={editing.nudged("date")}
          onFocus={editing.nudge.settle} required />
      </div>
      <div class="flex items-end gap-1">
        <div class="w-[5.25rem]">
          <Select
            label="稼働時間"
            options={HOUR_CHOICES.map((hours) => ({ value: String(hours), label: `${hours}時間` }))}
            value={((minutes) => (minutes === undefined ? undefined : String(Math.floor(minutes / 60))))(minutesToldIn(editing.form()))}
            onChange={(hours) => editing.set("hours")(hoursOfMinutes(Number(hours) * 60 + ((minutesToldIn(editing.form()) ?? 0) % 60)))}
            placeholder="-時間"
            invalid={editing.lacked("hours")}
            onFocus={editing.weighNudge.settle}
          />
        </div>
        <div class="w-[4.5rem]">
          <Select
            label="稼働時間の分"
            labelHidden
            options={MINUTE_CHOICES.map((minutes) => ({ value: String(minutes), label: `${minutes}分` }))}
            value={((minutes) => (minutes === undefined ? undefined : String(minutes % 60)))(minutesToldIn(editing.form()))}
            onChange={(minutes) => editing.set("hours")(hoursOfMinutes(Math.floor((minutesToldIn(editing.form()) ?? 0) / 60) * 60 + Number(minutes)))}
            placeholder="-分"
            invalid={editing.lacked("hours")}
            onFocus={editing.weighNudge.settle}
          />
        </div>
      </div>
    </div>
  )
}

/** The parlor a play was at, chosen and never typed, with the way to submit one the list lacks. */
export function ParlorField(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  const [searching, setSearching] = createSignal(false)
  /** A typed name is refused once the field is left with it, and not while it is still a search. */
  const refused = (): boolean => editing.typedOnly() && !searching()
  return (
    <div class={`flex flex-col gap-1.5 ${HALF_ON_A_WIDE_SCREEN}`}>
      <div class="flex min-w-0 items-end gap-2">
        <div class="min-w-0 flex-1">
          <Combobox
            label="店舗"
            placeholder="指定しない"
            options={editing.offers().map((offer) => ({ value: identityKey(offer.parlor.identity), label: parlorChoiceText(seal.parlor(offer.name)), note: offer.note, foundFirst: offer.foundFirst }))}
            value={editing.form().parlorKey === "" ? undefined : editing.form().parlorKey}
            onChange={(key) => editing.chooseParlor(key ?? "")}
            allFoundUpTo={ALL_PARLORS_FOUND_UP_TO}
            matches={(key, typed) => editing.offerOf().get(key)?.matches(typed) ?? false}
            invalid={refused() || editing.nudged("parlor")}
            onFocus={editing.parlorFocused}
            onTyped={editing.setParlorTyped}
            onSearching={setSearching}
          />
        </div>
        <Show
          when={editing.lookingUp()}
          keyed
          fallback={
            <button type="button" aria-label={SUBMIT_PARLOR} title={SUBMIT_PARLOR} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => editing.submitParlor()} class={ROUND_BUTTON}>
              <PlusIcon />
            </button>
          }
        >
          {(address) => (
            <button type="button" aria-label={SHOW_LISTED_PARLOR} title={SHOW_LISTED_PARLOR} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => leaveFor(address, PARLOR_DETAIL_OFFLINE)} class={ROUND_BUTTON}>
              <InfoMarkIcon />
            </button>
          )}
        </Show>
      </div>
      <ReportMovedNote gameKind={editing.form().gameKind} moved={editing.reportMoved()} onApply={editing.applyReportMoved} />
      <Show when={editing.locateFailure()} keyed>
        {(error) => <p class="text-xs text-text-muted">{locateFailedText(error)}</p>}
      </Show>
      <Show when={editing.locating()} keyed>
        {(address) => (
          <a href={address} onClick={(event) => stayWhileOffline(event, SURVEY_OFFLINE)} class="animate-[emerge_1.6s_ease-out] text-xs text-text-secondary underline underline-offset-2 hover:text-text-primary">
            {editing.locateRequest()}
          </a>
        )}
      </Show>
      <Show when={refused()}>
        <p role="alert" class="text-xs text-negative">
          {TYPED_PARLOR_REFUSED}
        </p>
      </Show>
    </div>
  )
}

/** Which game a play was, pachinko or pachislot, whose catalog its machine is chosen from: a small toggle over the machine, with no name over it. */
export function GameKindField(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <ToggleGroup
      value={editing.form().gameKind}
      onChange={(value: string | null) => {
        if (isGameKind(value) && value !== editing.form().gameKind) editing.switchGame(value)
      }}
      aria-label="種別"
      class="p-0.5"
    >
      <ToggleGroupItem value="pachinko" class="h-6 px-2 text-xs">パチンコ</ToggleGroupItem>
      <ToggleGroupItem value="pachislot" class="h-6 px-2 text-xs">スロット</ToggleGroupItem>
    </ToggleGroup>
  )
}

/** The cabinet's number, typed where it stands beside the machine's name: pressed, it takes the keyboard at once. */
function CabinetNumberInput(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <div class="flex h-6 shrink-0 items-center gap-1 text-xs font-bold text-text-primary">
      <InlineNumberInput label="台番号" value={editing.form().cabinetNumber} onInput={editing.set("cabinetNumber")} masked={cabinetFieldMasked(seal.cabinet(editing.form().cabinetNumber))} />
      番台
    </div>
  )
}

/**
 * The machine a play was on, one of the catalog's of its game or none, with
 * its cabinet's number beside it: chosen on the machine search a step below
 * the form, which knows the game chosen.
 */
export function MachineField(props: { readonly editing: YenTallyEditing; readonly choosing: MachineChoosing }): JSX.Element {
  const editing = props.editing
  return (
    <div class={HALF_ON_A_WIDE_SCREEN}>
      <ChosenMachineField
        machine={editing.form().machine}
        placeholder="指定しない"
        invalid={editing.lacked("machine")}
        choosing={props.choosing}
        onFocus={() => {
          editing.nudge.settle()
          editing.weighNudge.settle()
        }}
        onClear={() => editing.set("machine")("")}
        beside={<CabinetNumberInput editing={editing} />}
      />
    </div>
  )
}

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
        <output class="font-bold tabular-nums" classList={{ "text-positive": editing.resultTone() === "positive", "text-negative": editing.resultTone() === "negative", "text-text-primary": editing.resultTone() === "neutral", "text-text-muted": editing.resultTone() === undefined }}>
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

/** The theoretical value a person may type in, beside what an inference of it is read from. */
function TheoreticalValueButton(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <DetailButton
      label="期待値"
      says={editing.form().theoreticalValue.trim() === "" ? "期待値を入力する" : `期待値 ${editing.form().theoreticalValue.trim()}円`}
      marked={editing.form().theoreticalValue.trim() !== ""}
      invalid={editing.problemAt("theoretical-value") !== undefined || editing.lacked("theoretical")}
      tone="semipro"
      placement="bottom-end"
      onOpen={editing.weighNudge.settle}
    >
      <SignFlip value={editing.form().theoreticalValue} onChange={editing.set("theoreticalValue")} label="期待値の符号を切り替える" />
      <div class="min-w-0 flex-1">
        <TextField label="期待値" value={unsignedOf(editing.form().theoreticalValue)} onChange={(typed) => editing.set("theoreticalValue")(retypedKeepingSign(editing.form().theoreticalValue, typed))} {...minusShownOf(editing.form().theoreticalValue)} inputMode="decimal" suffix="円" invalid={editing.problemAt("theoretical-value") !== undefined} onFocus={editing.nudge.settle} compact />
      </div>
    </DetailButton>
  )
}

/** What a pachinko play is weighed on beside its form: the jackpots, and the balls its corner rents for ¥1,000 and exchanges for ¥100. */
function WeighingTermsButton(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <DetailButton
      label="条件"
      says="推定の条件（大当り回数・貸玉と交換率）"
      marked={editing.weighingSet()}
      invalid={editing.problemAt("jackpots") !== undefined || editing.lacked("terms")}
      beckoning={editing.jackpotsAsked()}
      glimmering={editing.jackpotsWouldSharpen()}
      placement="bottom-end"
      fitted
    >
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <TextField label="大当り回数" value={editing.form().jackpots} onChange={editing.set("jackpots")} inputMode="numeric" suffix="回" invalid={editing.problemAt("jackpots") !== undefined} onFocus={editing.nudge.settle} compact />
        </div>
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <TextField label="貸玉(千円)" value={editing.form().weighingTerms.rentedPerThousand} onChange={(rentedPerThousand) => editing.set("weighingTerms")({ ...editing.form().weighingTerms, rentedPerThousand })} inputMode="numeric" suffix="玉" invalid={editing.lacked("terms")} onFocus={editing.weighNudge.settle} compact />
          <TextField label="交換(100円)" value={editing.form().weighingTerms.exchangedPerHundred} onChange={(exchangedPerHundred) => editing.set("weighingTerms")({ ...editing.form().weighingTerms, exchangedPerHundred })} inputMode="decimal" suffix="玉" invalid={editing.lacked("terms")} onFocus={editing.weighNudge.settle} compact />
        </div>
      </div>
    </DetailButton>
  )
}

/** An AT machine's history as its data counter gives it: the games since the last AT when sat down at, whether the settings were changed before then, each AT won in order — its games, and the CZs missed on the way where the machine has them — and the games since the last when play stopped. */
function AtHistoryFields(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  const history = () => editing.form().atHistory
  const put = (change: Partial<AtHistoryForm>): void => editing.set("atHistory")({ ...history(), ...change })
  const putAt = (index: number, change: Partial<AtWonForm>): void => put({ ats: history().ats.map((at, place) => (place === index ? { ...at, ...change } : at)) })
  const cz = (): boolean => ((found) => found?.type === "inferable" && found.formula.normalized.atRules?.trigger !== undefined)(editing.inferable())
  const trigger = () => ((found) => triggerWordsOf(found?.type === "inferable" ? found.formula.normalized : undefined))(editing.inferable())
  return (
    <>
      <p class="text-xs text-text-muted">データカウンターの履歴</p>
      <div class="flex flex-col gap-1.5">
        <span class="text-xs text-text-muted">着席前の{SETTING_CHANGE}</span>
        <ToggleGroup class="flex-nowrap gap-0" value={history().settingChange} onChange={(value: string | null) => ((said) => said !== undefined && put({ settingChange: said }))(Pachislot.settingChangeOf(value))} aria-label={`着席前の${SETTING_CHANGE}`}>
          <For each={Pachislot.SETTING_CHANGES}>{(change) => <ToggleGroupItem value={change} class="px-1.5 max-[22rem]:px-1 @roomy:px-2.5">{SETTING_CHANGE_TEXT[change]}<span class="text-[0.625rem] @roomy:text-xs">{SETTING_CHANGE_ASIDE[change]}</span></ToggleGroupItem>}</For>
        </ToggleGroup>
      </div>
      <TextField label="着席時のAT間ゲーム数" value={history().sinceAt} onChange={(sinceAt) => put({ sinceAt })} inputMode="numeric" suffix="G" invalid={editing.lacked("counter")} onFocus={editing.weighNudge.settle} compact />
      <Index each={history().ats}>
        {(at, index) => (
          <div class="flex flex-col gap-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-text-secondary">{index + 1}回目のAT</span>
              <button type="button" aria-label={`${index + 1}回目のATを消す`} title="消す" onClick={() => put({ ats: history().ats.filter((_, place) => place !== index) })} class="flex size-7 shrink-0 items-center justify-center rounded-[3px] text-text-muted hover:bg-surface-3 hover:text-text-primary [&_svg]:size-4">
                <TrashIcon />
              </button>
            </div>
            <div class="grid gap-2" classList={{ "grid-cols-2": cz(), "grid-cols-1": !cz() }}>
              <TextField label="ゲーム数" value={at().games} onChange={(games) => putAt(index, { games })} inputMode="numeric" suffix="G" onFocus={editing.weighNudge.settle} compact />
              <Show when={cz()}>
                <TextField label={`${trigger().name}スルー`} value={at().misses} onChange={(misses) => putAt(index, { misses })} inputMode="numeric" suffix="回" onFocus={editing.weighNudge.settle} compact />
              </Show>
            </div>
          </div>
        )}
      </Index>
      <div class="flex justify-end">
        <Button type="button" variant="outline" size="small" onClick={() => put({ ats: [...history().ats, NEW_AT_WON] })}>
          <PlusIcon />
          ATを足す
        </Button>
      </div>
      <TextField label="最後のATからのゲーム数" value={history().since} onChange={(since) => put({ since })} inputMode="numeric" suffix="G" onFocus={editing.weighNudge.settle} compact />
    </>
  )
}

/** What a pachislot play's setting level is read from beside its form: a bonus machine's data counter at the finish, or an AT machine's history, and the rental and exchange of its corner. */
function CounterButton(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <DetailButton
      label="条件"
      says="推定の条件（データカウンターとレート・交換率）"
      marked={editing.counterSet()}
      invalid={editing.lacked("counter") || editing.lacked("terms")}
      glimmering={editing.missesWouldSharpen()}
      placement="bottom-end"
      fitted
      onOpen={editing.weighNudge.settle}
    >
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <Show when={!editing.atMachine()} fallback={<AtHistoryFields editing={editing} />}>
        <p class="text-xs text-text-muted">遊技終了時のデータカウンター</p>
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <TextField label="総ゲーム数" value={editing.form().counterGames} onChange={editing.set("counterGames")} inputMode="numeric" suffix="G" invalid={editing.lacked("counter")} onFocus={editing.weighNudge.settle} compact />
          <Index each={editing.counterBonuses()}>
            {(bonus) => (
              <TextField
                label={bonus().label}
                value={editing.form().counterBonuses[bonus().id] ?? ""}
                onChange={(count) => editing.set("counterBonuses")({ ...editing.form().counterBonuses, [bonus().id]: count })}
                inputMode="numeric"
                suffix="回"
                onFocus={editing.weighNudge.settle}
                compact
              />
            )}
          </Index>
        </div>
        </Show>
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <TextField label="貸枚(千円)" value={editing.form().medalTerms.rentedPerThousand} onChange={(rentedPerThousand) => editing.set("medalTerms")({ ...editing.form().medalTerms, rentedPerThousand })} inputMode="numeric" suffix="枚" invalid={editing.lacked("terms")} onFocus={editing.weighNudge.settle} compact />
          <TextField label="交換(100円)" value={editing.form().medalTerms.exchangedPerHundred} onChange={(exchangedPerHundred) => editing.set("medalTerms")({ ...editing.form().medalTerms, exchangedPerHundred })} inputMode="decimal" suffix="枚" invalid={editing.lacked("terms")} onFocus={editing.weighNudge.settle} compact />
        </div>
      </div>
    </DetailButton>
  )
}

/** The press that infers what a pachinko play was worth, or the press that reads a pachislot play's setting level by Bayes at a bonus machine, each with what it is read from and what it came to, and the theoretical value a person may type in instead. */
export function Weighing(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <>
      <div class={`flex items-end justify-end gap-2 ${HALF_ON_A_WIDE_SCREEN}`}>
        <Show when={editing.form().gameKind === "pachinko"}>
          <Show
            when={editing.weighing().type !== "weighing"}
            fallback={
              <output aria-live="polite" class="flex h-9 shrink-0 items-center whitespace-nowrap px-4 text-sm font-medium text-amateur">
                {PachinkoWording.weighButtonText(editing.weighing())}
              </output>
            }
          >
            <Button type="button" variant="outline" class="shrink-0 text-amateur hover:text-amateur" onClick={() => editing.weigh()}>
              {PachinkoWording.weighButtonText(editing.weighing())}
            </Button>
          </Show>
          <WeighingTermsButton editing={editing} />
          <TheoreticalValueButton editing={editing} />
        </Show>
        <Show when={editing.form().gameKind === "pachislot"}>
          <Show
            when={editing.settingInference().type !== "inferring"}
            fallback={
              <output aria-live="polite" class="flex h-9 shrink-0 items-center whitespace-nowrap px-4 text-sm font-medium text-amateur">
                {PachislotWording.settingInferenceButtonText(editing.settingInference())}
              </output>
            }
          >
            <Button type="button" variant="outline" class="shrink-0 text-amateur hover:text-amateur" onClick={() => editing.weigh()}>
              {PachislotWording.settingInferenceButtonText(editing.settingInference())}
            </Button>
          </Show>
          <CounterButton editing={editing} />
          <TheoreticalValueButton editing={editing} />
        </Show>
      </div>
      <Show when={editing.form().gameKind === "pachinko" && editing.weighing().type !== "resting"}>
        <div class={HALF_ON_A_WIDE_SCREEN}>
          <PachinkoViews.WeighingLine weighing={editing.weighing()} />
          <Show when={editing.jackpotsWouldSharpen()}>
            <p class="mt-1.5 animate-[emerge_1.6s_ease-out] text-xs text-warning">{PachinkoWording.JACKPOTS_SHARPEN}</p>
          </Show>
        </div>
      </Show>
      <Show when={editing.form().gameKind === "pachislot" && editing.settingInference().type !== "resting"}>
        <div class={HALF_ON_A_WIDE_SCREEN}>
          <PachislotViews.SettingInferenceLine inference={editing.settingInference()} />
          <Show when={editing.missesWouldSharpen()}>
            <p class="mt-1.5 animate-[emerge_1.6s_ease-out] text-xs text-warning">{PachislotWording.missesSharpen(((found) => triggerWordsOf(found?.type === "inferable" ? found.formula.normalized : undefined))(editing.inferable()))}</p>
          </Show>
        </div>
      </Show>
    </>
  )
}

/** The foot of the form: whether the parlor's savings move — where savings are typed at a parlor — the entry it writes, why it was refused, and the press that records it. */
export function EntryAndSubmit(props: { readonly editing: YenTallyEditing; readonly words: SubmitWords }): JSX.Element {
  const editing = props.editing
  const moves = (): boolean => editing.form().parlorKey !== "" && savingsTypedAny(editing.form())
  return (
    <>
      <p class="text-xs" classList={{ "text-warning": moves(), "text-text-muted": !moves() }}>
        {moves() ? "貯玉・貯メダルの残高が動きます。" : "貯玉・貯メダルの残高は動きません。"}
      </p>
      <Unhatched>
        <section class="flex flex-col gap-2">
          <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">書き込まれる仕訳</h2>
          <Show when={editing.previewText()} fallback={<p class="text-sm text-text-muted">入力を直すと、ここに仕訳が表示されます。</p>}>
            {(text) => <JournalText text={seal.journal(text())} />}
          </Show>
        </section>
      </Unhatched>
      <Show when={editing.previewProblem()} keyed>
        {(problem) => (
          <p class="text-sm" classList={redText(editing.nudge.red())}>
            {problem}
          </p>
        )}
      </Show>
      <Show when={editing.failure()} keyed>
        {(error) => (
          <div role="alert" class="rounded-md border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-text-primary">
            {describeError(error)}
          </div>
        )}
      </Show>
      <div>
        <Button type="submit">
          {editing.saving() ? props.words.busy : editing.weighing().type === "weighing" || editing.settingInference().type === "inferring" ? "推定中…" : props.words.idle}
        </Button>
      </div>
    </>
  )
}
