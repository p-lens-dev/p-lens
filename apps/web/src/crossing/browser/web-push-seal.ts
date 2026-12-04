import { fromBase64Url } from "../core/bytes"

const encoder = new TextEncoder()

const copied = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => new Uint8Array(bytes)

const joined = (...parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const whole = new Uint8Array(parts.reduce((length, part) => length + part.length, 0))
  parts.reduce((offset, part) => (whole.set(part, offset), offset + part.length), 0)
  return whole
}

const hkdf = async (salt: Uint8Array, secret: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array<ArrayBuffer>> => {
  const key = await crypto.subtle.importKey("raw", copied(secret), "HKDF", false, ["deriveBits"])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: copied(salt), info: copied(info) }, key, bytes * 8))
}

/** The record size a push says it was sealed in: one record, as RFC 8291 has it. */
const RECORD_SIZE = 4096

/** The last record's delimiter (RFC 8188). */
const LAST_RECORD = 2

/**
 * Bytes sealed for a subscription (RFC 8291, aes128gcm), by the sender's
 * key pair and salt given: `sealPush` draws both. Kept apart for the test
 * vectors.
 */
export const sealPushWith = async (p256dh: Uint8Array, auth: Uint8Array, plain: Uint8Array, sender: CryptoKeyPair, salt: Uint8Array): Promise<Uint8Array<ArrayBuffer>> => {
  const receiver = await crypto.subtle.importKey("raw", copied(p256dh), { name: "ECDH", namedCurve: "P-256" }, false, [])
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey("raw", sender.publicKey))
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: receiver }, sender.privateKey, 256))
  const ikm = await hkdf(auth, shared, joined(encoder.encode("WebPush: info\0"), p256dh, senderPublic), 32)
  const key = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12)
  const aes = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"])
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, joined(plain, Uint8Array.of(LAST_RECORD))))
  const size = new Uint8Array(4)
  new DataView(size.buffer).setUint32(0, RECORD_SIZE)
  return joined(salt, size, Uint8Array.of(senderPublic.length), senderPublic, sealed)
}

/** Bytes sealed for a subscription by its keys, base64url as it gives them, a fresh key pair and salt drawn; none where its keys are not keys. */
export const sealPush = async (p256dh: string, auth: string, plain: Uint8Array): Promise<Uint8Array<ArrayBuffer> | undefined> => {
  const [receiver, secret] = [fromBase64Url(p256dh), fromBase64Url(auth)]
  if (receiver === undefined || secret === undefined) return undefined
  const sender = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])
  return sealPushWith(receiver, secret, plain, sender, crypto.getRandomValues(new Uint8Array(16))).catch(() => undefined)
}
