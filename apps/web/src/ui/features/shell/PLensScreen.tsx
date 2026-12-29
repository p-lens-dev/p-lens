import { useLocation, useSearchParams } from "@solidjs/router"
import { createMemo, createResource, onMount, Show, untrack, type JSX } from "solid-js"
import { createArrangement, GatheringShell, MainContent, TopBar } from "solid-gathering-shell"

import type { Outcome } from "../../../application/errors"
import type { BookId, ListedBook } from "../../../core/book/book"
import { EVERY_TALLY } from "../../../core/report/narrowing"
import { useApp } from "../../context"
import { bookOf, focusOf, inConsolidation, inHuddleRoom, inOddPrizeCalculator, inSettings, placeOf, screenOf, type Place } from "../../navigation/place"
import { EmptyState } from "../../primitives/states"
import { ActivityView } from "../activity/ActivityView"
import { CabinetView } from "../live/CabinetView"
import { HoldingsView } from "../holdings/HoldingsView"
import { ParlorPassbookPanel } from "../holdings/ParlorPassbookPanel"
import { PassbookPanel } from "../holdings/PassbookPanel"
import { FinishPlayView } from "../live/FinishPlayView"
import { HuddlePlayView } from "../huddle/HuddlePlayView"
import { HuddleSettlementView } from "../huddle/HuddleSettlementView"
import { HuddleSide } from "../huddle/HuddleSide"
import { HuddleTotalView } from "../huddle/HuddleTotalView"
import { HuddleRunner } from "../huddle/HuddleRunner"
import { PostboxRunner } from "../postbox/PostboxRunner"
import { ConnectDialog } from "../postbox/ConnectDialog"
import { BookSyncRunner } from "../sync/BookSyncRunner"
import { LivePlayView } from "../live/LivePlayView"
import { LiveSide } from "../live/LiveSide"
import * as PachinkoViews from "../pachinko"
import { FileDetail, FilesView } from "../files/FilesView"
import { StartFormProvider } from "../live/start-form"
import { StartPlayView } from "../live/StartPlayView"
import { SubmissionReturnView } from "../live/SubmissionReturnView"
import { DocumentView } from "../documents/DocumentView"
import { NotFound } from "../not-found/NotFound"
import { OddPrizeCalculatorSide } from "../odd-prize-calculator/OddPrizeCalculatorSide"
import { WelcomeProvider } from "../onboarding/welcome"
import { useSampleBook } from "../../../sample-book"
import { FirstTouchSettings } from "../../../first-touch"
import { SpecLabView } from "../../../spec-lab"
import * as PachislotViews from "../pachislot"
import { readAhead } from "../read-ahead/read-ahead"
import { TallyDetail } from "../tallies/TallyDetail"
import { TalliesView } from "../tallies/TalliesView"
import { ReviseTallyView } from "../record-tally/ReviseTallyView"
import { AddTallyView } from "../record-tally/AddTallyView"
import { PastureDayPanel, PastureSettings, PastureView } from "../pasture"
import { DayEntryView, ResultCalendarView } from "../result-calendar"
import { AppearanceSettings } from "../settings/AppearanceSettings"
import { BackupSettings } from "../settings/BackupSettings"
import { BreakdownView } from "../breakdown/BreakdownView"
import { ConsolidatedBreakdownView } from "../consolidated/ConsolidatedBreakdownView"
import { ConsolidatedHoldingsView } from "../consolidated/ConsolidatedHoldingsView"
import { ConsolidatedResultCalendarView } from "../consolidated/ConsolidatedResultCalendarView"
import { ConsolidatedSide } from "../consolidated/ConsolidatedSide"
import { ClearDataSettings } from "../settings/ClearDataSettings"
import { ConsolidationSettings } from "../settings/ConsolidationSettings"
import { ExportSettings, ImportSettings } from "../../../other-apps"
import { BooksSettings } from "../settings/BooksSettings"
import { BusinessDaySettings } from "../settings/BusinessDaySettings"
import { PostboxSettings } from "../settings/PostboxSettings"
import { SharingSettings } from "../settings/SharingSettings"
import { SyncSettings } from "../settings/SyncSettings"
import { LicensesView } from "../settings/LicensesView"
import { UnderTheHoodView } from "../settings/UnderTheHoodView"
import { AboutButton } from "./AboutButton"
import { MummingMark } from "../mummer/MummingMark"
import { MummerSettings } from "../mummer/MummerSettings"
import { BackupNotice } from "./BackupNotice"
import { SyncNotice } from "./SyncNotice"
import { BookSpaceSide } from "./BookSpaceSide"
import { SettingsSide } from "./SettingsSide"
import { StoppedNotice } from "../consolidated/StoppedNotice"
import { SpacesRail } from "./SpacesRail"
import { StandingDetail, StandingMain } from "./Standing"
import { OutsideTap } from "../../primitives/outside-tap"
import { ToastRegion } from "../../primitives/toast"
import { ViewHeader } from "./ViewHeader"
import { SyncButton } from "./SyncButton"
import { UpdateNotice } from "./UpdateNotice"
import { ODD_PRIZE_CALCULATOR_LABEL } from "../../wording/odd-prize-calculator"

