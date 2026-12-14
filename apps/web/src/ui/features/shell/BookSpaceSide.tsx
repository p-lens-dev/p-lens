import { Show, type JSX } from "solid-js"
import { SidePanel } from "solid-gathering-shell"

import type { BookId, ListedBook } from "../../../core/book/book"
import { OVERALL } from "../../../core/report/breakdown"
import { ActivityIcon, BreakdownIcon, FileIcon, HoldingsIcon, TalliesIcon, PlusIcon } from "../../primitives/icons"
import { useApp } from "../../context"
import { useMoves } from "../../navigation/moves"
import type { BookView, Place } from "../../navigation/place"
import { openingQueryOn } from "../period/periods"
import { PASTURE, PastureIcon, pastureShown } from "../pasture"
import { RESULT_CALENDAR, ResultCalendarIcon } from "../result-calendar"
import { BookTitle } from "./BookTitle"
import { SideList, type SideListItem } from "./SideList"

const VIEWS: readonly { readonly view: BookView; readonly label: string; readonly icon: () => JSX.Element }[] = [
  { view: "tallies", label: "収支", icon: TalliesIcon },
  { view: "holdings", label: "貯玉・貯メダル", icon: HoldingsIcon },
  { view: "result-calendar", label: RESULT_CALENDAR, icon: ResultCalendarIcon },
  { view: "pasture", label: PASTURE, icon: PastureIcon },
  { view: "files", label: "生ファイル", icon: FileIcon },
  { view: "activity", label: "操作履歴", icon: ActivityIcon },
]

const ADD_TALLY = "収支を追加"

const viewOf = (place: Place): BookView | undefined =>
  place.kind === "book-view" ? place.view : place.kind === "tally" || place.kind === "tally-new" || place.kind === "tally-revise" || place.kind === "tally-new-machines" || place.kind === "tally-revise-machines" ? "tallies" : place.kind === "book-file" ? "files" : place.kind === "passbook" || place.kind === "parlor-passbook" || place.kind === "opening-balance-new" ? "holdings" : place.kind === "tally-days" ? "result-calendar" : place.kind === "pasture-day" ? "pasture" : undefined

/** The side panel of one book: its title, renamed where it stands, and its views, tallies first with the way to add one, then what it holds, its calendar and the breakdown of its results, opening on this year, before its pasture, where it is shown on this device, its files and its activity. */
export function BookSpaceSide(props: { readonly place: Place; readonly bookId: BookId; readonly book: ListedBook | undefined }): JSX.Element {
  const moves = useMoves()
  const app = useApp()
  const breakdown = (): SideListItem => ({
    id: "breakdown",
    label: "集計",
    icon: <BreakdownIcon />,
    selected: props.place.kind === "book-breakdown",
    onSelect: () => moves.go({ kind: "book-breakdown", bookId: props.bookId, by: OVERALL }, openingQueryOn(app.services.businessDay())),
  })
  const items = (): readonly SideListItem[] =>
    VIEWS.filter(({ view }) => view !== "pasture" || pastureShown(app.services.preferences)).flatMap(({ view, label, icon }): readonly SideListItem[] => [
      {
        id: view,
        label,
        icon: icon(),
        selected: viewOf(props.place) === view,
        onSelect: () => moves.go({ kind: "book-view", bookId: props.bookId, view }),
        ...(view === "tallies"
          ? { action: { label: ADD_TALLY, icon: <PlusIcon />, onSelect: () => moves.go({ kind: "tally-new", bookId: props.bookId }) } }
          : {}),
      },
      ...(view === "result-calendar" ? [breakdown()] : []),
    ])
  return (
    <SidePanel
      header={
        <Show when={props.book} keyed fallback={<span class="truncate font-semibold text-text-primary">帳簿</span>}>
          {(book) => <BookTitle book={book} nameClass="truncate font-semibold" />}
        </Show>
      }
      resizeLabel="サイドパネルの幅を変える"
    >
      <SideList heading="ビュー" items={items()} />
    </SidePanel>
  )
}
