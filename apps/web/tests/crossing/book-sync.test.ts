import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"

import type { BookSession } from "../../src/application/book-session"
import type { BookId } from "../../src/core/book/book"
import { appendEntry, BOOK_FILES } from "../../src/core/journal/layout"
import { Ok } from "../../src/core/result/result"
import type { HledgerClient } from "../../src/hledger/client/client"
import { joinByCode } from "../../src/crossing/application/joining"
import { lackedUnder } from "../../src/crossing/core/book/graph"
import { KIND } from "../../src/crossing/core/kinds"
import { stopSync } from "../../src/crossing/application/book-sync"
import { inProcessHledger, FIXTURE_TRANSACTIONS } from "../support/in-process"
import { BOOK, closeLines, deviceOn, letEverythingGo, relayOf, twoDevices as twoOn, until } from "./support/devices"

const MARKER = "MARKER-ネルフ本部-0451"

const held = { hledgers: [] as HledgerClient[] }

beforeAll(async () => {
  held.hledgers = [await inProcessHledger(), await inProcessHledger(), await inProcessHledger()]
})

afterEach(letEverythingGo)

afterAll(() => {
  held.hledgers = []
})

const twoDevices = (seed?: Parameters<typeof twoOn>[1]) => twoOn(held.hledgers, seed)

const entryOf = (day: string, yen: number, note: string): string => `${day} ${note}\n    費用:遊技  ${yen} JPY\n    資産:現金`

