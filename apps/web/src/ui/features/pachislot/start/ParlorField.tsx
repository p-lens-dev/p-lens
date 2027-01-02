import { createMemo, createSignal, Show, type JSX } from "solid-js"

import { nearestFirst, whereabouts } from "../../../../core/parlor/distance"
import type { SubmissionId } from "../../../../core/parlor/parlor"
import { ALL_PARLORS_FOUND_UP_TO, parlorMatches } from "../../../../core/parlor/search"
import { foundBy } from "../../../../core/text/search-key"
import type { Coordinates, ParlorList, SharedParlor, SharedParlorId } from "../../../../core/parlor/shared"
import type { Result } from "../../../../core/result/result"
import type { LocateError } from "../../../../location/port/locator"
import type { Submission } from "../../../../parlors/port/submission-store"
import { Combobox } from "../../../primitives/combobox"
import { PlusIcon, BareInfoIcon } from "../../../primitives/icons"
import { toast } from "../../../primitives/toast"
import { locateRequest, parlorChoiceText, parlorNote } from "../../../wording/parlor"
import { TYPED_PARLOR_REFUSED } from "../../../wording/typed-parlor"
import type { ParlorChoice } from "../../live/start-form"
import { locateAddress, subjectAddress, submitAddress } from "../../live/submission-return"
import { seal } from "../../../../mummer"
import { leaveFor, stayWhileOffline } from "../../../primitives/leaving"
import { locateFailedText, PARLOR_DETAIL_OFFLINE, SHOW_LISTED_PARLOR, SUBMIT_PARLOR, SURVEY_OFFLINE } from "../../../wording/parlor"

/** A parlor this device submitted, as the field offers it: waiting on the list, or turned down by it. */
interface Waiting {
  readonly submission: Submission
  readonly rejected: boolean
}

/** The device's submissions the list has not taken yet, each marked if the list turned it down. */
const waitingOf = (list: ParlorList, submissions: readonly Submission[]): readonly Waiting[] =>
  submissions
    .filter((kept) => !list.parlors.some((parlor) => parlor.submissions.includes(kept.submission)))
    .map((kept) => ({ submission: kept, rejected: list.rejections.some((rejection) => rejection.submission === kept.submission) }))

const choiceKey = (choice: ParlorChoice): string | undefined =>
  choice.type === "listed" ? `listed:${choice.id}` : choice.type === "submitted" ? `submitted:${choice.submission}` : undefined

const choiceOf = (key: string | undefined): ParlorChoice => {
  if (key?.startsWith("listed:") === true) return { type: "listed", id: key.slice("listed:".length) as SharedParlorId }
  if (key?.startsWith("submitted:") === true) return { type: "submitted", submission: key.slice("submitted:".length) as SubmissionId }
  return { type: "none" }
}

/** Where the device is, once it has answered: a place, or why it could not say. */
export type Located = Result<Coordinates, LocateError>

/**
 * The parlor: the listed parlors nearest first once the device says where it
 * is — worked out here, sent nowhere — or by prefecture and name until then,
 * searched by name, reading or any word they are known by; then this
 * device's submissions still waiting on the list.
 * Nothing is chosen for the person: where they are only orders the list.
 * Not listed, it is
 * submitted at survey.p-lens.jp with the plus — which never takes the
 * focus — a name typed that chose no parlor going with it, and comes back
 * waiting. A listed parlor chosen, the plus is an i in the same ring
 * instead, leading to what the survey knows of that parlor. The list's parlors not yet placed on the
 * map are offered too, marked, and come first among what a search finds; one chosen where a play
 * is about to start (`asksPosition`), a request to report where it is
 * comes slowly into view under the field, leading to the survey: once a
 * play is under way, nobody stops to report it. A name
 * typed that chose no parlor stays as typed, in red, with why no play is
 * started on it. Left empty, the play has no parlor and is
 * recorded by its totals in yen.
 */
