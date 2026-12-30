import { createSignal, Show, type JSX } from "solid-js"

import type { Weighable } from "../../application/pachinko/inference"
import { basisOf, type Formula } from "../../core/pachinko/formula"
import { Button } from "../../ui/primitives/button"
import { PanelDialog } from "../../ui/primitives/dialog"
import { Counter } from "./Counter"
import { SUNK_BUTTON, SUNK_LEAD, SUNK_TITLE } from "./wording"

/**
 * ハマり台の投資額 on a formula's card beside 「これを使う」 — above it on a phone, at its left wider: a press opens
 * a panel where a cabinet's data counter is typed in and what it took in
 * cash played out by this formula. The panel is open too while the address
 * says so (`shown`), and closing it then is the page's to do (`onClosed`).
 * A formula with no basis has nothing to play out from, and no button.
 */
export function SunkButton(props: { readonly formula: Formula; readonly ballValue: number | undefined; readonly shown: boolean; readonly onClosed: () => void }): JSX.Element {
  const [pressed, setPressed] = createSignal(false)
  const close = (): void => {
    setPressed(false)
    if (props.shown) props.onClosed()
  }
  const weighable = (): Weighable | undefined => ((basis) => (basis === undefined ? undefined : { formula: props.formula, basis }))(basisOf(props.formula))
  return (
    <Show when={weighable()} keyed>
      {(found) => (
        <>
          <Button variant="secondary" size="small" onClick={() => setPressed(true)}>
            {SUNK_BUTTON}
          </Button>
          <PanelDialog open={pressed() || props.shown} title={SUNK_TITLE} onClosed={close}>
            <p class="text-xs text-text-muted">{SUNK_LEAD}</p>
            <Counter weighable={found} ballValue={props.ballValue} />
          </PanelDialog>
        </>
      )}
    </Show>
  )
}
