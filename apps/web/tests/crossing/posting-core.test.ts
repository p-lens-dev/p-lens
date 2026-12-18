import { describe, expect, test } from "bun:test"

import { postboxAddressText, readPostboxAddress } from "../../src/crossing/core/postbox"
import { postingJson, readPosting } from "../../src/crossing/core/posting"

const PUBKEY = "e805a5d884fbd6016364b2b7badb1108f34100d1c219612314a0f156863e5131"

const WHOLE = {
  playId: "019a4e5c-7b10-7000-8000-000000000001",
  date: "2026-12-17",
  gameKind: "pachinko",
  outlay: 20000,
  takings: 0,
  machine: "eテスト機Z",
  parlor: { id: "osm:way/1", name: "パチンコ ネルフ 第3新東京店" },
  cabinetNumber: "777",
  memo: "右打ちで玉がこぼれた",
}

const faultsOf = (value: unknown): readonly unknown[] => ((read) => (read.ok ? [] : read.error))(readPosting(value))

describe("a postbox's address", () => {
  test("reads back as it is written, its relay with its label and port", () => {
    const address = { pubkey: PUBKEY, relay: "wss://relay.example:8443/k3f9" }
    expect(readPostboxAddress(postboxAddressText(address))).toEqual(address)
    expect(readPostboxAddress(`  ${postboxAddressText(address)}\n`)).toEqual(address)
  })

  test.each(["", "p-lens-postbox:1:abc:wss://relay.example/a", `p-lens-postbox:2:${PUBKEY}:wss://relay.example/a`, `p-lens-postbox:1:${PUBKEY}`, `p-lens-postbox:1:${PUBKEY}:https://relay.example/a`, `p-lens-postbox:1:${PUBKEY}:wss://`, `p-lens-invite:1:x:${PUBKEY}:wss://relay.example/a`])("is none of %p", (text) => {
    expect(readPostboxAddress(text)).toBeUndefined()
  })
})

describe("a posting", () => {
  test("reads back as it is written, whole or with no more than it must have", () => {
    const whole = readPosting(WHOLE)
    expect(whole.ok && postingJson(whole.value)).toEqual(WHOLE)
    const { machine: _machine, parlor: _parlor, cabinetNumber: _cabinet, memo: _memo, ...least } = WHOLE
    const read = readPosting(least)
    expect(read.ok && postingJson(read.value)).toEqual(least)
  })

  test("says every field it lacks, at once", () => {
    expect(faultsOf({})).toEqual(["playId", "date", "gameKind", "outlay", "takings"].map((field) => ({ field, reason: "missing" })))
    expect(faultsOf("nothing")).toHaveLength(5)
    expect(faultsOf([WHOLE])).toHaveLength(5)
  })

  test.each([
    [{ playId: "1" }, "playId", "not-a-uuid"],
    [{ playId: "019A4E5C-7B10-7000-8000-000000000001" }, "playId", "not-a-uuid"],
    [{ date: "2026-02-30" }, "date", "not-a-date"],
    [{ date: "今日" }, "date", "not-a-date"],
    [{ gameKind: "slot" }, "gameKind", "not-a-game-kind"],
    [{ outlay: "20000" }, "outlay", "not-whole-yen"],
    [{ outlay: -1 }, "outlay", "not-whole-yen"],
    [{ outlay: 0.5 }, "outlay", "not-whole-yen"],
    [{ outlay: 100_000_000 }, "outlay", "too-much"],
    [{ takings: null }, "takings", "not-whole-yen"],
    [{ takings: Number.NaN }, "takings", "not-whole-yen"],
    [{ machine: "" }, "machine", "not-a-name"],
    [{ machine: "a\n    資産:現金  100" }, "machine", "not-a-name"],
    [{ machine: "a; play-id: x" }, "machine", "not-a-name"],
    [{ machine: "x".repeat(101) }, "machine", "not-a-name"],
    [{ parlor: "osm:way/1" }, "parlor", "not-a-listed-parlor"],
    [{ parlor: { id: "osm:way/1", name: "a:b" } }, "parlor", "not-a-listed-parlor"],
    [{ parlor: { id: "osm way", name: "ab" } }, "parlor", "not-a-listed-parlor"],
    [{ parlor: { id: "osm:way/1", name: "a  b" } }, "parlor", "not-a-listed-parlor"],
    [{ parlor: { id: "osm:way/1", name: "ab", more: 1 } }, "parlor", "not-a-listed-parlor"],
    [{ cabinetNumber: 777 }, "cabinetNumber", "not-one-line"],
    [{ cabinetNumber: "123456789" }, "cabinetNumber", "too-long"],
    [{ memo: "a\nb" }, "memo", "not-one-line"],
    [{ memo: "a:b" }, "memo", "not-one-line"],
    [{ memo: "あ".repeat(201) }, "memo", "too-long"],
    [{ savings: 100 }, "savings", "unknown-field"],
  ] as const)("is refused %p", (changed, field, reason) => {
    expect(faultsOf({ ...WHOLE, ...changed })).toEqual([{ field, reason }])
  })
})
