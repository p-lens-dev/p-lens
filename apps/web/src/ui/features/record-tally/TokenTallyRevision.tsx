import { createMemo, createSignal, type JSX } from "solid-js"
import { moveTokenTally, reviseTokenTally, type Revising } from "../../../application/revise-tally"
import { loadRecordedValue, type RecordedValue } from "../../../application/pachislot/recorded-value"
import { ZERO, toPlainString, type Decimal } from "../../../core/decimal/decimal"
import type { BookId } from "../../../core/book/book"
import type { Outcome } from "../../../application/errors"
import { keptIn } from "../../../core/parlor/kept"
import { identityKey, sameNamed, type Parlor } from "../../../core/parlor/parlor"
import type { RecordedTally } from "../../../core/report/recorded-tally"
import type { PlayId } from "../../../core/play/play"
import type { TallyAside, TokenTally } from "../../../core/tally/tally"
import { useApp } from "../../context"
import { seal } from "../../../mummer"
import { Combobox } from "../../primitives/combobox"
import { parlorChoiceText } from "../../wording/parlor"
import type { MachineChoosing } from "./MachineChoosing"
import { tokenTallyFormOf, playedAsRecordedAt, REVISING } from "./form"
import { TokenTallyEditor } from "./TokenTallyEditor"
import { createOffered } from "../parlor-offers/offered"
import { offersByKey, parlorOffers } from "../parlor-offers/parlor-offers"
import { ALL_PARLORS_FOUND_UP_TO } from "../../../core/parlor/search"

const numberOf = (value: Decimal): number => Number(toPlainString(value))

/**
 * A recorded tally in tokens set right, its parlor among what may be: a
 * tally recorded at the wrong parlor, seen too late to change while it was
 * played, is moved to the right one here, and its savings with it.
 */
export function TokenTallyRevision(props: {
  readonly bookId: BookId
  readonly playId: PlayId
  readonly context: Revising["context"]
  readonly terms: Revising["terms"]
  readonly recorded: Extract<RecordedTally, { readonly type: "token" }>
  readonly offered: ReturnType<typeof createOffered>
  readonly aside: () => TallyAside
  readonly onRevised: () => void
  readonly choosing: MachineChoosing
}): JSX.Element {
  const app = useApp()
  const recordedAt = props.recorded.tally.parlor
  const [parlorKey, setParlorKey] = createSignal(identityKey(recordedAt.identity))
  const offers = createMemo(() => parlorOffers(props.context.parlors, props.offered.list(), props.offered.submissions(), undefined))
  const offerOf = createMemo(() => offersByKey(offers()))
  const chosen = (): Parlor | undefined => (parlorKey() === identityKey(recordedAt.identity) ? undefined : offerOf().get(parlorKey())?.parlor)
  const parlor = (): Parlor => ((other) => (other === undefined ? recordedAt : keptIn(props.context.parlors, props.offered.list())(other, props.recorded.tally.pool)))(chosen())
  const at = createMemo(() => playedAsRecordedAt(props.recorded.tally, parlor(), props.context.prices, props.terms))
  const { tally } = props.recorded
  const recordedValue = (): Promise<RecordedValue | undefined> =>
    tally.gameKind === "pachislot"
      ? loadRecordedValue(app.services.session, app.services.catalog, app.services.pachislot, props.bookId, {
          id: props.playId,
          theoreticalValue: tally.theoreticalValue,
          spent: { outlay: numberOf(tally.rental?.outlay ?? ZERO), replay: numberOf(tally.replay.paidOut) },
        })
      : Promise.resolve(undefined)
  const submit = (tally: TokenTally): Promise<Outcome<unknown>> => {
    const rate = at().exchangeRateOn(tally.date)
    return rate === undefined || sameNamed(tally.parlor, recordedAt)
      ? reviseTokenTally(app.services.session, props.bookId, tally)
      : moveTokenTally(app.services.session, props.bookId, tally, rate)
  }
  return (
    <>
      <div class="flex max-w-md flex-col gap-1.5 px-4 pt-4" classList={{ hidden: props.choosing.shown() }}>
        <Combobox
          label="店舗"
          placeholder="店舗を選ぶ"
          options={offers().map((offer) => ({ value: identityKey(offer.parlor.identity), label: parlorChoiceText(seal.parlor(offer.name)), note: offer.note }))}
          value={parlorKey()}
          onChange={(key) => setParlorKey(key ?? identityKey(recordedAt.identity))}
          allFoundUpTo={ALL_PARLORS_FOUND_UP_TO}
          matches={(key, typed) => offerOf().get(key)?.matches(typed) ?? false}
        />
        <p class="text-xs text-text-muted">店舗を直すと、この収支の貯玉も直した店舗へ移ります。</p>
      </div>
      <TokenTallyEditor context={props.context} at={at()} initial={tokenTallyFormOf(props.recorded.tally)} playId={props.playId} aside={props.aside} words={REVISING} recordedValue={recordedValue} submit={submit} onRecorded={props.onRevised} choosing={props.choosing} />
    </>
  )
}
