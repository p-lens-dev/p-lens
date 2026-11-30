import { createEffect, type Accessor } from "solid-js"
import { useRegisterSW } from "virtual:pwa-register/solid"

import { createLaunch, takenOverBy } from "./launch"

/**
 * Where the installed app stands against the newest one published.
 *
 * A new version waits to be asked for rather than taking over: a reload takes
 * a half-typed play with it, and that is written down nowhere else. The one
 * exception is a page just launched, with nothing on it yet to take: a later
 * version takes that over unasked (`takenOverBy`).
 */
export type UpdateStatus = { readonly type: "current" } | { readonly type: "offline-ready" } | { readonly type: "update-ready" }

export interface Updates {
  readonly status: Accessor<UpdateStatus>
  readonly apply: () => void
  readonly dismiss: () => void
}

/** Register the service worker and follow it, for the version this app is. Must be called inside a reactive owner. */
export function createUpdates(own: string): Updates {
  const launch = createLaunch()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true })
  const apply = (): void => void updateServiceWorker(true)
  const takeOver = async (): Promise<void> => {
    const version = await takenOverBy(launch, own)
    if (version === undefined) return
    launch.trying(version)
    apply()
  }
  createEffect(() => {
    if (needRefresh()) void takeOver()
  })
  return {
    status: () => (needRefresh() ? { type: "update-ready" } : offlineReady() ? { type: "offline-ready" } : { type: "current" }),
    apply,
    dismiss: () => {
      setNeedRefresh(false)
      setOfflineReady(false)
    },
  }
}
