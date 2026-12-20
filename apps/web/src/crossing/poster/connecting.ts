import { closeReplyBox, handedIn, openReplyBox, type ReplyBox } from "../application/connecting"
import { postTo, type PostingPorts } from "../application/posting"
import { CLOSING, connectionLinkOf, readProgramName, REPLY_BOX_KEPT_SECONDS } from "../core/connection"
import { postboxAddressText, readPostboxAddress } from "../core/postbox"
import { isRecord, type Fields } from "../core/posting"

/** A small file the poster keeps beside itself: read as none where it is not there. */
export interface KeptFile {
  readonly read: () => Promise<string | undefined>
  readonly write: (text: string) => Promise<void>
  readonly remove: () => Promise<void>
}

/** What connecting reaches beside what posting does: the relay a reply box is opened on, the app the link opens, and the two files kept between runs. */
export interface ConnectingPorts extends PostingPorts {
  readonly relay: string
  readonly app: string
  /** The postbox the program was handed, and the name it asked under. */
  readonly connection: KeptFile
  /** The reply box opened and not yet handed anything. */
  readonly request: KeptFile
}

/** What connecting comes to, for the poster to answer with. */
export type Connecting =
  | { readonly type: "link" | "waiting"; readonly link: string }
  | { readonly type: "connected" | "disconnected" | "not-connected" | "again" }
  | { readonly type: "unnamed" }

/** The postbox a program was handed, as it keeps it. */
export interface Connected {
  readonly address: string
  readonly name: string
}

const parsed = (text: string | undefined): Fields => {
  try {
    const value: unknown = JSON.parse(text ?? "")
    return isRecord(value) ? value : {}
  } catch {
    return {}
  }
}

/** The connection kept, where one is and reads. */
export const connectionIn = (text: string | undefined): Connected | undefined => {
  const { address, name } = parsed(text)
  const program = readProgramName(name)
  return typeof address === "string" && readPostboxAddress(address) !== undefined && program !== undefined ? { address, name: program } : undefined
}

interface Request {
  readonly box: ReplyBox
  readonly name: string
  readonly at: number
}

const requestIn = (text: string | undefined): Request | undefined => {
  const { secret, replyBox, name, at } = parsed(text)
  const address = typeof replyBox === "string" ? readPostboxAddress(replyBox) : undefined
  const program = readProgramName(name)
  return typeof secret === "string" && address !== undefined && program !== undefined && typeof at === "number" ? { box: { secret, address }, name: program, at } : undefined
}

const linkOf = (ports: ConnectingPorts, request: Request): string => connectionLinkOf(ports.app, { replyBox: request.box.address, name: request.name })

/** A reply box opened anew, kept, and the link to it. */
const asked = async (ports: ConnectingPorts, name: string, waitedMs: number): Promise<Connecting> => {
  const box = await openReplyBox(ports, ports.relay, waitedMs)
  if (!box.ok) return { type: "again" }
  const request = { box: box.value, name, at: ports.clock() }
  await ports.request.write(JSON.stringify({ secret: request.box.secret, replyBox: postboxAddressText(request.box.address), name, at: request.at }))
  return { type: "link", link: linkOf(ports, request) }
}

/**
 * A program asking to be let post (PROTOCOL.md §13.6): a reply box opened
 * and the link to it given, the first time; the postbox it was handed kept,
 * once a person has opened the link and said yes; the same link again
 * while they have not; and, once a link is too old to be answered, another
 * — unless it was answered in time, and only this comes late.
 */
export const connect = async (ports: ConnectingPorts, said: unknown, waitedMs: number): Promise<Connecting> => {
  const name = readProgramName(said)
  if (name === undefined) return { type: "unnamed" }
  const request = requestIn(await ports.request.read())
  if (request === undefined) return asked(ports, name, waitedMs)
  const handed = await handedIn(ports, request.box, waitedMs)
  if (!handed.ok) return { type: "again" }
  if (handed.value === undefined) return request.at < ports.clock() - REPLY_BOX_KEPT_SECONDS * 1000 ? asked(ports, name, waitedMs) : { type: "waiting", link: linkOf(ports, request) }
  await ports.connection.write(JSON.stringify({ address: postboxAddressText(handed.value), name: request.name }))
  await ports.request.remove()
  await closeReplyBox(ports, request.box)
  return { type: "connected" }
}

/** A program asking to post no more: the device asked to close the postbox the next time it reads it, and the connection forgotten. */
export const disconnect = async (ports: ConnectingPorts, waitedMs: number): Promise<Connecting> => {
  const connection = connectionIn(await ports.connection.read())
  const address = connection === undefined ? undefined : readPostboxAddress(connection.address)
  if (address === undefined) return { type: "not-connected" }
  const asking = await postTo(ports, address, CLOSING, waitedMs)
  if (!asking.ok && asking.error.type !== "closed") return { type: "again" }
  await ports.connection.remove()
  return { type: "disconnected" }
}
