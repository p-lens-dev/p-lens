import { describe, expect, test } from "bun:test"

import { loadActivity } from "../../src/application/activity"
import { createBookSession } from "../../src/application/book-session"
import { likeliestNames, NOTHING_NAMED, type ImportPorts, type ImportReport, type Named, type Weighing } from "../../src/other-apps/application/import"
import { EMPTY_PARLOR_LIST, type SharedParlor, type SharedParlorId } from "../../src/core/parlor/shared"
import { importPrecord, previewPrecord } from "../../src/other-apps/precord/use-cases"
import { loadBreakdown } from "../../src/application/breakdown"
import { openPool } from "../../src/application/parlors"
import { loadRecordingContext } from "../../src/application/record-tally"
import type { IsoDate } from "../../src/core/calendar/calendar"
import type { ParlorId } from "../../src/core/parlor/parlor"
import { loadOverall } from "../../src/application/overall"
import { loadTallies } from "../../src/application/tallies"
import { loadRecordedTally } from "../../src/application/revise-tally"
import type { BookId } from "../../src/core/book/book"
import type { PlayId } from "../../src/core/play/play"
import { decimal, toPlainString } from "../../src/core/decimal/decimal"
import { Ok } from "../../src/core/result/result"
import { loadHoldings } from "../../src/application/holdings"
import { createMemoryHistory } from "../../src/history/adapters/memory-history"
import { ME, fixtureBook, inProcessHledger, memoryStorage } from "../support/in-process"
import { saidIn } from "../support/values"

const BOOK = "import" as BookId

const FILE = [
  "日付,店舗コード,店舗,メーカー,機種コード,機種,台番号,投資額,回収額,収支,メモ,稼働時間,時給,貯玉",
  "2019/01/05,S1,駅前ホール,メーカーA,M1,ピエロット,45,10000,0,-10000,,,,",
  '2019/01/02,S1,駅前ホール,メーカーB,M2,昔の台,123,12000,20000,8000,"朝イチ, 並んだ",,,',
  "",
].join("\r\n")

/** A machine's name a person said is one of the catalog, and no parlor's. */
const machinesNamed = (name: string, id: string): Named => ({ ...NOTHING_NAMED, machines: new Map([[name, id]]) })

/** A file looked at, then taken in as it was looked at. */
const importFile = async (ports: ImportPorts, bookId: BookId, text: string, named: Named, weighing: Weighing | undefined) => {
  const preview = await previewPrecord(ports, text)
  return preview.ok ? importPrecord(ports, bookId, preview.value, named, weighing) : preview
}

/** The tallies weighed and not written with their worth, kept as a device would keep them. */
const memoryWeighedBefore = (): Weighing["weighedBefore"] => {
  const held = new Map<BookId, ReadonlySet<PlayId>>()
  return {
    weighedUnwritten: (bookId) => held.get(bookId) ?? new Set(),
    addWeighedUnwritten: (bookId, ids) => void held.set(bookId, new Set([...(held.get(bookId) ?? []), ...ids])),
  }
}

const setUp = async () => {
  const storage = memoryStorage()
  const history = createMemoryHistory(() => crypto.randomUUID())
  const session = createBookSession({ hledger: await inProcessHledger(), storage, history, clock: () => new Date("2026-10-09T20:00:00+09:00"), newId: () => crypto.randomUUID(), member: ME })
  await session.createBook(await fixtureBook("basic-play", { id: BOOK, members: [{ id: ME, displayName: "me", role: "owner" }] }))
  const machines = { pachinko: ["森物語"], pachislot: ["ピエロット"] }
  const ports: ImportPorts = { session, catalog: { search: async (_query: string, gameKind: "pachinko" | "pachislot") => Ok(machines[gameKind].map((name) => ({ id: name, gameKind, name, otherModelNames: [], keywords: [] }))) } as never, parlors: { list: async () => Ok(EMPTY_PARLOR_LIST) }, readingModel: async () => undefined }
  return { session, history, ports }
}

const listed = (id: string, name: string, reading: string, keywords: readonly string[] = []): SharedParlor => ({ id: id as SharedParlorId, name, reading, keywords, prefecture: "神奈川県", address: "", location: undefined, approximate: undefined, submissions: [] })

