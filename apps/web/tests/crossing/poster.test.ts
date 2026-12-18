import { afterEach, beforeEach, describe, expect, test } from "bun:test"

import type { IsoDate } from "../../src/core/calendar/calendar"
import type { PlayId } from "../../src/core/play/play"
import { freshUuidV7, uuidV7On } from "../../src/app/composition/ids"
import { createWebCryptoKeys } from "../../src/crossing/browser/web-crypto-keys"
import { createWebSocketRelays } from "../../src/crossing/browser/websocket-relays"
import { isSignedEvent, type NostrEvent } from "../../src/crossing/core/event"
import { NAMES } from "../../src/crossing/core/keyring"
import { KIND } from "../../src/crossing/core/kinds"
import { postboxAddressText, postboxLineOf } from "../../src/crossing/core/postbox"
import { businessDayInJapan } from "../../src/crossing/poster/form"
import { machineSaid, parlorSaid, readMachineNames, readParlorNames, type NamedMachine, type NamedParlor } from "../../src/crossing/poster/names"
import { posted, type Answer, type PosterPorts } from "../../src/crossing/poster/poster"
import { startTestRelay } from "./support/test-relay"

const keys = createWebCryptoKeys()
const postbox = await keys.signingKey(new Uint8Array(32).fill(9), NAMES.postbox)
const LINE = postboxLineOf(postbox.pubkey)

/** Noon in Japan. */
const NOW = Date.parse("2026-12-17T03:00:00Z")

const MACHINES: readonly NamedMachine[] = [
  { name: "eテスト機 鬼の2", gameKind: "pachinko", modelName: "eテスト機GO2", otherModelNames: [], keywords: ["おにの2"] },
  { name: "Lテスト機", gameKind: "pachislot", modelName: undefined, otherModelNames: [], keywords: [] },
  { name: "双子機", gameKind: "pachinko", modelName: "P双子機A", otherModelNames: [], keywords: [] },
  { name: "双子機", gameKind: "pachislot", modelName: "L双子機B", otherModelNames: [], keywords: [] },
]

const PARLORS: readonly NamedParlor[] = [
  { id: "osm:way/1", name: "パチンコ ネルフ 第3新東京店", reading: "ぱちんこねるふだいさんしんとうきょうてん", keywords: [], address: "神奈川県箱根町1" },
  { id: "osm:way/2", name: "パーラー聖域", reading: "ぱーらーさんくちゅあり", keywords: [], address: "東京都銀河1" },
  { id: "osm:way/3", name: "パーラー聖域", reading: "ぱーらーさんくちゅあり", keywords: [], address: "大阪府銀河2" },
]

const held = { relay: undefined as ReturnType<typeof startTestRelay> | undefined, noted: "" }

const relay = (): ReturnType<typeof startTestRelay> => {
  if (held.relay === undefined) throw new Error("the relay is started before each test")
  return held.relay
}

const openPostbox = (): void => {
  relay().events().push(keys.sign(postbox, { created_at: NOW / 1000, kind: KIND.postbox, tags: [["v", LINE], ["d", LINE]], content: "" }))
}

beforeEach(() => {
  held.relay = startTestRelay()
  held.noted = ""
  openPostbox()
})

afterEach(() => {
  held.relay?.stop()
})

/** A file a poster keeps, never there. */
const NOTHING_KEPT = { read: async () => undefined, write: async () => undefined, remove: async () => undefined }

const ports = (changed: Partial<PosterPorts> = {}): PosterPorts => ({
  keys,
  relays: createWebSocketRelays(),
  clock: () => NOW,
  lists: { machines: MACHINES, parlors: PARLORS },
  sources: { machines: [{ address: "https://app.example/api/names", file: "machines.json" }], parlors: [{ address: "https://parlors.example/parlors.jsonl", file: "parlors.jsonl" }, { address: "https://parlors.example/unplaced.jsonl", file: "unplaced.jsonl" }] },
  notebook: {
    read: async () => held.noted,
    note: async (line) => {
      held.noted += line
    },
  },
  newIdOn: (date) => uuidV7On(freshUuidV7(), date) as string as PlayId,
  relay: relay().url,
  app: "https://app.example/",
  connection: NOTHING_KEPT,
  request: NOTHING_KEPT,
  ...changed,
})

const address = (): string => postboxAddressText({ pubkey: postbox.pubkey, relay: relay().url })

