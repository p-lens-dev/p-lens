import type { PushReach } from "../../core/huddle/huddle"
import type { Result } from "../../core/result/result"

/**
 * Why a push could not be made to reach this device.
 *
 * - `unavailable`: the browser takes no push here — on an iPhone, until the app is on the home screen.
 * - `denied`: notifications are not allowed.
 * - `unreachable`: the relay did not answer, or the subscription could not be made.
 */
export type PushProblem = { readonly type: "unavailable" } | { readonly type: "denied" } | { readonly type: "unreachable" }

/** A push as a device shows it. */
export interface PushMessage {
  readonly title: string
  readonly body: string
  /** One push of a tag stands in for the last. */
  readonly tag: string
}

/** A huddle's pushes (PROTOCOL.md §8.1): this device subscribed by the relay the build names, and pushes sent to the others. */
export interface Pushes {
  /** Whether the browser takes a push here. */
  readonly available: () => boolean
  /** Whether it takes one and notifications are allowed: a subscription is then made without asking anything. */
  readonly allowed: () => boolean
  /** Notifications asked to be allowed, where they are neither allowed nor refused yet: called on a press, which a browser asks for. */
  readonly askPermission: () => Promise<void>
  readonly subscribe: (veiled: boolean) => Promise<Result<PushReach, PushProblem>>
  /** Whatever this device subscribed to, unsubscribed: nothing reaches it after. */
  readonly unsubscribe: () => Promise<void>
  /** A push sealed for where it reaches and sent by the relay named there; one that does not reach it is let go of. */
  readonly send: (reach: PushReach, message: PushMessage) => Promise<void>
}
