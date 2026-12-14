import { For, type JSX } from "solid-js"

import { GUIDE_LINES, GUIDE_STANCES } from "./guide-wording"

/** How wide a cell is let be by how long its text runs: a short one on one line, a long one wide enough not to stand as a narrow column. */
const cellWidthOf = (text: string): string => (text.length <= 12 ? "whitespace-nowrap" : text.length <= 60 ? "min-w-48" : text.length <= 120 ? "min-w-72" : "min-w-96")

/**
 * サンプル帳簿の作られ方, for このアプリの仕様: what every sample book has
 * alike, then a table of each stance's days, hours, machines and leaving,
 * a stance to a row, scrolled sideways where the pane is narrow, the
 * stance's name staying in sight at the row's start.
 */
export function SampleBookGuide(): JSX.Element {
  const labels = (): readonly string[] => GUIDE_STANCES[0]?.items.map((item) => item.label) ?? []
  return (
    <>
      <p>{GUIDE_LINES.whole}</p>
      <p>{GUIDE_LINES.reckoning}</p>
      <div class="overflow-x-auto">
        <table class="text-xs">
          <thead>
            <tr class="border-b border-border text-left text-text-muted">
              <th scope="col" class="sticky left-0 bg-surface-2 py-1 pr-2 font-normal">打ち方</th>
              <For each={labels()}>{(label) => <th scope="col" class="whitespace-nowrap px-2 py-1 font-normal">{label}</th>}</For>
            </tr>
          </thead>
          <tbody>
            <For each={GUIDE_STANCES}>
              {(stance) => (
                <tr class="border-b border-border/50 align-top last:border-b-0">
                  <th scope="row" class="sticky left-0 whitespace-nowrap bg-surface-2 py-1 pr-2 text-left font-semibold text-text-primary">
                    {stance.name}
                  </th>
                  <For each={stance.items}>{(item) => <td class={`px-2 py-1 ${cellWidthOf(item.text)}`}>{item.text}</td>}</For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
      <p>{GUIDE_LINES.savings}</p>
    </>
  )
}