/**
 * Where the panes are shown one at a time: a window below this width, a
 * touch screen below this height — a phone held sideways, a Pixel's 915 by
 * some 360 wide enough for the rail and the list but too short to read
 * beside them, where the counter wants the whole screen; an iPad mini's 744
 * tall stays wide, and a desktop window keeps its panes however short — or
 * one whose rail, list and detail would leave the main content
 * less than this — a tablet held sideways with a detail open — where the
 * screens, laid out for a phone first and wider by the window's width,
 * would be squeezed into a column narrower than either.
 */
const ARRANGEMENT_BOUNDS = { narrowBelow: 768, shortBelow: 500, contentAtLeast: 480 } as const


/** What the main pane shows for a place that is not itself a screen of its own. */
function ChooseFromList(props: { readonly place: Place; readonly title: string; readonly hint: string }): JSX.Element {
  return (
    <MainContent header={<ViewHeader place={props.place} title={props.title} />}>
      <div class="max-w-5xl">
        <EmptyState title={props.hint} />
      </div>
    </MainContent>
  )
}

/**
 * The main pane for a place. Called once per screen (`screenOf`); the
 * query, and what the place is narrowed to, are read through accessors so
 * either refreshes the view without rebuilding it.
 */
/**
 * The place a view drawn for one is at now: the same screen, narrowed as
 * the address now says — read where it is used, so the view follows a
 * narrowing without being drawn again.
 */
const liveAs = <P extends Place>(live: () => Place, drawnFor: P): P => ((now) => (now.kind === drawnFor.kind ? (now as P) : drawnFor))(live())

/** The place a book's list of tallies is at now: the list alone, or with one of its tallies opened beside it — which is the same screen, drawn once. */
const listedAs = (live: () => Place, drawnFor: Place & { readonly bookId: BookId }): Place =>
  ((now) => ((now.kind === "tally" || (now.kind === "book-view" && now.view === "tallies")) && now.bookId === drawnFor.bookId ? now : drawnFor))(live())

/** The place a book's pasture is at now: the pasture alone, or with one of its days opened beside it — which is the same screen, drawn once. */
const pasturedAs = (live: () => Place, drawnFor: Place & { readonly bookId: BookId }): Place =>
  ((now) => ((now.kind === "pasture-day" || (now.kind === "book-view" && now.view === "pasture")) && now.bookId === drawnFor.bookId ? now : drawnFor))(live())

