import { For, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { ToggleGroup, ToggleGroupItem } from "../../primitives/toggle-group"
import type { Place } from "../../navigation/place"
import { chooseEmphasis, colourInUse, EMPHASES, emphasis, type Emphasis } from "../../theme/emphasis"
import { chooseRailLetters, RAIL_LETTERS, railLetters } from "../../theme/rail-letters"
import { ViewHeader } from "../shell/ViewHeader"
import { ThemeChoice } from "./ThemeChoice"
import { WeekStartChoice } from "./WeekStartChoice"

const EMPHASIS_NAMES: Readonly<Record<Emphasis, string>> = { actual: "収支", theoretical: "期待値" }

/** How the app looks on this device: whether it is light or dark — or as the device is, dark until changed — and which light and which dark theme, white and ash until changed; which of 収支 and 期待値 is in colour, 収支 until changed; how many characters of a book's name stand for it on the rail, one until changed, and the day the calendars' weeks begin on, Sunday until changed. */
export function AppearanceSettings(props: { readonly place: Place }): JSX.Element {
  return (
    <MainContent header={<ViewHeader place={props.place} title="外観" />}>
      <div class="max-w-5xl">
        <div class="flex flex-col gap-6 p-4">
          <ThemeChoice />
          <section class="flex flex-col gap-2">
            <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">収支/期待値の色強調の入れ替え</h2>
            <ToggleGroup
              value={emphasis()}
              onChange={(value: string | null) => {
                const chosen = EMPHASES.find((each) => each === value)
                if (chosen !== undefined) chooseEmphasis(chosen)
              }}
              aria-label="収支/期待値の色強調の入れ替え"
            >
              <For each={EMPHASES}>{(each) => <ToggleGroupItem value={each}>{EMPHASIS_NAMES[each]}</ToggleGroupItem>}</For>
            </ToggleGroup>
            <p class="text-xs text-text-muted">
              現在設定は<span class={colourInUse("positive")}>●</span>/<span class={colourInUse("negative")}>●</span>。
            </p>
          </section>
          <section class="flex flex-col gap-2">
            <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">帳簿アイコンの文字数</h2>
            <ToggleGroup
              value={String(railLetters())}
              onChange={(value: string | null) => {
                const chosen = RAIL_LETTERS.find((letters) => String(letters) === value)
                if (chosen !== undefined) chooseRailLetters(chosen)
              }}
              aria-label="帳簿アイコンの文字数"
            >
              <For each={RAIL_LETTERS}>{(letters) => <ToggleGroupItem value={String(letters)}>{letters}文字</ToggleGroupItem>}</For>
            </ToggleGroup>
            <p class="text-xs text-text-muted">一覧に並ぶ帳簿アイコンの表示文字数。絵文字を含みます。</p>
          </section>
          <WeekStartChoice />
        </div>
      </div>
    </MainContent>
  )
}
