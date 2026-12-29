import { createMemo, createResource, createSignal, type Accessor } from "solid-js"

import { loadQuota } from "../../../../application/catalog"
import type { ApplicationError, Outcome } from "../../../../application/errors"
import { type QuotaStanding, type RegistrationKind, standingFor } from "../../../../core/catalog/quota"
import { useApp } from "../../../context"
import { isUnreached } from "../../catalog/unreached"
import { RESENDING_SHOWN_FOR } from "./Resending"

/** Where sending a formula stands: not sent, being sent, or being sent again with what this device solved. */
type Sending = "idle" | "sending" | "resending"

export interface Sharing {
  readonly sending: Accessor<Sending>
  readonly failure: Accessor<ApplicationError | undefined>
  /** Where this device stands against its quota, said before anything is typed: none while it is not known, or once a refusal's own words say it. */
  readonly standing: Accessor<QuotaStanding | undefined>
  /** Whether the shared catalog could not be asked, and nothing sent has failed yet to say so. */
  readonly unreached: Accessor<boolean>
  /** Send a formula: what came of it, or none where there was nothing to send to. It is told when it goes again with what this device solved, and the wait is shown long enough to be read. */
  readonly share: <T>(send: (onResending: () => void) => Promise<Outcome<T> | undefined>) => Promise<Outcome<T> | undefined>
}

/** Sharing a formula from the screen it is made on: where sending stands, what was refused, and the quota, asked once the screen opens and again after a refusal. */
export const createSharing = (kind: () => RegistrationKind): Sharing => {
  const app = useApp()
  const [sending, setSending] = createSignal<Sending>("idle")
  const [failure, setFailure] = createSignal<ApplicationError | undefined>(undefined)
  const [quota, { refetch: askQuotaAgain }] = createResource(() => loadQuota(app.services.catalog))
  const refusedForNow = (): boolean => {
    const error = failure()
    return error?.type === "catalog" && error.error.type === "quota-reached"
  }
  const standing = createMemo(() => {
    const asked = quota()
    return asked?.ok === true && !refusedForNow() ? standingFor(asked.value, kind()) : undefined
  })
  return {
    sending,
    failure,
    standing,
    unreached: () => failure() === undefined && isUnreached(quota()),
    share: async (send) => {
      setFailure(undefined)
      setSending("sending")
      const held: { shown: Promise<void> | undefined } = { shown: undefined }
      const sent = await send(() => {
        setSending("resending")
        held.shown = new Promise((resolve) => setTimeout(resolve, RESENDING_SHOWN_FOR))
      })
      await held.shown
      setSending("idle")
      if (sent !== undefined && !sent.ok) {
        setFailure(sent.error)
        void askQuotaAgain()
      }
      return sent
    },
  }
}
