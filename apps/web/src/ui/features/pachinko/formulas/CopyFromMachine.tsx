import { createResource, createSignal, For, Match, Show, Switch, type JSX } from "solid-js"

import { findMachines } from "../../../../application/catalog"
import type { ApplicationError } from "../../../../application/errors"
import { loadMachine } from "../../../../application/pachinko/formulas"
import { netVerifications, ranked, type FormulaListing } from "../../../../core/formula/standing"
import { assumedSettingLevelOf, supportDriftOf, type Formula } from "../../../../core/pachinko/formula"
import { useApp } from "../../../context"
import { Button } from "../../../primitives/button"
import { Combobox, type ComboboxOption } from "../../../primitives/combobox"
import { formulaIdLabel } from "../../../wording/catalog"
import { describeError } from "../../../wording/errors"
import { formulaBorderLines, markedFormulaText } from "../../../wording/pachinko/formula"
import { measure } from "../../../../core/pachinko/measure"
import { borderOf, EVEN_BALL_VALUE } from "../../../../core/pachinko/theoretical-value"

/** Where copying from another machine is: not asked for, a machine being looked for, one found whose formula is being chosen, one with nothing to copy, or failed. */
type Copying =
  | { readonly type: "resting" }
  | { readonly type: "choosing-machine" }
  | { readonly type: "choosing-formula"; readonly name: string; readonly listed: readonly FormulaListing<Formula>[] }
  | { readonly type: "nothing-to-copy"; readonly name: string }
  | { readonly type: "failed"; readonly error: ApplicationError }

const COPY = "似たスペックの機種からコピー"

/** One formula to copy: what it is known by, and what tells it from the machine's others. */
function Choice(props: { readonly listing: FormulaListing<Formula>; readonly onChoose: () => void }): JSX.Element {
  const formula = (): Formula => props.listing.formula
  return (
    <li>
      <button type="button" onClick={() => props.onChoose()} class="flex w-full flex-col rounded px-3 py-2 text-left hover:bg-surface-3/60">
        <span class="font-semibold tabular-nums text-text-primary">{markedFormulaText(formula().figures)}</span>
        <span class="flex flex-wrap gap-x-2 text-xs tabular-nums text-text-secondary">
          <For each={formulaBorderLines(borderOf(formula().figures, EVEN_BALL_VALUE), supportDriftOf(formula()), assumedSettingLevelOf(formula()))}>
            {(line, index) => <span class="whitespace-nowrap">{index() === 0 ? `等価${line}` : line}</span>}
          </For>
        </span>
        <span class="text-[11px] tabular-nums text-text-muted">
          {formulaIdLabel(formula().id)}・検証 {netVerifications(props.listing.standing)}
        </span>
      </button>
    </li>
  )
}

/**
 * A new machine's formula begun from another machine's: a button that
 * brings up a search of the catalog's machines, and of the machine chosen
 * its formulas, best first as its own list has them, to choose one from —
 * at once where there is only one. The one chosen is handed over whole: its
 * spec, or the figures typed for it, and the names of its bonuses. Which
 * machine is alike, and which of its formulas, is the person's to know: a
 * machine may have several, each for conditions of its own. Nothing
 * of the machine itself is copied: its name, its model name and its release
 * date are the new machine's own, and the formula made is derived from none.
 */
export function CopyFromMachine(props: { readonly onCopied: (formula: Formula, from: string) => void }): JSX.Element {
  const app = useApp()
  const [copying, setCopying] = createSignal<Copying>({ type: "resting" })
  const [machines] = createResource(
    () => copying().type === "choosing-machine",
    async (choosing): Promise<readonly ComboboxOption[]> => {
      if (!choosing) return []
      const found = await findMachines(app.services.catalog, "", "pachinko")
      return found.ok && found.value.type === "found" ? found.value.machines.map((machine) => ({ value: machine.id, label: machine.name })) : []
    },
  )
  const copy = (formula: Formula, name: string): void => {
    setCopying({ type: "resting" })
    props.onCopied(formula, name)
  }
  const choose = async (machineId: string | undefined): Promise<void> => {
    if (machineId === undefined) return
    const detail = await loadMachine(app.services.catalog, machineId)
    if (!detail.ok) {
      setCopying({ type: "failed", error: detail.error })
      return
    }
    const { name } = detail.value.machine
    const listed = ranked(detail.value.formulas, measure)
    const [first, ...others] = listed
    if (first === undefined) setCopying({ type: "nothing-to-copy", name })
    else if (others.length === 0) copy(first.formula, name)
    else setCopying({ type: "choosing-formula", name, listed })
  }
  const choosingFormula = () => ((now) => (now.type === "choosing-formula" ? now : undefined))(copying())
  return (
    <div class="flex max-w-md flex-col gap-2">
      <Show
        when={copying().type === "choosing-machine"}
        fallback={
          <div>
            <Button variant="outline" size="small" onClick={() => setCopying({ type: "choosing-machine" })}>
              {COPY}
            </Button>
          </div>
        }
      >
        <div class="flex items-end gap-2">
          <div class="min-w-0 flex-1">
            <Combobox label="コピー元の機種" options={machines() ?? []} value={undefined} onChange={(machineId) => void choose(machineId)} placeholder="機種名で探す" focusedAtOnce />
          </div>
          <Button variant="ghost" size="small" class="shrink-0" onClick={() => setCopying({ type: "resting" })}>
            やめる
          </Button>
        </div>
      </Show>
      <Show when={choosingFormula()} keyed>
        {({ name, listed }) => (
          <section aria-label="コピー元の算出条件" class="flex flex-col gap-1 rounded-lg border border-border p-2">
            <div class="flex items-center gap-2 pl-3">
              <p class="min-w-0 flex-1 text-xs text-text-secondary">「{name}」のどの算出条件をコピーしますか？</p>
              <Button variant="ghost" size="small" class="shrink-0" onClick={() => setCopying({ type: "resting" })}>
                やめる
              </Button>
            </div>
            <ul class="flex flex-col gap-0.5">
              <For each={listed}>{(listing) => <Choice listing={listing} onChoose={() => copy(listing.formula, name)} />}</For>
            </ul>
          </section>
        )}
      </Show>
      <Switch>
        <Match when={((now) => (now.type === "nothing-to-copy" ? now.name : undefined))(copying())} keyed>
          {(name) => <p class="text-xs text-text-muted">「{name}」には、コピーできる算出条件がありません。</p>}
        </Match>
        <Match when={((now) => (now.type === "failed" ? now.error : undefined))(copying())} keyed>
          {(error) => (
            <p role="alert" class="text-xs text-negative">
              {describeError(error)}
            </p>
          )}
        </Match>
      </Switch>
    </div>
  )
}