const PARLORS = [listed("p-1", "ルパン横浜店", "るぱんよこはまてん"), listed("p-2", "ルパン川崎店", "るぱんかわさきてん"), listed("p-3", "FUJIKO千歳店", "ふじこちとせてん", ["フジコ千歳店"])]

describe("a file's parlors", () => {
  const file = [
    "日付,店舗,機種,投資額,回収額",
    "2020/03/01,ルパソ横浜店,ピエロット,10000,0",
    "2020/03/02,るぱん　横浜,ピエロット,5000,0",
    "2020/03/03,フジコ千歳,森物語,0,9000",
    "2020/03/04,どこにもない遊技場,森物語,1000,0",
    "",
  ].join("\r\n")

  const looked = async () => {
    const { session, ports } = await setUp()
    const placing = { ...ports, parlors: { list: async () => Ok({ parlors: PARLORS, rejections: [], merged: [] }) } }
    const preview = await previewPrecord(placing, file)
    if (!preview.ok) throw new Error("the file does not read")
    return { session, placing, preview: preview.value }
  }

  test("are each shown with the listed one it is likeliest to be, and none where none is like it", async () => {
    const { preview } = await looked()
    expect(preview.unplaced.map(({ name, tallies, likeliest }) => [name, tallies, likeliest])).toEqual([
      ["ルパソ横浜店", 1, "p-1"],
      ["るぱん　横浜", 1, "p-1"],
      ["フジコ千歳", 1, "p-3"],
      ["どこにもない遊技場", 1, undefined],
    ] as never)
  })

  test("are tied as the person let stand, the book made to know each by the list's name, so that one parlor is one however it was written", async () => {
    const { session, placing, preview } = await looked()
    expect((await importPrecord(placing, BOOK, preview, likeliestNames(preview), undefined)).ok).toBe(true)
    const byParlor = await loadBreakdown(session, BOOK, "parlor", "date:2020")
    expect(byParlor.ok && byParlor.value.map((group) => [group.key, toPlainString(group.actual)]).toSorted()).toEqual([
      ["FUJIKO千歳店", "9000"],
      ["どこにもない遊技場", "-1000"],
      ["ルパン横浜店", "-15000"],
    ])
    const stored = await session.stored(BOOK)
    const accounts = stored.ok ? (stored.value.files["accounts.journal"] ?? "") : ""
    expect(accounts).toContain("account 資産:貯メダル:ルパン横浜店  ; parlor-id: p-1\n")
    expect(accounts).toContain("account 資産:貯玉:FUJIKO千歳店  ; parlor-id: p-3\n")
    expect(accounts).not.toContain("川崎")
    const tallies = await loadTallies(session, BOOK, "date:2020", 0)
    expect(tallies.ok && tallies.value.tallies.map((tally) => tally.description)).toContain("ルパン横浜店 | ピエロット")
    expect((await importPrecord(placing, BOOK, preview, likeliestNames(preview), undefined)).ok).toBe(false)
  })

  test("the person said otherwise of, or of none, are as they said, and a parlor the book knows is declared no second time", async () => {
    const { session, placing, preview } = await looked()
    const said: Named = { ...NOTHING_NAMED, parlors: new Map([["るぱん　横浜", "p-2" as SharedParlorId]]) }
    expect((await importPrecord(placing, BOOK, preview, said, undefined)).ok).toBe(true)
    const byParlor = await loadBreakdown(session, BOOK, "parlor", "date:2020")
    expect(byParlor.ok && byParlor.value.map((group) => group.key).toSorted()).toEqual(["どこにもない遊技場", "フジコ千歳", "ルパソ横浜店", "ルパン川崎店"].toSorted())
    const more = await previewPrecord(placing, ["日付,店舗,機種,投資額,回収額", "2020/04/01,ルパン川崎,ピエロット,1000,0", ""].join("\r\n"))
    expect(more.ok && (await importPrecord(placing, BOOK, more.value, likeliestNames(more.value), undefined)).ok).toBe(true)
    const stored = await session.stored(BOOK)
    expect(stored.ok && (stored.value.files["accounts.journal"] ?? "").split("ルパン川崎店").length - 1).toBe(1)
  })

  test("a parlor known so is opened at a rate as any other, and is one with what was taken in", async () => {
    const { session, placing, preview } = await looked()
    await importPrecord(placing, BOOK, preview, likeliestNames(preview), undefined)
    const opened = await openPool(session, BOOK, { identity: { type: "listed", id: "p-1" as ParlorId }, parlorName: "ルパン横浜店", pool: { kind: "medal", tier: "20円" }, rate: decimal(1786n, 2), date: "2026-11-29" as IsoDate })
    expect(opened.ok && opened.value.pools).toEqual([{ kind: "medal", tier: "20円" }])
    const context = await loadRecordingContext(session, BOOK, ME)
    expect(context.ok && context.value.parlors.filter((parlor) => parlor.name === "ルパン横浜店")).toEqual([{ identity: { type: "listed", id: "p-1" as ParlorId }, name: "ルパン横浜店", pools: [{ kind: "medal", tier: "20円" }] }])
  })
})

