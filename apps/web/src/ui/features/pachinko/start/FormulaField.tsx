import { Match, Show, Switch, type JSX } from "solid-js"

import type { PachinkoMachineDetail } from "../../../../core/catalog/catalog"
import type { Selection } from "../../../../core/formula/standing"
import { assumedSettingLevelOf, supportDriftOf, type Formula, type FormulaId } from "../../../../core/pachinko/formula"
import { borderOf } from "../../../../core/pachinko/theoretical-value"
import { useMoves } from "../../../navigation/moves"
import { QuestionIcon } from "../../../primitives/icons"
import { createNudge, redRing } from "../../../primitives/nudge"
import { HintedIconButton } from "../../../primitives/popover"
import { formulaBorderText, formulaNameAmong } from "../../../wording/pachinko/formula"
import { KindMark } from "../formulas/KindMark"
import { SelectionReason } from "../formulas/SelectionReason"

/**
 * The formula a play will be weighed against, beside its machine: chosen for
 * you — your favourite, or else the best ranked — with an icon saying which,
 * or chosen by hand on the machine's page, which pressing it opens: the
 * machine's formulas side by side, each with what people have done with
 * it, one of them taken with 「これを使う」. The question mark opens the one
 * chosen. Before a machine is chosen it is there, waiting: pressing it
 * nudges the machine, and the button says what it is for.
 */
export function FormulaField(props: {
  readonly detail: PachinkoMachineDetail | undefined
  readonly selection: Selection<Formula> | undefined
  readonly ballValue: number | undefined
  /** Opens the machine's page, where its formulas are chosen from. */
  readonly onOpenMachine: (machineId: string) => void
  readonly onWaitingOnMachine: () => void
}): JSX.Element {
  const moves = useMoves()
  const empty = createNudge()
  const press = (): void => {
    if (props.detail === undefined) props.onWaitingOnMachine()
    else props.onOpenMachine(props.detail.machine.id)
  }
  const waitingText = (): string => (props.detail === undefined ? "先に機種を選んでください" : "算出条件を選ぶ")
  const nameOf = (chosen: Selection<Formula>): string =>
    formulaNameAmong(
      chosen.listing.formula,
      (props.detail?.formulas ?? []).map((listing) => listing.formula),
    )
  const open = (formulaId: FormulaId): void => {
    if (props.detail !== undefined) moves.go({ kind: "pachinko-formula", machineId: props.detail.machine.id, formulaId })
  }
  const openSelected = (): void => {
    if (props.selection !== undefined) open(props.selection.listing.formula.id)
  }
  const chosenFormula = (): Formula | undefined => props.selection?.listing.formula
  return (
    <div class="flex min-w-0 flex-col gap-1.5">
      <div class="flex items-end gap-1">
        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
          <span class="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-text-secondary" id="formula-field-label">
            算出条件
            <Show when={props.selection} keyed>
              {(selected) => <SelectionReason by={selected.by} class="size-3.5" />}
            </Show>
          </span>
          <button
            type="button"
            aria-labelledby="formula-field-label"
            aria-invalid={empty.red()}
            onClick={press}
            onFocus={empty.settle}
            classList={redRing(empty.red())}
            class="flex h-10 items-center justify-between gap-2 rounded-[3px] bg-surface-input px-3 text-left focus:outline-2 focus:outline-offset-0 focus:outline-focus-ring"
          >
            <Show when={props.selection} keyed fallback={<span class="truncate text-text-placeholder">{waitingText()}</span>}>
              {(selected) => (
                <span class="flex min-w-0 items-center gap-2 text-text-primary">
                  <KindMark kind={selected.listing.formula.kind} />
                  <span class="truncate">{nameOf(selected)}</span>
                </span>
              )}
            </Show>
            <span class="text-text-muted" aria-hidden="true">
              ›
            </span>
          </button>
        </div>
        <HintedIconButton label="算出条件を見る" hint="算出条件の根拠が見れます" ready={props.selection !== undefined} onPress={openSelected} semipro>
          <QuestionIcon />
        </HintedIconButton>
      </div>
      <Switch>
        <Match when={chosenFormula()} keyed>
          {(chosen) => (
            <Show when={props.ballValue} keyed>
              {(value) => <p class="text-xs tabular-nums text-text-muted">現金ボーダー {formulaBorderText(borderOf(chosen.figures, value), supportDriftOf(chosen), assumedSettingLevelOf(chosen))}</p>}
            </Show>
          )}
        </Match>
        <Match when={props.detail?.formulas.length === 0}>
          <p class="text-xs text-text-muted">この機種には算出条件がありません。</p>
        </Match>
      </Switch>
    </div>
  )
}