const mainFor = (place: Place, query: () => string, live: () => Place): JSX.Element => {
  switch (place.kind) {
    case "live":
    case "huddle-join":
    case "connect":
      return <ChooseFromList place={place} title="ライブ計測" hint="本日の稼働を選ぶか、新しく始めてください。" />
    case "live-new":
      return <StartPlayView place={place} game={place.game} />
    case "live-play":
      return <LivePlayView place={place} playId={place.playId} />
    case "live-record":
      return <FinishPlayView place={place} playId={place.playId} />
    case "live-cabinet":
      return <CabinetView place={place} playId={place.playId} />
    case "huddle":
      return <ChooseFromList place={place} title="ノリ打ち" hint="左のリストから稼働を選ぶか、メンバー合算を開いてください。" />
    case "huddle-total":
      return <HuddleTotalView place={place} />
    case "huddle-settlement":
      return <HuddleSettlementView place={place} />
    case "huddle-play":
      return <HuddlePlayView place={place} member={place.member} playId={place.playId} />
    case "book":
      return <ChooseFromList place={place} title="帳簿" hint="左のリストからビューを選んでください。" />
    case "book-view":
      return bookViewFor(place, query, live)
    case "book-breakdown":
      return <BreakdownView place={liveAs(live, place)} bookId={place.bookId} by={place.by} narrowing={liveAs(live, place).narrowing ?? EVERY_TALLY} query={query()} />
    case "tally":
      return <TalliesView place={listedAs(live, place)} bookId={place.bookId} query={query()} />
    case "tally-new":
    case "tally-new-machines":
      return <AddTallyView place={{ kind: "tally-new", bookId: place.bookId }} bookId={place.bookId} choosingMachine={live().kind === "tally-new-machines"} query={query()} />
    case "tally-days":
      return <DayEntryView place={place} bookId={place.bookId} />
    case "tally-revise":
    case "tally-revise-machines":
      return <ReviseTallyView place={{ kind: "tally-revise", bookId: place.bookId, playId: place.playId }} bookId={place.bookId} playId={place.playId} choosingMachine={live().kind === "tally-revise-machines"} query={query()} />
    case "book-file":
      return <FilesView place={place} bookId={place.bookId} />
    case "passbook":
    case "parlor-passbook":
      return <HoldingsView place={place} bookId={place.bookId} rates={undefined} query={query()} opening={false} />
    case "pasture-day":
      return <PastureView place={pasturedAs(live, place)} bookId={place.bookId} />
    case "opening-balance-new":
      return bookViewFor({ kind: "book-view", bookId: place.bookId, view: "holdings" }, query, live)
    case "pachinko-machine-search":
      return <PachinkoViews.MachineSearchView place={place} query={query()} />
    case "parlor-submitted":
      return <SubmissionReturnView place={place} />
    case "pachinko-machine":
    case "pachinko-machine-sunk":
      return (
        <PachinkoViews.MachineView
          place={{ kind: "pachinko-machine", machineId: place.machineId }}
          machineId={place.machineId}
          sunkShown={live().kind === "pachinko-machine-sunk"}
        />
      )
    case "pachinko-formula":
    case "pachinko-formula-value":
    case "pachinko-formula-hunt":
      return (
        <PachinkoViews.FormulaView
          place={{ kind: "pachinko-formula", machineId: place.machineId, formulaId: place.formulaId }}
          machineId={place.machineId}
          formulaId={place.formulaId}
          valueShown={live().kind === "pachinko-formula-value"}
          huntShown={live().kind === "pachinko-formula-hunt"}
        />
      )
    case "pachinko-machine-value":
      return <PachinkoViews.MachineWayInView place={place} machineId={place.machineId} toward="value" />
    case "pachinko-machine-hunt":
      return <PachinkoViews.MachineWayInView place={place} machineId={place.machineId} toward="hunt" />
    case "pachinko-machine-lab":
      return <PachinkoViews.MachineWayInView place={place} machineId={place.machineId} toward="lab" />
    case "pachinko-formula-lab":
      return <SpecLabView place={place} machineId={place.machineId} formulaId={place.formulaId} />
    case "pachinko-machine-lineage":
      return <PachinkoViews.LineageView place={place} machineId={place.machineId} />
    case "pachinko-formula-grounds":
      return <PachinkoViews.GroundsView place={place} machineId={place.machineId} formulaId={place.formulaId} />
    case "pachinko-formula-basis":
      return <PachinkoViews.BasisView place={place} machineId={place.machineId} formulaId={place.formulaId} />
    case "pachinko-formula-new":
      return <PachinkoViews.FormulaEditorView place={liveAs(live, place)} />
    case "pachislot-machine-search":
      return <PachislotViews.MachineSearchView place={place} query={query()} />
    case "pachislot-machine":
      return <PachislotViews.MachineView place={place} machineId={place.machineId} />
    case "pachislot-formula":
    case "pachislot-formula-value":
    case "pachislot-formula-hunt":
      return (
        <PachislotViews.FormulaView
          place={{ kind: "pachislot-formula", machineId: place.machineId, formulaId: place.formulaId }}
          machineId={place.machineId}
          formulaId={place.formulaId}
          valueShown={live().kind === "pachislot-formula-value"}
          huntShown={live().kind === "pachislot-formula-hunt"}
        />
      )
    case "pachislot-machine-value":
      return <PachislotViews.MachineWayInView place={place} machineId={place.machineId} toward="value" />
    case "pachislot-machine-hunt":
      return <PachislotViews.MachineWayInView place={place} machineId={place.machineId} toward="hunt" />
    case "pachislot-machine-lineage":
      return <PachislotViews.LineageView place={place} machineId={place.machineId} />
    case "pachislot-formula-grounds":
      return <PachislotViews.GroundsView place={place} machineId={place.machineId} formulaId={place.formulaId} />
    case "pachislot-formula-basis":
      return <PachislotViews.BasisView place={place} machineId={place.machineId} formulaId={place.formulaId} />
    case "pachislot-formula-new":
      return <PachislotViews.FormulaEditorView place={liveAs(live, place)} />
    case "pachislot-distribution-new":
      return <PachislotViews.SettingDistributionEditorView place={place} machineId={place.machineId} />
    case "pachislot-hypotheses":
      return <PachislotViews.HypothesesView place={place} machineId={place.machineId} formulaId={place.formulaId} />
    case "pachislot-hypothesis-new":
      return <PachislotViews.HypothesisEditorView place={place} machineId={place.machineId} from={place.from} />
    case "consolidated":
      return <ChooseFromList place={place} title="連結" hint="左のリストからビューを選んでください。" />
    case "consolidated-holdings":
      return <ConsolidatedHoldingsView place={liveAs(live, place)} bookIds={liveAs(live, place).bookIds} query={query()} />
    case "consolidated-result-calendar":
      return <ConsolidatedResultCalendarView place={liveAs(live, place)} bookIds={liveAs(live, place).bookIds} />
    case "consolidated-breakdown":
      return <ConsolidatedBreakdownView place={liveAs(live, place)} by={place.by} bookIds={liveAs(live, place).bookIds} narrowing={liveAs(live, place).narrowing ?? EVERY_TALLY} query={query()} />
    case "odd-prize-calculator":
      return <ChooseFromList place={place} title={ODD_PRIZE_CALCULATOR_LABEL} hint="左のリストからパチンコかスロットを選んでください。" />
    case "odd-prize-calculator-game":
      return place.game === "pachinko" ? <PachinkoViews.OddPrizeCalculator place={place} /> : <PachislotViews.OddPrizeCalculator place={place} />
    case "settings":
      return <ChooseFromList place={place} title="設定" hint="左のリストから項目を選んでください。" />
    case "settings-section":
      return settingsFor(place)
    case "document":
      return <DocumentView place={place} document={place.document} />
    case "not-found":
      return <NotFound place={place} path={place.path} />
  }
}