const LOST = { outlay: 20000, takings: 0, machine: "Lテスト機" }

const post = (typed: object, changed: Partial<PosterPorts> = {}, waitedMs = 1_000): Promise<Answer> => posted(ports(changed), { postbox: address(), ...typed }, waitedMs)

const postings = (): readonly NostrEvent[] => relay().events().filter((event) => event.kind === KIND.posting)

/** A posting as the device that opened the postbox reads it. */
const opened = async (event: NostrEvent): Promise<unknown> => {
  const shared = keys.shared(postbox, event.pubkey) ?? new Uint8Array()
  const read = await keys.openJson(await keys.sealKey(shared, NAMES.posting), { kind: KIND.posting, v: LINE, d: undefined, pubkey: event.pubkey }, event.content)
  return read.ok ? read.value : read.error
}

/** The tally, or the correction, an answer gives back. */
const tallyIn = (answer: Answer): Readonly<Record<string, unknown>> => ("tally" in answer ? answer.tally : {})

const correctionIn = (answer: Answer): Readonly<Record<string, unknown>> => ("correction" in answer ? answer.correction : {})

const idIn = (answer: Answer): string => (answer.answer === "ready" ? String(tallyIn(answer)["playId"]) : "")

/** A tally posted, by the id it went under. */
const postedOne = async (typed: object): Promise<string> => {
  const id = idIn(await post(typed))
  expect((await post({ ...typed, playId: id })).answer).toBe("written")
  return id
}

describe("a form posted", () => {
  test("is first checked through and nothing written, then written under the id it was given back, for the postbox alone to read", async () => {
    const ready = await post({ ...LOST, parlor: "osm:way/1", cabinetNumber: "７７７", memo: "天井\nまで: きつい" })
    expect(ready.answer).toBe("ready")
    expect(postings()).toHaveLength(0)

    const written = await post({ ...LOST, parlor: "osm:way/1", cabinetNumber: "７７７", memo: "天井\nまで: きつい", playId: idIn(ready) })
    expect(written.answer).toBe("written")
    const [event, ...others] = postings()
    if (event === undefined) throw new Error("a posting was written")
    expect(others).toEqual([])
    expect(isSignedEvent(event)).toBe(true)
    expect(event.tags).toEqual([["v", LINE], ["expiration", String(Date.parse("2027-01-17T00:00:00Z") / 1000)]])
    expect(await opened(event)).toEqual({
      playId: idIn(ready),
      date: "2026-12-17",
      gameKind: "pachislot",
      outlay: 20000,
      takings: 0,
      machine: "Lテスト機",
      parlor: { id: "osm:way/1", name: "パチンコ ネルフ 第3新東京店" },
      cabinetNumber: "777",
      memo: "天井 まで： きつい",
    })
  })

  test("is written by a new key each time, so that two cannot be told to be one person's", async () => {
    const id = idIn(await post(LOST))
    await post({ ...LOST, playId: id })
    await post({ ...LOST, playId: id })
    expect(new Set(postings().map((event) => event.pubkey)).size).toBe(2)
  })

  test("names the machine as a book writes it", async () => {
    const ready = await post({ ...LOST, machine: "ｅテスト機　鬼の２" })
    expect([tallyIn(ready)["machine"], tallyIn(ready)["gameKind"]]).toEqual(["eテスト機GO2", "pachinko"])
  })

  test("is given an id of its own day", async () => {
    const ready = await post({ ...LOST, date: "2026-12-01" })
    expect(Number.parseInt(idIn(ready).replaceAll("-", "").slice(0, 12), 16)).toBe(Date.parse("2026-12-01T00:00:00Z"))
  })
})

