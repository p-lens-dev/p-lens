import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"

import { freshUuidV7, uuidV7On } from "../../src/app/composition/ids"
import { everHad, recordPostedTally, recordYenTally } from "../../src/application/record-tally"
import { correctPostedTally, loadRecordedTally, removeTally, reviseYenTally } from "../../src/application/revise-tally"
import { loadTally } from "../../src/application/tallies"
import type { ApplicationError, Outcome } from "../../src/application/errors"
import { activityOfText } from "../../src/core/activity/activity"
import { decimal, toPlainString } from "../../src/core/decimal/decimal"
import { EMPTY_PARLOR_LIST } from "../../src/core/parlor/shared"
import type { PlayId } from "../../src/core/play/play"
import { Err, Ok } from "../../src/core/result/result"
import type { HledgerClient } from "../../src/hledger/client/client"
import { answerable, closeEveryPostbox, closePostbox, connectPostbox, openPostbox, openPostboxLine, postboxAddressOf, tallyOfPosting, type PostboxLine, type PostboxPorts } from "../../src/crossing/application/postbox"
import { NAMES } from "../../src/crossing/core/keyring"
import { KIND } from "../../src/crossing/core/kinds"
import { postboxLineOf, readPostboxAddress } from "../../src/crossing/core/postbox"
import { readPosting } from "../../src/crossing/core/posting"
import type { KeptFile } from "../../src/crossing/poster/connecting"
import { posted, type Answer, type PosterPorts } from "../../src/crossing/poster/poster"
import { readConnectionRequest } from "../../src/crossing/core/connection"
import type { Connection } from "../../src/crossing/port/relay"
import type { Postbox } from "../../src/crossing/port/line-store"
import { fixtureBook, inProcessHledger } from "../support/in-process"
import { BOOK, deviceOn, letEverythingGo, ME, relayOf, startRelay, twoDevices, until, type Device } from "./support/devices"

const held = { hledgers: [] as HledgerClient[], lines: [] as { readonly line: PostboxLine; readonly connection: Connection }[] }

beforeAll(async () => {
  held.hledgers = [await inProcessHledger(), await inProcessHledger()]
})

const closeEveryLine = async (): Promise<void> => {
  await Promise.all(held.lines.map(({ line, connection }) => line.close().finally(connection.close)))
  held.lines = []
}

afterEach(async () => {
  await closeEveryLine()
  await letEverythingGo()
})

afterAll(() => {
  held.hledgers = []
})

const HOUR = 3_600_000
const NOON_IN_JAPAN = Math.floor((Date.now() + 9 * HOUR) / (24 * HOUR)) * 24 * HOUR + 3 * HOUR
const UNTIL_NOON = NOON_IN_JAPAN - Date.now()

/** The time going on from noon in Japan, whenever the tests are run: a poster asks which day is meant by one posted between midnight and 05:00 there. */
const daytime = (): number => Date.now() + UNTIL_NOON

/** One page's work at a time, as the browser's lock has it over every page of the app. */
const lock = (): PostboxPorts["alone"] => {
  const turns: { last: Promise<unknown> } = { last: Promise.resolve() }
  return (work) => {
    const mine = turns.last.then(work)
    turns.last = mine.catch(() => undefined)
    return mine
  }
}

const portsOf = (device: Device, changed: Partial<PostboxPorts> = {}): PostboxPorts => ({
  keys: device.ports.keys,
  relays: device.ports.relays,
  information: device.ports.information,
  lines: device.lines,
  relayUrl: device.ports.relayUrl ?? "",
  clock: daytime,
  everHad: (bookId, ids) => everHad(device.session, bookId, ids),
  record: (bookId, tally) => recordPostedTally(device.session, bookId, tally, EMPTY_PARLOR_LIST),
  correct: (bookId, correction) => correctPostedTally(device.session, bookId, correction, EMPTY_PARLOR_LIST),
  alone: lock(),
  ...changed,
})

/** A device with the fixture book, on a relay of its own. */
const oneDevice = async (): Promise<Device> => {
  const device = deviceOn(startRelay().url, held.hledgers[0] as HledgerClient)
  const created = await device.session.createBook(await fixtureBook("basic-play", { id: BOOK, members: [ME] }))
  if (!created.ok) throw new Error(JSON.stringify(created.error))
  return device
}

const opened = async (ports: PostboxPorts): Promise<Postbox> => {
  const postbox = await openPostbox(ports, BOOK)
  if (!postbox.ok) throw new Error(JSON.stringify(postbox.error))
  return postbox.value
}

/** A postbox read as a page of the app reads it, with what it said. */
const reading = async (ports: PostboxPorts, postbox: Postbox) => {
  const heard: { recorded: number; corrected: number; unrecorded: ApplicationError[]; uncorrected: ApplicationError[]; closingAsked: number } = { recorded: 0, corrected: 0, unrecorded: [], uncorrected: [], closingAsked: 0 }
  const connection = ports.relays.connect(postbox.relay)
  const line = await openPostboxLine(ports, postbox, connection, {
    onRecorded: (count) => {
      heard.recorded += count
    },
    onUnrecorded: (_count, error) => void heard.unrecorded.push(error),
    onCorrected: (count) => {
      heard.corrected += count
    },
    onUncorrected: (_count, error) => void heard.uncorrected.push(error),
    onClosingAsked: () => {
      heard.closingAsked += 1
    },
  })
  held.lines.push({ line, connection })
  return { heard, connection }
}

