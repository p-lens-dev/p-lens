import type { ApplicationError, Outcome } from "../../../application/errors"
import type { ParlorList } from "../../../core/parlor/shared"
import type { DeliveryState } from "../../context"

/** What a person's press for the newest parlor list and machines came to: both looked at, the device offline, not answered in the time a person waits, stopped by them, or which could not be, and why. */
export type CatalogRefresh =
  | { readonly type: "refreshed" }
  | { readonly type: "offline" }
  | { readonly type: "timed-out" }
  | { readonly type: "stopped" }
  | { readonly type: "not-refreshed"; readonly what: "parlors" | "machines" | "both"; readonly error: ApplicationError }

/** The machines' side of it: none in a build that names no shared catalog. */
const machinesFailure = (machines: DeliveryState | undefined): ApplicationError | undefined => (machines?.type === "failed" ? machines.error : undefined)

/** What the two looks came to, with the parlor list's reason first where neither went through; a device offline is told that alone. */
export const catalogRefreshOf = (online: boolean, parlors: Outcome<ParlorList>, machines: DeliveryState | undefined): CatalogRefresh => {
  const [ofParlors, ofMachines] = [parlors.ok ? undefined : parlors.error, machinesFailure(machines)]
  const error = ofParlors ?? ofMachines
  if (error === undefined) return { type: "refreshed" }
  if (!online) return { type: "offline" }
  return { type: "not-refreshed", what: ofParlors === undefined ? "machines" : ofMachines === undefined ? "parlors" : "both", error }
}

/** What has a press's looking given up on: at its time, or as the person stops it. */
export interface Wait {
  readonly until: AbortSignal
  readonly stop: () => void
  /** The press is over: its time is let go of. */
  readonly over: () => void
}

/** A wait of so long at most, begun now. */
export const waitOf = (milliseconds: number): Wait => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException("", "TimeoutError")), milliseconds)
  return { until: controller.signal, stop: () => controller.abort(), over: () => clearTimeout(timer) }
}

const givenUp = (until: AbortSignal): CatalogRefresh => ({ type: until.reason instanceof DOMException && until.reason.name === "TimeoutError" ? "timed-out" : "stopped" })

/** A press's outcome, or that it was given up on: at its time, or stopped. */
export const withinWait = async (looking: Promise<CatalogRefresh>, until: AbortSignal): Promise<CatalogRefresh> => {
  const abandoned = new Promise<CatalogRefresh>((settle) => {
    if (until.aborted) return settle(givenUp(until))
    until.addEventListener("abort", () => settle(givenUp(until)), { once: true })
  })
  return Promise.race([abandoned, looking])
}