describe("a correction posted", () => {
  test("is checked through and given an id, then written with what it changes alone, what was posted beside it", async () => {
    const id = await postedOne({ ...LOST, memo: "天井" })
    const ready = await post({ corrects: id, outlay: 30000, date: "yesterday", machine: "eテスト機 鬼の2" })
    expect(ready.answer).toBe("ready")
    expect(postings()).toHaveLength(1)
    expect("was" in ready && ready.was).toMatchObject({ playId: id, outlay: 20000, machine: "Lテスト機" })
    const correctionId = correctionIn(ready)["correctionId"]
    const written = await post({ corrects: id, outlay: 30000, date: "yesterday", machine: "eテスト機 鬼の2", correctionId })
    expect(written.answer).toBe("written")
    const [, event] = postings()
    if (event === undefined) throw new Error("a correction was written")
    expect(await opened(event)).toEqual({ correctionId, corrects: id, date: "2026-12-16", gameKind: "pachinko", outlay: 30000, machine: "eテスト機GO2" })
  })

  test("goes through where nothing was noted of its tally, its id being known", async () => {
    const ready = await post({ corrects: "019a4e5c-7b10-7000-8000-000000000001", takings: 500 })
    expect([ready.answer, "was" in ready]).toEqual(["ready", false])
  })

  test("is put right where it names no tally, changes nothing, says a game alone, or says what no form has", async () => {
    const id = "019a4e5c-7b10-7000-8000-000000000001"
    const faultsOf = async (typed: object) => ((answer) => (answer.answer === "correct" ? answer.faults.map(({ field, reason }) => [field, reason]) : answer))(await post(typed))
    expect(await faultsOf({ corrects: "さっきの", outlay: 1 })).toEqual([["corrects", "not-a-uuid"]])
    expect(await faultsOf({ corrects: id })).toEqual([["form", "nothing-changed"]])
    expect(await faultsOf({ corrects: id, gameKind: "pachislot" })).toEqual([["gameKind", "without-machine"]])
    expect(await faultsOf({ corrects: id, outlay: 1, savings: 1 })).toEqual([["savings", "unknown-field"]])
    expect(await faultsOf({ corrects: id, date: "2026-12-18" })).toEqual([["date", "in-the-future"]])
  })

  test("asks of a name that is not settled, and of nothing left out", async () => {
    const answer = await post({ corrects: "019a4e5c-7b10-7000-8000-000000000001", machine: "双子機", parlor: "ネルフ" })
    expect(answer.answer === "ask" && answer.asks.map(({ about }) => about)).toEqual(["machine", "parlor"])
  })

  test("that did not go through keeps its id, and is not noted", async () => {
    const id = await postedOne(LOST)
    const noted = held.noted
    const correctionId = correctionIn(await post({ corrects: id, outlay: 1 }))["correctionId"]
    relay().refuseWith("invalid: for the test")
    expect(await post({ corrects: id, outlay: 1, correctionId })).toMatchObject({ answer: "again", correctionId })
    expect(held.noted).toBe(noted)
  })
})

describe("what was posted before", () => {
  const talliesOf = async (on: string) => ((answer) => (answer.answer === "posted" ? answer.tallies : [answer]))(await posted(ports(), { posted: on }))

  test("is found by its day or among the latest, as corrected since, with the postbox it went to", async () => {
    const first = await postedOne({ ...LOST, date: "2026-12-15" })
    const second = await postedOne(LOST)
    await post({ corrects: first, outlay: 5000, correctionId: correctionIn(await post({ corrects: first, outlay: 5000 }))["correctionId"] })
    expect(await talliesOf("2026-12-15")).toEqual([{ postbox: address(), playId: first, date: "2026-12-15", gameKind: "pachislot", outlay: 5000, takings: 0, machine: "Lテスト機" }])
    expect((await talliesOf("latest")).map((tally) => "playId" in tally && tally["playId"])).toEqual([first, second])
    expect((await talliesOf("today")).map((tally) => "playId" in tally && tally["playId"])).toEqual([second])
    expect(await talliesOf("yesterday")).toEqual([])
    expect((await posted(ports(), { posted: "先週" })).answer).toBe("correct")
  })

  test("is none of what was only checked through, and no line that does not read stands in its way", async () => {
    await post(LOST)
    expect(held.noted).toBe("")
    held.noted = "<broken>\n{}\n"
    const id = await postedOne(LOST)
    expect((await talliesOf("latest")).map((tally) => "playId" in tally && tally["playId"])).toEqual([id])
  })

  test("is not posted again under its id saying something else, and may be saying the same", async () => {
    const id = await postedOne(LOST)
    const other = await post({ ...LOST, outlay: 1, playId: id })
    expect(other.answer === "correct" && other.faults.map(({ field, reason }) => [field, reason])).toEqual([["playId", "posted-otherwise"]])
    expect((await post({ ...LOST, playId: id })).answer).toBe("written")
    expect(await talliesOf("latest")).toHaveLength(1)
  })
})