const MACHINES = [{ name: "eテスト機", gameKind: "pachinko", modelName: "eテスト機Z1", otherModelNames: [], keywords: [] }] as const
const PARLORS = [{ id: "osm:way/1", name: "パチンコ ネルフ 第3新東京店", reading: "", keywords: [], address: "神奈川県" }]

/** A poster with nothing noted: what it posted before is the tests' own to remember. */
const FORGETFUL = { read: async () => "", note: async () => undefined }

/** A file a poster keeps, held in memory. */
const keptFile = (): KeptFile & { readonly text: () => string | undefined } => {
  const kept: { text: string | undefined } = { text: undefined }
  return {
    read: async () => kept.text,
    write: async (text) => {
      kept.text = text
    },
    remove: async () => {
      kept.text = undefined
    },
    text: () => kept.text,
  }
}

const APP = "https://app.example/"

/** A program's poster, with the files it keeps between runs. */
const posterOf = (ports: PostboxPorts, relay = ports.relayUrl): PosterPorts & { readonly connection: ReturnType<typeof keptFile>; readonly request: ReturnType<typeof keptFile> } => ({
  keys: ports.keys,
  relays: ports.relays,
  clock: ports.clock,
  lists: { machines: MACHINES, parlors: PARLORS },
  sources: { machines: [], parlors: [] },
  notebook: FORGETFUL,
  newIdOn: (date) => uuidV7On(freshUuidV7(), date) as string as PlayId,
  relay,
  app: APP,
  connection: keptFile(),
  request: keptFile(),
})

/** A form posted as a program posts one: checked through, then written under the id it was given; to the postbox named, or to the one the program was handed. */
const postWith = async (poster: PosterPorts, form: object): Promise<Answer> => {
  const ready = await posted(poster, form, 1_000)
  if (ready.answer !== "ready") return ready
  return posted(poster, "tally" in ready ? { playId: ready.tally["playId"], ...form } : { correctionId: ready.correction["correctionId"], ...form }, 1_000)
}

const postAs = async (ports: PostboxPorts, postbox: Postbox, typed: object): Promise<Answer> =>
  postWith(posterOf(ports), { postbox: await postboxAddressOf(ports, postbox), ...("corrects" in typed ? {} : { gameKind: "pachinko" }), ...typed })

const idOf = (answer: Answer): PlayId => {
  if (answer.answer !== "written" || !("tally" in answer)) throw new Error(JSON.stringify(answer))
  return String(answer.tally["playId"]) as PlayId
}

const timesIn = async (device: Device, id: PlayId): Promise<number> => Object.entries(await device.files()).filter(([path]) => path.startsWith("transactions/")).reduce((count, [, text]) => count + text.split(`play-id: ${id}`).length - 1, 0)

/** Long enough for what was posted to be read and, wrongly, written. */
const aMoment = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 250))

describe("a tally posted", () => {
  test("is in the book once the app is opened, as one typed in by hand is, and says it was posted", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 20000, takings: 50000, machine: "eテスト機", parlor: "osm:way/1", cabinetNumber: "777", memo: "確変ループ", date: "yesterday" }))
    expect(await timesIn(device, id)).toBe(0)

    const { heard } = await reading(ports, postbox)
    await until(() => heard.recorded === 1)
    const found = await loadTally(device.session, BOOK, id)
    if (!found.ok) throw new Error(JSON.stringify(found.error))
    expect([toPlainString(found.value.sides.spent), toPlainString(found.value.sides.won)]).toEqual(["20000", "50000"])
    expect(found.value.names).toEqual({ machineName: "eテスト機Z1", parlorName: "パチンコ ネルフ 第3新東京店" })
    const tags = Object.fromEntries(found.value.transaction.ttags)
    expect(tags).toMatchObject({ posted: "postbox", "cabinet-number": "777", "user-memo": "確変ループ", "parlor-id": "osm:way/1", "game-kind": "pachinko" })
    expect(heard.unrecorded).toEqual([])
  })

  test("while the app is open is written as it comes", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const [one, other] = [idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 })), idOf(await postAs(ports, postbox, { outlay: 2000, takings: 0 }))]
    await until(() => heard.recorded === 2)
    expect([await timesIn(device, one), await timesIn(device, other)]).toEqual([1, 1])
  })

  test("is written with all the book keeps of a gain as prizes, cash only falling", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 90000 }))
    await until(() => heard.recorded === 1)
    const found = await loadTally(device.session, BOOK, id)
    const cash = found.ok ? found.value.transaction.tpostings.filter((posting) => posting.paccount === "資産:現金").flatMap((posting) => posting.pamount.map((amount) => amount.aquantity.decimalMantissa)) : []
    expect(cash.map(Number).every((mantissa) => mantissa < 0)).toBe(true)
    expect(cash).toHaveLength(1)
  })
})

