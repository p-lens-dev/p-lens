import { createSignal, Index, Match, onCleanup, Switch, type JSX } from "solid-js"

import { refreshSharedParlors } from "../../../application/shared-parlors"
import { useApp } from "../../context"
import { Button } from "../../primitives/button"
import { toast } from "../../primitives/toast"
import { describeError } from "../../wording/errors"
import { CATALOG_OFFLINE, CATALOG_TIMED_OUT, catalogAsOfText, catalogNotRefreshedText, REFRESH_CATALOG, REFRESH_CATALOG_READ, RETRY_CATALOG, retryingCatalogText, STOP_RETRYING } from "../../wording/parlor"
import { type CatalogRefresh, catalogRefreshOf, type Wait, waitOf, withinWait } from "./catalog-refresh"

/** How many seconds a press is waited for, and one tried again by a person who chose to: a slow link is theirs to wait on or not. */
const WAITED_FOR = { pressed: 8, retried: 60 } as const

/** Whether the published lists are being looked at: for a press, or for one tried again, which says so and may be stopped. */
type Looking = "none" | keyof typeof WAITED_FOR

/** Three dots that bounce one after another while something goes on. */
function Dots(): JSX.Element {
  return (
    <span class="inline-flex items-end gap-0.5" aria-hidden="true">
      <Index each={[0, 150, 300]}>{(delay) => <span class="size-1 animate-bounce rounded-full bg-accent motion-reduce:animate-none" style={{ "animation-delay": `${String(delay())}ms` }} />}</Index>
    </span>
  )
}

/**
 * As of when the device's copy of the parlor list is, where it is old, and a
 * small button beside it that looks at the published one now, and at the
 * shared catalog of machines with it. What a press came to is said where it
 * did not go through; one that did is seen by the line being gone. One not
 * answered in time offers to try again for longer, and says so while it
 * does, with a way to stop it. Left meanwhile, it goes on for as long as it
 * was given, and says nothing.
 */
export function CatalogAge(props: { readonly readAt: string | undefined; readonly onRefreshed: () => void }): JSX.Element {
  const app = useApp()
  const [looking, setLooking] = createSignal<Looking>("none")
  const held: { wait: Wait | undefined; left: boolean } = { wait: undefined, left: false }
  onCleanup(() => {
    held.left = true
  })

  const looked = async (until: AbortSignal): Promise<CatalogRefresh> => {
    const [parlors, machines] = await Promise.all([
      refreshSharedParlors(app.services.parlors, until).then((found) => {
        if (found.ok) props.onRefreshed()
        return found
      }),
      app.services.catalogShared ? app.delivery.refresh(until) : undefined,
    ])
    return catalogRefreshOf(navigator.onLine, parlors, machines)
  }

  const say = (outcome: CatalogRefresh): void => {
    switch (outcome.type) {
      case "refreshed":
      case "stopped":
        return
      case "offline":
        return toast(CATALOG_OFFLINE)
      case "timed-out":
        return toast({ ...CATALOG_TIMED_OUT, action: { label: RETRY_CATALOG, onPress: () => void refresh("retried") } })
      case "not-refreshed":
        return toast({ title: catalogNotRefreshedText(outcome.what), description: describeError(outcome.error), tone: "error" })
    }
  }

  const refresh = async (how: keyof typeof WAITED_FOR): Promise<void> => {
    if (looking() !== "none") return
    setLooking(how)
    const wait = waitOf(WAITED_FOR[how] * 1000)
    held.wait = wait
    const outcome = await withinWait(looked(wait.until), wait.until)
    wait.over()
    setLooking("none")
    if (!held.left) say(outcome)
  }

  return (
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
      <Switch>
        <Match when={looking() === "retried"}>
          <p role="status">{retryingCatalogText(WAITED_FOR.retried)}</p>
          <Dots />
          <button type="button" class="h-6 px-1 text-[0.625rem] text-text-muted underline-offset-2 hover:text-text-primary hover:underline" onClick={() => held.wait?.stop()}>
            {STOP_RETRYING}
          </button>
        </Match>
        <Match when={looking() !== "retried"}>
          <p role="status">{catalogAsOfText(props.readAt)}</p>
          <Button variant="outline" size="small" class="h-6 px-2 aria-busy:opacity-50" aria-label={REFRESH_CATALOG_READ} aria-busy={looking() !== "none"} onClick={() => void refresh("pressed")}>
            {REFRESH_CATALOG}
          </Button>
        </Match>
      </Switch>
    </div>
  )
}
