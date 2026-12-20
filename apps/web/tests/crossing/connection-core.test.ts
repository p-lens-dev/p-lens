import { describe, expect, test } from "bun:test"

import { connectionHashIn, connectionLinkOf, isClosing, isOnRelay, readConnectionRequest, readHandover, readProgramName } from "../../src/crossing/core/connection"

const PUBKEY = "a".repeat(64)
const REQUEST = { replyBox: { pubkey: PUBKEY, relay: "wss://relay.example/0a" }, name: "ミューズ & Co." }

describe("a program's link", () => {
  test("carries its request after the `#`, read back as it was", () => {
    const link = connectionLinkOf("https://app.example", REQUEST)
    expect(link.startsWith("https://app.example/connect#")).toBe(true)
    expect(readConnectionRequest(new URL(link).hash)).toEqual(REQUEST)
  })

  test("that is cut short or says no name is no request", () => {
    const hash = new URL(connectionLinkOf("https://app.example/", REQUEST)).hash
    expect(readConnectionRequest(hash.slice(0, 40))).toBeUndefined()
    expect(readConnectionRequest(hash.replace(/name=[^&]*/, "name="))).toBeUndefined()
    expect(readConnectionRequest(hash.replace(/relay=[^&]*/, "relay=https%3A%2F%2Frelay.example"))).toBeUndefined()
  })
})

describe("a text pasted", () => {
  const link = connectionLinkOf("https://app.example/", REQUEST)

  test("that is a program's link gives what follows its `#`, whole or cut short, for its request to be read", () => {
    expect(readConnectionRequest(connectionHashIn(` ${link}\n`) ?? "")).toEqual(REQUEST)
    expect(connectionHashIn(link.slice(0, 50))).toBeDefined()
  })

  test("that is anything else is no link: a book's codes, another page, words around one", () => {
    expect(connectionHashIn("")).toBeUndefined()
    expect(connectionHashIn("p-lens-sync:1:abc")).toBeUndefined()
    expect(connectionHashIn("https://app.example/huddle/join#x")).toBeUndefined()
    expect(connectionHashIn(`見て ${link}`)).toBeUndefined()
  })
})

describe("a program's name", () => {
  test("is one line of a few characters, trimmed", () => {
    expect(readProgramName(" Muse ")).toBe("Muse")
    expect(readProgramName("")).toBeUndefined()
    expect(readProgramName("Mu\nse")).toBeUndefined()
    expect(readProgramName("あ".repeat(21))).toBeUndefined()
    expect(readProgramName(7)).toBeUndefined()
  })
})

describe("a reply box", () => {
  test("is on a relay at its address or one of its labels, and nowhere else", () => {
    expect(isOnRelay({ pubkey: PUBKEY, relay: "wss://relay.example" }, "wss://relay.example/")).toBe(true)
    expect(isOnRelay({ pubkey: PUBKEY, relay: "wss://relay.example/0a" }, "wss://relay.example")).toBe(true)
    expect(isOnRelay({ pubkey: PUBKEY, relay: "wss://relay.example.evil" }, "wss://relay.example")).toBe(false)
    expect(isOnRelay({ pubkey: PUBKEY, relay: "wss://relay.example/elsewhere" }, "wss://relay.example")).toBe(false)
  })

  test("is handed exactly an address, and asking to close is exactly that", () => {
    const address = `p-lens-postbox:1:${PUBKEY}:wss://relay.example/0a`
    expect(readHandover({ address })).toEqual({ pubkey: PUBKEY, relay: "wss://relay.example/0a" })
    expect(readHandover({ address, more: 1 })).toBeUndefined()
    expect(isClosing({ closes: true })).toBe(true)
    expect(isClosing({ closes: true, playId: "x" })).toBe(false)
  })
})