describe("how long a posted tally was played", () => {
  test("is kept as the hours a tally typed in by hand keeps, and set right by a correction alone", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 20000, takings: 4000, minutes: 180 }))
    await until(() => heard.recorded === 1)
    expect((await tallyIn(device, id)).told).toEqual({ hours: decimal(300n, 2), netJackpots: undefined, inferred: undefined })

    await postAs(ports, postbox, { corrects: id, minutes: 320 })
    await until(() => heard.corrected === 1)
    const tally = await tallyIn(device, id)
    expect([tally.told?.hours === undefined ? "" : toPlainString(tally.told.hours), toPlainString(tally.outlay)]).toEqual(["5.33", "20000"])
  })

  test("that is no whole number of minutes in a day is put right by the program", async () => {
    const poster = posterOf(portsOf(await oneDevice()))
    for (const minutes of [0, 1.5, 1441, "180"]) expect(await posted(poster, { postbox: "p-lens-postbox:1:" + "a".repeat(64) + ":wss://relay.example", gameKind: "pachinko", outlay: 1, takings: 0, minutes }, 100)).toMatchObject({ answer: "correct", faults: [{ field: "minutes", reason: "not-whole-minutes" }] })
  })
})

describe("savings a posted tally moved", () => {
  const SAVINGS_AT = "資産:貯玉:パチンコ ネルフ 第3新東京店:4円"

  const journalLines = async (device: Device): Promise<readonly string[]> => Object.entries(await device.files()).filter(([path]) => path.startsWith("transactions/")).flatMap(([, text]) => text.split("\n")).map((line) => line.trim().replace(/\s+/g, " "))

  test("are drawn from and put into the parlor's savings of the corner said, its pool opened, as one typed in by hand", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 10000, takings: 0, parlor: "osm:way/1", rental: 250, exchange: 28, savingsDrawn: 2000, savingsDeposited: 3500 }))
    await until(() => heard.recorded === 1)
    const tally = await tallyIn(device, id)
    expect([tally.savings?.drawn, tally.savings?.deposited, tally.savings?.redeemed, tally.savings?.tokenRental, tally.savings?.tokenExchange].map((value) => (value === undefined ? "" : toPlainString(value)))).toEqual(["2000", "3500", "0", "4", "28"])
    expect(tally.savings?.pool).toBeDefined()
    expect(heard.unrecorded).toEqual([])
    expect((await journalLines(device)).filter((line) => line.startsWith(SAVINGS_AT))).toEqual([`${SAVINGS_AT} -2000 "玉(4円・パチンコ ネルフ 第3新東京店)"`, `${SAVINGS_AT} 3500 "玉(4円・パチンコ ネルフ 第3新東京店)"`])
    expect(((await device.files())["prices.journal"] ?? "").includes(`"玉(4円・パチンコ ネルフ 第3新東京店)" 3.571429 JPY`)).toBe(true)
  })

  test("are weighed at the exchange less a broker's fee where one is said", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 0, takings: 0, parlor: "osm:way/1", rental: 250, exchange: 28, exchangeFee: 2, savingsDrawn: 1000 }))
    await until(() => heard.recorded === 1)
    expect(toPlainString((await tallyIn(device, id)).savings?.tokenExchange ?? decimal(0n, 0))).toBe("28.57143")
  })

  test("are set right by a correction saying the terms beside them, what it leaves out kept", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 10000, takings: 0, parlor: "osm:way/1" }))
    await until(() => heard.recorded === 1)
    expect((await tallyIn(device, id)).savings).toBeUndefined()

    await postAs(ports, postbox, { corrects: id, rental: 250, exchange: 28, savingsDeposited: 1500 })
    await until(() => heard.corrected === 1)
    await postAs(ports, postbox, { corrects: id, rental: 250, exchange: 27.5, savingsDrawn: 500 })
    await until(() => heard.corrected === 2)
    const savings = (await tallyIn(device, id)).savings
    expect([savings?.drawn, savings?.deposited, savings?.tokenExchange].map((value) => (value === undefined ? "" : toPlainString(value)))).toEqual(["500", "1500", "27.5"])
    expect(heard.uncorrected).toEqual([])
  })

  test("are never said without their terms, nor terms without them", async () => {
    const poster = posterOf(portsOf(await oneDevice()))
    const postbox = "p-lens-postbox:1:" + "a".repeat(64) + ":wss://relay.example"
    expect(await posted(poster, { postbox, gameKind: "pachinko", outlay: 0, takings: 0, savingsDrawn: 2000 }, 100)).toMatchObject({ answer: "correct", faults: [{ field: "rental", reason: "needed-with-savings" }, { field: "exchange", reason: "needed-with-savings" }] })
    expect(await posted(poster, { postbox, gameKind: "pachinko", outlay: 0, takings: 0, rental: 250, exchange: 28 }, 100)).toMatchObject({ answer: "correct", faults: [{ field: "rental", reason: "without-savings" }, { field: "exchange", reason: "without-savings" }] })
    expect(await posted(poster, { postbox, corrects: "0190a0a0-0000-7000-8000-000000000000", savingsDrawn: 100 }, 100)).toMatchObject({ answer: "correct", faults: [{ field: "rental", reason: "needed-with-savings" }, { field: "exchange", reason: "needed-with-savings" }] })
    for (const [field, value, reason] of [["rental", 0, "not-whole-tokens"], ["exchange", 28.1234567, "not-an-exchange"], ["exchangeFee", 100, "not-a-fee"], ["savingsDrawn", 1.5, "not-whole-tokens"]] as const)
      expect(await posted(poster, { postbox, gameKind: "pachinko", outlay: 0, takings: 0, rental: 250, exchange: 28, savingsDrawn: 1, [field]: value }, 100)).toMatchObject({ answer: "correct", faults: [{ field, reason }] })
  })
})

