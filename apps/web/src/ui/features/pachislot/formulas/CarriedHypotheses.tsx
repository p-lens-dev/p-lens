import { createMemo, createResource, createSignal, For, Match, onCleanup, Show, Switch, type Accessor, type JSX } from "solid-js"

import { recalculated, type Recalculated } from "../../../../application/pachislot/carrying"
import type { Outcome } from "../../../../application/errors"
import type { CarriedHypothesis } from "../../../../core/catalog/catalog"
import { netVerifications, type FormulaListing } from "../../../../core/formula/standing"
import { toldAt, type Carrying, type World } from "../../../../core/pachislot/carrying"
import type { Formula, FormulaId } from "../../../../core/pachislot/formula"
import type { EngineClient } from "../../../../pachislot-engine/client/client"
import { seal } from "../../../../mummer"
import { useApp } from "../../../context"
import { Button } from "../../../primitives/button"
import { theoreticalFigureText } from "../../../wording/numbers"
import { readTerms } from "../../live/start-terms"
import { useStartForm } from "../../live/start-form"
import { carryingOf, clashTexts, settleText, typedAgain } from "./carried"
import { hypothesisTitle, type Guessing } from "./guesses"
import { statesRate } from "./world-form"

/** One hypothesis that may come over to the formula being made, and what becomes of it there. */
interface Row {
  readonly formula: Formula
  readonly carrying: Carrying
  /** What would be sent of it: its world over the new formula, none while it clashes or nothing of it is left. */
  readonly world: World | undefined
  /** Whether what clashed was let go for the analysis. */
  readonly settled: boolean
  /** The game its worth is told from. */
  readonly from: number
}

/** The hypotheses of the formula a new one is made from, as they stand over it while it is typed. */
export interface CarriedHypothesesState {
  readonly rows: Accessor<readonly Row[]>
  readonly recalculated: (row: Row) => Outcome<Recalculated> | undefined
  readonly isTaken: (row: Row) => boolean
  readonly take: (row: Row, taken: boolean) => void
  readonly settle: (row: Row, settled: boolean) => void
  readonly titleOf: (row: Row) => string
  /** Those ticked, solved as they stand now: what is sent with the formula, and the titles of any the engine refuses. */
  readonly taken: () => Promise<{ readonly carried: readonly CarriedHypothesis[]; readonly refused: readonly string[] }>
}

const changed = <T,>(set: ReadonlySet<T>, value: T, held: boolean): ReadonlySet<T> => new Set(held ? [...set, value] : [...set].filter((each) => each !== value))

/** A hypothesis's name over the new formula: gone once what clashed was let go, as a name says what was guessed and may say what no longer is. */
const nameOf = (row: Row): string | undefined => (row.settled ? undefined : row.formula.hypothesis?.name)

const each = async <T, R>(values: readonly T[], work: (value: T) => Promise<R>): Promise<readonly R[]> =>
  values.reduce<Promise<readonly R[]>>(async (before, value) => [...(await before), await work(value)], Promise.resolve([]))

const solvedRow = async (engine: EngineClient, row: Row): Promise<CarriedHypothesis | undefined> => {
  if (row.world === undefined) return undefined
  const found = await recalculated(engine, row.formula.basis, row.world, row.from, undefined)
  if (!found.ok) return undefined
  const { figures, basis } = found.value.made
  return { kind: statesRate(basis.spec, basis.conditions) ? "manual" : "simulated", figures, basis, derivedFrom: row.formula.id, name: nameOf(row) }
}

/**
 * The hypotheses hung on a formula set over the one being typed: each
 * ticked where it fits, whatever clashes left for the person to let go, and
 * solved again one at a time as the typing settles. The last world typed
 * that read stands while the next does not, and so does the last worth.
 */
export const createCarriedHypotheses = (base: Formula | undefined, listings: readonly FormulaListing<Formula>[], next: Accessor<World | undefined>): CarriedHypothesesState => {
  const app = useApp()
  const start = useStartForm()
  const [left, setLeft] = createSignal<ReadonlySet<FormulaId>>(new Set(listings.filter((listing) => netVerifications(listing.standing) < 0).map((listing) => listing.formula.id)))
  const [settled, setSettled] = createSignal<ReadonlySet<FormulaId>>(new Set())
  const standing = createMemo<World | undefined>((before) => next() ?? before)
  const rows = createMemo((): readonly Row[] => {
    const world = standing()
    if (world === undefined || base === undefined) return []
    return listings.map(({ formula }) => {
      const carrying = carryingOf(formula, base, world)
      const isSettled = carrying.type === "clashes" && carrying.settled !== undefined && settled().has(formula.id)
      const kept = carrying.type === "clashes" && isSettled ? carrying.settled : undefined
      return {
        formula,
        carrying,
        settled: isSettled,
        world: carrying.type === "fits" ? carrying.world : kept,
        from: kept === undefined ? toldAt(typedAgain(formula), typedAgain(base)) : toldAt(kept, world),
      }
    })
  })
  const terms = createMemo(() => ((read) => (read.ok ? read.value : undefined))(readTerms(start.form().terms.pachislot, "pachislot")))
  const asking = { live: 0 }
  onCleanup(() => {
    asking.live += 1
  })
  const [found] = createResource(
    () => ({ rows: rows(), terms: terms() }),
    async (asked): Promise<ReadonlyMap<FormulaId, Outcome<Recalculated>>> => {
      asking.live += 1
      const mine = asking.live
      const told = await each(asked.rows, async (row) => (row.world === undefined || asking.live !== mine ? [] : [[row.formula.id, await recalculated(app.services.pachislot, row.formula.basis, row.world, row.from, asked.terms)] as const]))
      return new Map(told.flat())
    },
  )
  const recalculatedOf = (row: Row): Outcome<Recalculated> | undefined => (row.world === undefined ? undefined : found.latest?.get(row.formula.id))
  const isTaken = (row: Row): boolean => row.world !== undefined && !left().has(row.formula.id) && recalculatedOf(row)?.ok !== false
  const titleOf = (row: Row): string => {
    const world = standing()
    if (base === undefined || world === undefined) return ""
    const guessing: Guessing = { basis: row.world ?? row.formula.basis, figures: row.formula.figures, hypothesis: { of: base.id, name: nameOf(row) } }
    return hypothesisTitle(guessing, row.world === undefined ? base : { basis: world, figures: base.figures, hypothesis: undefined })
  }
  return {
    rows,
    recalculated: recalculatedOf,
    isTaken,
    take: (row, taken) => setLeft((ids) => changed(ids, row.formula.id, !taken)),
    settle: (row, isSettled) => {
      setSettled((ids) => changed(ids, row.formula.id, isSettled))
      setLeft((ids) => changed(ids, row.formula.id, false))
    },
    titleOf,
    taken: async () => {
      const told = await each(rows().filter(isTaken), async (row) => ({ title: titleOf(row), solved: await solvedRow(app.services.pachislot, row) }))
      return { carried: told.flatMap(({ solved }) => (solved === undefined ? [] : [solved])), refused: told.flatMap(({ title, solved }) => (solved === undefined ? [title] : [])) }
    },
  }
}

