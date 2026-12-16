import { MainContent } from "solid-gathering-shell"
import { createEffect, createResource, createSignal, For, on, Show, type JSX } from "solid-js"

import { loadSaidDays } from "../../../application/pasture"
import type { BookId } from "../../../core/book/book"
import type { IsoDate } from "../../../core/calendar/calendar"
import type { SaidDay, StampedOn } from "../../../core/walk-away/walk-away"
import { useApp } from "../../context"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { Button } from "../../primitives/button"
import { NearEnd } from "../../primitives/near-end"
import { Loading } from "../../primitives/states"
import { describeError } from "../../wording/errors"
import { formatDay } from "../../wording/dates"
import { Withheld } from "../mummer/Withheld"
import { ViewHeader } from "../shell/ViewHeader"
import { growthWord, NO_SAID_DAYS, noteOnOneLine, PASTURE, SHOW_GRID } from "./wording"
import { MoodMeter } from "./MoodMeter"

/** A stamp's tile in the pasture's own colour for what it was stamped on; a stamp that does not say is drawn as one on a day not played. */
const STAMP_CLASS: Readonly<Record<StampedOn, string>> = { unplayed: "bg-pasture-walked-away", played: "bg-pasture-played-and-walked-away" }

/** How many days the list adds each time its end comes near; its end is watched anew after each, so that an end still in sight adds the next too, and one that stays put adds no more. */
const PAGE = 50

/**
 * One day said of, in two lines whatever it holds, so that the rows keep
 * one height, laid out for what a person comes back to the list for — the
 * days they walked away on, and what they left of them: first a tile,
 * framed in a quiet grey on every row and filled with the pasture's
 * colour only where the day was walked away on, so that every day starts
 * at one place and no row's start is left blank, then the day,
 * and its mood small and quiet at the end, if one was said; then its
 * note on one line, cut short where it runs on. Pressed, it opens beside
 * the list, where the note is whole.
 */
function SaidDayRow(props: { readonly said: SaidDay; readonly opened: boolean; readonly onOpen: (day: IsoDate) => void }): JSX.Element {
  return (
    <li>
      <button
        type="button"
        aria-current={props.opened ? "date" : undefined}
        class="flex w-full flex-col gap-0.5 rounded px-3 py-2 text-left transition-colors"
        classList={{ "bg-surface-3": props.opened, "hover:bg-surface-3/60": !props.opened }}
        onClick={() => props.onOpen(props.said.day)}
      >
        <span class="flex h-5 items-center gap-2 text-sm">
          <span class={`size-3.5 shrink-0 rounded-[3px] border border-border ${((stamp) => (stamp === undefined ? "" : STAMP_CLASS[stamp.on ?? "unplayed"]))(props.said.stamp)}`}>
            <Show when={props.said.stamp} keyed>
              {(stamp) => <span class="sr-only">{growthWord(stamp.on === "played" ? "played-and-walked-away" : "walked-away", false)}</span>}
            </Show>
          </span>
          <span class="flex-1 tabular-nums text-text-primary">{formatDay(props.said.day)}</span>
          <Show when={props.said.mood !== undefined}>
            <span class="shrink-0 text-[10px]">
              <MoodMeter mood={props.said.mood} tone="quiet" />
            </span>
          </Show>
        </span>
        <span class="h-5 min-w-0 truncate pl-5.5 text-sm text-text-secondary">{noteOnOneLine(props.said.note)}</span>
      </button>
    </li>
  )
}

/**
 * A book's pasture laid out as a list: the newest days it says something
 * of — walked away on, or with a mood or a note — each opened beside the
 * list by a press, drawn a page at a time as its end comes near: every day
 * is read at once, from a file the device holds already, and only drawing
 * is put off, so the list is never read again for scrolling, nor jumps.
 * A day whose press, mood and note were all taken back is not in it;
 * there is no other way to remove one. Nothing of the book's tallies is
 * asked for it.
 * While mumming it is withheld whole.
 */
export function PastureList(props: { readonly place: Place; readonly bookId: BookId }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [said] = createResource(
    () => ({ bookId: props.bookId, revision: app.revision() }),
    (source) => loadSaidDays(app.services.session, source.bookId),
  )
  const [drawn, setDrawn] = createSignal(PAGE)
  const [near, setNear] = createSignal(false)
  createEffect(
    on(
      near,
      (now) => {
        if (now) setDrawn((count) => count + PAGE)
      },
      { defer: true },
    ),
  )
  const opened = (day: IsoDate): boolean => props.place.kind === "pasture-day" && props.place.day === day
  const open = (day: IsoDate): void => moves.go({ kind: "pasture-day", bookId: props.bookId, day, layout: "list" })
  return (
    <MainContent
      header={
        <ViewHeader
          place={props.place}
          title={PASTURE}
          framed="5xl"
          actions={
            <Button type="button" variant="ghost" size="small" class="shrink-0 text-text-muted" onClick={() => moves.go({ kind: "book-view", bookId: props.bookId, view: "pasture" })}>
              {SHOW_GRID}
            </Button>
          }
        />
      }
    >
      <div class="flex max-w-5xl flex-col gap-3 p-4 @roomy:p-6">
        <Show when={said.latest} keyed fallback={<Loading />}>
          {(found) => (
            <Show
              when={found.ok ? found.value : undefined}
              keyed
              fallback={
                <p role="alert" class="rounded-md border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-text-primary">
                  {found.ok ? "" : describeError(found.error)}
                </p>
              }
            >
              {(days) => (
                <Withheld kind="walkAwayNote">
                  <Show when={days.length > 0} fallback={<p class="text-sm text-text-muted">{NO_SAID_DAYS}</p>}>
                    <ul class="-mx-3 flex flex-col">
                      <For each={days.slice(0, drawn())}>{(each) => <SaidDayRow said={each} opened={opened(each.day)} onOpen={open} />}</For>
                    </ul>
                    <Show when={drawn() < days.length}>
                      <For each={[drawn()]}>{() => <NearEnd onNear={setNear} />}</For>
                    </Show>
                  </Show>
                </Withheld>
              )}
            </Show>
          )}
        </Show>
      </div>
    </MainContent>
  )
}
