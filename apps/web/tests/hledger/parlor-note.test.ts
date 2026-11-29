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
const VIEWER = "viewer" as MemberId
const EDITOR = "editor" as MemberId
const PARLOR = "ルパン横浜店"

const setUp = async () => {
  const storage = memoryStorage()
  const history = createMemoryHistory(() => crypto.randomUUID())
  const session = createBookSession({ hledger: await inProcessHledger(), storage, history, clock: () => new Date("2026-11-29T12:00:00+09:00"), newId: () => crypto.randomUUID(), member: ME })
  await session.createBook(await fixtureBook("basic-play", { id: BOOK, members: [{ id: ME, displayName: "me", role: "owner" }, { id: EDITOR, displayName: "editor", role: "editor" }, { id: VIEWER, displayName: "viewer", role: "viewer" }] }))
  return { session, history }
}

describe("what a book notes of a parlor", () => {
  test("is kept in the book once, read by everyone who may read it and written by who may write, and said nowhere in the activity", async () => {
    const { session, history } = await setUp()
    expect(await loadParlorNote(session, BOOK, ME, PARLOR)).toEqual({ ok: true, value: { text: "", access: "write" } })
    expect(await setParlorNote(session, BOOK, PARLOR, " \n")).toEqual({ ok: true, value: "unchanged" })
    expect(await setParlorNote(session, BOOK, PARLOR, "0123\n半年")).toEqual({ ok: true, value: "written" })
    expect(await setParlorNote(session, BOOK, PARLOR, "0123\n半年\n")).toEqual({ ok: true, value: "unchanged" })
    expect(await loadParlorNote(session, BOOK, ME, PARLOR)).toEqual({ ok: true, value: { text: "0123\n半年", access: "write" } })
    expect(await loadParlorNote(session, BOOK, VIEWER, PARLOR)).toEqual({ ok: true, value: { text: "0123\n半年", access: "read" } })
    expect(await loadParlorNote(session, BOOK, EDITOR, PARLOR)).toEqual({ ok: true, value: { text: "0123\n半年", access: "write" } })
    const activity = await loadActivity(session, history, BOOK)
    expect(activity.ok && activity.value.lines.some((line) => line.did === "parlor-note-set")).toBe(false)
    expect(await setParlorNote(session, BOOK, PARLOR, "")).toEqual({ ok: true, value: "written" })
    expect(await loadParlorNote(session, BOOK, ME, PARLOR)).toEqual({ ok: true, value: { text: "", access: "write" } })
  })

  test("of two parlors, set on two devices, merge by themselves", () => {
    const noted = (parlor: string): string => ((made) => (made.ok ? made.value : ""))(withParlorNote('{"folder":1}', parlor, parlor))
    const merged = mergeStates({ "settings.json": '{\n  "folder": 1\n}\n' }, { "settings.json": noted("ア店") }, { "settings.json": noted("イ店") })
    expect(merged.ok && JSON.parse(merged.value["settings.json"] ?? "")).toEqual({ folder: 1, "parlor-note:ア店": "ア店", "parlor-note:イ店": "イ店" })
  })
})