describe("a pRecord file taken into a book", () => {
  test("adds its tallies, which hledger reads, to the results of their own days and to nothing else", async () => {
    const { session, ports } = await setUp()
    expect(await importFile(ports, BOOK, FILE, NOTHING_NAMED, undefined)).toEqual({ ok: true, value: { written: 2, inferred: 0, unread: 0, changed: 0, alreadyHere: 0, left: 0, otherThanPlay: 0 } })
    const month = await loadOverall(session, BOOK, "date:2019-01")
    const savings = await loadHoldings(session, BOOK, "")
    expect(month.ok && savings.ok && [toPlainString(month.value.actual), toPlainString(savings.value.total)]).toEqual(["-2000", "68808"])
    const before = await loadOverall(session, BOOK, "date:2026-09")
    expect(before.ok && toPlainString(before.value.actual)).toBe("41142")
    const tallies = await loadTallies(session, BOOK, "date:2019", 0)
    expect(tallies.ok && tallies.value.tallies.map((tally) => [tally.date, tally.description, tally.gameKind, tally.machine, tally.cabinetNumber])).toEqual([
      ["2019-01-05", "駅前ホール | ピエロット 45番台", "pachislot", "ピエロット", "45"],
      ["2019-01-02", "駅前ホール | 昔の台 123番台", undefined, undefined, "123"],
    ] as never)
  })

  test("weighs its pachinko tallies of a catalogued machine — its name told from another writing of it by its spaces alone — that say their hours and took cash, where asked, and keeps what each was taken to be worth apart", async () => {
    const { session, ports, history } = await setUp()
    const file = [
      "日付,店舗コード,店舗,メーカー,機種コード,機種,台番号,投資額,回収額,収支,メモ,稼働時間,時給,貯玉",
      "2019/02/01,S1,駅前ホール,メーカーC,M3,森 物語,7,20000,0,-20000,,1.5,,",
      "2019/02/04,S1,駅前ホール,メーカーC,M3,森物語,7,0,9000,9000,,3,,",
      "2019/02/02,S1,駅前ホール,メーカーC,M3,森物語,8,10000,0,-10000,,,,",
      "2019/02/03,S1,駅前ホール,メーカーA,M1,ピエロット,9,5000,0,-5000,,2,,",
      "",
    ].join("\r\n")
    const formula = { id: "formula-1", figures: { roundChanceOneIn: 30, payoutPerRound: 140, totalChanceOneIn: undefined, spinsPerHour: undefined }, kind: "simulated", basis: { spec: { v: 1, entities: [], components: {} }, normalized: {}, conditions: {} } }
    const catalog = {
      search: async (_query: string, gameKind: "pachinko" | "pachislot") => Ok(gameKind === "pachinko" ? [{ id: "forest", gameKind, name: "森物語", otherModelNames: [], keywords: [] }] : [{ id: "clown", gameKind, name: "ピエロット", otherModelNames: [], keywords: [] }]),
      read: async (id: string) => Ok({ gameKind: "pachinko", machine: { id }, formulas: [{ formula, standing: { adoptions: 0, rejections: 0, uses: 0 } }] }),
    }
    const asked: { readonly seed: string; readonly trials: number; readonly hours: number }[] = []
    const engine = {
      infer: (order: { readonly seed: string; readonly trials: number; readonly told: { readonly hours: number } }, onEvent: (event: unknown) => void) => {
        asked.push({ seed: order.seed, trials: order.trials, hours: order.told.hours })
        onEvent({ type: "completed", summary: { trials: order.trials, planned: order.trials, finished: true, reading: { lower: 15, middle: 16, upper: 17, spins: 300, value: -15000, effectiveTrials: 1000, ownShare: 0 }, rarest: order.trials / 10, rarestWay: "result-at-most" } })
        return { cancel: () => undefined }
      },
    }
    const reports: ImportReport[] = []
    const taken = await importFile({ ...ports, catalog: catalog as never }, BOOK, file, NOTHING_NAMED, { engine: engine as never, onReport: (report) => void reports.push(report), stopped: new AbortController().signal, weighedBefore: memoryWeighedBefore() })
    expect(taken).toEqual({ ok: true, value: { written: 4, inferred: 1, unread: 0, changed: 0, alreadyHere: 0, left: 0, otherThanPlay: 0 } })
    expect(reports).toEqual([
      { type: "written", written: 4, alreadyHere: 0 },
      { type: "weighing", done: 0, of: 1, beyond: false },
      { type: "weighing", done: 1, of: 1, beyond: false },
      { type: "kept", inferred: 1 },
    ])
    expect(asked.map((each) => [each.trials, each.hours])).toEqual([[200_000, 1.5]])
    const tallies = await loadTallies(session, BOOK, "date:2019-02", 0)
    expect(tallies.ok && tallies.value.tallies.map((tally) => [tally.date, tally.inferredValue === undefined ? undefined : toPlainString(tally.inferredValue)])).toEqual([
      ["2019-02-04", undefined],
      ["2019-02-03", undefined],
      ["2019-02-02", undefined],
      ["2019-02-01", "-15000"],
    ] as never)
    const month = await loadOverall(session, BOOK, "date:2019-02")
    expect(month.ok && toPlainString(month.value.theoretical)).toBe("-15000")
    const activity = await loadActivity(session, history, BOOK)
    expect(activity.ok && activity.value.lines.map((line) => [line.did, saidIn(line.parts)]).slice(0, 2)).toEqual([
      ["imported-weighed", { imported: { from: "precord", count: 1 } }],
      ["plays-imported", { imported: { from: "precord", count: 4 } }],
    ])
    const again = await importFile({ ...ports, catalog: catalog as never }, BOOK, file, NOTHING_NAMED, { engine: engine as never, onReport: () => undefined, stopped: new AbortController().signal, weighedBefore: memoryWeighedBefore() })
    expect(again.ok).toBe(false)
    expect(asked.length).toBe(1)
  })

  test("writes its tallies before weighing them, keeps those weighed where the person stops, and weighs the rest when the same file is taken in again", async () => {
    const { session, ports } = await setUp()
    const file = [
      "日付,店舗,機種,台番号,投資額,回収額,稼働時間",
      "2019/04/01,駅前ホール,森物語,7,20000,0,1.5",
      "2019/04/02,駅前ホール,森物語,8,10000,0,2",
      "2019/04/03,駅前ホール,森物語,9,5000,0,3",
      "",
    ].join("\r\n")
    const formula = { id: "formula-1", figures: { roundChanceOneIn: 30, payoutPerRound: 140, totalChanceOneIn: undefined, spinsPerHour: undefined }, kind: "simulated", basis: { spec: { v: 1, entities: [], components: {} }, normalized: {}, conditions: {} } }
    const catalog = {
      search: async (_query: string, gameKind: "pachinko" | "pachislot") => Ok(gameKind === "pachinko" ? [{ id: "forest", gameKind, name: "森物語", otherModelNames: [], keywords: [] }] : []),
      read: async (id: string) => Ok({ gameKind: "pachinko", machine: { id }, formulas: [{ formula, standing: { adoptions: 0, rejections: 0, uses: 0 } }] }),
    }
    const held: { cancelled: number; hours: number[] } = { cancelled: 0, hours: [] }
    const engine = {
      infer: (order: { readonly trials: number; readonly told: { readonly hours: number } }, onEvent: (event: unknown) => void) => {
        held.hours.push(order.told.hours)
        if (order.told.hours !== 2) onEvent({ type: "completed", summary: { trials: order.trials, planned: order.trials, finished: true, reading: { lower: 15, middle: 16, upper: 17, spins: 300, value: -15000, effectiveTrials: 1000, ownShare: 0 }, rarest: order.trials / 10, rarestWay: "result-at-most" } })
        return { cancel: () => void (held.cancelled += 1) }
      },
    }
    const stopping = new AbortController()
    const stopped = await importFile({ ...ports, catalog: catalog as never }, BOOK, file, NOTHING_NAMED, {
      engine: engine as never,
      onReport: (report) => {
        if (report.type === "weighing" && report.done === 1) setTimeout(() => stopping.abort(), 5)
      },
      stopped: stopping.signal,
      weighedBefore: memoryWeighedBefore(),
    })
    expect(stopped).toEqual({ ok: true, value: { written: 3, inferred: 1, unread: 0, changed: 0, alreadyHere: 0, left: 2, otherThanPlay: 0 } })
    expect(held.cancelled).toBe(1)
    const inferredOn = async () => {
      const tallies = await loadTallies(session, BOOK, "date:2019-04", 0)
      return tallies.ok ? tallies.value.tallies.map((tally) => [tally.date, tally.inferredValue === undefined ? undefined : toPlainString(tally.inferredValue)]) : []
    }
    expect(await inferredOn()).toEqual([
      ["2019-04-03", undefined],
      ["2019-04-02", undefined],
      ["2019-04-01", "-15000"],
    ] as never)
    const resumed = await importFile({ ...ports, catalog: catalog as never }, BOOK, file, NOTHING_NAMED, { engine: { infer: (order: never, onEvent: never) => engine.infer({ ...(order as object), told: { hours: 3 } } as never, onEvent) } as never, onReport: () => undefined, stopped: new AbortController().signal, weighedBefore: memoryWeighedBefore() })
    expect(resumed).toEqual({ ok: true, value: { written: 0, inferred: 2, unread: 0, changed: 0, alreadyHere: 3, left: 0, otherThanPlay: 0 } })
    expect(await inferredOn()).toEqual([
      ["2019-04-03", "-15000"],
      ["2019-04-02", "-15000"],
      ["2019-04-01", "-15000"],
    ] as never)
    expect(await importFile({ ...ports, catalog: catalog as never }, BOOK, file, NOTHING_NAMED, undefined)).toEqual({ ok: false, error: { type: "import", problem: { type: "nothing-new", count: 3 } } })
  })

  test("taken in again, weighs neither a tally whose weighing was not read nor one whose entry had changed, and says nothing is new; one the engine failed on is weighed again", async () => {
    const { ports } = await setUp()
    const file = ["日付,店舗,機種,台番号,投資額,回収額,稼働時間", "2019/04/01,駅前ホール,森物語,7,20000,0,1.5", "2019/04/02,駅前ホール,知らない台,8,20000,0,2", "2019/04/03,駅前ホール,森物語,9,20000,0,3", ""].join("\r\n")
    const formula = { id: "formula-1", figures: { roundChanceOneIn: 30, payoutPerRound: 140, totalChanceOneIn: undefined, spinsPerHour: undefined }, kind: "simulated", basis: { spec: { v: 1, entities: [], components: {} }, normalized: {}, conditions: {} } }
    const catalog = {
      search: async (_query: string, gameKind: "pachinko" | "pachislot") => Ok(gameKind === "pachinko" ? [{ id: "forest", gameKind, name: "森物語", otherModelNames: [], keywords: [] }] : []),
      read: async (id: string) => Ok({ gameKind: "pachinko", machine: { id }, formulas: [{ formula, standing: { adoptions: 0, rejections: 0, uses: 0 } }] }),
    }
    const asked: number[] = []
    const engine = {
      infer: (order: { readonly trials: number; readonly told: { readonly hours: number } }, onEvent: (event: unknown) => void) => {
        asked.push(order.told.hours)
        if (order.told.hours === 3) onEvent({ type: "failed", failure: { type: "unavailable" } })
        else onEvent({ type: "completed", summary: { trials: order.trials, planned: order.trials, finished: true, reading: order.told.hours === 2 ? { lower: 15, middle: 16, upper: 17, spins: 300, value: -15000, effectiveTrials: 1000, ownShare: 0 } : null, rarest: order.trials, rarestWay: "result-at-most" } })
        return { cancel: () => undefined }
      },
    }
    const weighedBefore = memoryWeighedBefore()
    const take = (named: Named) => importFile({ ...ports, catalog: catalog as never }, BOOK, file, named, { engine: engine as never, onReport: () => undefined, stopped: new AbortController().signal, weighedBefore })
    expect(await take(NOTHING_NAMED)).toEqual({ ok: true, value: { written: 3, inferred: 0, unread: 2, changed: 0, alreadyHere: 0, left: 0, otherThanPlay: 0 } })
    expect(asked).toEqual([1.5, 1.5, 3])
    asked.length = 0
    expect(await take(machinesNamed("知らない台", "forest"))).toEqual({ ok: true, value: { written: 0, inferred: 0, unread: 1, changed: 1, alreadyHere: 3, left: 0, otherThanPlay: 0 } })
    expect(asked).toEqual([2, 3])
    asked.length = 0
    expect(await take(machinesNamed("知らない台", "forest"))).toEqual({ ok: true, value: { written: 0, inferred: 0, unread: 1, changed: 0, alreadyHere: 3, left: 0, otherThanPlay: 0 } })
    expect(asked).toEqual([3])
  })

  test("is looked at before it is taken in: the tallies that say their hours, and the machines' names the catalog does not know", async () => {
    const { ports } = await setUp()
    const file = [
      "日付,店舗,機種,投資額,回収額,稼働時間",
      "2019/03/01,駅前ホール,森 物語,1000,0,1.5",
      "2019/03/02,駅前ホール,もりものがたり,1000,0,",
      "2019/03/03,駅前ホール,知らない台,1000,0,2",
      "2019/03/04,駅前ホール,知らない台,1000,0,",
      "2019/03/05,駅前ホール,,1000,0,",
      "",
    ].join("\r\n")
    const catalog = { search: async (_query: string, gameKind: "pachinko" | "pachislot") => Ok(gameKind === "pachinko" ? [{ id: "forest", gameKind, name: "森物語", otherModelNames: [], keywords: ["もりものがたり"] }] : [{ id: "clown", gameKind, name: "ピエロット", otherModelNames: [], keywords: [] }]) }
    const preview = await previewPrecord({ ...ports, catalog: catalog as never }, file)
    expect(preview.ok && [preview.value.told, preview.value.unnamed.map(({ name, tallies }) => ({ name, tallies })), preview.value.machines.map((machine) => machine.id)]).toEqual([2, [{ name: "知らない台", tallies: 2 }], ["forest", "clown"]] as never)
    expect(await previewPrecord({ ...ports, catalog: catalog as never }, "日付,店舗\n2019/01/02,店\n")).toEqual({ ok: false, error: { type: "unread", problem: { type: "not-precord", missing: ["投資額", "回収額"] } } })
  })

  test("ties a tally to the machine a person said its name is, and to one that goes by it as a search word", async () => {
    const { session, ports } = await setUp()
    const file = ["日付,店舗,機種,投資額,回収額", "2019/03/02,駅前ホール,もりものがたり,1000,0", "2019/03/03,駅前ホール,知らない台,1000,0", "2019/03/04,駅前ホール,別の知らない台,1000,0", ""].join("\r\n")
    const catalog = { search: async (_query: string, gameKind: "pachinko" | "pachislot") => Ok(gameKind === "pachinko" ? [{ id: "forest", gameKind, name: "森物語", otherModelNames: [], keywords: ["もりものがたり"] }] : [{ id: "clown", gameKind, name: "ピエロット", otherModelNames: [], keywords: [] }]) }
    expect((await importFile({ ...ports, catalog: catalog as never }, BOOK, file, machinesNamed("知らない台", "clown"), undefined)).ok).toBe(true)
    const tallies = await loadTallies(session, BOOK, "date:2019-03", 0)
    expect(tallies.ok && tallies.value.tallies.map((tally) => [tally.date, tally.gameKind, tally.machine])).toEqual([
      ["2019-03-04", undefined, undefined],
      ["2019-03-03", "pachislot", "ピエロット"],
      ["2019-03-02", "pachinko", "森物語"],
    ] as never)
  })

  test("ties no tally of 2018 or before to a machine, by its name or by a person's word, nor asks of one, and keeps its machine's name as the source wrote it", async () => {
    const { session, ports } = await setUp()
    const file = ["日付,店舗,機種,投資額,回収額,稼働時間", "2018/12/31,駅前ホール,森物語,1000,0,2", "2018/12/31,駅前ホール,知らない台,1000,0,", "2018/12/30,駅前ホール,もっと知らない台,1000,0,", "2019/01/01,駅前ホール,森物語,1000,0,", "2019/01/01,駅前ホール,知らない台,1000,0,3", ""].join("\r\n")
    const preview = await previewPrecord(ports, file)
    expect(preview.ok && [preview.value.told, preview.value.unnamed.map(({ name, tallies }) => [name, tallies])]).toEqual([1, [["知らない台", 1]]] as never)
    expect((await importFile(ports, BOOK, file, machinesNamed("知らない台", "ピエロット"), undefined)).ok).toBe(true)
    const tallies = await loadTallies(session, BOOK, "date:2018-12-30..2019-01-02", 0)
    expect(tallies.ok && tallies.value.tallies.map((tally) => `${tally.date} ${tally.machine ?? "--"}`).toSorted()).toEqual(["2018-12-30 --", "2018-12-31 --", "2018-12-31 --", "2019-01-01 ピエロット", "2019-01-01 森物語"])
    const stored = await session.stored(BOOK)
    const written = stored.ok ? Object.values(stored.value.files).join("\n") : ""
    expect(["森物語", "知らない台", "もっと知らない台"].map((name) => written.split(/^(?=\d{4}-)/m).some((entry) => entry.startsWith("2018-12-") && entry.includes(`source-machine: ${name}`)))).toEqual([true, true, true])
    const byMachine = await loadBreakdown(session, BOOK, "machine", "date:2018")
    expect(byMachine.ok && byMachine.value.map((group) => [group.key, toPlainString(group.actual)]).toSorted()).toEqual([["もっと知らない台", "-1000"], ["森物語", "-1000"], ["知らない台", "-1000"]].toSorted())
  })

  test("writes nothing the second time, and says so", async () => {
    const { ports, history, session } = await setUp()
    await importFile(ports, BOOK, FILE, NOTHING_NAMED, undefined)
    expect(await importFile(ports, BOOK, FILE, NOTHING_NAMED, undefined)).toEqual({ ok: false, error: { type: "import", problem: { type: "nothing-new", count: 2 } } })
    const more = `${FILE}2019/02/01,,別の店,,,,,3000,9000,6000,,,,\r\n`
    expect(await importFile(ports, BOOK, more, NOTHING_NAMED, undefined)).toEqual({ ok: true, value: { written: 1, inferred: 0, unread: 0, changed: 0, alreadyHere: 2, left: 0, otherThanPlay: 0 } })
    const activity = await loadActivity(session, history, BOOK)
    expect(activity.ok && activity.value.lines.map((line) => [line.did, saidIn(line.parts)]).slice(0, 2)).toEqual([
      ["plays-imported", { imported: { from: "precord", count: 1 } }],
      ["plays-imported", { imported: { from: "precord", count: 2 } }],
    ])
  })

  test("is not set right in a form, which holds neither its two sides nor the source's names", async () => {
    const { session, ports } = await setUp()
    await importFile(ports, BOOK, FILE, NOTHING_NAMED, undefined)
    const tallies = await loadTallies(session, BOOK, "date:2019-01-05", 0)
    const id = tallies.ok ? tallies.value.tallies[0]?.id : undefined
    expect(await loadRecordedTally(session, BOOK, ME, id as never)).toEqual({ ok: false, error: { type: "tally-unreadable" } })
  })

  test("takes nothing in from a file with a row that does not read", async () => {
    const { session, ports } = await setUp()
    expect(await importFile(ports, BOOK, `${FILE}いつか,,,,,,,1,1,0,,,,\r\n`, NOTHING_NAMED, undefined)).toEqual({ ok: false, error: { type: "unread", problem: { type: "rows-unreadable", rows: [{ line: 4, fields: ["date"] }] } } })
    const tallies = await loadTallies(session, BOOK, "date:2019", 0)
    expect(tallies.ok && tallies.value.total).toBe(0)
  })
})
