import { createEffect, createMemo, createResource, createSignal, For, Index, on, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import type { ApplicationError } from "../../../application/errors"
import { loadPastureGround, pressWalkAway, type PastureGround } from "../../../application/pasture"
import type { BookId } from "../../../core/book/book"
import type { IsoDate } from "../../../core/calendar/calendar"
import { daysUntilBegun, everSpan, GROWTHS, grownOf, lastYearSpan, pastureOf, pastureYears, pressOn, stampable, yearSpan, type FirstWeekday, type Ground, type Growth, type Pasture, type PastureSpan, type Spot } from "../../../core/pasture/pasture"
import { useApp } from "../../context"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { Loading } from "../../primitives/states"
import { Select } from "../../primitives/select"
import { weekStart, type WeekStart } from "../../theme/week-start"
import { describeError } from "../../wording/errors"
import { ViewHeader } from "../shell/ViewHeader"
import { isSampleTitle } from "../../../sample-book"
import { Button } from "../../primitives/button"
import { createLongPress } from "../../primitives/long-press"
import { feelHold } from "../../primitives/vibration"
import { grownInSight } from "./grown-in-sight/grown-in-sight"
import { PastureList } from "./PastureList"
import { pastureBegan, pastureShown, showPasture } from "./shown"
import { askWalkAways, daysText, GROWS_AT_TEXT, growthWord, grownText, HIDDEN_TEXT, LAST_YEAR, SHOW, SHOW_LIST, SO_FAR, monthMarkText, PASTURE, SPAN, tuftLabel, untilBegunText, weekdayMarks, yearText } from "./wording"

/** The days shown: a year back from today, every day since the book began, or a calendar year. */
type Shown = { readonly type: "last-year" } | { readonly type: "so-far" } | { readonly type: "year"; readonly year: number }

/** Whether a press of a day is being written, or the last one could not be. */
type Pressing = { readonly type: "idle" } | { readonly type: "pressing" } | { readonly type: "failed"; readonly error: ApplicationError }

const LAST_YEAR_VALUE = "last-year"

const SO_FAR_VALUE = "so-far"

const FIRST_WEEKDAY: Readonly<Record<WeekStart, FirstWeekday>> = { sunday: 0, monday: 1 }

const GROWTH_CLASS: Readonly<Record<Growth, string>> = {
  unplayed: "bg-pasture-unplayed",
  "walked-away": "bg-pasture-walked-away",
  "played-and-walked-away": "bg-pasture-played-and-walked-away",
  played: "bg-pasture-played",
  bare: "bg-pasture-bare",
  growing: "bg-pasture-growing",
}

const TUFT = "size-5 shrink-0 rounded-[4px] @roomy:size-4 @roomy:rounded-[3px]"

/** How a day's colour turns into another while it is shown: slowly enough that a day growing as it is looked at is seen to. */
const TUFT_TURN = "transition-colors duration-700"

const shownValue = (shown: Shown): string => {
  switch (shown.type) {
    case "last-year":
      return LAST_YEAR_VALUE
    case "so-far":
      return SO_FAR_VALUE
    case "year":
      return String(shown.year)
  }
}

const shownOf = (value: string): Shown => {
  if (value === LAST_YEAR_VALUE) return { type: "last-year" }
  if (value === SO_FAR_VALUE) return { type: "so-far" }
  return { type: "year", year: Number(value) }
}

const spanOf = (shown: Shown, ground: Ground, first: FirstWeekday): PastureSpan => {
  switch (shown.type) {
    case "last-year":
      return lastYearSpan(ground.today, first)
    case "so-far":
      return everSpan(ground)
    case "year":
      return yearSpan(shown.year)
  }
}

/** Where the days can be pressed: which is opened beside the pasture, which are asked of, which may be held, and what a tap and a hold do. */
interface TuftPresses {
  readonly opened: (day: IsoDate) => boolean
  readonly asked: (day: IsoDate) => boolean
  readonly pressable: (day: IsoDate) => boolean
  readonly onOpen: (day: IsoDate) => void
  readonly onHold: (day: IsoDate) => void
}

/** One day of the pasture, the same button however what grew on it changes, so that a change is seen as a turn of colour: what grew on it, tapped to open it beside the pasture, and held to say it was walked away on, or to take that back, where the person may write and the pasture has begun. Only a hold changes it, so that a finger brushing the grid never does. */
function TuftView(props: { readonly spot: Spot; readonly beganChosen: boolean; readonly presses: TuftPresses }): JSX.Element {
  return (
    <Show when={props.spot} fallback={<div class={TUFT} />}>
      {(tuft) => <PressedTuft day={tuft().day} growth={tuft().growth} beganChosen={props.beganChosen} presses={props.presses} />}
    </Show>
  )
}

/** A day that can be pressed: a tap opens it, and a hold, felt, says it was walked away on, or takes it back. */
function PressedTuft(props: { readonly day: IsoDate; readonly growth: Growth; readonly beganChosen: boolean; readonly presses: TuftPresses }): JSX.Element {
  const hold = createLongPress(() => {
    if (!props.presses.pressable(props.day)) return
    feelHold()
    props.presses.onHold(props.day)
  })
  return (
    <button
      type="button"
      aria-label={tuftLabel(props.day, props.growth, props.beganChosen)}
      aria-current={props.presses.opened(props.day) ? "date" : undefined}
      class={`${TUFT} ${TUFT_TURN} ${GROWTH_CLASS[props.growth]} select-none [-webkit-touch-callout:none]`}
      classList={{ "ring-2 ring-inset ring-text-primary": props.presses.asked(props.day), "outline-2 outline-offset-1 outline-focus-ring": props.presses.opened(props.day) }}
      onClick={() => {
        if (!hold.wasLong()) props.presses.onOpen(props.day)
      }}
      onPointerDown={hold.onPointerDown}
      onPointerMove={hold.onPointerMove}
      onPointerUp={hold.onPointerUp}
      onPointerLeave={hold.onPointerLeave}
      onPointerCancel={hold.onPointerCancel}
      onContextMenu={hold.onContextMenu}
    />
  )
}

/** Every other weekday, beside the rows at either end, so that a row is read off whichever side is nearer. */
function WeekdayMarks(): JSX.Element {
  return (
    <div class="flex shrink-0 flex-col gap-1 pt-6 @roomy:gap-[3px] @roomy:pt-5">
      <For each={weekdayMarks(weekStart())}>{(mark) => <span class="flex h-5 items-center @roomy:h-4 text-[10px] leading-none text-text-muted">{mark}</span>}</For>
    </div>
  )
}

/** The pasture's weeks side by side, GitHub's way, each day larger where a finger presses it and a year to a row where the pane is roomy: the months named over them, every other weekday at either side, scrolled to the latest week when the days shown change. */
function PastureField(props: { readonly pasture: Pasture; readonly beganChosen: boolean; readonly shownKey: string; readonly presses: TuftPresses }): JSX.Element {
  const held: { scroller: HTMLDivElement | undefined } = { scroller: undefined }
  const monthAt = createMemo(() => new Map(props.pasture.months.map((mark) => [mark.week, mark.month])))
  createEffect(
    on([() => props.shownKey, () => props.pasture.weeks.length], () => {
      if (held.scroller !== undefined) held.scroller.scrollLeft = held.scroller.scrollWidth
    }),
  )
  return (
    <div class="flex gap-1">
      <WeekdayMarks />
      <div
        ref={(element) => {
          held.scroller = element
        }}
        class="min-w-0 overflow-x-auto pb-1"
      >
        <div class="flex w-max gap-1 @roomy:gap-[3px]">
          <Index each={props.pasture.weeks}>
            {(week, index) => (
              <div class="flex flex-col gap-1 @roomy:gap-[3px]">
                <span class="h-5 w-5 overflow-visible whitespace-nowrap text-[10px] leading-5 @roomy:h-4 @roomy:w-4 @roomy:leading-4 text-text-muted">{((month) => (month === undefined ? "" : monthMarkText(month)))(monthAt().get(index))}</span>
                <Index each={week()}>{(spot) => <TuftView spot={spot()} beganChosen={props.beganChosen} presses={props.presses} />}</Index>
              </div>
            )}
          </Index>
        </div>
      </div>
      <WeekdayMarks />
    </div>
  )
}

/** What each growth looks like and how many days of the days shown grew it — but for days played, which are not counted, so that the pasture is never a tally of them, and today still growing, which is always said, so that its colour is known before it is seen; bare ground only where there is any. */
function Legend(props: { readonly counts: Pasture["counts"]; readonly beganChosen: boolean }): JSX.Element {
  return (
    <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
      <For each={GROWTHS.filter((growth) => growth !== "bare" || props.counts.bare > 0)}>
        {(growth) => (
          <li class="flex items-center gap-1.5">
            <span class={`size-3 rounded-[2px] ${GROWTH_CLASS[growth]}`} />
            {growthWord(growth, props.beganChosen)}
            <Show when={growth !== "played" && growth !== "growing"}>
              <span class="tabular-nums text-text-muted">{daysText(props.counts[growth])}</span>
            </Show>
          </li>
        )}
      </For>
    </ul>
  )
}

/** Whether the pasture is laid out as a list where a place is. */
const listed = (place: Place): boolean => (place.kind === "pasture-day" || (place.kind === "book-view" && place.view === "pasture")) && place.layout === "list"

/**
 * A book's pasture (非稼働グラフ): a day a tuft, GitHub's way, of what grew on it —
 * a day not played, one walked away on, played, or before the book began —
 * a year back from today, every day since the book began, or a calendar
 * year. It is no score: a pasture of
 * days not played alone is as whole as any. Opened with days since it was
 * last opened on this device, it asks whether any of them were walked away
 * on, and rings them; any day can be held to say so, or to take it back,
 * by whoever may write in the book, and tapped, by anyone, to open it
 * beside the pasture, with what is noted of it. What was shown stays while
 * the book is asked again after a hold, so the pasture neither blinks nor
 * scrolls; the pasture is drawn for the address with or without a day
 * opened, so opening one moves nothing.
 */
export function PastureView(props: { readonly place: Place; readonly bookId: BookId }): JSX.Element {
  const app = useApp()
  return (
    <Show when={pastureShown(app.services.preferences)} fallback={<PastureHidden place={props.place} />}>
      <PastureRead place={props.place} bookId={props.bookId} />
    </Show>
  )
}

/** What a pasture is read as, asked once whichever way it is laid out, so that a day growing is seen to grow under either. */
interface PastureReading {
  readonly read: () => PastureGround | undefined
  readonly failed: () => ApplicationError | undefined
}

/** A shown pasture, read from its book and laid out as a list or as a grid of days. */
function PastureRead(props: { readonly place: Place; readonly bookId: BookId }): JSX.Element {
  const app = useApp()
  const preferences = app.services.preferences
  const [ground] = createResource(
    () => ({ bookId: props.bookId, revision: app.revision(), began: pastureBegan(preferences) }),
    (source) => loadPastureGround(app.services.session, source.bookId, app.services.member, new Date(), preferences.businessDayTurn(), source.began),
  )
  const loaded = createMemo((): PastureGround | undefined => ((found) => (found?.ok === true ? found.value : undefined))(ground.latest))
  const reading: PastureReading = { read: grownInSight(loaded), failed: () => ((found) => (found?.ok === false ? found.error : undefined))(ground.latest) }
  return (
    <Show when={listed(props.place)} fallback={<PastureShown place={props.place} bookId={props.bookId} reading={reading} />}>
      <PastureList place={props.place} bookId={props.bookId} />
    </Show>
  )
}

/** The pasture's view where it is hidden on this device: said so, with the way to show it again. */
function PastureHidden(props: { readonly place: Place }): JSX.Element {
  const app = useApp()
  return (
    <MainContent header={<ViewHeader place={props.place} title={PASTURE} framed="5xl" />}>
      <div class="flex max-w-5xl flex-col items-start gap-3 p-4 @roomy:p-6">
        <p class="text-sm text-text-secondary">{HIDDEN_TEXT}</p>
        <Button variant="outline" onClick={() => showPasture(app.services.preferences, true)}>
          {SHOW}
        </Button>
      </div>
    </MainContent>
  )
}

function PastureShown(props: { readonly place: Place; readonly bookId: BookId; readonly reading: PastureReading }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const preferences = app.services.preferences
  const today = (): IsoDate => app.services.businessDay()
  const seenBefore = createMemo(() => preferences.pastureSeen(props.bookId))
  createEffect(on(() => props.bookId, (bookId) => preferences.setPastureSeen(bookId, today())))
  const [shown, setShown] = createSignal<Shown>({ type: "last-year" })
  const [pressing, setPressing] = createSignal<Pressing>({ type: "idle" })
  const read = (): PastureGround | undefined => props.reading.read()
  const failure = (): ApplicationError | undefined => props.reading.failed() ?? ((now) => (now.type === "failed" ? now.error : undefined))(pressing())
  const pasture = createMemo(() => ((found) => found && pastureOf(spanOf(shown(), found.ground, FIRST_WEEKDAY[weekStart()]), found.ground, FIRST_WEEKDAY[weekStart()]))(read()))
  const writable = (): boolean => read()?.access === "write"
  const pressable = (day: IsoDate): boolean => ((found) => found !== undefined && found.access === "write" && stampable(day, found.ground))(read())
  const [books] = createResource(() => app.revision(), () => app.services.session.books())
  const askable = (): boolean => ((listed) => listed?.ok === true && !isSampleTitle(listed.value.find((book) => book.id === props.bookId)?.title))(books.latest)
  const askedFrom = (): IsoDate | undefined => ((found) => (found === undefined || !writable() || !askable() ? undefined : ((seen) => (seen === undefined ? found.ground.began : seen < today() ? seen : undefined))(seenBefore())))(read())
  const asked = (day: IsoDate): boolean => ((from) => from !== undefined && day >= from && day <= today())(askedFrom())
  const options = (): readonly { readonly value: string; readonly label: string }[] => [
    { value: LAST_YEAR_VALUE, label: LAST_YEAR },
    { value: SO_FAR_VALUE, label: SO_FAR },
    ...((found) => (found === undefined ? [] : pastureYears(found.ground).toReversed().map((year) => ({ value: String(year), label: yearText(year) }))))(read()),
  ]
  const opened = (day: IsoDate): boolean => props.place.kind === "pasture-day" && props.place.day === day
  const open = (day: IsoDate): void => moves.go({ kind: "pasture-day", bookId: props.bookId, day })
  const press = async (day: IsoDate): Promise<void> => {
    const found = read()
    if (found === undefined || pressing().type === "pressing") return
    setPressing({ type: "pressing" })
    const done = await pressWalkAway(app.services.session, props.bookId, { day, stamp: pressOn(day, found.ground), by: app.services.member, at: new Date().toISOString(), id: crypto.randomUUID() })
    if (!done.ok) {
      setPressing({ type: "failed", error: done.error })
      return
    }
    setPressing({ type: "idle" })
    app.wrote()
  }
  const presses: TuftPresses = { opened, asked, pressable, onOpen: open, onHold: (day) => void press(day) }
  return (
    <MainContent
      header={
        <ViewHeader
          place={props.place}
          title={PASTURE}
          framed="5xl"
          actions={
            <Button type="button" variant="ghost" size="small" class="shrink-0 text-text-muted" onClick={() => moves.go({ kind: "book-view", bookId: props.bookId, view: "pasture", layout: "list" })}>
              {SHOW_LIST}
            </Button>
          }
        />
      }
    >
      <div class="flex max-w-5xl flex-col gap-4 p-4 @roomy:p-6">
        <Show when={failure()} keyed>
          {(error) => (
            <p role="alert" class="rounded-md border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-text-primary">
              {describeError(error)}
            </p>
          )}
        </Show>
        <Show when={pasture()} fallback={<Show when={failure() === undefined}><Loading /></Show>}>
          {(shownPasture) => (
            <>
              <div class="flex items-center gap-3">
                <h2 class="flex-1 text-sm tabular-nums text-text-secondary">{grownText(grownOf(shownPasture().counts))}</h2>
                <div class="w-32">
                  <Select label={SPAN} labelHidden options={options()} value={shownValue(shown())} onChange={(value) => setShown(shownOf(value))} placeholder={LAST_YEAR} />
                </div>
              </div>
              <Show when={read()?.ground} keyed>
                {(found) => (
                  <Show when={daysUntilBegun(found) > 0}>
                    <p class="text-xs tabular-nums text-text-muted">{untilBegunText(daysUntilBegun(found))}</p>
                  </Show>
                )}
              </Show>
              <Show when={askedFrom() !== undefined}>
                {((asked) => (
                  <p class="text-sm text-text-secondary">
                    {asked.before}
                    <Show when={asked.day}>{(day) => <span class="mx-1">{day()}</span>}</Show>
                    {asked.after}
                  </p>
                ))(askWalkAways(seenBefore()))}
              </Show>
              <PastureField pasture={shownPasture()} beganChosen={read()?.ground.beganChosen ?? false} shownKey={shownValue(shown())} presses={presses} />
              <Legend counts={shownPasture().counts} beganChosen={read()?.ground.beganChosen ?? false} />
              <p class="text-xs text-text-muted">{GROWS_AT_TEXT}</p>
            </>
          )}
        </Show>
      </div>
    </MainContent>
  )
}
