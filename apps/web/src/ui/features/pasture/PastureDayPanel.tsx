import { AuxPanel } from "solid-gathering-shell"
import type { JSX } from "solid-js"

import type { BookId } from "../../../core/book/book"
import type { IsoDate } from "../../../core/calendar/calendar"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { CloseIcon } from "../../primitives/icons"
import { pastureDayTitle } from "./wording"
import { SaidOfDay } from "./SaidOfDay"

/** One day of the pasture beside it, under its date, and what the book says of it. */
export function PastureDayPanel(props: { readonly place: Place; readonly bookId: BookId; readonly day: IsoDate }): JSX.Element {
  const moves = useMoves()
  return (
    <AuxPanel
      header={
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <h2 class="min-w-0 flex-1 truncate font-semibold text-text-primary">{pastureDayTitle(props.day)}</h2>
          <button type="button" class="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-surface-3 hover:text-text-primary" onClick={() => moves.up(props.place)}>
            <CloseIcon label="閉じる" />
          </button>
        </div>
      }
      resizeLabel="詳細パネルの幅を変える"
    >
      <SaidOfDay bookId={props.bookId} day={props.day} />
    </AuxPanel>
  )
}
