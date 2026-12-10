import { AuxPanel } from "solid-gathering-shell"
import { createResource, createSignal, onCleanup, onMount, Show, type JSX } from "solid-js"

import { loadWalkAwayDay, noteWalkAway, setWalkAwayMood, type WalkAwayDay } from "../../../application/pasture"
import type { BookId } from "../../../core/book/book"
import type { IsoDate } from "../../../core/calendar/calendar"
import { Ok } from "../../../core/result/result"
import { keptWalkAwayNote, MOODS, type Mood } from "../../../core/walk-away/walk-away"
import { useApp } from "../../context"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { Button, SWITCHED_ON } from "../../primitives/button"
import { cn } from "../../primitives/cn"
import { CloseIcon } from "../../primitives/icons"
import { toast } from "../../primitives/toast"
import { describeError } from "../../wording/errors"
import { Withheld } from "../mummer/Withheld"
import { MoodMeter } from "./MoodMeter"
import { NO_WALK_AWAY_NOTE, pastureDayTitle, MOOD, MOOD_ENDS, MOOD_NOT_SAVED, MOOD_TAKE_BACK, moodLabel, WALK_AWAY_NOTE, WALK_AWAY_NOTE_HINT, WALK_AWAY_NOTE_NOT_SAVED, WALK_AWAY_NOTE_REACH } from "./wording"

/** Whether a step is filled for the mood said: it and every step below it, so that the steps show how much, as the list's marks do. */
const reaches = (mood: Mood | undefined, step: Mood): boolean => mood !== undefined && step <= mood

/**
 * One day of the pasture beside it, and what the book says of it: how
 * its person felt — their mood — said by one tap on a step of five,
 * written at once and taken back by a tap on the same step, and below it,
 * if they have anything to leave, a note, read and typed in one field, kept as the field is left, as the page is hidden
 * and as the panel goes — to another day or closed — with no button to say
 * so, each keeping after the last has, so that a field left as the panel
 * goes is written once; what could not be kept stays typed. Who may only read the book reads
 * it there. Nothing of the book's tallies is asked for it.
 */
export function PastureDayPanel(props: { readonly place: Place; readonly bookId: BookId; readonly day: IsoDate }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const bookId = props.bookId
  const day = props.day
  const [kept, { mutate }] = createResource(
    () => ({ revision: app.revision() }),
    () => loadWalkAwayDay(app.services.session, bookId, app.services.member, day),
  )
  const [typed, setTyped] = createSignal<string | undefined>()
  const found = () => ((answer) => (answer?.ok === true ? answer.value : undefined))(kept.latest)
  const writable = (): boolean => found()?.access === "write"
  const text = (): string => typed() ?? found()?.note ?? ""
  const [settingMood, setSettingMood] = createSignal(false)
  const mood = async (step: Mood): Promise<void> => {
    const now = found()
    if (now === undefined || settingMood()) return
    const chosen = now.mood === step ? undefined : step
    setSettingMood(true)
    const set = await setWalkAwayMood(app.services.session, bookId, { day, mood: chosen, by: app.services.member, at: new Date().toISOString(), id: crypto.randomUUID() })
    setSettingMood(false)
    if (!set.ok) {
      toast({ title: MOOD_NOT_SAVED, description: describeError(set.error), tone: "error" })
      return
    }
    mutate(Ok({ ...now, mood: chosen } satisfies WalkAwayDay))
    if (set.value === "written") app.wrote()
  }
  const keeping: { last: Promise<void> } = { last: Promise.resolve() }
  const keepNow = async (): Promise<void> => {
    const held = typed()
    if (held === undefined) return
    const set = await noteWalkAway(app.services.session, bookId, { day, text: held, by: app.services.member, at: new Date().toISOString(), id: crypto.randomUUID() })
    if (!set.ok) {
      toast({ title: WALK_AWAY_NOTE_NOT_SAVED, description: describeError(set.error), tone: "error" })
      return
    }
    mutate((was) => (was?.ok === true ? Ok({ ...was.value, note: ((note) => (note === "" ? undefined : note))(keptWalkAwayNote(held)) }) : was))
    if (typed() === held) setTyped(undefined)
    if (set.value === "written") app.wrote()
  }
  const keep = (): Promise<void> => {
    keeping.last = keeping.last.then(keepNow)
    return keeping.last
  }
  const keepAsHidden = (): void => {
    if (document.visibilityState === "hidden") void keep()
  }
  onMount(() => document.addEventListener("visibilitychange", keepAsHidden))
  onCleanup(() => {
    document.removeEventListener("visibilitychange", keepAsHidden)
    void keep()
  })
  return (
    <AuxPanel
      header={
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <h2 class="min-w-0 flex-1 truncate font-semibold text-text-primary">{pastureDayTitle(day)}</h2>
          <button type="button" class="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-surface-3 hover:text-text-primary" onClick={() => moves.up(props.place)}>
            <CloseIcon label="閉じる" />
          </button>
        </div>
      }
      resizeLabel="詳細パネルの幅を変える"
    >
      <div class="flex flex-col gap-4 p-4">
        <Show when={kept.latest?.ok === false ? kept.latest.error : undefined} keyed>
          {(error) => (
            <p role="alert" class="text-sm text-text-primary">
              {describeError(error)}
            </p>
          )}
        </Show>
        <Show when={found() !== undefined}>
          <Withheld kind="walkAwayNote">
            <section class="flex flex-col gap-2">
              <h3 class="text-sm text-text-secondary">{MOOD}</h3>
              <Show when={writable()} fallback={<p class="text-sm"><MoodMeter mood={found()?.mood} tone="accent" /></p>}>
                <div role="group" aria-label={MOOD} class="flex items-center gap-2">
                  <span class="text-xs text-text-muted">{MOOD_ENDS.low}</span>
                  {MOODS.map((step) => (
                    <Button
                      variant="outline"
                      size="small"
                      aria-label={moodLabel(step)}
                      aria-pressed={found()?.mood === step}
                      class={cn("tabular-nums", reaches(found()?.mood, step) && SWITCHED_ON)}
                      onClick={() => void mood(step)}
                    >
                      {step}
                    </Button>
                  ))}
                  <span class="text-xs text-text-muted">{MOOD_ENDS.high}</span>
                </div>
              </Show>
              <Show when={writable()}>
                <p class="text-xs text-text-muted">{MOOD_TAKE_BACK}</p>
              </Show>
            </section>
          </Withheld>
          <section class="flex flex-col gap-2">
            <h3 class="text-sm text-text-secondary">{WALK_AWAY_NOTE}</h3>
            <Show when={writable() || text().trim() !== ""} fallback={<p class="text-sm text-text-muted">{NO_WALK_AWAY_NOTE}</p>}>
              <div class="flex min-h-28 items-center justify-center rounded-[3px] bg-surface-input focus-within:outline-2 focus-within:outline-focus-ring">
                <Withheld kind="walkAwayNote" inline>
                  <textarea
                    aria-label={WALK_AWAY_NOTE}
                    rows={4}
                    value={text()}
                    onInput={(event) => setTyped(event.currentTarget.value)}
                    onBlur={() => void keep()}
                    readOnly={!writable()}
                    placeholder={writable() ? WALK_AWAY_NOTE_HINT : undefined}
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck={false}
                    class="block min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-base leading-6 text-text-primary outline-none placeholder:text-text-placeholder"
                  />
                </Withheld>
              </div>
              <Show when={writable()}>
                <p class="text-xs text-text-muted">{WALK_AWAY_NOTE_REACH}</p>
              </Show>
            </Show>
          </section>
        </Show>
      </div>
    </AuxPanel>
  )
}
