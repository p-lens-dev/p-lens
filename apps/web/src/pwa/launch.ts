import { isLater, versionSaid } from "./version"

/** What a page just launched is asked before a new version takes it over. */
export interface Launch {
  /** Whether the page is as it was launched: nothing pressed, typed or turned, and never left. */
  readonly untouched: () => boolean
  /** Whether the app is open nowhere else on the device: a new version takes over every page of it. */
  readonly alone: () => Promise<boolean>
  /** Whether the address is a screen's alone, and nothing a page elsewhere sent the person back with. */
  readonly plainAddress: () => boolean
  /** The version published, where it can be told. */
  readonly published: () => Promise<string | undefined>
  /** The version last taken over by in this tab; one that never came is not waited for again. */
  readonly tried: () => string | undefined
  readonly trying: (version: string) => void
}

/** The version a launch is taken over by as it is found ready, if it is: a later one, while there is nothing a reload could take. */
export const takenOverBy = async (launch: Launch, own: string): Promise<string | undefined> => {
  if (!launch.untouched() || !launch.plainAddress()) return undefined
  const [published, alone] = await Promise.all([launch.published(), launch.alone()])
  const takes = published !== undefined && alone && isLater(published, own) && launch.tried() !== published && launch.untouched()
  return takes ? published : undefined
}

const TOUCHES = ["pointerdown", "keydown", "input", "wheel"] as const

const OPEN = "p-lens-open"

const TRIED = "p-lens.update-tried"

/** How long the published version is waited for, in milliseconds. */
const ANSWER_WITHIN = 5000

const untouchedSinceNow = (): (() => boolean) => {
  const held: { touched: boolean } = { touched: false }
  const touched = (): void => {
    held.touched = true
  }
  TOUCHES.forEach((touch) => addEventListener(touch, touched, { capture: true, once: true, passive: true }))
  document.addEventListener("visibilitychange", touched, { once: true })
  return () => !held.touched
}

/** Each page of the app holds a shared lock for as long as it is open, so that another can count them; a browser without locks is never taken to be alone. */
const aloneSinceNow = (): (() => Promise<boolean>) => {
  const locks = (navigator as { readonly locks?: LockManager }).locks
  if (locks === undefined) return () => Promise.resolve(false)
  locks.request(OPEN, { mode: "shared" }, () => new Promise<never>(() => undefined)).catch(() => undefined)
  return async () => {
    try {
      return ((await locks.query()).held ?? []).filter((lock) => lock.name === OPEN).length === 1
    } catch {
      return false
    }
  }
}

const publishedVersion = async (): Promise<string | undefined> => {
  try {
    const response = await fetch("/version.json", { cache: "no-store", signal: AbortSignal.timeout(ANSWER_WITHIN) })
    return response.ok ? versionSaid(await response.text()) : undefined
  } catch {
    return undefined
  }
}

/** This page's launch, watched from when it is called. */
export const createLaunch = (): Launch => ({
  untouched: untouchedSinceNow(),
  alone: aloneSinceNow(),
  plainAddress: () => location.search === "" && location.hash === "",
  published: publishedVersion,
  tried: () => sessionStorage.getItem(TRIED) ?? undefined,
  trying: (version) => sessionStorage.setItem(TRIED, version),
})