describe("a tally is never written twice", () => {
  test("by the app opened again, nor by its connection opened again", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    const first = await reading(ports, postbox)
    await until(() => first.heard.recorded === 1)
    first.connection.pause()
    first.connection.reopen()
    await aMoment()
    const again = await reading(portsOf(device), postbox)
    await aMoment()
    expect([first.heard.recorded, again.heard.recorded, await timesIn(device, id)]).toEqual([1, 0, 1])
  })

  test("by a program posting it again: the latest before it is read is the one, and nothing after", async () => {
    const device = await oneDevice()
    const clock = { now: daytime() }
    const ports = portsOf(device, { clock: () => clock.now })
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    clock.now += 5_000
    await postAs(ports, postbox, { outlay: 3000, takings: 0, playId: id })
    const { heard } = await reading(ports, postbox)
    await until(() => heard.recorded === 1)
    clock.now += 5_000
    await postAs(ports, postbox, { outlay: 9000, takings: 0, playId: id })
    await aMoment()
    const found = await loadTally(device.session, BOOK, id)
    expect(found.ok && toPlainString(found.value.sides.spent)).toBe("3000")
    expect([heard.recorded, await timesIn(device, id)]).toEqual([1, 1])
  })

  test("by two pages of the app reading side by side", async () => {
    const device = await oneDevice()
    const alone = lock()
    const postbox = await opened(portsOf(device))
    const id = idOf(await postAs(portsOf(device), postbox, { outlay: 1000, takings: 0 }))
    const [one, other] = await Promise.all([reading(portsOf(device, { alone }), postbox), reading(portsOf(device, { alone }), postbox)])
    await until(() => one.heard.recorded + other.heard.recorded >= 1)
    await aMoment()
    expect([one.heard.recorded + other.heard.recorded, await timesIn(device, id)]).toEqual([1, 1])
  })

  test("even where the book was not seen to have it before it is written", async () => {
    const device = await oneDevice()
    const ports = portsOf(device, { everHad: async () => Ok(new Set()) })
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    const first = await reading(ports, postbox)
    await until(() => first.heard.recorded === 1)
    const again = await reading(ports, postbox)
    await aMoment()
    expect([again.heard.recorded, again.heard.unrecorded, await timesIn(device, id)]).toEqual([0, [], 1])
  })

  test("nor put back once a person took it out of the book", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    const first = await reading(ports, postbox)
    await until(() => first.heard.recorded === 1)
    expect((await removeTally(device.session, BOOK, id)).ok).toBe(true)
    const again = await reading(portsOf(device), postbox)
    await aMoment()
    expect([again.heard.recorded, await timesIn(device, id)]).toEqual([0, 0])
  })
})

/** A tally of a device's book, as a form sets it right. */
const tallyIn = async (device: Device, id: PlayId) => {
  const loaded = await loadRecordedTally(device.session, BOOK, ME.id, id)
  if (!loaded.ok || loaded.value.recorded.type !== "yen") throw new Error(JSON.stringify(loaded))
  return loaded.value.recorded.tally
}

const revisionsOf = async (device: Device, id: PlayId): Promise<number> => activityOfText((await device.files())["logs/activity.jsonl"] ?? "").filter(({ did, parts }) => did === "play-revised" && parts.play?.id === id).length

