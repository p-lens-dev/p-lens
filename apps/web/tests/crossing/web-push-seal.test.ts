import { describe, expect, test } from "bun:test"
import { sealPushWith } from "../../src/crossing/browser/web-push-seal"
import { fromBase64Url, toBase64Url } from "../../src/crossing/core/bytes"

const bytes = (text: string): Uint8Array<ArrayBuffer> => fromBase64Url(text.replaceAll(" ", "")) ?? new Uint8Array()

/** RFC 8291's example (§5, Appendix A). */
const AS_PUBLIC = bytes("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8")
const AS_PRIVATE = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"
const UA_PUBLIC = bytes("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4")
const SALT = bytes("DGv6ra1nlYgDCS1FRnbzlw")
const AUTH = bytes("BTBZMqHH6r4Tts7J_aSIgg")
const PLAIN = bytes("V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24")
const SEALED = bytes(
  "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml" +
    "mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT" +
    "pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
)

const senderPair = async (): Promise<CryptoKeyPair> => {
  const jwk = { kty: "EC", crv: "P-256", x: toBase64Url(AS_PUBLIC.slice(1, 33)), y: toBase64Url(AS_PUBLIC.slice(33)), d: AS_PRIVATE }
  const privateKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])
  const publicKey = await crypto.subtle.importKey("raw", AS_PUBLIC, { name: "ECDH", namedCurve: "P-256" }, true, [])
  return { privateKey, publicKey }
}

describe("a push sealed for a subscription", () => {
  test("is RFC 8291's example, byte for byte", async () => {
    expect(toBase64Url(await sealPushWith(UA_PUBLIC, AUTH, PLAIN, await senderPair(), SALT))).toBe(toBase64Url(SEALED))
  })
})