describe("what the program can put right is said first, and the person asked of nothing", () => {
  test("a form that is none", async () => {
    expect((await posted(ports(), undefined)).answer).toBe("correct")
    expect((await posted(ports(), "2万負け")).answer).toBe("correct")
  })

  test("a field written wrong, with what is wrong of it and how to put it right", async () => {
    const answer = await post({ ...LOST, outlay: "2万", machine: "鬼", date: "2026-12-18" })
    expect(answer.answer === "correct" && answer.faults.map(({ field, reason }) => [field, reason])).toEqual([["outlay", "not-whole-yen"], ["date", "in-the-future"]])
    expect(answer.answer === "correct" && answer.faults.every(({ how }) => typeof how === "string" && how !== "")).toBe(true)
  })

  test("a list that is not there, where a name is to be looked up in it, and only then", async () => {
    const none = { lists: { machines: undefined, parlors: undefined } }
    const answer = await post({ ...LOST, parlor: "聖域" }, none)
    expect(answer.answer === "correct" && answer.faults.map(({ field, reason }) => [field, reason])).toEqual([["machine", "list-not-there"], ["parlor", "list-not-there"]])
    expect(answer.answer === "correct" && String(answer.faults[0]?.["how"])).toContain("https://app.example/api/names")
    expect(["parlors.jsonl", "unplaced.jsonl"].every((file) => answer.answer === "correct" && String(answer.faults[1]?.["how"]).includes(`https://parlors.example/${file}`))).toBe(true)
    expect((await post({ outlay: 1000, takings: 0, gameKind: "pachinko" }, none)).answer).toBe("ready")
  })
})

describe("what only the person knows is asked of them, all at once", () => {
  test("amounts not said, the game of a machine not said, and an address that is none", async () => {
    const answer = await posted(ports(), { postbox: "さっきの", machine: " ", outlay: null })
    expect(answer.answer === "ask" && answer.asks.map(({ about }) => about)).toEqual(["postbox", "outlay", "takings", "gameKind"])
  })

  test("a name merely like a machine's or a parlor's, however like it is, with the nearest", async () => {
    const answer = await post({ ...LOST, machine: "鬼の2", parlor: "ネルフ" })
    if (answer.answer !== "ask") throw new Error("the names are asked about")
    expect(answer.asks.map(({ about, said }) => [about, said])).toEqual([["machine", "鬼の2"], ["parlor", "ネルフ"]])
    expect(answer.asks[0]?.["candidates"]).toContainEqual({ name: "eテスト機 鬼の2", gameKind: "pachinko" })
    expect(answer.asks[1]?.["candidates"]).toContainEqual({ id: "osm:way/1", name: "パチンコ ネルフ 第3新東京店", address: "神奈川県箱根町1" })
    expect(postings()).toHaveLength(0)
  })

  test("a name two go by, settled by the game or by the id", async () => {
    expect((await post({ ...LOST, machine: "双子機" })).answer).toBe("ask")
    const twin = await post({ ...LOST, machine: "双子機", gameKind: "pachislot" })
    expect(tallyIn(twin)["machine"]).toBe("L双子機B")
    expect((await post({ ...LOST, parlor: "パーラー聖域" })).answer).toBe("ask")
    expect((await post({ ...LOST, parlor: "osm:way/3" })).answer).toBe("ready")
  })

  test("a postbox closed, or full", async () => {
    relay().forgetEverything()
    const closed = await post({ ...LOST, playId: "019a4e5c-7b10-7000-8000-000000000001" })
    expect(closed.answer === "ask" && closed.asks.map(({ about, why }) => [about, why])).toEqual([["postbox", "closed"]])
    expect(postings()).toHaveLength(0)
    openPostbox()
    relay().refuseWith("restricted: full")
    const full = await post({ ...LOST, playId: "019a4e5c-7b10-7000-8000-000000000001" })
    expect(full.answer === "ask" && full.asks.map(({ about, why }) => [about, why])).toEqual([["postbox", "full"]])
  })
})

