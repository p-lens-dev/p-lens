import { Show, type JSX } from "solid-js"

import type { ReportMoved } from "../../../core/parlor/last-terms"
import type { PlayGameKind } from "../../../core/play/play"
import { Button } from "../../primitives/button"
import { reportMovedText } from "../../wording/parlor"

/** Said once under a parlor's terms where players report its corner otherwise than when it was last used, with a press that puts what they report now in; nothing is put in unasked. */
export function ReportMovedNote(props: { readonly gameKind: PlayGameKind; readonly moved: ReportMoved | undefined; readonly onApply: () => void }): JSX.Element {
  const text = (): string | undefined => (props.moved === undefined ? undefined : reportMovedText(props.gameKind, props.moved))
  return (
    <Show when={text()} keyed>
      {(said) => (
        <p role="status" class="flex animate-[emerge_1.6s_ease-out] flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary">
          {said}
          <Button variant="outline" size="small" onClick={() => props.onApply()}>
            反映
          </Button>
        </p>
      )}
    </Show>
  )
}
