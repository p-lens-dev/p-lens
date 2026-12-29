import { For, Show, type JSX } from "solid-js"

import { borderOf } from "../../../../core/pachinko/theoretical-value"
import type { FormulaListing, MyMarks, Selection } from "../../../../core/formula/standing"
import { assumedSettingLevelOf, supportDriftOf, type Formula } from "../../../../core/pachinko/formula"
import { HeartIcon, QuestionIcon, ShieldIcon } from "../../../primitives/icons"
import { formulaIdLabel } from "../../../wording/catalog"
import { formulaBorderLines, markedFormulaText, oneInText } from "../../../wording/pachinko/formula"
import { Counts } from "./Counts"
import { KindMark } from "./KindMark"
import { SelectionReason } from "./SelectionReason"

/**
 * One formula at a glance: its key figures, which are its name — enough for most people — its id
 * under them, which tells it from another of the same figures and can be passed on, and
 * what people have done with it. Why it is the one chosen, if it is, shows as
 * an icon that arrives with it; a stronger formula elsewhere, as a pulse.
 */
export function FormulaCard(props: {
  readonly listing: FormulaListing<Formula>
  /** Whether the person's own books keep it as a favourite. */
  readonly favorite: boolean
  /** What this member has done with it, as their own books say. */
  readonly mine: MyMarks
  readonly ballValue: number | undefined
  readonly reason?: Selection<Formula>["by"]
  readonly stronger?: FormulaListing<Formula> | undefined
  readonly onStronger?: () => void
  readonly onHelp: () => void
  readonly onToggleFavorite: () => void
  readonly onUse?: () => void
  /**
   * What is put beside 「これを使う」, where a screen has something more to
   * do with the formula: on a phone above it, at the right of the figures,
   * and wider at its left.
   */
  readonly besideFigures?: JSX.Element
}): JSX.Element {
  const figures = (): FormulaListing<Formula>["formula"]["figures"] => props.listing.formula.figures
  return (
    <article class="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg border border-border px-4 py-3 @roomy:grid-cols-[1fr_auto_auto]" classList={{ "border-accent bg-accent/5": props.reason !== undefined }}>
      <header class="col-span-full flex items-center gap-2">
        <Show when={props.reason} keyed>
          {(reason) => <SelectionReason by={reason} class="size-5" />}
        </Show>
        <KindMark kind={props.listing.formula.kind} />
        <div class="min-w-0 flex-1">
          <h3 class="truncate font-semibold tabular-nums text-text-primary">{markedFormulaText(props.listing.formula.figures)}</h3>
          <p class="text-[11px] tabular-nums text-text-muted">{formulaIdLabel(props.listing.formula.id)}</p>
        </div>
        <Show when={props.stronger !== undefined && props.onStronger} keyed>
          {(open) => (
            <button
              type="button"
              onClick={() => open()}
              class="relative flex size-8 items-center justify-center rounded text-positive hover:bg-surface-3 [&_svg]:size-5"
              aria-label="もっと検証された算出条件があります"
              title="もっと検証された算出条件があります"
            >
              <span class="absolute inset-1 animate-ping rounded-full bg-positive/30" aria-hidden="true" />
              <ShieldIcon />
            </button>
          )}
        </Show>
        <button
          type="button"
          onClick={() => props.onToggleFavorite()}
          aria-pressed={props.favorite}
          aria-label="この算出条件をお気に入りにする"
          title="お気に入り（次に自動で選ばれます）"
          class="flex size-8 items-center justify-center rounded hover:bg-surface-3 [&_svg]:size-5"
          classList={{ "text-negative": props.favorite, "text-text-muted": !props.favorite }}
        >
          <HeartIcon filled={props.favorite} />
        </button>
        <button
          type="button"
          onClick={() => props.onHelp()}
          aria-label="算出条件を見る"
          title="算出条件を見る"
          class="flex size-8 items-center justify-center rounded text-semipro-ink hover:bg-surface-3 hover:text-semipro-ink-hover [&_svg]:size-5"
        >
          <QuestionIcon />
        </button>
      </header>
      <dl class="flex flex-wrap gap-x-6 gap-y-1 text-sm @roomy:col-span-full">
        <Show when={figures().totalChanceOneIn} keyed>
          {(total) => (
            <div>
              <dt class="text-xs text-text-muted">トータル確率</dt>
              <dd class="tabular-nums text-text-primary">{oneInText(total)}</dd>
            </div>
          )}
        </Show>
        <Show when={props.ballValue} keyed>
          {(value) => (
            <div>
              <dt class="text-xs text-text-muted">現金ボーダー</dt>
              <dd class="flex flex-col tabular-nums text-text-primary">
                <For each={formulaBorderLines(borderOf(figures(), value), supportDriftOf(props.listing.formula), assumedSettingLevelOf(props.listing.formula))}>{(line, index) => <span class={index() === 0 ? undefined : "text-xs text-text-muted"}>{line}</span>}</For>
              </dd>
            </div>
          )}
        </Show>
      </dl>
      <Show when={props.besideFigures} keyed>
        {(beside) => <div class="justify-self-end self-end @roomy:col-start-2 @roomy:row-start-3 @roomy:self-center">{beside}</div>}
      </Show>
      <footer class="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <Counts standing={props.listing.standing} mine={props.mine} favorite={props.favorite} />
      </footer>
      <Show when={props.onUse} keyed>
        {(use) => (
          <button type="button" onClick={() => use()} class="justify-self-end whitespace-nowrap rounded bg-amateur px-3 py-1 text-sm font-medium text-on-amateur hover:bg-amateur-hover">
            これを使う
          </button>
        )}
      </Show>
    </article>
  )
}
