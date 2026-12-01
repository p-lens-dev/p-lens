import { createEffect, createMemo, createSignal, Match, on, onCleanup, Switch, type JSX } from "solid-js"

import { useApp } from "../../context"
import { CloudOffIcon, RefreshIcon } from "../../primitives/icons"
import { toast } from "../../primitives/toast"
import { NOT_SYNCED, STILL_SYNCING, standingText, SYNC_NOW, SYNC_OFFLINE, SYNCING_NOW } from "../../wording/sync"
import { syncNowOf } from "../sync/sync-now"

/** How long the button turns at least once pressed, and at most, in milliseconds: a sync done sooner is still seen to have been asked for, and one over a slow link goes on without it. */
const TURNS_FOR = { least: 800, most: 15_000 } as const

/** Where a press stands: none; begun, and turning for at least a moment; waiting for the lines; or waited for as long as it may be. */
type Press = "none" | "begun" | "waiting" | "overdue"

const isOnline = (): boolean => navigator.onLine

/**
 * A button in the top bar's corner that syncs now what is synced by itself
 * anyway: every book's line and its plays, what is sent and received, and the
 * huddle, each opened anew and read from where it was last read. It turns
 * until every book's line is read and sent, and ends in words only where one
 * could not be — a phone has no hover to read a title by. A device whose
 * books are neither synced nor shared has no button: an app that works with
 * no connection has nothing there to fetch. While the device is offline it is a cloud
 * struck through, in the bar's quiet colour and not the colour of a failure,
 * so that nobody takes the app to be unusable offline; pressed, it still
 * tries, in case the device was wrong, and where there is nothing to sync it
 * is the cloud alone.
 */
export function SyncButton(): JSX.Element {
  const app = useApp()
  const [press, setPress] = createSignal<Press>("none")
  const timers: { least: ReturnType<typeof setTimeout> | undefined; most: ReturnType<typeof setTimeout> | undefined } = { least: undefined, most: undefined }
  const clearTimers = (): void => {
    clearTimeout(timers.least)
    clearTimeout(timers.most)
  }
  onCleanup(clearTimers)
  const [online, setOnline] = createSignal(isOnline())
  const lookOnline = (): void => void setOnline(isOnline())
  window.addEventListener("online", lookOnline)
  window.addEventListener("offline", lookOnline)
  onCleanup(() => {
    window.removeEventListener("online", lookOnline)
    window.removeEventListener("offline", lookOnline)
  })
  const syncs = (): boolean => app.crossing !== undefined && (app.bookLines.standings().size > 0 || app.bookLines.destinations().length > 0)
  const going = createMemo(() => syncNowOf([...app.bookLines.standings().values()]))
  const busy = (): boolean => press() !== "none"
  const title = (): string => (busy() ? SYNCING_NOW : online() ? SYNC_NOW : SYNC_OFFLINE)

  const ended = (): void => {
    clearTimers()
    setPress("none")
    const now = going()
    if (now.type === "under-way") toast({ title: STILL_SYNCING, description: standingText(now.standing) })
    if (now.type === "not-synced") toast({ title: NOT_SYNCED, description: standingText(now.standing), tone: "error" })
  }
  createEffect(
    on([press, going], ([stands, now]) => {
      if (stands === "overdue" || (stands === "waiting" && now.type !== "under-way")) ended()
    }),
  )

  const syncNow = (): void => {
    if (busy()) return
    setPress("begun")
    timers.least = setTimeout(() => setPress("waiting"), TURNS_FOR.least)
    timers.most = setTimeout(() => setPress("overdue"), TURNS_FOR.most)
    app.bookLines.syncNow()
    const huddle = app.huddle.line.held.line
    huddle?.pause()
    huddle?.reopen()
  }

  return (
    <Switch>
      <Match when={syncs()}>
        <button
          type="button"
          onClick={syncNow}
          aria-label={title()}
          title={title()}
          aria-busy={busy()}
          class="flex h-7 min-w-7 items-center justify-center gap-1 rounded px-1 text-text-muted hover:bg-surface-3 hover:text-text-primary [&_svg]:size-5"
          classList={{ "[&_svg]:animate-spin": busy() }}
        >
          <Switch fallback={<CloudOffIcon />}>
            <Match when={online() || busy()}>
              <RefreshIcon />
            </Match>
          </Switch>
        </button>
      </Match>
      <Match when={!online()}>
        <span role="img" aria-label={SYNC_OFFLINE} title={SYNC_OFFLINE} class="flex h-7 min-w-7 items-center justify-center px-1 text-text-muted [&_svg]:size-5">
          <CloudOffIcon />
        </span>
      </Match>
    </Switch>
  )
}
