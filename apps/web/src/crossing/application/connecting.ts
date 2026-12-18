import { Err, Ok, type Result } from "../../core/result/result"
import { fromBase64Url, toBase64Url } from "../core/bytes"
import { readHandover } from "../core/connection"
import type { NostrEvent } from "../core/event"
import { NAMES } from "../core/keyring"
import { KIND } from "../core/kinds"
import { postboxLineOf, type PostboxAddress } from "../core/postbox"
import type { SigningKey } from "../port/keys"
import type { Connection } from "../port/relay"
import type { PostingPorts, PostingProblem } from "./posting"
import { unsaid } from "./postbox"

/**
 * A reply box a program opened to be handed a postbox by (PROTOCOL.md
 * §13.6): its secret, kept by the program alone, and its address, which
 * the link the person opens carries.
 */
export interface ReplyBox {
  /** 32 bytes, base64url. */
  readonly secret: string
  readonly address: PostboxAddress
}

const keyOf = (ports: Pick<PostingPorts, "keys">, secret: string): Promise<SigningKey> => ports.keys.signingKey(fromBase64Url(secret) ?? new Uint8Array(32), NAMES.postbox)

const connected = async <T>(ports: PostingPorts, relay: string, work: (connection: Connection) => Promise<T>): Promise<T> => {
  const connection = ports.relays.connect(relay)
  const done = await work(connection)
  connection.close()
  return done
}

/** A reply box opened on a relay: a postbox of the program's own, said to be open as a device says one is (PROTOCOL.md §13.1). */
export const openReplyBox = (ports: PostingPorts, relay: string, timeoutMs: number): Promise<Result<ReplyBox, PostingProblem>> =>
  connected(ports, relay, async (connection) => {
    const secret = toBase64Url(ports.keys.newSecret())
    const key = await keyOf(ports, secret)
    const line = postboxLineOf(key.pubkey)
    const answer = await connection.publish(ports.keys.sign(key, { created_at: Math.floor(ports.clock() / 1000), kind: KIND.postbox, tags: [["v", line], ["d", line]], content: "" }), timeoutMs)
    if (!answer.ok) return Err({ type: "no-answer" })
    return answer.value.type === "kept" ? Ok({ secret, address: { pubkey: key.pubkey, relay } }) : Err({ type: "refused" })
  })

/** The postbox a reply box was handed, where a device handed one, waited for as long as is given; none in that time is none yet. */
export const handedIn = (ports: PostingPorts, box: ReplyBox, timeoutMs: number): Promise<Result<PostboxAddress | undefined, PostingProblem>> =>
  connected(ports, box.address.relay, async (connection) => {
    const key = await keyOf(ports, box.secret)
    const line = postboxLineOf(key.pubkey)
    const opened = async (event: NostrEvent): Promise<PostboxAddress | undefined> => {
      const shared = ports.keys.shared(key, event.pubkey)
      if (shared === undefined) return undefined
      const content = await ports.keys.openJson(await ports.keys.sealKey(shared, NAMES.posting), { kind: KIND.posting, v: line, d: undefined, pubkey: event.pubkey }, event.content)
      return content.ok ? readHandover(content.value) : undefined
    }
    return new Promise((resolve) => {
      const held: { opening: Promise<unknown>; done: boolean } = { opening: Promise.resolve(), done: false }
      const answered = (result: Result<PostboxAddress | undefined, PostingProblem>): void => {
        if (held.done) return
        held.done = true
        clearTimeout(timer)
        asking.close()
        resolve(result)
      }
      const timer = setTimeout(() => void held.opening.then(() => answered(Ok(undefined))), timeoutMs)
      const asking = connection.subscribe(() => [{ kinds: [KIND.posting], "#v": [line] }], {
        onEvent: (event) => {
          held.opening = held.opening.then(async () => {
            const address = await opened(event)
            if (address !== undefined) answered(Ok(address))
          })
        },
        onCaughtUp: () => undefined,
        onEnded: () => answered(Err({ type: "no-answer" })),
      })
    })
  })

/** A reply box closed once it has been handed what it was opened for, or is given up: taken back from its relay, as a device closes a postbox. */
export const closeReplyBox = (ports: PostingPorts, box: ReplyBox): Promise<Result<void, unknown>> =>
  connected(ports, box.address.relay, async (connection) => unsaid(ports, connection, await keyOf(ports, box.secret)))
