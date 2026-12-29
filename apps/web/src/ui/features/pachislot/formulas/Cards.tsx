import { Index, Show, type JSX } from "solid-js"

import { type FormulaListing, type MyMarks } from "../../../../core/formula/standing"
import { discriminationOf } from "../../../../core/pachislot/discrimination"
import { combinedTellsMore } from "../../../../core/pachislot/figures"
import type { Formula, SettingDistribution } from "../../../../core/pachislot/formula"
import { Button } from "../../../primitives/button"
import { HeartIcon, QuestionIcon } from "../../../primitives/icons"
import { formulaIdLabel } from "../../../wording/catalog"
import { discriminationText, formulaText, oddsText, payoutRateText, sharesText, UNCHECKED } from "../../../wording/pachislot/formula"
import { Counts } from "./Counts"
import { KindMark } from "./KindMark"

function Favorite(props: { readonly on: boolean; readonly label: string; readonly onToggle: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => props.onToggle()}
      aria-pressed={props.on}
      aria-label={props.label}
      title="お気に入り（次に自動で選ばれます）"
      class="flex size-8 items-center justify-center rounded hover:bg-surface-3 [&_svg]:size-5"
      classList={{ "text-negative": props.on, "text-text-muted": !props.on }}
    >
      <HeartIcon filled={props.on} />
    </button>
  )
}

function Standing(props: {
  readonly listing: FormulaListing<Formula> | FormulaListing<SettingDistribution>
  readonly mine: MyMarks
  readonly favorite: boolean
  readonly verifiable: boolean
  /** Whether one of its hypotheses is used in its place where nobody chooses: it is then taken as itself, without them. */
  readonly passedOver?: boolean
  readonly onUse: () => void
}): JSX.Element {
  return (
    <footer class="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
      <Counts standing={props.listing.standing} mine={props.mine} favorite={props.favorite} verifiable={props.verifiable} favoritesShown />
      <Show
        when={props.passedOver === true}
        fallback={
          <button type="button" onClick={() => props.onUse()} class="ml-auto shrink-0 whitespace-nowrap rounded bg-amateur px-3 py-1 text-sm font-medium text-on-amateur hover:bg-amateur-hover">
            これを使う
          </button>
        }
      >
        <Button variant="outline" size="small" class="ml-auto shrink-0" onClick={() => props.onUse()}>
          仮説なしで使う
        </Button>
      </Show>
    </footer>
  )
}

/**
 * One pachislot formula at a glance: its 機械割 from the lowest setting level
 * to the highest, which is its name, its id under it, its 判別力 — what it
 * ranks by first — each level's rate and odds — its 合算 where that says
 * more than its bonuses, else each bonus's, a CZ's beside an AT's — and
 * what people have done with it; and under all that its hypotheses.
 */
export function FormulaCard(props: {
  readonly listing: FormulaListing<Formula>
  /** Whether the person's own books keep it as a favourite. */
  readonly favorite: boolean
  /** What this member has done with it, as their own books say. */
  readonly mine: MyMarks
  readonly passedOver: boolean
  /** The hypotheses hung under it, none where it has none. */
  readonly hypotheses: JSX.Element
  readonly onHelp: () => void
  readonly onToggleFavorite: () => void
  readonly onUse: () => void
}): JSX.Element {
  return (
    <article class="flex flex-col gap-2 rounded-lg border border-border px-4 py-3">
      <header class="flex items-center gap-2">
        <KindMark kind={props.listing.formula.kind} />
        <div class="min-w-0 flex-1">
          <h3 class="truncate font-semibold tabular-nums text-text-primary">{formulaText(props.listing.formula.figures)}</h3>
          <p class="text-[11px] tabular-nums text-text-muted">
            {formulaIdLabel(props.listing.formula.id)}
            <Show when={props.listing.formula.unchecked}>{` ・${UNCHECKED}`}</Show>
          </p>
        </div>
        <Favorite on={props.favorite} label="この算出条件をお気に入りにする" onToggle={props.onToggleFavorite} />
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
      <p class="text-xs tabular-nums text-text-secondary" title="カウンターを1日（通常時8000G）付けたとき、高設定域と低設定域をどれだけ見分けられるか（100点満点）">
        {discriminationText(discriminationOf(props.listing.formula.basis.normalized, props.listing.formula.figures))}
      </p>
      <ul class="flex flex-col gap-y-1 text-xs tabular-nums text-text-secondary">
        <Index each={props.listing.formula.figures}>
          {(figures) => (
            <li class="flex flex-wrap gap-x-1">
              <span class="whitespace-nowrap">
                設定{figures().settingLevel} <span class="text-text-primary">{payoutRateText(figures().payoutRate)}</span>
              </span>
              <Show when={combinedTellsMore(figures())} fallback={<Index each={figures().bonuses}>{(bonus) => <span class="whitespace-nowrap text-text-muted">{bonus().label} {oddsText(bonus().oneIn)}</span>}</Index>}>
                <span class="whitespace-nowrap text-text-muted">合算 {oddsText(figures().combinedOneIn)}</span>
              </Show>
            </li>
          )}
        </Index>
      </ul>
      <Standing listing={props.listing} mine={props.mine} favorite={props.favorite} verifiable passedOver={props.passedOver} onUse={props.onUse} />
      {props.hypotheses}
    </article>
  )
}

/** One 設定配分 at a glance: what it is a spread for, its shares, and what people have done with it. */
export function SettingDistributionCard(props: {
  readonly listing: FormulaListing<SettingDistribution>
  /** Whether the person's own books keep it as a favourite. */
  readonly favorite: boolean
  /** What this member has done with it, as their own books say. */
  readonly mine: MyMarks
  readonly onToggleFavorite: () => void
  readonly onToggleAdoption: () => void
  readonly onUse: () => void
}): JSX.Element {
  return (
    <article class="flex flex-col gap-2 rounded-lg border border-border px-4 py-3">
      <header class="flex items-center gap-2">
        <h3 class="min-w-0 flex-1 truncate font-semibold text-text-primary">{props.listing.formula.label}</h3>
        <button
          type="button"
          onClick={() => props.onToggleAdoption()}
          aria-pressed={props.mine.adopted}
          class="rounded px-2 py-1 text-xs hover:bg-surface-3"
          classList={{ "text-accent font-semibold": props.mine.adopted, "text-text-muted": !props.mine.adopted }}
        >
          {props.mine.adopted ? "イチオシ中" : "イチオシにする"}
        </button>
        <Favorite on={props.favorite} label="この設定配分をお気に入りにする" onToggle={props.onToggleFavorite} />
      </header>
      <p class="text-xs tabular-nums text-text-secondary">{sharesText(props.listing.formula.shares)}</p>
      <Standing listing={props.listing} mine={props.mine} favorite={props.favorite} verifiable={false} onUse={props.onUse} />
    </article>
  )
}