const settingsFor = (place: Extract<Place, { kind: "settings-section" }>): JSX.Element => {
  switch (place.section) {
    case "appearance":
      return <AppearanceSettings place={place} />
    case "mummer":
      return <MummerSettings place={place} />
    case "business-day":
      return <BusinessDaySettings place={place} />
    case "sync":
      return <SyncSettings place={place} />
    case "sharing":
      return <SharingSettings place={place} />
    case "postbox":
      return <PostboxSettings place={place} />
    case "backup":
      return <BackupSettings place={place} />
    case "export":
      return <ExportSettings place={place} />
    case "import":
      return <ImportSettings place={place} />
    case "books":
      return <BooksSettings place={place} />
    case "consolidation":
      return <ConsolidationSettings place={place} />
    case "pasture":
      return <PastureSettings place={place} />
    case "clear-data":
      return <ClearDataSettings place={place} />
    case "first-touch":
      return <FirstTouchSettings place={place} />
    case "licenses":
      return <LicensesView place={place} />
    case "under-the-hood":
      return <UnderTheHoodView place={place} />
  }
}

const bookViewFor = (place: Extract<Place, { kind: "book-view" }>, query: () => string, live: () => Place): JSX.Element => {
  switch (place.view) {
    case "holdings":
      return <HoldingsView place={liveAs(live, place)} bookId={place.bookId} rates={liveAs(live, place).rates} query={query()} opening={live().kind === "opening-balance-new"} />
    case "tallies":
      return <TalliesView place={listedAs(live, place)} bookId={place.bookId} query={query()} />
    case "result-calendar":
      return <ResultCalendarView place={liveAs(live, place)} bookId={place.bookId} senders={liveAs(live, place).senders} />
    case "pasture":
      return <PastureView place={pasturedAs(live, place)} bookId={place.bookId} />
    case "activity":
      return <ActivityView place={place} bookId={place.bookId} />
    case "files":
      return <FilesView place={place} bookId={place.bookId} />
  }
}

/** The side panel for a place: the live space's plays, the huddle's room, a book's views, the odd-prize calculator's games, or settings. */
const sideFor = (place: Place, books: Outcome<readonly ListedBook[]> | undefined): JSX.Element => {
  if (inSettings(place)) return <SettingsSide place={place} />
  if (inOddPrizeCalculator(place)) return <OddPrizeCalculatorSide place={place} />
  if (inConsolidation(place)) return <ConsolidatedSide place={place} />
  if (inHuddleRoom(place)) return <HuddleSide place={place} />
  const bookId = bookOf(place)
  if (bookId === undefined) return <LiveSide place={place} />
  const book = books?.ok === true ? books.value.find((candidate) => candidate.id === bookId) : undefined
  return <BookSpaceSide place={place} bookId={bookId} book={book} />
}

