import type { Resource } from "solid-js"

import type { Outcome } from "../../../application/errors"
import { Err } from "../../../core/result/result"
import type { DeliveryState } from "../../context"
import { isUnreached } from "./unreached"

const MISSING: ReadonlySet<string> = new Set(["machine-missing", "formula-missing", "distribution-missing"])

/**
 * What a machine, a formula or a 設定配分 not found on the device is,
 * where the catalog has not all come: while a delivery is under way, or the
 * look-up is being made again after one, not yet known to be missing, and
 * so still loading — a person come from outside is often new, and the
 * catalog not yet here. Where the catalog's last delivery failed, it is not
 * missing, only not in what the device has received — said so, rather than
 * that it was never registered or will come if waited for. Where the
 * delivery failed for want of a connection that is what is said; where it
 * failed for anything else — the device's own storage, the catalog failing
 * itself — that failure is said in its place.
 */
export const missingUndelivered = <T>(detail: Resource<Outcome<T>>, delivery: DeliveryState): Outcome<T> | undefined => {
  const outcome = detail()
  if (outcome?.ok !== false || outcome.error.type !== "catalog" || !MISSING.has(outcome.error.error.type)) return outcome
  if (delivery.type === "refreshing" || detail.loading) return undefined
  if (delivery.type !== "failed") return outcome
  return isUnreached(Err(delivery.error)) ? Err({ type: "catalog", error: { type: "undelivered" } }) : Err(delivery.error)
}
