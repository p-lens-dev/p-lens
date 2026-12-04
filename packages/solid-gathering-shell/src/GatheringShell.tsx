import { children, createEffect, createMemo, createSignal, on, onCleanup, type JSX } from "solid-js"

import { ArrangementProvider } from "./context"
import { visiblePanes, type Arrangement, type Focus } from "./panes"

interface ShellProps {
  readonly arrangement: Arrangement
  readonly focus: Focus
  readonly topBar?: JSX.Element
  readonly rail: JSX.Element
  readonly side: JSX.Element
  readonly aux?: JSX.Element
  /** Told how wide the panes beside the main content stand, as they are measured in a wide arrangement: the selection's, and the detail's where there is one. */
  readonly onBesideContent?: (width: number) => void
  readonly children: JSX.Element
}

/**
 * A pane's width as it last stood in a wide arrangement: measured only
 * there, where it keeps a width of its own, and kept through a narrow one,
 * where it takes the whole screen or none — so that what a wide arrangement
 * would leave the content can still be told while it is narrow.
 */
const createWideWidth = (wide: () => boolean): { readonly width: () => number; readonly watch: (element: HTMLElement) => void } => {
  const [width, setWidth] = createSignal(0)
  const watch = (element: HTMLElement): void => {
    const watched = new ResizeObserver(() => {
      if (wide() && element.offsetWidth > 0) setWidth(element.offsetWidth)
    })
    watched.observe(element)
    onCleanup(() => watched.disconnect())
  }
  return { width, watch }
}

/**
 * A pane's scrolled places, kept through its being hidden: how far each
 * thing in it was scrolled while it was shown, put back as it is shown
 * again. WebKit forgets that of an element hidden by `display: none`, and
 * an iPhone came back from a detail to its list at the top; a browser that
 * remembers is put back where it already is. What is scrolled between its
 * being shown and the places being put back is the forgetting, not the
 * person, and is not noted.
 */
const keepScrolled = (shown: () => boolean): ((pane: HTMLElement) => void) => (pane) => {
  const held: { scrolled: ReadonlyMap<Element, number>; seen: "shown" | "hidden" | "returning" } = { scrolled: new Map(), seen: "shown" }
  const note = (event: Event): void => {
    if (held.seen === "shown" && event.target instanceof Element) held.scrolled = new Map(held.scrolled).set(event.target, event.target.scrollTop)
  }
  const putBack = (): void => {
    held.scrolled = new Map([...held.scrolled].filter(([scrolled]) => scrolled.isConnected))
    held.scrolled.forEach((top, scrolled) => {
      if (scrolled.scrollTop !== top) scrolled.scrollTop = top
    })
    held.seen = "shown"
  }
  pane.addEventListener("scroll", note, { capture: true, passive: true })
  onCleanup(() => pane.removeEventListener("scroll", note, { capture: true }))
  createEffect(
    on(
      shown,
      (now) => {
        held.seen = now ? "returning" : "hidden"
        if (now) requestAnimationFrame(putBack)
      },
      { defer: true },
    ),
  )
}

/**
 * The frame itself, drawn inside the arrangement it provides: the detail
 * slot is resolved here and not a level up, so a panel in it asks the
 * arrangement of this shell — resolved outside, it found none, took the
 * window for wide and kept its own width on a phone.
 */
function Frame(props: ShellProps): JSX.Element {
  const aux = children(() => props.aux)
  const panes = createMemo(() => visiblePanes(props.arrangement, props.focus, aux() !== undefined))
  const narrow = (): boolean => props.arrangement === "narrow"
  const selection = createWideWidth(() => !narrow())
  const detail = createWideWidth(() => !narrow())
  createEffect(() => props.onBesideContent?.(selection.width() + (aux() === undefined ? 0 : detail.width())))
  const keepSelection = keepScrolled(() => panes().selection)
  const keepContent = keepScrolled(() => panes().content)
  const keepDetail = keepScrolled(() => panes().detail)

  return (
    <div
      data-gathering-shell
      data-arrangement={props.arrangement}
      data-focus={props.focus}
      class="flex w-full flex-col overflow-hidden bg-surface-2 text-text-primary"
      style={{ height: "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))" }}
    >
      {props.topBar}
      <div class="flex min-h-0 flex-1">
        <div
          ref={(element) => {
            selection.watch(element)
            keepSelection(element)
          }}
          class="flex min-w-0"
          classList={{ "flex-1": narrow(), "shrink-0": !narrow() }}
          style={{ display: panes().selection ? undefined : "none" }}
        >
          {props.rail}
          {props.side}
        </div>
        <div ref={keepContent} class="flex min-w-0 flex-1" style={{ display: panes().content ? undefined : "none" }}>
          {props.children}
        </div>
        <div
          ref={(element) => {
            detail.watch(element)
            keepDetail(element)
          }}
          class="flex min-w-0"
          classList={{ "flex-1": narrow() }}
          style={{ display: panes().detail ? undefined : "none" }}
        >
          {aux()}
        </div>
      </div>
    </div>
  )
}

/**
 * One screen holding a place where things gather: a bar across the top, a rail
 * of spaces, the list inside the chosen space, what is going on in the chosen
 * item, and its detail.
 *
 * A frame and nothing more. Every pane arrives as a slot, and the shell keeps
 * no state: the host says which arrangement the window calls for and which pane
 * is in focus. Panes hidden in a narrow arrangement stay mounted, and how
 * far each was scrolled is put back as it is shown again, so coming back to
 * the list finds it scrolled where it was left.
 *
 * Its height is one screen with the safe-area insets subtracted; scrolling
 * happens inside each pane.
 */
export function GatheringShell(props: ShellProps): JSX.Element {
  return (
    <ArrangementProvider value={() => props.arrangement}>
      <Frame {...props} />
    </ArrangementProvider>
  )
}