describe("a correction posted", () => {
  test("sets right what it says and nothing else, a person's own hand since included, once", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 20000, takings: 0, machine: "eテスト機", parlor: "osm:way/1", memo: "天井" }))
    await until(() => heard.recorded === 1)
    expect((await reviseYenTally(device.session, BOOK, { ...(await tallyIn(device, id)), userMemo: "自分で書いた", cabinetNumber: "12", theoreticalValue: decimal(-3000n, 0) })).ok).toBe(true)

    await postAs(ports, postbox, { corrects: id, outlay: 30000, date: "yesterday" })
    await until(() => heard.corrected === 1)
    const tally = await tallyIn(device, id)
    expect([toPlainString(tally.outlay), toPlainString(tally.takings), tally.machine, tally.parlor?.name, tally.userMemo, tally.cabinetNumber, tally.posted]).toEqual(["30000", "0", "eテスト機Z1", "パチンコ ネルフ 第3新東京店", "自分で書いた", "12", true])
    expect(tally.theoreticalValue === undefined ? "" : toPlainString(tally.theoreticalValue)).toBe("-3000")
    expect([await timesIn(device, id), await revisionsOf(device, id), heard.uncorrected]).toEqual([1, 2, []])

    expect((await reviseYenTally(device.session, BOOK, { ...tally, outlay: decimal(35000n, 0) })).ok).toBe(true)
    const again = await reading(portsOf(device), postbox)
    await aMoment()
    expect([again.heard.corrected, toPlainString((await tallyIn(device, id)).outlay)]).toEqual([0, "35000"])
  })

  test("to a tally not in the book yet is made after it is, every one in the order they were posted", async () => {
    const device = await oneDevice()
    const clock = { now: daytime() }
    const ports = portsOf(device, { clock: () => clock.now })
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    for (const outlay of [2000, 3000]) {
      clock.now += 2_000
      await postAs(ports, postbox, { corrects: id, outlay })
    }
    await postAs(ports, postbox, { corrects: id, machine: "eテスト機", parlor: "osm:way/1", cabinetNumber: "777", memo: "直した" })
    const { heard } = await reading(ports, postbox)
    await until(() => heard.corrected === 3)
    const tally = await tallyIn(device, id)
    expect([heard.recorded, toPlainString(tally.outlay), tally.machine, tally.parlor?.name, tally.cabinetNumber, tally.userMemo]).toEqual([1, "3000", "eテスト機Z1", "パチンコ ネルフ 第3新東京店", "777", "直した"])
  })

  test("that says what the book has already is made all the same, so that it never undoes what a person does next", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    await until(() => heard.recorded === 1)
    await postAs(ports, postbox, { corrects: id, outlay: 1000 })
    await until(() => heard.corrected === 1)
    expect((await reviseYenTally(device.session, BOOK, { ...(await tallyIn(device, id)), outlay: decimal(5000n, 0) })).ok).toBe(true)
    const again = await reading(portsOf(device), postbox)
    await aMoment()
    expect([again.heard.corrected, toPlainString((await tallyIn(device, id)).outlay)]).toEqual([0, "5000"])
  })

  test("waits for its tally where that could not be written yet, and is not said to have failed", async () => {
    const device = await oneDevice()
    const refusal: { error: ApplicationError | undefined } = { error: { type: "nothing-written" } }
    const ports = portsOf(device, { record: async (bookId, tally): Promise<Outcome<unknown>> => (refusal.error === undefined ? recordPostedTally(device.session, bookId, tally, EMPTY_PARLOR_LIST) : Err(refusal.error)) })
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    await postAs(ports, postbox, { corrects: id, outlay: 2000 })
    const { heard, connection } = await reading(ports, postbox)
    await until(() => heard.unrecorded.length === 1)
    await aMoment()
    expect([heard.corrected, heard.uncorrected]).toEqual([0, []])
    refusal.error = undefined
    connection.pause()
    connection.reopen()
    await until(() => heard.corrected === 1)
    expect(toPlainString((await tallyIn(device, id)).outlay)).toBe("2000")
  })

  test("to a tally a person took out, or one no program posted, changes nothing and is said once for good", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    await until(() => heard.recorded === 1)
    expect((await removeTally(device.session, BOOK, id)).ok).toBe(true)
    const own = freshUuidV7() as string as PlayId
    const read = readPosting({ playId: own, date: "2026-12-17", gameKind: "pachinko", outlay: 4000, takings: 0 })
    if (!read.ok) throw new Error(JSON.stringify(read.error))
    const { posted: _posted, ...byHand } = tallyOfPosting(read.value)
    expect((await recordYenTally(device.session, BOOK, byHand)).ok).toBe(true)
    const before = await device.files()

    await postAs(ports, postbox, { corrects: id, outlay: 2000 })
    await postAs(ports, postbox, { corrects: own, outlay: 2000 })
    await until(() => heard.uncorrected.length === 2)
    expect(heard.uncorrected.map(({ type }) => type)).toEqual(["tally-missing", "tally-missing"])
    expect(await device.files()).toEqual(before)
    const again = await reading(portsOf(device), postbox)
    await aMoment()
    expect([again.heard.corrected, again.heard.uncorrected]).toEqual([0, []])
  })

  test("that cannot be made yet is said, and made the next time it is read", async () => {
    const device = await oneDevice()
    const refusal: { error: ApplicationError | undefined } = { error: { type: "forbidden", capability: "write" } }
    const ports = portsOf(device, { correct: async (bookId, correction): Promise<Outcome<unknown>> => (refusal.error === undefined ? correctPostedTally(device.session, bookId, correction, EMPTY_PARLOR_LIST) : Err(refusal.error)) })
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    await postAs(ports, postbox, { corrects: id, takings: 8000 })
    const { heard, connection } = await reading(ports, postbox)
    await until(() => heard.uncorrected.length === 1)
    refusal.error = undefined
    connection.pause()
    connection.reopen()
    await until(() => heard.corrected === 1)
    expect(toPlainString((await tallyIn(device, id)).takings)).toBe("8000")
  })
})

