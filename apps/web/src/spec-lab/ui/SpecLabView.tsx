import type { LandingDto } from "@p-lens/contracts/pachinko"
import { createEffect, createMemo, createResource, createSignal, For, on, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { loadFormula } from "../../application/pachinko/formulas"
import { bookNameOf } from "../../core/catalog/catalog"
import { basisOf, type Basis, type FormulaId } from "../../core/pachinko/formula"
import { EVEN_BALL_VALUE } from "../../core/pachinko/theoretical-value"
import { mapOk } from "../../core/result/result"
import { useApp } from "../../ui/context"
import { missingUndelivered } from "../../ui/features/catalog/undelivered"
import { useStartBallValue, useStartForm } from "../../ui/features/live/start-form"
import { trailTo } from "../../ui/features/pachinko/formulas/trail"
import { ViewHeader } from "../../ui/features/shell/ViewHeader"
import { useMoves } from "../../ui/navigation/moves"
import type { Place } from "../../ui/navigation/place"
import { Button } from "../../ui/primitives/button"
import { createNudge, redText } from "../../ui/primitives/nudge"
import { EmptyState, Loaded } from "../../ui/primitives/states"
import { TextField } from "../../ui/primitives/text-field"
import { describeError } from "../../ui/wording/errors"
import { oneInText } from "../../ui/wording/pachinko/formula"
import { openBench, workedBack } from "../application/lab"
import { filledIn, movedSpec, NOTHING_TYPED, questionOf, spanOf, type Bench, type Problem, type Reached, type Typed } from "../core/bench"
import { borderAt } from "./border"
import {
  borderFigure,
  cashBorderLabel,
  CHANCES,
  describeProblem,
  ENTRY_COLUMNS,
  EVEN_BORDER,
  LAB_LEAD,
  LAB_TITLE,
  MAKE_FORMULA,
  NO_BASIS,
  oneInFigure,
  rateFigure,
  RATES,
  RESET,
  RESULT_COLUMNS,
  ROUND_CHANCE,
  spanText,
  UNREACHABLE,
  UNTOLD,
} from "./wording"

function ResultRow(props: { readonly label: string; readonly formula: string; readonly moved: string; readonly changed: boolean; readonly large?: boolean }): JSX.Element {
  return (
    <tr classList={{ "text-xl": props.large === true, "text-sm": props.large !== true }}>
      <th scope="row" class="py-1 pr-2 text-left text-xs font-normal text-text-muted">{props.label}</th>
      <td class="py-1 text-right tabular-nums text-text-secondary">{props.formula}</td>
      <td class="py-1 text-right tabular-nums" classList={{ "font-bold text-text-primary": props.changed, "text-text-secondary": !props.changed }}>{props.moved}</td>
    </tr>
  )
}

/** A chance or a 継続率: its name, the field it is set in, and what it comes to. */
function EntryRow(props: { readonly label: string; readonly moved: string; readonly changed: boolean; readonly children: JSX.Element }): JSX.Element {
  return (
    <li class="grid grid-cols-[minmax(0,1fr)_7.5rem_4.5rem] items-center gap-x-3 border-t border-border py-2 first:border-t-0">
      <span class="text-sm break-words text-text-primary">{props.label}</span>
      <div>{props.children}</div>
      <span class="text-right text-sm tabular-nums" classList={{ "font-bold text-text-primary": props.changed, "text-text-secondary": !props.changed }}>{props.moved}</span>
    </li>
  )
}

function Entries(props: { readonly title: string; readonly note: string; readonly children: JSX.Element }): JSX.Element {
  return (
    <section class="flex flex-col gap-1">
      <h2 class="text-sm font-semibold text-text-primary">{props.title}</h2>
      <p class="text-xs text-text-muted">{props.note}</p>
      <div class="mt-2 grid grid-cols-[minmax(0,1fr)_7.5rem_4.5rem] gap-x-3 text-xs text-text-muted" aria-hidden="true">
        <span />
        <span>{ENTRY_COLUMNS.field}</span>
        <span class="text-right">{ENTRY_COLUMNS.moved}</span>
      </div>
      <ul>{props.children}</ul>
    </section>
  )
}

/**
 * A machine laid out: what it comes to at the top, held in sight where the
 * screen is tall enough for it, what moves it under it, and at the end the
 * way to make a formula of it as moved, which is what it is moved for.
 */
function Lab(props: { readonly basis: Basis; readonly bench: Bench; readonly name: string; readonly onMade: (basis: Basis) => void }): JSX.Element {
  const app = useApp()
  const ballValue = useStartBallValue()
  const [typed, setTyped] = createSignal<Typed>(NOTHING_TYPED)
  const question = createMemo(() => questionOf(props.bench, typed()))
  const asked = () => ((found) => (found.ok ? found.value : undefined))(question())
  const [worked] = createResource(asked, async (each) => ({ asked: each, outcome: await workedBack(app.services.specLab, props.basis, each) }))
  const problem = (): Problem | undefined => ((found) => (found.ok ? undefined : found.error))(question())
  const reached = (): Reached | undefined => {
    const outcome = worked.latest?.outcome
    return problem() === undefined && outcome?.ok === true && outcome.value.type === "reached" ? outcome.value : undefined
  }
  const told = (read: (landing: LandingDto) => string): string => ((found) => (found === undefined ? UNTOLD : read(found.landing)))(reached())
  const failing = (): string | undefined => {
    const wrong = problem()
    if (wrong !== undefined) return describeProblem(wrong)
    const outcome = worked.latest?.outcome
    if (outcome?.ok === false) return describeError(outcome.error)
    return outcome?.value.type === "unreachable" ? UNREACHABLE : undefined
  }
  const span = () => ((found) => (found === undefined ? undefined : spanOf(found, worked.latest?.asked.goals.length ?? 0, borderAt(EVEN_BALL_VALUE))))(reached())
  const changed = createMemo(() => props.bench.modes.some(({ at }) => filledIn(typed().rates, at) !== undefined) || props.bench.chances.some(({ at }) => filledIn(typed().oneIns, at) !== undefined))
  const border = (label: string, value: number, large: boolean): JSX.Element => (
    <ResultRow label={label} large={large} formula={borderFigure(borderAt(value)(props.bench.landing.figures))} moved={told(({ figures }) => borderFigure(borderAt(value)(figures)))} changed={changed()} />
  )
  const unmade = createNudge()
  const make = (): void => {
    const found = reached()
    if (found === undefined) return unmade.nudge()
    props.onMade({ ...props.basis, spec: movedSpec(props.basis.spec, found.written) })
  }
  const cashValue = (): number | undefined => ((value) => (value === EVEN_BALL_VALUE ? undefined : value))(ballValue())
  return (
    <div class="flex max-w-xl flex-col gap-6 px-4 pb-6">
      <section class="[@media(min-height:30rem)]:sticky top-0 z-10 -mx-4 flex flex-col gap-1 border-b border-border bg-surface-2 px-4 py-3" aria-live="polite">
        <p class="text-sm font-semibold break-words text-text-primary">{props.name}</p>
        <table class="w-full">
          <thead class="text-xs text-text-muted">
            <tr>
              <td />
              <th scope="col" class="w-24 text-right font-normal">{RESULT_COLUMNS.formula}</th>
              <th scope="col" class="w-24 text-right font-normal">{RESULT_COLUMNS.moved}</th>
            </tr>
          </thead>
          <tbody>
            {border(EVEN_BORDER, EVEN_BALL_VALUE, true)}
            <Show when={cashValue()} keyed>
              {(value) => border(cashBorderLabel(value), value, false)}
            </Show>
            <ResultRow
              label={ROUND_CHANCE}
              formula={oneInText(props.bench.landing.figures.roundChanceOneIn)}
              moved={told(({ figures }) => oneInText(figures.roundChanceOneIn))}
              changed={changed()}
            />
          </tbody>
        </table>
        <p class="min-h-8 text-xs" classList={failing() === undefined ? { "text-text-muted": true } : redText(unmade.red())}>{failing() ?? spanText(span())}</p>
      </section>
      <p class="text-sm text-text-secondary">{LAB_LEAD}</p>
      <Show when={props.bench.modes.length > 0}>
        <Entries title={RATES.title} note={RATES.note}>
          <For each={props.bench.modes}>
            {(mode) => (
              <EntryRow label={mode.label} moved={told(({ rates }) => `${rateFigure(rates[mode.at] ?? Number.NaN)}%`)} changed={filledIn(typed().rates, mode.at) !== undefined}>
                <Show when={mode.chance !== undefined} fallback={<span class="px-2 text-sm text-text-muted">{UNTOLD}</span>}>
                  <TextField
                    label={`${mode.label}の継続率`}
                    labelHidden
                    compact
                    inputMode="decimal"
                    suffix="%"
                    placeholder={rateFigure(mode.rate)}
                    value={typed().rates[mode.at] ?? ""}
                    invalid={((found) => found?.type === "no-rate" && found.mode === mode.at)(problem())}
                    onChange={(text) => setTyped((before) => ({ ...before, rates: { ...before.rates, [mode.at]: text } }))}
                  />
                </Show>
              </EntryRow>
            )}
          </For>
        </Entries>
      </Show>
      <Entries title={CHANCES.title} note={CHANCES.note}>
        <For each={props.bench.chances.filter((chance) => chance.drawn)}>
          {(chance) => (
            <EntryRow label={chance.name} moved={told(({ oneIns }) => `1/${oneInFigure(oneIns[chance.at] ?? Number.NaN)}`)} changed={filledIn(typed().oneIns, chance.at) !== undefined}>
              <TextField
                label={`${chance.name}の確率`}
                labelHidden
                compact
                inputMode="decimal"
                prefix="1/"
                placeholder={oneInFigure(chance.oneIn)}
                value={typed().oneIns[chance.at] ?? ""}
                invalid={((found) => found?.type === "no-chance" && found.chance === chance.at)(problem())}
                onChange={(text) => setTyped((before) => ({ ...before, oneIns: { ...before.oneIns, [chance.at]: text } }))}
              />
            </EntryRow>
          )}
        </For>
      </Entries>
      <div class="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => setTyped(NOTHING_TYPED)}>
          {RESET}
        </Button>
        <Button variant="nerdpro" onClick={make}>
          {MAKE_FORMULA}
        </Button>
      </div>
    </div>
  )
}

function Opened(props: { readonly basis: Basis; readonly name: string; readonly onMade: (basis: Basis) => void }): JSX.Element {
  const app = useApp()
  const [bench] = createResource(
    () => props.basis,
    (basis) => openBench(app.services.specLab, basis),
  )
  return <Loaded outcome={bench()}>{(laid) => <Lab basis={props.basis} bench={laid} name={props.name} onMade={props.onMade} />}</Loaded>
}

/**
 * A formula's スペックラボ. Until the formula is found it is looked for again
 * whenever the catalog is delivered, as a person come from outside is often
 * new and the catalog not yet here; once found it is not, so what is typed
 * is never rebuilt.
 */
export function SpecLabView(props: { readonly place: Place; readonly machineId: string; readonly formulaId: string }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const start = useStartForm()
  const [detail, { refetch }] = createResource(
    () => ({ machineId: props.machineId, formulaId: props.formulaId }),
    (source) => loadFormula(app.services.catalog, source.machineId, source.formulaId),
  )
  createEffect(
    on(
      app.revision,
      () => {
        if (detail.latest?.ok !== true) void refetch()
      },
      { defer: true },
    ),
  )
  const trail = () => {
    const found = detail()
    return found?.ok === true ? [...trailTo(moves, "formula", found.value.machine, found.value.listing.formula), { label: LAB_TITLE }] : undefined
  }
  const laidOut = createMemo(() => {
    const found = missingUndelivered(detail, app.delivery.state())
    return found === undefined ? undefined : mapOk(found, ({ machine, listing }) => ({ machine, name: bookNameOf(machine), basis: basisOf(listing.formula) }))
  })
  return (
    <MainContent header={<ViewHeader place={props.place} title={LAB_TITLE} trail={trail()} />}>
      <Loaded outcome={laidOut()}>
        {(found) => (
          <Show when={found.basis} keyed fallback={<EmptyState title={NO_BASIS.title}>{NO_BASIS.detail}</EmptyState>}>
            {(basis) => (
              <Opened
                basis={basis}
                name={found.name}
                onMade={(moved) => {
                  start.updatePachinko({ machine: { type: "catalog", machineId: found.machine.id, name: found.name }, remakeFrom: { formulaId: props.formulaId as FormulaId, moved } })
                  moves.go({ kind: "pachinko-formula-new", tab: "basis" })
                }}
              />
            )}
          </Show>
        )}
      </Loaded>
    </MainContent>
  )
}