describe("what did not go through is said to be tried again, never to be written", () => {
  const ID = "019a4e5c-7b10-7000-8000-000000000001"

  test("a relay that answers nothing, at either of the two things asked of it", async () => {
    relay().leaveUnanswered(true)
    expect(await post({ ...LOST, playId: ID }, {}, 100)).toMatchObject({ answer: "again", playId: ID })
    relay().leaveUnanswered(false)
    relay().keepQuiet(true)
    expect(await post({ ...LOST, playId: ID }, {}, 100)).toMatchObject({ answer: "again", playId: ID })
  })

  test("a relay that is not there, or will not keep it", async () => {
    relay().refuseWith("invalid: for the test")
    expect(await post({ ...LOST, playId: ID })).toMatchObject({ answer: "again", playId: ID })
    const gone = postboxAddressText({ pubkey: postbox.pubkey, relay: "ws://127.0.0.1:1/x" })
    expect(await posted(ports(), { ...LOST, postbox: gone, playId: ID }, 100)).toMatchObject({ answer: "again", playId: ID })
  })
})

describe("the business day in Japan", () => {
  test.each([
    ["2026-12-16T19:59:59Z", "2026-12-16"],
    ["2026-12-16T20:00:00Z", "2026-12-17"],
    ["2026-12-17T14:59:59Z", "2026-12-17"],
    ["2026-12-17T15:00:00Z", "2026-12-17"],
  ])("at %s is %s", (moment, day) => {
    expect(businessDayInJapan(Date.parse(moment))).toBe(day as IsoDate)
  })

  test("is what today and yesterday are said of", async () => {
    const dayOf = async (date: string | undefined): Promise<unknown> => ((answer) => tallyIn(answer)["date"])(await post({ ...LOST, ...(date === undefined ? {} : { date }) }))
    expect([await dayOf(undefined), await dayOf("today"), await dayOf("昨日")]).toEqual(["2026-12-17", "2026-12-17", "2026-12-16"])
  })
  describe("between midnight and five", () => {
    /** One in the morning in Japan, on the 18th by the calendar and still the 17th by the business day. */
    const NIGHT = Date.parse("2026-12-17T16:00:00Z")
    const dateAsked = async (typed: object): Promise<unknown> => {
      const answer = await post(typed, { clock: () => NIGHT })
      return answer.answer === "ask" ? answer.asks.filter((ask) => ask["about"] === "date").map(({ said, is }) => ({ said, is })) : answer.answer
    }

    test("asks the person once which day today or yesterday is, as the business day counts it", async () => {
      expect(await dateAsked(LOST)).toEqual([{ said: "today", is: "2026-12-17" }])
      expect(await dateAsked({ ...LOST, date: "今日" })).toEqual([{ said: "today", is: "2026-12-17" }])
      expect(await dateAsked({ ...LOST, date: "yesterday" })).toEqual([{ said: "yesterday", is: "2026-12-16" }])
    })

    test("takes a day written as a date, and asks nothing of it", async () => {
      expect(await dateAsked({ ...LOST, date: "2026-12-17" })).toBe("ready")
    })

    test("asks of a correction only where it says a day in words", async () => {
      const id = "019a4e5c-7b10-7000-8000-000000000001"
      expect(await dateAsked({ corrects: id, date: "昨日", outlay: 1 })).toEqual([{ said: "yesterday", is: "2026-12-16" }])
      expect(await dateAsked({ corrects: id, outlay: 1 })).toBe("ready")
    })
  })
})

describe("the lists as they are fetched", () => {
  test("are read, a line or a machine that is none passed over, and a page put in their place is none", () => {
    expect(readMachineNames('{"version":"1","machines":[{"gameKind":"pachinko","name":"P","keywords":["p"]},{"gameKind":"mahjong","name":"M"}]}')).toEqual([{ name: "P", gameKind: "pachinko", modelName: undefined, otherModelNames: [], keywords: ["p"] }])
    expect(readMachineNames("<html>")).toBeUndefined()
    expect(readParlorNames('{"id":"osm:way/1","name":"N","reading":"え","prefecture":"東京都","address":"港区1"}\n\n{"merged":"x"}\n')).toEqual([{ id: "osm:way/1", name: "N", reading: "え", keywords: [], address: "東京都港区1" }])
    expect(readParlorNames("<html>")).toBeUndefined()
  })

  test("settle nothing by likeness, and offer five at most", () => {
    const many = Array.from({ length: 9 }, (_, at): NamedMachine => ({ name: `Pテスト機${at}`, gameKind: "pachinko", modelName: undefined, otherModelNames: [], keywords: [] }))
    const found = machineSaid(many, "テスト機", undefined)
    expect(found.type === "unsettled" && found.candidates.length).toBe(5)
    expect(parlorSaid(PARLORS, "osm:way/2").type).toBe("settled")
  })
})
