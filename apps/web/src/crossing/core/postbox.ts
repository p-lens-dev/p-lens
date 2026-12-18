import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

/**
 * Where a postbox is (PROTOCOL.md §13.1): the key postings are sealed for,
 * and the relay they go by. It holds no secret: whoever has it can post to
 * the book behind it, and that is all they can do.
 */
export interface PostboxAddress {
  readonly pubkey: string
  /** The relay's address, its label included. */
  readonly relay: string
}

const PREFIX = "p-lens-postbox:1:"

const ADDRESS = /^p-lens-postbox:1:([0-9a-f]{64}):(wss?:\/\/\S+)$/

export const postboxAddressText = (address: PostboxAddress): string => `${PREFIX}${address.pubkey}:${address.relay}`

/** A postbox's address read, or none where what was read is none. */
export const readPostboxAddress = (text: string): PostboxAddress | undefined => {
  const [, pubkey, relay] = ADDRESS.exec(text.trim()) ?? []
  return pubkey === undefined || relay === undefined || !URL.canParse(relay) ? undefined : { pubkey, relay }
}

/** The line a postbox is at, and its event's `d`, worked out from its pubkey alone (PROTOCOL.md §4.1): whoever holds the address finds it. */
export const postboxLineOf = (pubkey: string): string => bytesToHex(sha256(utf8ToBytes(`p-lens/pln-1:postbox:${pubkey}`))).slice(0, 32)