describe("what is posted and is no tally", () => {
  test("is passed over, and stands in the way of nothing", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const address = readPostboxAddress(await postboxAddressOf(ports, postbox))
    if (address === undefined) throw new Error("the postbox has an address")
    const v = postboxLineOf(address.pubkey)
    const poster = await ports.keys.signingKey(ports.keys.newSecret(), NAMES.posting)
    const sealKey = await ports.keys.sealKey(ports.keys.shared(poster, address.pubkey) ?? new Uint8Array(), NAMES.posting)
    const eventOf = (content: string) => ports.keys.sign(poster, { created_at: Math.floor(daytime() / 1000), kind: KIND.posting, tags: [["v", v]], content })
    const sealed = async (value: unknown): Promise<string> => ((content) => (content.ok ? content.value : ""))(await ports.keys.sealJson(sealKey, { kind: KIND.posting, v, d: undefined, pubkey: poster.pubkey }, value))
    const whole = { playId: freshUuidV7(), date: "2026-12-17", gameKind: "pachinko", outlay: 1000, takings: 0 }
    const unposted = await Promise.all([{ ...whole, savings: 1 }, { ...whole, outlay: -1 }, { ...whole, machine: "a\n    資産:現金  1" }, [whole], "x"].map(sealed))
    relayOf()?.events().push(eventOf("AAAA"), eventOf(btoa("\u0001".repeat(80))), ...unposted.map(eventOf))
    const id = idOf(await postAs(ports, postbox, { outlay: 5000, takings: 0 }))
    const before = await device.files()
    const { heard } = await reading(ports, postbox)
    await until(() => heard.recorded === 1)
    await aMoment()
    expect([heard.recorded, heard.unrecorded, await timesIn(device, id)]).toEqual([1, [], 1])
    expect(Object.values(before).some((text) => text.includes(whole.playId))).toBe(false)
    expect(Object.values(await device.files()).some((text) => text.includes(whole.playId))).toBe(false)
  })

  test("every posting that reads is one the book takes, at the ends of what a posting may say", async () => {
    const device = await oneDevice()
    const base = { date: "2026-12-17", gameKind: "pachislot", outlay: 0, takings: 0 }
    const ends = [
      base,
      { ...base, outlay: 99_999_999, takings: 99_999_999 },
      { ...base, takings: 99_999_999 },
      { ...base, machine: "x".repeat(100), cabinetNumber: "あ|:\"' *1", memo: "｜".repeat(200) },
      { ...base, machine: "P STEINS；GATE0 | ~春~", parlor: { id: "op:rakuen:99ecf96274", name: "楽園 | なんば店 ~本館~ (スロット)" }, cabinetNumber: "!", memo: "* ! @ = ( ) 100 JPY @ 3 | 2026-01-01" },
      { ...base, date: "1999-01-01", memo: "\"" },
    ]
    for (const end of ends) {
      const read = readPosting({ playId: freshUuidV7(), ...end })
      if (!read.ok) throw new Error(JSON.stringify([end, read.error]))
      const recorded = await recordPostedTally(device.session, BOOK, tallyOfPosting(read.value), EMPTY_PARLOR_LIST)
      expect([end, recorded.ok ? "recorded" : recorded.error]).toEqual([end, "recorded"])
      expect((await loadTally(device.session, BOOK, read.value.playId)).ok).toBe(true)
    }
  })
})

describe("a posting that cannot be written yet", () => {
  test("is said, kept on the relay, and written the next time it is read", async () => {
    const device = await oneDevice()
    const refusal: { error: ApplicationError | undefined } = { error: { type: "nothing-written" } }
    const ports = portsOf(device, { record: async (bookId, tally): Promise<Outcome<unknown>> => (refusal.error === undefined ? recordPostedTally(device.session, bookId, tally, EMPTY_PARLOR_LIST) : Err(refusal.error)) })
    const postbox = await opened(ports)
    const id = idOf(await postAs(ports, postbox, { outlay: 1000, takings: 0 }))
    const { heard, connection } = await reading(ports, postbox)
    await until(() => heard.unrecorded.length === 1)
    expect([heard.recorded, await timesIn(device, id)]).toEqual([0, 0])
    refusal.error = undefined
    connection.pause()
    connection.reopen()
    await until(() => heard.recorded === 1)
    expect(await timesIn(device, id)).toBe(1)
  })
})

