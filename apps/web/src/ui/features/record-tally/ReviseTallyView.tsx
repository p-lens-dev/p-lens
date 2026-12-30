import { createResource, createSignal, Match, Show, Switch, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"
import { writtenKeepingTerms } from "../../../application/inference-terms"
import { loadRecordedTally, reviseYenTally } from "../../../application/revise-tally"
import type { BookId } from "../../../core/book/book"
import { asideOfTally } from "../../../core/tally/aside"
import type { PlayId } from "../../../core/play/play"
import type { TallyAside, TallyHead } from "../../../core/tally/tally"
import { Ok } from "../../../core/result/result"
import { useApp } from "../../context"
import { EmptyState, Loaded } from "../../primitives/states"
import { GIVES_WAY_AT_ONCE } from "../../primitives/waiting"
import { toast } from "../../primitives/toast"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { machineChoosingAt, TallyHeader } from "./MachineChoosing"
import { Withheld } from "../mummer/Withheld"
import { ClockFields } from "./ClockFields"
import { REVISING } from "./form"
import { yenTallyFormOf } from "./yen-tally-form"
import { createOffered } from "../parlor-offers/offered"
import { ParlorListNote } from "../parlor-offers/ParlorListNote"
import { YenTallyEditor } from "./AddTallyView"
import { TokenTallyRevision } from "./TokenTallyRevision"
import { recordedWorthOf } from "./recorded-worth"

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
                          recordedWorth={recordedWorthOf(app.services, props.bookId, props.playId, recorded.tally)}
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
