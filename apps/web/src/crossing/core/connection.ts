import { readPostboxAddress, type PostboxAddress } from "./postbox"
import { isRecord } from "./posting"

/**
 * A program asking to be let post to a book (PROTOCOL.md §13.6): the reply
 * box it opened, a postbox of its own whose address the device posts back
 * to it, and the name it goes by, which it gives itself and nobody vouches
 * for.
 */
export interface ConnectionRequest {
  readonly replyBox: PostboxAddress
  readonly name: string
}

/** The most characters a program's name may run to. */
export const NAME_MOST = 20

const HEX_KEY = /^[0-9a-f]{64}$/

const CONTROL = /\p{Cc}/u

/** A name a program gives itself, as it is shown: one line of a few characters. */
export const readProgramName = (value: unknown): string | undefined => {
  const name = typeof value === "string" ? value.trim() : ""
  return name !== "" && !CONTROL.test(name) && [...name].length <= NAME_MOST ? name : undefined
}

/** How long a reply box waits to be handed a postbox, in seconds: a link opened later is used up, its program having given it up (PROTOCOL.md §13.6). */
export const REPLY_BOX_KEPT_SECONDS = 86_400

/** The path of the app a request is opened at. */
export const CONNECT_PATH = "connect"

/** A request as the link a person opens it by: the app's address, and the request after its `#`, which is never sent to a server. */
export const connectionLinkOf = (app: string, request: ConnectionRequest): string =>
  `${app.replace(/\/*$/, "/")}${CONNECT_PATH}#${new URLSearchParams({ to: request.replyBox.pubkey, relay: request.replyBox.relay, name: request.name }).toString()}`

/** What follows the `#` of a program's link in a text a person pasted or a code they read, the request it carries whole or not; none where the text is no such link. */
export const connectionHashIn = (text: string): string | undefined => new RegExp(`^https?://[^\\s#]+/${CONNECT_PATH}/?(#\\S*)$`).exec(text.trim())?.[1]

/** A request read off what follows a link's `#`, or none where it is not one. */
export const readConnectionRequest = (hash: string): ConnectionRequest | undefined => {
  const params = new URLSearchParams(hash.replace(/^#/, ""))
  const [pubkey, relay, name] = [params.get("to") ?? "", params.get("relay") ?? "", readProgramName(params.get("name") ?? "")]
  return HEX_KEY.test(pubkey) && /^wss?:\/\/\S+$/.test(relay) && URL.canParse(relay) && name !== undefined ? { replyBox: { pubkey, relay }, name } : undefined
}

/** Whether a reply box is on a relay: at its address, or at one of its labels (PROTOCOL.md §10). */
export const isOnRelay = (replyBox: PostboxAddress, relayUrl: string): boolean => {
  const base = relayUrl.replace(/\/+$/, "")
  return replyBox.relay === base || (replyBox.relay.startsWith(`${base}/`) && /^[0-9a-f]{2}$/.test(replyBox.relay.slice(base.length + 1)))
}

/** What the device posts to a reply box: the address of the postbox it opened for the program. */
export const handoverJson = (address: string): Readonly<Record<string, unknown>> => ({ address })

/** The address a reply box was handed, or none where what was posted is not exactly that. */
export const readHandover = (value: unknown): PostboxAddress | undefined =>
  isRecord(value) && Object.keys(value).length === 1 && typeof value["address"] === "string" ? readPostboxAddress(value["address"]) : undefined

/** What a program posts to be let post no more. */
export const CLOSING: Readonly<Record<string, unknown>> = { closes: true }

/** Whether what was posted asks for the postbox to be closed, and nothing else. */
export const isClosing = (value: unknown): boolean => isRecord(value) && Object.keys(value).length === 1 && value["closes"] === true
