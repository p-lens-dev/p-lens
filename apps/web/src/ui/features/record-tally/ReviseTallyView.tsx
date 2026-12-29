import { createMemo, createResource, createSignal, Match, Show, Switch, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { writtenKeepingTerms } from "../../../application/inference-terms"
import { loadRecordedTally, moveTokenTally, reviseTokenTally, reviseYenTally, type Revising } from "../../../application/revise-tally"
import { loadRecordedValue, type RecordedValue } from "../../../application/pachislot/recorded-value"
import { ZERO, toPlainString, type Decimal } from "../../../core/decimal/decimal"
import type { BookId } from "../../../core/book/book"
import type { Outcome } from "../../../application/errors"
import { keptIn } from "../../../core/parlor/kept"
import { identityKey, sameNamed, type Parlor } from "../../../core/parlor/parlor"
import type { RecordedTally } from "../../../core/report/recorded-tally"
import { asideOfTally } from "../../../core/tally/aside"
import type { PlayId } from "../../../core/play/play"
import type { TallyAside, TallyHead, TokenTally, YenTally } from "../../../core/tally/tally"
import { Ok } from "../../../core/result/result"
import { useApp } from "../../context"
import { seal } from "../../../mummer"
import { Combobox } from "../../primitives/combobox"
import { parlorChoiceText } from "../../wording/parlor"
import { EmptyState, Loaded } from "../../primitives/states"
import { GIVES_WAY_AT_ONCE } from "../../primitives/waiting"
import { toast } from "../../primitives/toast"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { machineChoosingAt, TallyHeader, type MachineChoosing } from "./MachineChoosing"
import { Withheld } from "../mummer/Withheld"
import { ClockFields } from "./ClockFields"
import { tokenTallyFormOf, playedAsRecordedAt, REVISING } from "./form"
import { TokenTallyEditor } from "./TokenTallyEditor"
import type { YenTallyEditingGiven } from "./yen-tally-editing"
import { yenTallyFormOf } from "./yen-tally-form"
import { createOffered } from "../parlor-offers/offered"
import { offersByKey, parlorOffers } from "../parlor-offers/parlor-offers"
import { ParlorListNote } from "../parlor-offers/ParlorListNote"
import { YenTallyEditor } from "./AddTallyView"
import { ALL_PARLORS_FOUND_UP_TO } from "../../../core/parlor/search"

const numberOf = (value: Decimal): number => Number(toPlainString(value))

/**
 * Setting a recorded tally right, in the form it was recorded with: in
 * tokens at its parlor, counted as its entry counts them, or by its totals
 * in yen. A tally recorded at the wrong parlor is moved to the right one
 * here, its savings going with it; at what rate it was played is not the
 * form's to change. When its play began and finished is asked above the form, as its
 * entry says it, and may be said of a tally that said neither. Saved, its
 * entry is written anew where it stands; moving it into another book is
 * its detail's to do.
 */
/**
 * A recorded tally in tokens set right, its parlor among what may be: a
 * tally recorded at the wrong parlor, seen too late to change while it was
 * played, is moved to the right one here, and its savings with it.
 */
function TokenTallyRevision(props: {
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

export function ReviseTallyView(props: { readonly place: Place; readonly bookId: BookId; readonly playId: PlayId; readonly choosingMachine: boolean; readonly query: string }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const machines: Place = { kind: "tally-revise-machines", bookId: props.bookId, playId: props.playId }
  const choosing = machineChoosingAt(moves, machines, () => props.choosingMachine, () => props.query)
  const offered = createOffered()
  const [revising] = createResource(
    () => ({ bookId: props.bookId, playId: props.playId }),
    (source) => loadRecordedTally(app.services.session, source.bookId, app.services.member, source.playId),
  )
  /** What a play at no parlor is worth, its cash the outlay less what it drew from savings the book does not keep and was begun with. */
  const recordedWorthOf = (tally: YenTally): NonNullable<YenTallyEditingGiven["recordedWorth"]> => {
    const beside = tally.settlement === undefined || tally.settlement.type === "cash-and-prizes" ? 0 : numberOf(tally.outlay) - numberOf(tally.settlement.cash)
    const cashOf = (outlay: number): number => Math.max(0, outlay - beside)
    return {
      cashOf,
      recorded: () =>
        tally.gameKind === "pachislot"
          ? loadRecordedValue(app.services.session, app.services.catalog, app.services.pachislot, props.bookId, { id: props.playId, theoreticalValue: tally.theoreticalValue, spent: { outlay: cashOf(numberOf(tally.outlay)) } })
          : Promise.resolve(undefined),
    }
  }
  const revised = (): void => {
    app.wrote()
    toast({ title: "収支を修正しました" })
    moves.go({ kind: "tally", bookId: props.bookId, playId: props.playId })
  }
  return (
    <MainContent header={<TallyHeader place={props.place} machines={machines} title="収支の修正" choosing={choosing} />}>
      <Withheld kind="tally">
        <div class="max-w-5xl">
          <Show when={!choosing.shown()}>
            <ParlorListNote failure={offered.failure()} age={offered.age()} onRefreshed={offered.readAgain} />
          </Show>
          <Loaded outcome={revising()} pace={GIVES_WAY_AT_ONCE}>
            {(found) => {
              const tally: TallyHead = found.recorded.tally
              const [clock, setClock] = createSignal(tally.clock)
              const aside = (): TallyAside => ({ ...asideOfTally(tally), clock: clock() })
              return (
                <Show when={found.context.canWrite} fallback={<EmptyState title="この帳簿は閲覧のみです">修正するには、帳簿の所有者から編集者の権限を受け取ってください。</EmptyState>}>
                  <div classList={{ hidden: choosing.shown() }}>
                    <ClockFields clock={clock()} onChange={setClock} />
                  </div>
                  <Switch>
                    <Match when={found.recorded.type === "token" && found.recorded} keyed>
                      {(recorded) => (
                        <TokenTallyRevision bookId={props.bookId} playId={props.playId} context={found.context} terms={found.terms} recorded={recorded} offered={offered} aside={aside} onRevised={revised} choosing={choosing} />
                      )}
                    </Match>
                    <Match when={found.recorded.type === "yen" && found.recorded} keyed>
                      {(recorded) => (
                        <YenTallyEditor
                          bookParlors={Ok(found.context.parlors)}
                          usedTags={found.context.userTags}
                          list={offered.list()}
                          submissions={offered.submissions()}
                          bookId={props.bookId}
                          initial={yenTallyFormOf(recorded.tally, found.context.inferenceTerms)}
                          recorded={recorded.tally}
                          playIdOn={() => props.playId}
                          aside={aside()}
                          words={REVISING}
                          recordedWorth={recordedWorthOf(recorded.tally)}
                          submit={(tally, used) => writtenKeepingTerms(app.services.session, props.bookId, reviseYenTally(app.services.session, props.bookId, tally), used)}
                          onRecorded={revised}
                          choosing={choosing}
                        />
                      )}
                    </Match>
                  </Switch>
                </Show>
              )
            }}
          </Loaded>
        </div>
      </Withheld>
    </MainContent>
  )
}
