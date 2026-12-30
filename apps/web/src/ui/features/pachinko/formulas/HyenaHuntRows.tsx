import type { PlayDto } from "@p-lens/contracts/pachinko"
import { createResource, createSignal, For, Show, type JSX } from "solid-js"

import { hyenaHuntTable, tableInitialSpins } from "../../../../application/pachinko/hyena-hunt"
import type { Basis } from "../../../../core/pachinko/formula"
import { firstGainingRow } from "../../../../core/pachinko/hyena-hunt"
import { useApp } from "../../../context"
import { bringIntoView } from "../../../primitives/bring-into-view"
import { Loaded } from "../../../primitives/states"
import { formatCount, theoreticalFigureText } from "../../../wording/numbers"
import { HyenaHuntRun } from "./HyenaHuntRun"
import { seal } from "../../../../mummer"

/**
 * 遊タイム狙い a row a count, under `fields`, where what it is reckoned at is
 * typed: `play` is what they come to, or none while they do not read. The
 * first row that gains stands chosen until another is. Choosing a row
 * samples that count on this device; the button to is there from the
 * first, and says through `onUnready` that the fields do not read.
 * `brought` is a place asking for the table: that row is brought to the
 * middle of the view once it is reckoned, or the table where none gains.
 */
export function HyenaHuntRows(props: { readonly basis: Basis; readonly reliefDrive: number; readonly play: PlayDto | undefined; readonly brought: boolean; readonly fields: JSX.Element; readonly onUnready: () => void }): JSX.Element {
  const app = useApp()
  const [chosen, setChosen] = createSignal<number | undefined>(undefined)
  const [rows] = createResource(
    () => props.play,
    (conditions) => hyenaHuntTable(app.services.pachinko, props.basis, conditions, tableInitialSpins(props.reliefDrive)),
  )
  const line = (): number | undefined => ((found) => (found?.ok === true ? firstGainingRow(found.value)?.initialSpins : undefined))(rows.latest)
  const seated = (): number | undefined => chosen() ?? line()
  const bring = bringIntoView(
    () => props.brought,
    () => rows.latest?.ok === true,
  )
  return (
    <section ref={bring.fallback} class="flex flex-col gap-3" aria-label="遊タイム狙い">
      <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">遊タイム狙い（{formatCount(props.reliefDrive)}回転で発動）</h2>
      {props.fields}
      <Show when={props.play} fallback={<p class="text-xs text-text-muted">回転率と交換率を入れると、何回転から打てばいくらになるかの表が出ます。</p>}>
        <Loaded outcome={rows()}>
          {(found) => (
            <table class="w-full max-w-xl text-sm tabular-nums">
              <thead>
                <tr class="text-left text-xs text-text-muted">
                  <th class="py-1 font-normal">打ち始め</th>
                  <th class="py-1 text-right font-normal">期待値</th>
                  <th class="py-1 text-right font-normal">遊タイム到達</th>
                  <th class="py-1 text-right font-normal">平均投資</th>
                </tr>
              </thead>
              <tbody>
                <For each={found}>
                  {(row) => (
                    <tr ref={(element) => line() === row.initialSpins && bring.target(element)} class="border-t border-border hover:bg-surface-3/60" classList={{ "bg-accent/10": seated() === row.initialSpins }}>
                      <td class="py-1.5">
                        <button type="button" class="text-accent hover:underline" aria-pressed={seated() === row.initialSpins} onClick={() => setChosen(row.initialSpins)}>
                          {formatCount(row.initialSpins)}回転
                        </button>
                      </td>
                      <td class="py-1.5 text-right font-semibold">
                        {theoreticalFigureText(seal.formula(row.yen))}
                      </td>
                      <td class="py-1.5 text-right">{(row.reliefDriveProbability * 100).toFixed(1)}%</td>
                      <td class="py-1.5 text-right">{formatCount(Math.round(row.spins))}回転</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          )}
        </Loaded>
        <p class="text-xs text-text-muted">打ち始めの回転数を選ぶと、そこからシミュレーションします。</p>
      </Show>
      <HyenaHuntRun basis={props.basis} initialSpins={seated() ?? 0} play={props.play} onUnready={props.onUnready} />
    </section>
  )
}
