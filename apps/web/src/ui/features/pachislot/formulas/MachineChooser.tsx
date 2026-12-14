import { createMemo, createResource, For, Match, onMount, Show, Switch, type JSX } from "solid-js"

import { findMachines } from "../../../../application/catalog"
import { recentlyPlayedIn } from "../../../../application/recently-played"
import type { MachineSummary } from "../../../../core/catalog/catalog"
import { useApp } from "../../../context"
import { PlusIcon } from "../../../primitives/icons"
import { letGoOfFocus } from "../../../primitives/let-go"
import { EmptyState, Loaded } from "../../../primitives/states"
import { TextField } from "../../../primitives/text-field"
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../primitives/tooltip"
import { modelNamesText, UNDELIVERED, UNDELIVERED_TITLE } from "../../../wording/catalog"
import { machineDiscriminationText, machineReleasedText } from "../../../wording/pachislot/formula"

function MachineList(props: { readonly machines: readonly MachineSummary[]; readonly onChoose: (machine: MachineSummary) => void }): JSX.Element {
  const app = useApp()
  return (
    <ul class="flex flex-col gap-0.5">
      <For each={props.machines}>
        {(machine) => (
          <li>
            <button
              type="button"
              onClick={() => props.onChoose(machine)}
              class="flex w-full items-center justify-between gap-3 rounded px-3 py-2 text-left hover:bg-surface-3/60"
            >
              <span class="flex min-w-0 flex-col">
                <span class="break-words font-bold text-text-primary">{machine.name}</span>
                <span class="truncate text-xs text-text-muted">{modelNamesText(machine)}</span>
              </span>
              <span class="flex shrink-0 flex-col items-end text-xs tabular-nums text-text-muted">
                <span>{machineReleasedText(machine.releasedOn)}</span>
                <MachineDiscrimination line={machineDiscriminationText(machine.discrimination, machine.formulaUpdatedAt, app.services.now())} />
              </span>
            </button>
          </li>
        )}
      </For>
    </ul>
  )
}

/**
 * Choosing a pachislot machine: a search bar over every machine in the
 * pachislot catalog, newest release first, headed while nothing is
 * searched by the few machines plays were lately started on with the book
 * in use, a rule between. Where `onRegister` is given, a plus beside the
 * search bar registers a machine not listed, by making its first formula,
 * and the empty lists say so; where it is not, there is no plus and they
 * do not. What choosing a machine does, and where the search is kept, are
 * the caller's.
 * The search bar takes the focus as it is shown, and lets go of it once
 * the list is dragged, so a phone's keyboard does not hide what is read.
 */
export function MachineChooser(props: {
  readonly query: string
  readonly onQuery: (query: string) => void
  readonly onChoose: (machine: MachineSummary) => void
  /** Off to register a machine not listed, with what was searched for. */
  readonly onRegister?: ((searched: string) => void) | undefined
}): JSX.Element {
  const app = useApp()
  onMount(() => void app.delivery.refresh())
  const [finding] = createResource(
    () => ({ query: props.query, revision: app.revision() }),
    (source) => findMachines(app.services.catalog, source.query, "pachislot"),
  )
  /** The machines played lately, while nothing is searched and there are any. */
  const recentlyPlayed = createMemo((): readonly MachineSummary[] | undefined => {
    const found = finding()
    if (props.query.trim() !== "" || found?.ok !== true || found.value.type !== "found") return undefined
    const recent = recentlyPlayedIn(app.services.preferences, "pachislot", found.value.machines)
    return recent.length > 0 ? recent : undefined
  })
  const searched = (): string => props.query.trim()
  const createLabel = (): string => (searched() === "" ? "新しい機種の算出条件を作る" : `「${searched()}」の算出条件を作る`)
  return (
    <div class="flex flex-col gap-4 p-4">
      <div class="flex items-end gap-2">
        <div class="min-w-0 flex-1">
          <TextField label="機種を検索" value={props.query} onChange={props.onQuery} placeholder="機種名" focusedOnShow />
        </div>
        <Show when={props.onRegister} keyed>
          {(register) => (
            <Tooltip placement="top">
              <TooltipTrigger
                as="button"
                type="button"
                aria-label={createLabel()}
                onClick={() => register(searched())}
                class="flex size-10 shrink-0 items-center justify-center rounded-full border-[1.667px] border-semipro-ink text-semipro-ink hover:border-semipro-ink-hover hover:text-semipro-ink-hover [&_svg]:size-5"
              >
                <PlusIcon />
              </TooltipTrigger>
              <TooltipContent>{createLabel()}</TooltipContent>
            </Tooltip>
          )}
        </Show>
      </div>
      <div onTouchMove={letGoOfFocus} class="flex flex-col gap-3">
        <Show when={recentlyPlayed()} keyed>
          {(machines) => (
            <>
              <section aria-label="最近使った機種">
                <MachineList machines={machines} onChoose={props.onChoose} />
              </section>
              <hr class="border-border" />
            </>
          )}
        </Show>
        <Loaded outcome={finding()}>
          {(found) => (
            <Switch>
              <Match when={found.type === "found" && found.machines} keyed>
                {(machines) => <MachineList machines={machines} onChoose={props.onChoose} />}
              </Match>
              <Match when={found.type === "no-match"}>
                <EmptyState title="該当する機種がありません">
                  <Show when={props.onRegister}>「{searched()}」の算出条件を作ると、機種も一緒に登録されます。</Show>
                </EmptyState>
              </Match>
              <Match when={found.type === "none-registered" && app.delivery.state().type === "failed"}>
                <EmptyState title={UNDELIVERED_TITLE}>{UNDELIVERED}</EmptyState>
              </Match>
              <Match when={found.type === "none-registered"}>
                <EmptyState title="スロットの機種が1件も登録されていません">
                  <Show when={props.onRegister}>算出条件を作ると、その機種も一緒に登録されます。</Show>
                </EmptyState>
              </Match>
            </Switch>
          )}
        </Loaded>
      </div>
    </div>
  )
}

/** A machine's 判別力 on its line, its grade set a little off the words before it. */
function MachineDiscrimination(props: { readonly line: { readonly lead: string; readonly grade: string } }): JSX.Element {
  return (
    <span>
      {props.line.lead}
      <span class="ml-0.5">{props.line.grade}</span>
    </span>
  )
}
