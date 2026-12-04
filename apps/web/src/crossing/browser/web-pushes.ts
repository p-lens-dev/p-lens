import { readPushReach, type PushReach } from "../../core/huddle/huddle"
import { Err, Ok, type Result } from "../../core/result/result"
import { fromBase64Url, toBase64Url } from "../core/bytes"
import type { PushMessage, PushProblem, Pushes } from "../port/pushes"
import { sealPush } from "./web-push-seal"

/** How long the relay is waited for, in milliseconds: on a weak signal, given up soon rather than held. */
const PUSH_WAIT_MS = 8_000

const available = (): boolean => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window

const registration = (): Promise<ServiceWorkerRegistration | undefined> => navigator.serviceWorker.getRegistration().catch(() => undefined)

const keyAt = async (via: string): Promise<Uint8Array<ArrayBuffer> | undefined> => {
  const answer = await fetch(`${via}/key`, { signal: AbortSignal.timeout(PUSH_WAIT_MS) }).catch(() => undefined)
  const told: unknown = answer?.ok === true ? await answer.json().catch(() => undefined) : undefined
  const key = typeof told === "object" && told !== null ? (told as Readonly<Record<string, unknown>>)["key"] : undefined
  return typeof key === "string" ? fromBase64Url(key) : undefined
}

const reachOf = (subscription: PushSubscription, via: string, veiled: boolean): PushReach | undefined => {
  const [p256dh, auth] = [subscription.getKey("p256dh"), subscription.getKey("auth")]
  return p256dh === null || auth === null ? undefined : readPushReach({ endpoint: subscription.endpoint, p256dh: toBase64Url(new Uint8Array(p256dh)), auth: toBase64Url(new Uint8Array(auth)), via, veiled })
}

/** A fresh subscription at the relay's key: one made before, at another key or for another way of showing, let go of first. */
const subscribed = async (via: string, veiled: boolean): Promise<Result<PushReach, PushProblem>> => {
  const worker = await registration()
  if (worker === undefined) return Err({ type: "unavailable" })
  if ((await Notification.requestPermission()) !== "granted") return Err({ type: "denied" })
  const key = await keyAt(via)
  if (key === undefined) return Err({ type: "unreachable" })
  await (await worker.pushManager.getSubscription().catch(() => null))?.unsubscribe().catch(() => false)
  const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => undefined)
  const reach = subscription === undefined ? undefined : reachOf(subscription, via, veiled)
  return reach === undefined ? Err({ type: "unreachable" }) : Ok(reach)
}

const send = async (reach: PushReach, message: PushMessage): Promise<void> => {
  const sealed = await sealPush(reach.p256dh, reach.auth, new TextEncoder().encode(JSON.stringify(message)))
  if (sealed === undefined) return
  await fetch(`${reach.via}/send`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: reach.endpoint, push: toBase64Url(sealed) }),
    signal: AbortSignal.timeout(PUSH_WAIT_MS),
  }).catch(() => undefined)
}

/** A huddle's pushes by the browser's Push API, subscribed by the relay whose pushes are at `via`. */
export const createWebPushes = (via: string): Pushes => ({
  available,
  allowed: () => available() && Notification.permission === "granted",
  askPermission: async () => {
    if (available() && Notification.permission === "default") await Notification.requestPermission().catch(() => undefined)
  },
  subscribe: (veiled) => (available() ? subscribed(via, veiled) : Promise.resolve(Err({ type: "unavailable" }))),
  unsubscribe: async () => {
    if (!available()) return
    const subscription = await (await registration())?.pushManager.getSubscription().catch(() => null)
    await subscription?.unsubscribe().catch(() => false)
  },
  send,
})
