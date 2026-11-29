import { describe, expect, test } from "bun:test"

import { loadActivity } from "../../src/application/activity"
import { createBookSession } from "../../src/application/book-session"
import { loadParlorNote, setParlorNote } from "../../src/application/parlor-note"
import type { BookId, MemberId } from "../../src/core/book/book"
import { mergeStates } from "../../src/crossing/core/book/merge"
import { withParlorNote } from "../../src/core/book/settings"
import { createMemoryHistory } from "../../src/history/adapters/memory-history"
import { ME, fixtureBook, inProcessHledger, memoryStorage } from "../support/in-process"

const BOOK = "mine" as BookId
const PARLOR = "ルパン横浜店"

const setUp = async () => {
  const storage = memoryStorage()
  const history = createMemoryHistory(() => crypto.randomUUID())
  const session = createBookSession({ hledger: await inProcessHledger(), storage, history, clock: () => new Date("2026-11-29T12:00:00+09:00"), newId: () => crypto.randomUUID(), member: ME })
  await session.createBook(await fixtureBook("basic-play", { id: BOOK, members: [{ id: ME, displayName: "me", role: "owner" }] }))
  return { session, history }
}

describe("what the owner notes of a parlor", () => {
  test("is kept in the book once, read back by its owner alone, and said nowhere in the activity", async () => {
    const { session, history } = await setUp()
    expect(await loadParlorNote(session, BOOK, ME, PARLOR)).toEqual({ ok: true, value: { type: "own", text: "" } })
    expect(await setParlorNote(session, BOOK, PARLOR, " \n")).toEqual({ ok: true, value: "unchanged" })
    expect(await setParlorNote(session, BOOK, PARLOR, "0123\n半年")).toEqual({ ok: true, value: "written" })
    expect(await setParlorNote(session, BOOK, PARLOR, "0123\n半年\n")).toEqual({ ok: true, value: "unchanged" })
    expect(await loadParlorNote(session, BOOK, ME, PARLOR)).toEqual({ ok: true, value: { type: "own", text: "0123\n半年" } })
    expect(await loadParlorNote(session, BOOK, "someone" as MemberId, PARLOR)).toEqual({ ok: true, value: { type: "others" } })
    const activity = await loadActivity(session, history, BOOK)
    expect(activity.ok && activity.value.lines.some((line) => line.did === "parlor-note-set")).toBe(false)
    expect(await setParlorNote(session, BOOK, PARLOR, "")).toEqual({ ok: true, value: "written" })
    expect(await loadParlorNote(session, BOOK, ME, PARLOR)).toEqual({ ok: true, value: { type: "own", text: "" } })
  })

  test("of two parlors, set on two devices, merge by themselves", () => {
    const noted = (parlor: string): string => ((made) => (made.ok ? made.value : ""))(withParlorNote('{"order":1}', parlor, parlor))
    const merged = mergeStates({ "settings.json": '{\n  "order": 1\n}\n' }, { "settings.json": noted("ア店") }, { "settings.json": noted("イ店") })
    expect(merged.ok && JSON.parse(merged.value["settings.json"] ?? "")).toEqual({ order: 1, "parlor-note:ア店": "ア店", "parlor-note:イ店": "イ店" })
  })
})