/** The detail pane: a tally's, a pool's or a parlor's passbook, a day of the pasture, or a file's text. */
const auxFor = (place: Place, query: () => string): JSX.Element | undefined => {
  if (place.kind === "tally") return <TallyDetail place={place} bookId={place.bookId} playId={place.playId} query={query()} />
  if (place.kind === "passbook") return <PassbookPanel place={place} bookId={place.bookId} account={place.account} />
  if (place.kind === "parlor-passbook") return <ParlorPassbookPanel place={place} bookId={place.bookId} parlorName={place.parlorName} />
  if (place.kind === "pasture-day") return <PastureDayPanel place={place} bookId={place.bookId} day={place.day} />
  return place.kind === "book-file" ? <FileDetail place={place} bookId={place.bookId} path={place.path} /> : undefined
}

/** Whether a place is where a person comes in from outside, and is not greeted over: a formula's 期待値算出, its hunting table, its スペックラボ or its grounds, the way in to the first three, a machine's ハマり台計算, a section of settings, or the live plays. */
const welcomeHeld = (place: Place): boolean =>
  [
    "live",
    "pachinko-formula-grounds",
    "pachislot-formula-grounds",
    "settings-section",
    "pachinko-formula-value",
    "pachinko-machine-value",
    "pachinko-formula-hunt",
    "pachinko-machine-hunt",
    "pachinko-formula-lab",
    "pachinko-machine-lab",
    "pachinko-machine-sunk",
    "pachislot-formula-value",
    "pachislot-machine-value",
    "pachislot-formula-hunt",
    "pachislot-machine-hunt",
  ].includes(place.kind)

/**
 * The whole screen, read off the address: which place, which hledger query,
 * and from those which panes show what. The books are asked for once here,
 * since the rail and a book's side panel both name them. Making a sample book is held here too, since
 * both the rail and the welcome open it. As it first stands, once what the
 * screen itself asks is asked, the first book's screens are read ahead. Once past `/`, the tab is called
 * by the app's name alone: the page's title is for the way in a search finds.
 */
export function PLensScreen(): JSX.Element {
  const location = useLocation()
  const [search] = useSearchParams<{ q?: string }>()
  const followed = createArrangement(ARRANGEMENT_BOUNDS)
  const arrangement = followed.arrangement
  const place = createMemo(() => placeOf(location.pathname))
  const query = (): string => search.q ?? ""
  const app = useApp()
  const [books] = createResource(() => app.revision(), () => app.services.session.books())
  onMount(() => {
    document.title = app.services.screenTitle
    void readAhead(app.services)
  })
  const sampleBook = useSampleBook()

  return (
    <StartFormProvider>
      <WelcomeProvider onSample={sampleBook.open} held={welcomeHeld(place())} greetedElsewhere={place().kind === "huddle-join" || place().kind === "connect"}>
        <GatheringShell
          arrangement={arrangement()}
          onBesideContent={followed.besideContent}
          focus={focusOf(place())}
          topBar={
            <TopBar
              title={app.services.name}
              leading={<MummingMark />}
              trailing={
                <div class="flex items-center gap-1">
                  <SyncNotice />
                  <BackupNotice />
                  <UpdateNotice />
                  <SyncButton />
                  <AboutButton />
                </div>
              }
            />
          }
          rail={<SpacesRail place={place()} books={books()} sampleBook={sampleBook.item()} />}
          side={sideFor(place(), books())}
          aux={
            <StandingDetail place={place()} query={query()}>
              {auxFor(place(), query)}
            </StandingDetail>
          }
        >
          <Show when={screenOf(place())} keyed>
            {(_screen) => <StandingMain place={place()}>{mainFor(untrack(place), query, place)}</StandingMain>}
          </Show>
        </GatheringShell>
        {sampleBook.view()}
      </WelcomeProvider>
      <ToastRegion />
      <OutsideTap />
      <StoppedNotice />
      <Show when={app.crossing} keyed>
        {(crossing) => (
          <>
            <HuddleRunner place={place()} crossing={crossing} />
            <BookSyncRunner crossing={crossing} />
            <Show when={crossing.postboxes} keyed>
              {(postboxes) => (
                <>
                  <PostboxRunner postboxes={postboxes} />
                  <ConnectDialog place={place()} postboxes={postboxes} />
                </>
              )}
            </Show>
          </>
        )}
      </Show>
    </StartFormProvider>
  )
}