export function ParlorField(props: {
  readonly list: ParlorList
  readonly submissions: readonly Submission[]
  readonly here: Located | undefined
  readonly choice: ParlorChoice
  readonly surveyUrl: string | undefined
  /** Whether a parlor chosen that the list has not placed asks to be placed. */
  readonly asksPosition: boolean
  /** The field holds a name that was typed and chose no parlor. */
  readonly typedOnly: boolean
  /** What the field holds as typed: a name that chose no parlor is what the plus submits. */
  readonly typed: string
  readonly onChoose: (choice: ParlorChoice) => void
  readonly onTyped: (typed: string) => void
}): JSX.Element {
  const waiting = (): readonly Waiting[] => waitingOf(props.list, props.submissions)
  const [searching, setSearching] = createSignal(false)
  /** A typed name is refused once the field is left with it, and not while it is still a search. */
  const refused = (): boolean => props.typedOnly && !searching()
  /** The list's parlors by id: a search asks about every option in turn, and finding each among them all would be the list times itself. */
  const listedById = createMemo(() => new Map(props.list.parlors.map((parlor) => [parlor.id as string, parlor])))
  const listed = (): readonly { readonly parlor: SharedParlor; readonly note: string }[] => {
    const here = props.here
    return here?.ok === true
      ? nearestFirst(props.list.parlors, here.value).map((near) => ({ parlor: near.parlor, note: parlorNote(near.parlor, near.metres) }))
      : props.list.parlors.map((parlor) => ({ parlor, note: parlorNote(parlor, undefined) }))
  }
  const options = createMemo(() => [
    ...listed().map((entry) => ({ value: `listed:${entry.parlor.id}`, label: parlorChoiceText(seal.parlor(entry.parlor.name)), note: entry.note, foundFirst: whereabouts(entry.parlor) === undefined })),
    ...waiting().map((entry) => ({ value: `submitted:${entry.submission.submission}`, label: parlorChoiceText(seal.parlor(entry.submission.name)), note: entry.rejected ? "申請は却下" : "申請中" })),
  ])
  const matches = (key: string, typed: string): boolean => {
    const choice = choiceOf(key)
    if (choice.type === "listed") {
      const parlor = listedById().get(choice.id)
      return parlor !== undefined && parlorMatches(parlor, typed)
    }
    const kept = choice.type === "submitted" ? props.submissions.find((candidate) => candidate.submission === choice.submission) : undefined
    return kept !== undefined && foundBy([kept.name], typed)
  }
  /**
   * Off to survey.p-lens.jp to submit the parlor, coming back here with it.
   * A build that names no survey says so instead of going nowhere.
   */
  const submit = (): void => {
    if (props.surveyUrl === undefined) {
      toast({ title: "店舗の申請はまだ準備中です", description: "一覧にない店舗は、店舗名なしで記録できます。" })
      return
    }
    leaveFor(submitAddress(props.surveyUrl, window.location.origin, { type: "start", game: "pachislot" }, props.typedOnly ? props.typed : ""), SURVEY_OFFLINE)
  }
  /** The listed parlor chosen, where the field shows it rather than a name typed over it, and there is a survey to look it up at. */
  const chosenListed = (): { readonly parlor: SharedParlor; readonly survey: string } | undefined => {
    const choice = props.choice
    const parlor = choice.type === "listed" && !props.typedOnly ? listedById().get(choice.id) : undefined
    return parlor === undefined || props.surveyUrl === undefined ? undefined : { parlor, survey: props.surveyUrl }
  }
  /**
   * The chosen parlor, where the list has it without a position, and there
   * is a survey to report one at. The same parlor is the same answer, so
   * what is shown of it stays as it is while the rest of the form is typed into.
   */
  const unplaced = createMemo(
    (): { readonly parlor: SharedParlor; readonly survey: string } | undefined => {
      const choice = props.choice
      const parlor = choice.type === "listed" ? listedById().get(choice.id) : undefined
      return !props.asksPosition || parlor === undefined || parlor.location !== undefined || props.surveyUrl === undefined ? undefined : { parlor, survey: props.surveyUrl }
    },
    undefined,
    { equals: (was, now) => was?.parlor === now?.parlor && was?.survey === now?.survey },
  )
  return (
    <div class="grid grid-cols-1 gap-x-2 gap-y-1.5 @roomy:grid-cols-2">
      <div class="flex min-w-0 items-end gap-2">
        <div class="min-w-0 flex-1">
          <Combobox
            label="店舗"
            options={options()}
            value={choiceKey(props.choice)}
            onChange={(key) => props.onChoose(choiceOf(key))}
            allFoundUpTo={ALL_PARLORS_FOUND_UP_TO}
            matches={matches}
            placeholder="店舗名なし"
            invalid={refused()}
            onTyped={props.onTyped}
            onSearching={setSearching}
          />
        </div>
        <Show
          when={chosenListed()}
          keyed
          fallback={
            <button
              type="button"
              aria-label={SUBMIT_PARLOR}
              title={SUBMIT_PARLOR}
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={submit}
              class="mb-1 flex size-8 shrink-0 items-center justify-center rounded-full border-[1.333px] border-current text-text-secondary hover:text-text-primary [&_svg]:size-4"
            >
              <PlusIcon />
            </button>
          }
        >
          {(found) => (
            <button
              type="button"
              aria-label={SHOW_LISTED_PARLOR}
              title={SHOW_LISTED_PARLOR}
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => leaveFor(subjectAddress(found.survey, window.location.origin, { type: "start", game: "pachislot" }, found.parlor), PARLOR_DETAIL_OFFLINE)}
              class="mb-1 flex size-8 shrink-0 items-center justify-center rounded-full border-[1.333px] border-current text-text-secondary hover:text-text-primary [&_svg]:size-4"
            >
              <BareInfoIcon />
            </button>
          )}
        </Show>
      </div>
      <Show when={((here) => (here?.ok === false ? here.error : undefined))(props.here)} keyed>
        {(error) => <p class="col-start-1 text-xs text-text-muted">{locateFailedText(error)}</p>}
      </Show>
      <Show when={refused()}>
        <p role="alert" class="col-start-1 text-xs text-negative">
          {TYPED_PARLOR_REFUSED}
        </p>
      </Show>
      <Show when={unplaced()} keyed>
        {(found) => (
          <a
            href={locateAddress(found.survey, window.location.origin, { type: "start", game: "pachislot" }, found.parlor)}
            onClick={(event) => stayWhileOffline(event, SURVEY_OFFLINE)}
            class="col-start-1 animate-[emerge_1.6s_ease-out] text-xs text-text-secondary underline underline-offset-2 hover:text-text-primary"
          >
            {locateRequest(found.parlor)}
          </a>
        )}
      </Show>
    </div>
  )
}
