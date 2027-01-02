import { createResource, For, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { loadBreakdown } from "../../../application/breakdown"
import { loadOverall } from "../../../application/overall"
import { loadOtherGains } from "../../../application/other-gains"
import { keepsTheoreticalValues } from "../../../application/theoretical"
import type { BookId } from "../../../core/book/book"
import { isZero, type Decimal } from "../../../core/decimal/decimal"
import { DIMENSIONS, isBreakdownBy, OVERALL, totalOf, type BreakdownBy, type Dimension, type Group } from "../../../core/report/breakdown"
import { isNarrowed, matchesNothing, type Narrowing } from "../../../core/report/narrowing"
import { hasOtherGains, type OtherGains } from "../../../core/report/other-gains"
import { useApp } from "../../context"
import { ChevronRightIcon } from "../../primitives/icons"
import { Select } from "../../primitives/select"
import { EmptyState, Loaded, Refreshing, TurnedPage } from "../../primitives/states"
import { SWIPED } from "../../primitives/swipe"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { DIMENSION_NAMES, GROUP_FIGURES, OVERALL_NAME, groupName, NOTHING_NARROWED, playsText, playTimeText, winsAndLossesText } from "../../wording/breakdown"
import { actualLook } from "../../theme/emphasis"
import { formatSignedYen, formatYen, toneOf } from "../../wording/numbers"
import { NothingInPeriod } from "../period/NothingInPeriod"
import { createPeriodTurn } from "../period/period-turn"
import { PeriodPicker } from "../period/PeriodPicker"
import { queryFor } from "../period/periods"
import { ViewHeader } from "../shell/ViewHeader"
import { drilledFrom } from "./drill"
import { GroupFigure } from "./GroupFigure"
import { bookOffers, NarrowingFilters } from "./NarrowingFilters"
import { OtherGainsSection } from "./OtherGainsSection"
import { OverallCard } from "./OverallCard"
import { shownOrder } from "./shown-order"
import { GroupWorth } from "./Worth"
import { seal } from "../../../mummer"


function Yen(props: { readonly value: Decimal }): JSX.Element {
  return <span class={`tabular-nums ${actualLook(toneOf(seal.tally(props.value)))}`}>{formatSignedYen(seal.tally(props.value))}</span>
}

/**
 * One group in a card, so that a long name and its figures both fit a
 * phone, the list of them no wider than 36rem on a wide screen, where its
 * figures would otherwise stand far apart: what the group is, then its figures in three rows of two, each
 * figure with its name, in the same places on every card whatever they
 * say — how many tallies were played to a result and how they went, one
 * dead even counted as none, how long they were played for
 * (`--` where none kept it) and what they were worth (or, in a book with
 * no theoretical value written in it, that there is none to sum) on the
 * left, its column a little the wider, as what it says runs the longer;
 * what they made, took in and gave back on the right. A group that
 * can be looked into is pressed as a whole, an arrow head at its end
 * (`onOpen`).
 */
export function GroupRow(props: { readonly name: string; readonly group: Group; readonly strong: boolean; readonly theoreticalKept: boolean; readonly onOpen?: (() => void) | undefined }): JSX.Element {
  return (
    <li class="rounded-md" classList={{ "bg-surface-1": !props.strong, "border border-border": props.strong && props.onOpen === undefined, "border border-text-secondary/80": props.strong && props.onOpen !== undefined }}>
      <Show when={props.onOpen} keyed fallback={<GroupFigures {...props} />}>
        {(open) => (
          <button type="button" onClick={() => open()} class="flex w-full items-center rounded-md text-left transition-colors hover:bg-surface-3/60">
            <GroupFigures {...props} />
            <span class="-ml-1 mr-1 shrink-0 text-text-muted [&_svg]:size-4">
              <ChevronRightIcon />
            </span>
          </button>
        )}
      </Show>
    </li>
  )
}

/** A group's name over its figures, as `GroupRow` lays them out. */
function GroupFigures(props: { readonly name: string; readonly group: Group; readonly strong: boolean; readonly theoreticalKept: boolean }): JSX.Element {
  const yen = (value: Decimal | undefined): string => (value === undefined ? "--" : formatYen(seal.tally(value)))
  return (
    <div class="flex min-w-0 flex-1 flex-col gap-1 px-3 py-2">
      <span class="min-w-0 break-words text-sm" classList={{ "font-semibold text-text-primary": props.strong, "text-text-primary": !props.strong }}>
        {props.name}
      </span>
      <dl class="grid grid-cols-[auto_minmax(0,7fr)_auto_minmax(0,6fr)] items-baseline gap-x-1.5 gap-y-0.5 text-sm">
        <GroupFigure label={GROUP_FIGURES.plays}>
          <Show when={props.group.tallies} keyed fallback="--">
            {(tallies) => (
              <>
                {playsText(tallies)}
                <span class="text-[10px] text-text-muted">{winsAndLossesText(tallies)}</span>
              </>
            )}
          </Show>
        </GroupFigure>
        <GroupFigure label={GROUP_FIGURES.actual} spaced>
          <Yen value={props.group.actual} />
        </GroupFigure>
        <GroupFigure label={GROUP_FIGURES.time}>{isZero(props.group.seconds) ? "--" : playTimeText(props.group.seconds)}</GroupFigure>
        <GroupFigure label={GROUP_FIGURES.spent} spaced>
          {yen(props.group.tallies?.spent)}
        </GroupFigure>
        <GroupWorth group={props.group} theoreticalKept={props.theoreticalKept} />
        <GroupFigure label={GROUP_FIGURES.returned} spaced>
          {yen(props.group.tallies?.returned)}
        </GroupFigure>
      </dl>
    </div>
  )
}

/** The ways a breakdown is offered: 総合 first, then each grouping. */
export const BREAKDOWN_OPTIONS = [{ value: OVERALL, label: OVERALL_NAME }, ...DIMENSIONS.map((dimension) => ({ value: dimension, label: DIMENSION_NAMES[dimension] }))]

/**
 * A book's results for a period: taken as one, 総合 — what it opens on —
 * or by where they came from, its tallies grouped by machine, parlor, day
 * of the week, game, year, month or day, each group with what its tallies
 * made and were worth. Which and which period are the address's, and so
 * are the games, parlors and machines it is narrowed to: a group of those,
 * a year or a month is pressed to look into it, the breakdown narrowed to
 * it or over its days. Each of those, and a period chosen, changes the
 * address in place, so that back leaves the breakdown for the screen it was
 * opened from however much it was turned about. hledger does the grouping
 * and the sums; this lays out what it answers. その他損益 is no tally's, and
 * is left out while the breakdown is narrowed. At a phone's width a finger
 * drawn across turns the period to the one beside it, as long as it is, in place
 * too: the figures are gone until the new ones are read, keeping their room, so
 * that the screen stays scrolled where the same figure is read of each.
 */
export function BreakdownView(props: { readonly place: Place; readonly bookId: BookId; readonly by: BreakdownBy; readonly narrowing: Narrowing; readonly query: string }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  /** The dimension the tallies are grouped by; none where they are taken as one. */
  const grouping = (): Dimension | undefined => (props.by === OVERALL ? undefined : props.by)
  const [groups] = createResource(
    () => ((by) => (by === undefined || matchesNothing(props.narrowing) ? undefined : { bookId: props.bookId, by, narrowing: props.narrowing, query: props.query, revision: app.revision() }))(grouping()),
    (source) => loadBreakdown(app.services.session, source.bookId, source.by, queryFor(source.by, source.query), source.narrowing, "tallied"),
  )
  const [overall] = createResource(
    () => (props.by === OVERALL && !matchesNothing(props.narrowing) ? { bookId: props.bookId, narrowing: props.narrowing, query: props.query, revision: app.revision() } : undefined),
    (source) => loadOverall(app.services.session, source.bookId, source.query, source.narrowing),
  )
  const [othered] = createResource(
    () => (props.by === OVERALL && !isNarrowed(props.narrowing) ? { bookId: props.bookId, query: props.query, revision: app.revision() } : undefined),
    (source) => loadOtherGains(app.services.session, source.bookId, source.query),
  )
  /** その他損益 over the period, under 総合 alone and only where there is any: none while it is asked, and none where it could not be read — 総合 stands without it. */
  const otherGains = (): OtherGains | undefined => ((answer) => (props.by === OVERALL && !isNarrowed(props.narrowing) && answer?.ok === true && hasOtherGains(answer.value) ? answer.value : undefined))(othered())
  const [kept] = createResource(() => ({ bookId: props.bookId, revision: app.revision() }), (source) => keepsTheoreticalValues(app.services.session, source.bookId))
  /** Whether the book keeps theoretical values: taken to until hledger says it does not, so a book that does never flashes otherwise. */
  const theoreticalKept = (): boolean => ((answer) => answer?.ok !== true || answer.value)(kept())
  const placed = (by: BreakdownBy, narrowing: Narrowing): Place => ({ kind: "book-breakdown", bookId: props.bookId, by, narrowing })
  const opener = (dimension: Dimension, key: string): (() => void) | undefined =>
    ((drilled) => (drilled === undefined ? undefined : () => moves.go(placed(drilled.by, drilled.narrowing), drilled.query)))(drilledFrom(dimension, key, props.narrowing, props.query))
  const { swipe, blank, onTyped, onPressed, onTurned } = createPeriodTurn({ query: () => props.query, today: () => app.services.businessDay(), onChanged: (query) => moves.refine(props.place, query) , loading: () => groups.loading || overall.loading || othered.loading })
  return (
    <MainContent header={<ViewHeader place={props.place} title="集計" />}>
      <div class={`min-h-full max-w-5xl ${SWIPED}`} onTouchStart={swipe.onTouchStart} onTouchEnd={swipe.onTouchEnd} onTouchCancel={swipe.onTouchCancel}>
        <div class="flex flex-col gap-4 p-4">
          <div class="flex flex-wrap items-end gap-3">
            <div class="w-[8.5rem]">
              <Select
                label="切り口"
                options={BREAKDOWN_OPTIONS}
                value={props.by}
                onChange={(by) => {
                  if (isBreakdownBy(by)) moves.refine(placed(by, props.narrowing), props.query)
                }}
                placeholder="切り口を選ぶ"
              />
            </div>
            <PeriodPicker by={props.by} query={props.query} today={app.services.businessDay()} onTyped={onTyped} onPressed={onPressed} onTurned={onTurned()} />
          </div>
          <NarrowingFilters scope={props.bookId} offersOf={bookOffers(app.services.session, props.bookId)} query={props.query} narrowing={props.narrowing} onNarrowed={(narrowing) => moves.refine(placed(props.by, narrowing), props.query)} />
          <TurnedPage blank={blank()}>
            <div class="flex flex-col gap-4">
              <Show when={matchesNothing(props.narrowing)}>
                <EmptyState title={NOTHING_NARROWED} />
              </Show>
              <Show when={props.by === OVERALL && !matchesNothing(props.narrowing)}>
                <Refreshing loading={!blank() && overall.state === "refreshing"}>
                  <Loaded outcome={overall()}>
                    {(found) => (
                      <Show when={found.plays > 0} fallback={<NothingInPeriod query={props.query} />}>
                        <OverallCard overall={found} theoreticalKept={theoreticalKept()} />
                      </Show>
                    )}
                  </Loaded>
                </Refreshing>
              </Show>
              <Show when={matchesNothing(props.narrowing) ? undefined : grouping()} keyed>
                {(dimension) => (
                  <Refreshing loading={!blank() && groups.state === "refreshing"}>
                    <Loaded outcome={groups()}>
                      {(found) => (
                        <Show when={found.length > 0} fallback={<NothingInPeriod query={props.query} />}>
                          <ul class="flex max-w-xl flex-col gap-1">
                            <GroupRow name="合計" group={totalOf(found)} strong theoreticalKept={theoreticalKept()} />
                            <For each={shownOrder(found, dimension)}>
                              {(group) => <GroupRow name={groupName(dimension, group.key, app.machineNames())} group={group} strong={false} theoreticalKept={theoreticalKept()} onOpen={opener(dimension, group.key)} />}
                            </For>
                          </ul>
                        </Show>
                      )}
                    </Loaded>
                  </Refreshing>
                )}
              </Show>
              <Show when={otherGains()} keyed>
                {(found) => <OtherGainsSection gains={found} />}
              </Show>
            </div>
          </TurnedPage>
        </div>
      </div>
    </MainContent>
  )
}
