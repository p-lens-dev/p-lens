import { Show, type JSX } from "solid-js"

import type { BookId } from "../../../core/book/book"
import type { PlayGameKind } from "../../../core/play/play"
import type { LocateError } from "../../../location/port/locator"
import { useApp } from "../../context"
import { InfoMarkIcon, PlusIcon } from "../../primitives/icons"
import { leaveFor } from "../../primitives/leaving"
import { toast } from "../../primitives/toast"
import { locateFailedText, PARLOR_DETAIL_OFFLINE, SHOW_LISTED_PARLOR, SUBMIT_PARLOR, SURVEY_OFFLINE } from "../../wording/parlor"
import { subjectAddress, submitAddress } from "../live/submission-return"
import type { ParlorOffer } from "../parlor-offers/parlor-offers"

const ROUND_BUTTON = "mb-1 flex size-8 shrink-0 items-center justify-center rounded-full border-[1.333px] border-current text-text-secondary hover:text-text-primary [&_svg]:size-4"

/** What stands at the end of the opening balance's parlor: the way to submit one the list lacks, `typed` being the name left there, or, a listed one `chosen`, to what the survey says of it. */
export function ParlorButton(props: { readonly bookId: BookId; readonly game: PlayGameKind; readonly chosen: ParlorOffer | undefined; readonly typed: string }): JSX.Element {
  const app = useApp()
  /** Off to survey.p-lens.jp to submit a parlor the list lacks; a build that names no survey says so instead of going nowhere. */
  const submitParlor = (): void => {
    if (app.services.surveyUrl === undefined) {
      toast({ title: "店舗の申請はまだ準備中です" })
      return
    }
    leaveFor(submitAddress(app.services.surveyUrl, window.location.origin, { type: "savings", game: props.game, bookId: props.bookId }, props.typed), SURVEY_OFFLINE)
  }
  /** Where to look up the chosen parlor at the survey, where it is a listed one and there is a survey: the plus leads there instead. */
  const lookingUp = (): string | undefined =>
    props.chosen?.listedId === undefined || app.services.surveyUrl === undefined ? undefined : subjectAddress(app.services.surveyUrl, window.location.origin, { type: "savings", game: props.game, bookId: props.bookId }, { id: props.chosen.listedId, name: props.chosen.name })
  return (
    <Show
      when={lookingUp()}
      keyed
      fallback={
        <button type="button" aria-label={SUBMIT_PARLOR} title={SUBMIT_PARLOR} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={submitParlor} class={ROUND_BUTTON}>
          <PlusIcon />
        </button>
      }
    >
      {(address) => (
        <button type="button" aria-label={SHOW_LISTED_PARLOR} title={SHOW_LISTED_PARLOR} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => leaveFor(address, PARLOR_DETAIL_OFFLINE)} class={ROUND_BUTTON}>
          <InfoMarkIcon />
        </button>
      )}
    </Show>
  )
}

/** Under the parlor's field, why the parlors are not offered nearest first, where the device could not be placed. */
export function LocateFailure(props: { readonly error: LocateError | undefined }): JSX.Element {
  return (
    <Show when={props.error} keyed>
      {(error) => <p class="text-xs text-text-muted">{locateFailedText(error)}</p>}
    </Show>
  )
}