/** What stands under a hypothesis's name where it does not come over as it is. */
const APART = "font-bold text-warning"

function Worth(props: { readonly row: Row; readonly found: Outcome<Recalculated> | undefined }): JSX.Element {
  const figure = (yen: number | undefined): string => (yen === undefined ? "--" : theoreticalFigureText(seal.formula(yen)))
  const told = (): Recalculated | undefined => ((found) => (found?.ok === true ? found.value : undefined))(props.found)
  return (
    <Show when={props.row.formula.basis.normalized.atRules !== undefined}>
      <span class="tabular-nums">
        {props.row.from}Gからの期待値 {figure(told()?.before)} → {figure(told()?.after)}
      </span>
    </Show>
  )
}

/** One hypothesis: a tick and its name with what it is worth there, or why it does not come over, with the way to let the analysis stand where that leaves something. */
function CarriedRow(props: { readonly state: CarriedHypothesesState; readonly row: Row; readonly base: Formula }): JSX.Element {
  const found = (): Outcome<Recalculated> | undefined => props.state.recalculated(props.row)
  const comes = (): boolean => props.row.world !== undefined && found()?.ok !== false
  const clashing = (): Extract<Carrying, { readonly type: "clashes" }> | undefined => ((carrying) => (carrying.type === "clashes" ? carrying : undefined))(props.row.carrying)
  return (
    <li class="flex flex-col gap-1.5 border-t border-border py-2">
      <Show
        when={comes()}
        fallback={
          <div class="flex flex-col gap-0.5 pl-8 text-xs text-text-secondary">
            <span class="text-sm font-semibold text-text-muted">{props.state.titleOf(props.row)}</span>
            <Switch fallback={<span class={APART}>この説の数字を合わせると、計算できません</span>}>
              <Match when={props.row.carrying.type === "said-already"}>
                <span>新しい解析に入っています。連れていく必要はありません。</span>
              </Match>
              <Match when={props.row.world === undefined ? clashing() : undefined} keyed>
                {(clash) => (
                  <>
                    <span class={APART}>新しい解析と合いません</span>
                    <For each={clashTexts(clash.clashes, props.base.basis)}>{(line) => <span>{line}</span>}</For>
                  </>
                )}
              </Match>
            </Switch>
          </div>
        }
      >
        <label class="flex min-h-10 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={props.state.isTaken(props.row)} onChange={(event) => props.state.take(props.row, event.currentTarget.checked)} class="size-5 shrink-0 accent-accent" />
          <span class="flex min-w-0 flex-col text-xs text-text-secondary">
            <span class="text-sm font-semibold text-text-primary">{props.state.titleOf(props.row)}</span>
            <Worth row={props.row} found={found()} />
          </span>
        </label>
      </Show>
      <Show when={((clash) => (clash?.settled === undefined ? undefined : clash))(clashing())} keyed>
        {(clash) => (
          <div class="pl-8">
            <Button variant="outline" size="small" onClick={() => props.state.settle(props.row, !props.row.settled)}>
              {props.row.settled ? "元に戻す" : settleText(clash.clashes)}
            </Button>
          </div>
        )}
      </Show>
    </li>
  )
}

/** The hypotheses asked about at the end of making a new formula of their machine; nothing where the earlier one has none. */
export function CarriedHypotheses(props: { readonly state: CarriedHypothesesState; readonly base: Formula | undefined }): JSX.Element {
  return (
    <Show when={props.state.rows().length > 0 ? props.base : undefined} keyed>
      {(base) => (
        <section class="flex max-w-xl flex-col gap-2">
          <h2 class="text-sm font-bold text-text-primary">今ある仮説条件も連れていきますか？</h2>
          <p class="text-sm text-text-secondary">新しい解析で計算し直して、合うものにはチェックを入れてあります。</p>
          <ul class="flex flex-col border-b border-border">
            <For each={props.state.rows().map((row) => row.formula.id)}>
              {(id) => (
                <Show when={props.state.rows().find((row) => row.formula.id === id)}>{(row) => <CarriedRow state={props.state} row={row()} base={base} />}</Show>
              )}
            </For>
          </ul>
          <p class="text-xs text-text-muted">連れていかないものも消えず、前の算出条件に残ります。</p>
        </section>
      )}
    </Show>
  )
}
