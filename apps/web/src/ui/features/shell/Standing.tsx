import { ErrorBoundary, type JSX } from "solid-js"
import { AuxPanel, MainContent } from "solid-gathering-shell"

import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { Button } from "../../primitives/button"
import { CloseIcon } from "../../primitives/icons"
import { EmptyState } from "../../primitives/states"
import { PANE_FELL, PANE_FELL_ABOUT, READ_AGAIN } from "../../wording/fallen"
import { ViewHeader } from "./ViewHeader"

/** What stands where a pane could not be drawn: that it could not, and a way to try again. */
function Fallen(): JSX.Element {
  return (
    <div role="alert">
      <EmptyState title={PANE_FELL}>
        <p>{PANE_FELL_ABOUT}</p>
        <Button variant="secondary" size="small" class="mt-4" onClick={() => window.location.reload()}>
          {READ_AGAIN}
        </Button>
      </EmptyState>
    </div>
  )
}

/** Why a pane could not be drawn, told to the console alone: the words of a fault may name what a shown screen veils. */
const toldOf =
  (stands: () => JSX.Element) =>
  (why: unknown): JSX.Element => {
    console.error(why)
    return stands()
  }

/**
 * The main pane, which says so where something in it fails as it is drawn
 * rather than going blank, with its way back. Nothing in the app throws on
 * purpose, so what is caught here is a fault of the app's own, and the
 * panes beside it go on.
 */
export function StandingMain(props: { readonly place: Place; readonly children: JSX.Element }): JSX.Element {
  return (
    <ErrorBoundary
      fallback={toldOf(() => (
        <MainContent header={<ViewHeader place={props.place} title="" />}>
          <Fallen />
        </MainContent>
      ))}
    >
      {props.children}
    </ErrorBoundary>
  )
}

/** The detail pane, as the main one: none where the place has no detail. */
export function StandingDetail(props: { readonly place: Place; readonly query: string; readonly children: JSX.Element }): JSX.Element {
  const moves = useMoves()
  return (
    <ErrorBoundary
      fallback={toldOf(() => (
        <AuxPanel
          header={
            <button type="button" class="ml-auto flex size-8 items-center justify-center rounded text-text-secondary hover:bg-surface-3 hover:text-text-primary" onClick={() => moves.up(props.place, props.query)}>
              <CloseIcon label="閉じる" />
            </button>
          }
          resizeLabel="詳細パネルの幅を変える"
        >
          <Fallen />
        </AuxPanel>
      ))}
    >
      {props.children}
    </ErrorBoundary>
  )
}