describe("a book between the owner's devices", () => {
  test("a device joining by the code gets the book whole, under the same id", async () => {
    const { one, other } = await twoDevices()
    expect(joinedId(await other.session.books())).toEqual([BOOK])
    expect(await other.files()).toEqual(await one.files())
  })

  test("what one device writes reaches the other, and back", async () => {
    const { one, other, lineOne, lineOther } = await twoDevices()
    await one.write(entryOf("2026-11-01", 1000, "一台目"))
    lineOne.book.wrote()
    await until(async () => (await other.files())[FIXTURE_TRANSACTIONS]?.includes("一台目") === true)
    await other.write(entryOf("2026-11-02", 2000, "二台目"))
    lineOther.book.wrote()
    await until(async () => (await one.files())[FIXTURE_TRANSACTIONS]?.includes("二台目") === true)
    await until(async () => JSON.stringify(await one.files()) === JSON.stringify(await other.files()))
  }, 20_000)

  test("what the relay would not take for being sent too fast goes again a moment later, with nothing more written", async () => {
    const { one, other, lineOne } = await twoDevices()
    relayOf()?.refuseWith("rate-limited: slow down")
    await one.write(entryOf("2026-11-05", 500, "待たされた分"))
    lineOne.book.wrote()
    await until(() => one.last()?.type === "refused")
    relayOf()?.refuseWith(undefined)
    await until(async () => (await other.files())[FIXTURE_TRANSACTIONS]?.includes("待たされた分") === true, 25_000)
  }, 40_000)

  test("a relay that lost the line is given a base again by the owner's device as it catches up, and a device joins from it", async () => {
    const { one, code } = await twoDevices()
    await closeLines()
    relayOf()?.forgetEverything()
    await one.open()
    await until(() => relayOf()?.events().some((event) => event.kind === KIND.bookChange) === true)
    await until(() => relayOf()?.events().some((event) => event.kind === KIND.tip) === true)
    const third = deviceOn(relayOf()?.url ?? "", held.hledgers[2] as HledgerClient)
    const joined = await joinByCode(third.ports, code)
    expect(joined).toEqual(Ok({ type: "book", bookId: BOOK }))
    expect((await third.files())[FIXTURE_TRANSACTIONS]).toEqual((await one.files())[FIXTURE_TRANSACTIONS])
  }, 30_000)

  test("what both wrote apart is merged, and both come to the same book", async () => {
    const { one, other } = await twoDevices()
    await closeLines()
    await one.write(entryOf("2026-11-03", 1000, "一台目だけ"))
    await other.write(entryOf("2026-11-04", 2000, "二台目だけ"))
    await one.open()
    await other.open()
    await until(async () => (await one.files())[FIXTURE_TRANSACTIONS]?.includes("二台目だけ") === true && (await other.files())[FIXTURE_TRANSACTIONS]?.includes("一台目だけ") === true, 15_000)
    await until(async () => JSON.stringify(await one.files()) === JSON.stringify(await other.files()), 15_000)
    await until(() => one.last()?.type === "synced" && other.last()?.type === "synced")
  }, 30_000)

  test("what is kept of a change as the app is gone waits in the outbox with it, and reaches the other once it is open again", async () => {
    const { one, other, lineOne } = await twoDevices()
    const { queue, settle } = one.lines
    const gone = { it: false }
    const never = (): Promise<never> => new Promise(() => undefined)
    Object.assign(one.lines, {
      queue: never,
      settle: async (settled: Parameters<typeof settle>[0]) => {
        const kept = await settle(settled)
        gone.it = true
        return kept.ok ? never() : kept
      },
    })
    await one.write(entryOf("2026-11-07", 800, "閉じる間際"))
    lineOne.book.wrote()
    await until(() => gone.it)
    await closeLines()
    Object.assign(one.lines, { queue, settle })
    await one.open()
    await other.open()
    await until(async () => (await other.files())[FIXTURE_TRANSACTIONS]?.includes("閉じる間際") === true, 15_000)
  }, 40_000)

  test("a book written as what the other wrote is being brought in keeps no change of what came to nothing, and goes on reaching the other", async () => {
    const { one, other } = await twoDevices()
    await closeLines()
    await one.write(entryOf("2026-11-03", 1000, "一台目だけ"))
    await other.write(entryOf("2026-11-04", 2000, "二台目だけ"))
    const lineOther = await other.open()
    await until(() => (relayOf()?.events().filter((event) => event.kind === KIND.bookChange).length ?? 0) >= 2)
    expect(lineOther).toBeDefined()
    const fold = one.ports.session.fold
    const written = { it: false }
    Object.assign(one.ports.session, {
      fold: async (...given: Parameters<typeof fold>) => {
        if (!written.it) {
          written.it = true
          await one.write(entryOf("2026-11-05", 3000, "取り込みの最中"))
        }
        return fold(...given)
      },
    })
    await one.open()
    await until(async () => (await other.files())[FIXTURE_TRANSACTIONS]?.includes("取り込みの最中") === true, 15_000)
    await closeLines()
    const again = await one.open()
    await other.open()
    await until(() => one.last()?.type === "synced" && other.last()?.type === "synced")
    await one.write(entryOf("2026-11-06", 4000, "そのあと"))
    again.book.wrote()
    await until(async () => (await other.files())[FIXTURE_TRANSACTIONS]?.includes("そのあと") === true, 15_000)
    const changes = await one.lines.changes(BOOK)
    expect(changes.ok && lackedUnder(new Map(changes.value.map((each) => [each.id, each.change])))).toEqual([])
  }, 60_000)

  test("a change the relay never had is asked for by the device lacking it, and sent again by the one holding it, once", async () => {
    const { one, other, lineOne } = await twoDevices()
    const { publish } = lineOne.connection
    Object.assign(lineOne.connection, { publish: async () => Ok({ type: "kept" as const }) })
    await one.write(entryOf("2026-11-03", 1000, "届かなかった"))
    lineOne.book.wrote()
    await until(async () => ((changes) => changes.ok && changes.value.length === 2)(await one.lines.changes(BOOK)))
    await until(async () => ((outbox) => outbox.ok && outbox.value.length === 0)(await one.lines.outbox(BOOK)))
    Object.assign(lineOne.connection, { publish })
    relayOf()?.refuseKind(KIND.tip)
    await one.write(entryOf("2026-11-04", 2000, "その上に"))
    lineOne.book.wrote()
    await until(async () => ((changes) => changes.ok && lackedUnder(new Map(changes.value.map((each) => [each.id, each.change]))).length === 1)(await other.lines.changes(BOOK)))
    expect((await other.files())[FIXTURE_TRANSACTIONS]).not.toContain("その上に")
    await closeLines()
    relayOf()?.refuseKind(undefined)
    await one.open()
    await other.open()
    await until(async () => ((text) => text?.includes("届かなかった") === true && text.includes("その上に"))((await other.files())[FIXTURE_TRANSACTIONS]), 15_000)
    expect(await other.files()).toEqual(await one.files())
    await new Promise((resolve) => setTimeout(resolve, 1_500))
    const sentSoFar = relayOf()?.events().filter((event) => event.kind === KIND.bookChange).length
    await closeLines()
    await one.open()
    await other.open()
    await until(() => one.last()?.type === "synced" && other.last()?.type === "synced")
    await new Promise((resolve) => setTimeout(resolve, 1_500))
    expect(relayOf()?.events().filter((event) => event.kind === KIND.bookChange).length).toBe(sentSoFar)
  }, 60_000)

  test("a device that wrote on while it lacked a change takes everything once that is sent again, the merges made of both meanwhile with it", async () => {
    const { one, other, lineOne, lineOther } = await twoDevices()
    const { publish } = lineOne.connection
    Object.assign(lineOne.connection, { publish: async () => Ok({ type: "kept" as const }) })
    await one.write(entryOf("2026-11-03", 1000, "届かなかった"))
    lineOne.book.wrote()
    await until(async () => ((changes) => changes.ok && changes.value.length === 2)(await one.lines.changes(BOOK)))
    await until(async () => ((outbox) => outbox.ok && outbox.value.length === 0)(await one.lines.outbox(BOOK)))
    Object.assign(lineOne.connection, { publish })
    relayOf()?.refuseKind(KIND.tip)
    await one.write(entryOf("2026-11-04", 2000, "その上に"))
    lineOne.book.wrote()
    await until(async () => ((changes) => changes.ok && lackedUnder(new Map(changes.value.map((each) => [each.id, each.change]))).length === 1)(await other.lines.changes(BOOK)))
    await other.write(entryOf("2026-11-05", 3000, "欠けた側で"))
    lineOther.book.wrote()
    await until(async () => (await one.files())[FIXTURE_TRANSACTIONS]?.includes("欠けた側で") === true)
    await one.write(entryOf("2026-11-06", 4000, "合わせたあと"))
    lineOne.book.wrote()
    await until(async () => ((changes) => changes.ok && changes.value.some((each) => each.change.sort === "merge"))(await other.lines.changes(BOOK)))
    expect((await other.files())[FIXTURE_TRANSACTIONS]).not.toContain("合わせたあと")
    await closeLines()
    relayOf()?.refuseKind(undefined)
    await one.open()
    await other.open()
    await until(async () => ((text) => ["届かなかった", "その上に", "欠けた側で", "合わせたあと"].every((note) => text?.split(note).length === 2))((await other.files())[FIXTURE_TRANSACTIONS]), 15_000)
    expect(await other.files()).toEqual(await one.files())
  }, 60_000)

  test("a device never says it is synced while a change it needs has not come, and says so again once it has", async () => {
    const { one, other, lineOne } = await twoDevices()
    const { publish } = lineOne.connection
    Object.assign(lineOne.connection, { publish: async () => Ok({ type: "kept" as const }) })
    await one.write(entryOf("2026-11-03", 1000, "届かなかった"))
    lineOne.book.wrote()
    await until(async () => ((changes) => changes.ok && changes.value.length === 2)(await one.lines.changes(BOOK)))
    await until(async () => ((outbox) => outbox.ok && outbox.value.length === 0)(await one.lines.outbox(BOOK)))
    Object.assign(lineOne.connection, { publish })
    const before = other.standings.length
    await one.write(entryOf("2026-11-04", 2000, "その上に"))
    lineOne.book.wrote()
    await until(() => other.standings.slice(before).some((standing) => standing.type === "lacking"))
    expect(other.standings[before]?.type).toBe("lacking")
    await until(() => other.last()?.type === "synced" && one.last()?.type === "synced", 15_000)
    expect((await other.files())[FIXTURE_TRANSACTIONS]).toContain("その上に")
  }, 40_000)

  test("a device says it is sending for as long as the relay has not answered, not that it is synced", async () => {
    const { one, lineOne } = await twoDevices()
    Object.assign(lineOne.connection, { publish: () => new Promise(() => undefined) })
    await one.write(entryOf("2026-11-03", 1000, "返事待ち"))
    lineOne.book.wrote()
    await until(async () => ((outbox) => outbox.ok && outbox.value.length === 1)(await one.lines.outbox(BOOK)))
    await until(() => one.last()?.type === "sending")
  }, 20_000)

  test("a device that could not read its line through does not say it is synced, and reads it again by itself", async () => {
    const { one } = await twoDevices()
    await closeLines()
    const before = one.standings.length
    relayOf()?.leaveUnanswered(true)
    await one.open()
    await until(() => one.last()?.type === "unreachable", 25_000)
    expect(one.standings.slice(before).map((standing) => standing.type)).not.toContain("synced")
    relayOf()?.leaveUnanswered(false)
    await until(() => one.last()?.type === "synced", 25_000)
  }, 70_000)

  test("a write waits on no relay, however long it takes to answer what the line brought in", async () => {
    const { one, other, lineOne, lineOther } = await twoDevices()
    Object.assign(lineOne.connection, { publish: () => new Promise(() => undefined) })
    await one.write(entryOf("2026-11-01", 1000, "まだ送っていない"))
    await other.write(entryOf("2026-11-02", 2000, "届いた分"))
    lineOther.book.wrote()
    await until(async () => (await one.files())[FIXTURE_TRANSACTIONS]?.includes("届いた分") === true)
    const started = Date.now()
    await one.write(entryOf("2026-11-03", 3000, "待たされない"))
    expect(Date.now() - started).toBeLessThan(1_000)
    lineOne.book.wrote()
    await until(async () => ((shadow) => shadow.ok && shadow.value[FIXTURE_TRANSACTIONS]?.includes("待たされない") === true)(await one.lines.shadow(BOOK)), 6_000)
  }, 20_000)

  test("two devices writing over a slow relay come to one book, with nothing lost and nothing twice", async () => {
    const { one, other, lineOne, lineOther } = await twoDevices()
    ;[lineOne, lineOther].forEach(({ connection }) => {
      const publish = connection.publish
      Object.assign(connection, { publish: async (...given: Parameters<typeof publish>) => new Promise((resolve) => setTimeout(resolve, 700)).then(() => publish(...given)) })
    })
    const days = Array.from({ length: 6 }, (_, index) => `2026-11-${String(index + 10)}`)
    for (const day of days) {
      await one.write(entryOf(day, 1000, `一台目${day}`))
      lineOne.book.wrote()
      await new Promise((resolve) => setTimeout(resolve, 900))
      await other.write(entryOf(day, 2000, `二台目${day}`))
      lineOther.book.wrote()
      await new Promise((resolve) => setTimeout(resolve, 1_300))
    }
    const notes = days.flatMap((day) => [`一台目${day}`, `二台目${day}`])
    const whole = (text: string | undefined): boolean => notes.every((note) => text?.split(note).length === 2)
    await until(async () => whole((await one.files())[FIXTURE_TRANSACTIONS]) && whole((await other.files())[FIXTURE_TRANSACTIONS]), 30_000)
    await until(() => one.last()?.type === "synced" && other.last()?.type === "synced", 15_000)
    expect(await one.files()).toEqual(await other.files())
    const changes = await Promise.all([one.lines.changes(BOOK), other.lines.changes(BOOK)])
    expect(changes.map((held) => held.ok && lackedUnder(new Map(held.value.map((each) => [each.id, each.change]))))).toEqual([[], []])
  }, 90_000)

  test("a line opened anew is not said to be synced until it was read again, and reads what came meanwhile", async () => {
    const { one, other, lineOne, lineOther } = await twoDevices()
    relayOf()?.leaveUnanswered(true)
    const before = other.standings.length
    lineOther.connection.pause()
    lineOther.connection.reopen()
    await until(() => lineOther.connection.state().type === "open")
    await one.write(entryOf("2026-11-03", 1000, "つなぎ直しの間"))
    lineOne.book.wrote()
    await until(() => relayOf()?.events().filter((event) => event.kind === KIND.bookChange).length === 2)
    expect(other.standings.slice(before).map((standing) => standing.type)).not.toContain("synced")
    relayOf()?.leaveUnanswered(false)
    lineOther.connection.pause()
    lineOther.connection.reopen()
    await until(() => other.last()?.type === "synced")
    await until(async () => (await other.files())[FIXTURE_TRANSACTIONS]?.includes("つなぎ直しの間") === true)
  }, 30_000)

  test("one line rewritten two ways waits on a person, and their choice reaches the other", async () => {
    const { one, other } = await twoDevices((files) => ({ ...files, [FIXTURE_TRANSACTIONS]: appendEntry(files[FIXTURE_TRANSACTIONS] ?? "", entryOf("2026-11-05", 500, "直す前")) }))
    await closeLines()
    await one.rewrite("直す前", "一台目で直した")
    await other.rewrite("直す前", "二台目で直した")
    const [again, otherAgain] = [await one.open(), await other.open()]
    await until(() => one.last()?.type === "conflict" && other.last()?.type === "conflict", 15_000)
    const standing = one.last()
    if (standing?.type !== "conflict") throw new Error("expected a conflict")
    const settled = await again.book.settle({ ...standing.conflict.merged, ...Object.fromEntries(Object.entries(standing.conflict.ours).filter(([path]) => standing.conflict.merged[path] === undefined)) })
    expect(settled.ok).toBe(true)
    await until(async () => (await other.files())[FIXTURE_TRANSACTIONS]?.includes("一台目で直した") === true, 15_000)
    await until(() => other.last()?.type === "synced" && one.last()?.type === "synced", 15_000)
    expect((await other.files())[FIXTURE_TRANSACTIONS]).not.toContain("二台目で直した")
    expect(otherAgain).toBeDefined()
  }, 30_000)

  test("a book too large for one seal goes in parts", async () => {
    const noise = Array.from({ length: 4000 }, (_, index) => `; ${index} ${crypto.randomUUID()} ${crypto.randomUUID()}`).join("\n")
    const { one, other } = await twoDevices((files) => ({ ...files, [BOOK_FILES.accounts]: `${files[BOOK_FILES.accounts] ?? ""}\n${noise}\n` }))
    expect(await other.files()).toEqual(await one.files())
    expect(relayOf()?.events().filter((event) => event.kind === 4738).length).toBeGreaterThan(4)
  }, 30_000)

  test("the relay holds nothing of the book that can be read", async () => {
    const { one, lineOne } = await twoDevices((files) => ({ ...files, [BOOK_FILES.main]: `${files[BOOK_FILES.main] ?? ""}\n; ${MARKER}\n` }))
    await one.write(entryOf("2026-11-06", 700, MARKER))
    lineOne.book.wrote()
    await until(() => (relayOf()?.events().length ?? 0) >= 4)
    const everything = JSON.stringify(relayOf()?.events())
    expect(everything).not.toContain(MARKER)
    expect(everything).not.toContain("ネルフ")
    expect(everything).not.toContain(BOOK)
    expect(relayOf()?.events().every((event) => event.tags.every((tag) => ["v", "d"].includes(tag[0] ?? "")))).toBe(true)
  }, 20_000)

  test("a code read twice, or a book already here, is refused, and a stopped device lets its line go", async () => {
    const { other, code } = await twoDevices()
    expect(await joinByCode(other.ports, code)).toEqual({ ok: false, error: { type: "book-here" } })
    expect(await joinByCode(other.ports, "p-lens-sync:1:x")).toEqual({ ok: false, error: { type: "not-a-code" } })
    expect((await stopSync(other.ports, BOOK)).ok).toBe(true)
    expect(await other.lines.links()).toEqual(Ok([]))
    expect(joinedId(await other.session.books())).toEqual([BOOK])
  }, 20_000)
})

const joinedId = (books: Awaited<ReturnType<BookSession["books"]>>): readonly BookId[] => (books.ok ? books.value.map((book) => book.id) : [])