describe("a postbox", () => {
  test("is one to a book, keeps its secret on the device, and its address says none of it", async () => {
    const device = await oneDevice()
    const ports = portsOf(device, { information: { labelsOf: async () => Ok(256) } })
    const postbox = await opened(ports)
    expect(await opened(ports)).toEqual(postbox)
    expect(postbox.relay).toMatch(/\/[0-9a-f]{2}$/)
    expect(await postboxAddressOf(ports, postbox)).not.toContain(postbox.secret)
    expect(Object.values(await device.files()).some((text) => text.includes(postbox.secret))).toBe(false)
  })

  test("closed takes nothing more, and a program is told so", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    expect(await closePostbox(ports, postbox)).toEqual(Ok(undefined))
    expect(await device.lines.postboxes()).toEqual(Ok([]))
    expect(await postAs(ports, postbox, { outlay: 1000, takings: 0 })).toMatchObject({ answer: "ask", asks: [{ about: "postbox", why: "closed" }] })
    expect(await postboxAddressOf(ports, await opened(ports))).not.toBe(await postboxAddressOf(ports, postbox))
  })

  test("whose relay cannot be told it is closed stays open on the device, to be closed again", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    relayOf()?.refuseWith("rate-limited: for the test")
    expect((await closePostbox(ports, postbox)).ok).toBe(false)
    expect(await device.lines.postboxes()).toEqual(Ok([postbox]))
  })

  test("is closed with every other as the device is about to be emptied, read by nobody from before", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const closing: string[] = []
    await closeEveryPostbox(ports, (bookId, work) => {
      closing.push(bookId)
      return work()
    })
    expect(closing).toEqual([BOOK])
    expect(await device.lines.postboxes()).toEqual(Ok([]))
    expect(await postAs(ports, postbox, { outlay: 1000, takings: 0 })).toMatchObject({ answer: "ask", asks: [{ about: "postbox", why: "closed" }] })
  })

  test("whose relay does not answer, or that cannot be read, keeps no device from being emptied", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    await opened(ports)
    const never = new Promise<never>(() => undefined)
    const started = Date.now()
    await closeEveryPostbox(ports, () => never, 50)
    await closeEveryPostbox({ ...ports, lines: { ...ports.lines, postboxes: () => never } }, (_, work) => work(), 50)
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  test("is said to be open again each day the app is opened, and one not heard from for a month is closed to a program", async () => {
    const device = await oneDevice()
    const clock = { now: daytime() }
    const ports = portsOf(device, { clock: () => clock.now })
    const postbox = await opened(ports)
    const opens = (): number => relayOf()?.events().filter((event) => event.kind === KIND.postbox).length ?? 0
    await reading(ports, postbox)
    await aMoment()
    expect(opens()).toBe(1)
    await closeEveryLine()

    clock.now += 32 * 86_400_000
    expect(await postAs(ports, postbox, { outlay: 1000, takings: 0 })).toMatchObject({ answer: "ask", asks: [{ about: "postbox", why: "closed" }] })
    await reading(ports, postbox)
    await until(() => opens() === 2)
    expect((await postAs(ports, postbox, { outlay: 1000, takings: 0 })).answer).toBe("written")
  })
})

describe("a book on two devices", () => {
  test("has a posting by the one that opened the postbox, and the other by the book's own line, once", async () => {
    const { one, other, lineOne } = await twoDevices(held.hledgers)
    const ports = portsOf(one)
    const postbox = await opened(ports)
    const { heard } = await reading(ports, postbox)
    const id = idOf(await postAs(ports, postbox, { outlay: 7000, takings: 0 }))
    await until(() => heard.recorded === 1)
    lineOne.book.wrote()
    await until(async () => (await timesIn(other, id)) === 1)
    expect(await other.lines.postboxes()).toEqual(Ok([]))
    expect(await timesIn(one, id)).toBe(1)
  }, 15_000)
})

/** The link a program's answer gives, read as the app reads it where it is opened. */
const requestIn = (answer: Answer) => {
  if (answer.answer !== "link" && answer.answer !== "waiting") throw new Error(JSON.stringify(answer))
  expect(answer.link.startsWith(`${APP}connect#`)).toBe(true)
  const request = readConnectionRequest(new URL(answer.link).hash)
  if (request === undefined) throw new Error(answer.link)
  return request
}

const PLAY = { gameKind: "pachinko", outlay: 20000, takings: 0 }

