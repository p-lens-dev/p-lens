import { For, type JSX } from "solid-js"

import { GUIDE_LINES, GUIDE_STANCES } from "./guide-wording"

/** サンプル帳簿の作られ方, for このアプリの仕様: what every sample book has alike, then each stance's days, hours, machines and leaving, one stance at a time. */
export function SampleBookGuide(): JSX.Element {
  return (
    <>
      <p>{GUIDE_LINES.whole}</p>
      <p>{GUIDE_LINES.reckoning}</p>
      <For each={GUIDE_STANCES}>
        {(stance) => (
          <div class="flex flex-col gap-1">
            <p class="font-semibold text-text-primary">{stance.name}</p>
            <ul class="flex list-disc flex-col gap-1 pl-5">
              <For each={stance.items}>
                {(item) => (
                  <li>
                    <span class="font-semibold text-text-primary">{item.label}</span>：{item.text}
                  </li>
                )}
              </For>
            </ul>
          </div>
        )}
      </For>
      <p>{GUIDE_LINES.savings}</p>
    </>
  )
}
