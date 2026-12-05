import { presenceOf } from "@p-lens/contracts"

/** What saying a device is present needs from outside: where the API is, how to ask, how long to wait, the device's id kept for this alone, and today's business day. */
export interface PresencePorts {
  /** Where the API answers, without a trailing slash. */
  readonly base: string
  readonly request: (url: string, init: RequestInit) => Promise<Response>
  readonly answerWithin: number
  readonly device: () => Promise<string>
  readonly businessDay: () => string
}

/** The business day this device last said it was present on, under a `p-lens.` key, so that emptying the device takes it too. */
const SAID_ON = "p-lens.presence-day"

const saidOn = (): string | undefined => {
  try {
    return localStorage.getItem(SAID_ON) ?? undefined
  } catch {
    return undefined
  }
}

const keepSaidOn = (day: string): void => {
  try {
    localStorage.setItem(SAID_ON, day)
  } catch {
    return
  }
}

const hashOf = async (id: string): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)))

/** Today's presence said, unless it was already: the bucket and rank its id's hash sets, never the id. A request that fails is let go silently and tried again at the next look. */
const said = async (ports: PresencePorts): Promise<void> => {
  const day = ports.businessDay()
  if (saidOn() === day) return
  try {
    const response = await ports.request(`${ports.base}/presence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(presenceOf(await hashOf(await ports.device()))),
      signal: AbortSignal.timeout(ports.answerWithin),
    })
    if (response.ok) keepSaidOn(day)
  } catch {
    return
  }
}

/** Says this device is present once a business day: as the page opens, and each time it comes back into view, as a phone's app left open past the turn of the day does. */
export const startPresence = (ports: PresencePorts): void => {
  void said(ports)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void said(ports)
  })
}