describe("a program connected by a link", () => {
  test("is handed the book's postbox once the person says yes, and posts every tally after with no postbox named", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const poster = posterOf(ports)
    const request = requestIn(await posted(poster, { connect: "Muse" }, 1_000))
    expect(request.name).toBe("Muse")
    const connected = await connectPostbox(ports, BOOK, request)
    expect(connected).toMatchObject({ ok: true, value: { bookId: BOOK, program: "Muse" } })
    expect(await posted(poster, { connect: "Muse" }, 1_000)).toMatchObject({ answer: "connected" })
    expect(poster.request.text()).toBeUndefined()

    const { heard } = await reading(ports, connected.ok ? connected.value : ((): never => { throw new Error("not connected") })())
    expect((await postWith(poster, PLAY)).answer).toBe("written")
    await until(() => heard.recorded === 1)
    expect((await postWith(poster, { ...PLAY, outlay: 10000, takings: 30000 })).answer).toBe("written")
    await until(() => heard.recorded === 2)
  })

  test("asked again before the person says yes waits, and is given the same link", async () => {
    const device = await oneDevice()
    const poster = posterOf(portsOf(device))
    const link = await posted(poster, { connect: "Muse" }, 1_000)
    expect(link.answer).toBe("link")
    expect(await posted(poster, { connect: "Muse" }, 100)).toMatchObject({ answer: "waiting", link: "link" in link ? link.link : "" })
  })

  test("hands the postbox a book has already, and a link once answered is used up", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const postbox = await opened(ports)
    const poster = posterOf(ports)
    const request = requestIn(await posted(poster, { connect: "Muse" }, 1_000))
    expect(await connectPostbox(ports, BOOK, request)).toMatchObject({ ok: true, value: { secret: postbox.secret } })
    await posted(poster, { connect: "Muse" }, 1_000)
    expect(await connectPostbox(ports, BOOK, request)).toEqual(Err({ type: "gone" }))
  })

  test("on a relay the app does not use is refused, and no postbox is opened for it", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const request = requestIn(await posted(posterOf(ports), { connect: "Muse" }, 1_000))
    expect(await connectPostbox(ports, BOOK, { ...request, replyBox: { ...request.replyBox, relay: "wss://elsewhere.example" } })).toEqual(Err({ type: "elsewhere" }))
    expect(await device.lines.postboxes()).toEqual(Ok([]))
  })

  test("whose link is gone opens no postbox", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const poster = posterOf(ports)
    const request = requestIn(await posted(poster, { connect: "Muse" }, 1_000))
    const box = JSON.parse(poster.request.text() ?? "{}") as { readonly secret: string }
    const key = await ports.keys.signingKey(Uint8Array.from(Buffer.from(box.secret, "base64url")), NAMES.postbox)
    relayOf()?.events().splice(0, Infinity, ...(relayOf()?.events().filter((event) => event.pubkey !== key.pubkey) ?? []))
    expect(await connectPostbox(ports, BOOK, request)).toEqual(Err({ type: "gone" }))
    expect(await device.lines.postboxes()).toEqual(Ok([]))
  })

  test("whose link is over a day old is gone, opens no postbox, and is asked for again", async () => {
    const device = await oneDevice()
    const clock = { now: daytime() }
    const ports = portsOf(device, { clock: () => clock.now })
    const poster = posterOf(ports)
    const first = await posted(poster, { connect: "Muse" }, 1_000)
    clock.now += 86_401_000
    expect(await answerable(ports, requestIn(first))).toEqual(Err({ type: "gone" }))
    expect(await connectPostbox(ports, BOOK, requestIn(first))).toEqual(Err({ type: "gone" }))
    expect(await device.lines.postboxes()).toEqual(Ok([]))
    const second = await posted(poster, { connect: "Muse" }, 100)
    expect(second.answer).toBe("link")
    expect(await connectPostbox(ports, BOOK, requestIn(second))).toMatchObject({ ok: true })
  })

  test("answered in time is connected however late its program looks", async () => {
    const device = await oneDevice()
    const clock = { now: daytime() }
    const ports = portsOf(device, { clock: () => clock.now })
    const poster = posterOf(ports)
    expect(await connectPostbox(ports, BOOK, requestIn(await posted(poster, { connect: "Muse" }, 1_000)))).toMatchObject({ ok: true })
    clock.now += 2 * 86_400_000
    expect(await posted(poster, { connect: "Muse" }, 1_000)).toMatchObject({ answer: "connected" })
  })

  test("asking to be cut off is told once what it posted is in the book, and the program forgets the postbox", async () => {
    const device = await oneDevice()
    const ports = portsOf(device)
    const poster = posterOf(ports)
    const connected = await connectPostbox(ports, BOOK, requestIn(await posted(poster, { connect: "Muse" }, 1_000)))
    await posted(poster, { connect: "Muse" }, 1_000)
    expect((await postWith(poster, PLAY)).answer).toBe("written")
    expect(await posted(poster, { disconnect: true }, 1_000)).toMatchObject({ answer: "disconnected" })
    expect(poster.connection.text()).toBeUndefined()
    const { heard } = await reading(ports, connected.ok ? connected.value : ((): never => { throw new Error("not connected") })())
    await until(() => heard.closingAsked === 1)
    expect(heard.recorded).toBe(1)
    expect(await postWith(poster, PLAY)).toMatchObject({ answer: "ask", asks: [{ about: "postbox", why: "not-an-address" }] })
  })

  test("asking to be cut off before the postbox was handed over again is passed over", async () => {
    const device = await oneDevice()
    const clock = { now: daytime() }
    const ports = portsOf(device, { clock: () => clock.now })
    const poster = posterOf(ports)
    await connectPostbox(ports, BOOK, requestIn(await posted(poster, { connect: "Muse" }, 1_000)))
    await posted(poster, { connect: "Muse" }, 1_000)
    await posted(poster, { disconnect: true }, 1_000)
    clock.now += 10_000
    const again = await connectPostbox(ports, BOOK, requestIn(await posted(poster, { connect: "Muse" }, 1_000)))
    const { heard } = await reading(ports, again.ok ? again.value : ((): never => { throw new Error("not connected") })())
    await aMoment()
    expect(heard.closingAsked).toBe(0)
  })
})
