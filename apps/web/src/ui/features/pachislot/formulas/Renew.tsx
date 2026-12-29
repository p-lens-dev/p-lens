import type { JSX } from "solid-js"

import { bookNameOf, type PachislotMachineDetail } from "../../../../core/catalog/catalog"
import type { Formula } from "../../../../core/pachislot/formula"
import { useMoves } from "../../../navigation/moves"
import { ButtonPopover } from "../../../primitives/popover"
import { useStartForm } from "../../live/start-form"
import { remadeIn } from "./remaking"

/** One of the two figures a person may have in hand, with what is made of it. */
function Choice(props: { readonly icon: string; readonly figures: string; readonly makes: string; readonly onPress: () => void }): JSX.Element {
  return (
    <button type="button" onClick={() => props.onPress()} class="flex items-center gap-3 rounded-lg border border-text-secondary/80 px-3 py-2 text-left hover:bg-surface-3">
      <span class="text-xl" aria-hidden="true">
        {props.icon}
      </span>
      <span class="flex flex-col">
        <span class="text-sm font-semibold text-text-primary">{props.figures}</span>
        <span class="text-xs text-text-muted">{props.makes}</span>
      </span>
    </button>
  )
}

/**
 * The way from a formula to what is made of it: the formula made anew by
 * figures published since, or a hypothesis hung on it. It asks only where
 * the figures in hand are from; which formula they go with is the one it
 * stands beside.
 */
export function Renew(props: { readonly found: PachislotMachineDetail; readonly of: Formula }): JSX.Element {
  const moves = useMoves()
  const start = useStartForm()
  return (
    <ButtonPopover label="更新する">
      {(close) => (
        <div class="flex flex-col gap-2">
          <p>入れる数字はどっちですか？</p>
          <Choice
            icon="📖"
            figures="解析で出た数字"
            makes="算出条件を作り直す"
            onPress={() => {
              close()
              start.updatePachislot({ machine: { type: "catalog", machineId: props.found.machine.id, name: bookNameOf(props.found.machine) }, remakeFrom: props.of.id })
              moves.go({ kind: "pachislot-formula-new", tab: remadeIn(props.of) })
            }}
          />
          <Choice
            icon="💭"
            figures="自分の予想"
            makes="仮説条件を作る"
            onPress={() => {
              close()
              moves.go({ kind: "pachislot-hypothesis-new", machineId: props.found.machine.id, from: props.of.id })
            }}
          />
        </div>
      )}
    </ButtonPopover>
  )
}
