import { createMemo, createResource, Show, type JSX } from "solid-js"

import { weighPlay } from "../../../../application/pachislot/weighing"
import type { FormulaId } from "../../../../core/pachislot/formula"
import type { Weighing } from "../../../../core/pachislot/weighing"
import type { PlayTerms } from "../../../../core/parlor/terms"
import type { Checkpoint } from "../../../../core/play-log/checkpoint"
import { useApp } from "../../../context"
import { Loaded } from "../../../primitives/states"
import { priorName } from "../../../wording/pachislot/formula"
import { useStartForm } from "../../live/start-form"
import { createHuntSpread, HuntSpread } from "../HuntSpread"
import { OutlookPanel } from "../live/OutlookPanel"
import { SeatCounter } from "./SeatCounter"
import type { SeatState } from "./use-seat"

const sameJson = <T,>(left: T, right: T): boolean => JSON.stringify(left) === JSON.stringify(right)

/**
 * What the seat looks like before a game is played: the setting levels'
 * odds from the counter as found, under the prior chosen, and what an hour's
 * play there is worth in theory on the corner's terms.
 */
function SeatOutlook(props: { readonly weighing: Weighing; readonly line: Checkpoint; readonly terms: PlayTerms | undefined; readonly onUse: (id: FormulaId) => void }): JSX.Element {
  const app = useApp()
  const [outlook] = createResource(
    () => ({ weighing: props.weighing, line: props.line, terms: props.terms }),
    (source) => weighPlay(app.services.pachislot, source.weighing, [source.line], source.terms),
  )
  const spread = createHuntSpread(
    () => ({ weighing: props.weighing, ordered: [props.line], terms: props.terms }),
    () => !outlook.loading,
  )
  return (
    <section class="flex flex-col gap-2">
      <h3 class="text-xs font-bold uppercase tracking-wide text-text-secondary">この台の今</h3>
      <Loaded outcome={outlook()}>{(found) => <OutlookPanel outlook={found} prior={priorName(props.weighing.prior)} spread={<HuntSpread state={spread} current={props.weighing.formula.id} priced={found.priced} onUse={props.onUse} />} />}</Loaded>
    </section>
  )
}

/**
 * The part of starting a pachislot play below its machine, formula and
 * prior — which are what it is weighed by, and stand together above: the
 * seat's counter as it was read, and what the seat looks like. Until a
 * machine is chosen the seat has its games alone.
 */
export function SeatFields(props: {
  readonly state: SeatState
  readonly terms: PlayTerms | undefined
  readonly nudged: boolean
  readonly onFocus: () => void
  /** What stands at the end of the seat's row, beside its counts: the small button for what few seats have. */
  readonly beside: JSX.Element
}): JSX.Element {
  const start = useStartForm()
  const terms = createMemo(() => props.terms, undefined, { equals: sameJson })
  const line = createMemo(() => props.state.firstLine(""), undefined, { equals: sameJson })
  return (
    <div class="flex flex-col gap-4">
      <SeatCounter state={props.state} nudged={props.nudged} onFocus={props.onFocus} beside={props.beside} />
      <Show when={props.state.weighing()}>
        {(weighing) => <Show when={line()}>{(found) => <SeatOutlook weighing={weighing()} line={found()} terms={terms()} onUse={(formulaId) => start.updatePachislot({ formulaId })} />}</Show>}
      </Show>
    </div>
  )
}
