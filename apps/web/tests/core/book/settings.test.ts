import { describe, expect, test } from "bun:test"

import { BOOK_SETTINGS_FILE, bookSettingsOf, withInferenceTerms, withParlorNote } from "../../../src/core/book/settings"

describe("a book's settings", () => {
  const unreadable = { ok: false, error: { type: "settings-unreadable" } } as const

  test("are a file of the book's, saying nothing where there is none or it is empty, and two run together as the later says", () => {
    const nothing = { ok: true, value: { inferenceTerms: {}, parlorNotes: {} } } as const
    expect(BOOK_SETTINGS_FILE).toBe("settings.json")
    expect(bookSettingsOf(undefined)).toEqual(nothing)
    expect(bookSettingsOf("")).toEqual(nothing)
    expect(bookSettingsOf('{\n  "parlor-note:ア店": "1"\n}\n{\n  "parlor-note:ア店": "2"\n}\n')).toEqual({ ok: true, value: { inferenceTerms: {}, parlorNotes: { ア店: "2" } } })
  })

  test("do not read where the file is no object, and pass over what is no longer, or not yet, read", () => {
    expect(bookSettingsOf("{{")).toEqual(unreadable)
    expect(bookSettingsOf('{"folder":"勝負用",}')).toEqual(unreadable)
    expect(bookSettingsOf("[1]")).toEqual(unreadable)
    expect(bookSettingsOf('{"order":"1","businessDayTurn":10,"presses":[],"recentlyPlayed":1,"folder":"勝負用"}')).toEqual({ ok: true, value: { inferenceTerms: {}, parlorNotes: {} } })
  })

  test("are written a field to a line, keeping what this version does not read, and never over a file that does not read", () => {
    expect(withParlorNote(undefined, "ア店", "x")).toEqual({ ok: true, value: '{\n  "parlor-note:ア店": "x"\n}\n' })
    expect(withParlorNote('{"folder":"勝負用"}', "ア店", "x")).toEqual({ ok: true, value: '{\n  "folder": "勝負用",\n  "parlor-note:ア店": "x"\n}\n' })
    expect(withInferenceTerms("[1]", "pachinko", { rentedPerThousand: 250, exchangedPerHundred: 28 })).toEqual(unreadable)
  })

  test("keep the terms a tally typed in by hand was weighed on, one for each game, one game written without touching the other", () => {
    const first = withInferenceTerms('{"order":3}', "pachinko", { rentedPerThousand: 240, exchangedPerHundred: 27.5 })
    expect(first).toEqual({ ok: true, value: '{\n  "order": 3,\n  "inferenceTerms": {\n    "pachinko": {\n      "rentedPerThousand": 240,\n      "exchangedPerHundred": 27.5\n    }\n  }\n}\n' })
    const second = first.ok ? withInferenceTerms(first.value, "pachislot", { rentedPerThousand: 47, exchangedPerHundred: 5.6 }) : first
    const third = second.ok ? withInferenceTerms(second.value, "pachinko", { rentedPerThousand: 250, exchangedPerHundred: 28 }) : second
    expect(third.ok && bookSettingsOf(third.value)).toEqual({ ok: true, value: { inferenceTerms: { pachinko: { rentedPerThousand: 250, exchangedPerHundred: 28 }, pachislot: { rentedPerThousand: 47, exchangedPerHundred: 5.6 } }, parlorNotes: {} } })
    expect(bookSettingsOf('{"inferenceTerms":{"mahjong":{"rentedPerThousand":1}}}')).toEqual({ ok: true, value: { inferenceTerms: {}, parlorNotes: {} } })
    expect(withInferenceTerms('{"inferenceTerms":{"mahjong":1}}', "pachislot", { rentedPerThousand: 46, exchangedPerHundred: 5.1 })).toEqual({ ok: true, value: '{\n  "inferenceTerms": {\n    "mahjong": 1,\n    "pachislot": {\n      "rentedPerThousand": 46,\n      "exchangedPerHundred": 5.1\n    }\n  }\n}\n' })
    expect(bookSettingsOf('{"inferenceTerms":{"pachinko":{"rentedPerThousand":0,"exchangedPerHundred":28}}}')).toEqual(unreadable)
    expect(bookSettingsOf('{"inferenceTerms":{"pachinko":{"rentedPerThousand":250.5,"exchangedPerHundred":28}}}')).toEqual(unreadable)
    expect(bookSettingsOf('{"inferenceTerms":{"pachislot":{"rentedPerThousand":46,"exchangedPerHundred":"5.1"}}}')).toEqual(unreadable)
    expect(bookSettingsOf('{"inferenceTerms":{"pachislot":{"rentedPerThousand":46}}}')).toEqual(unreadable)
    expect(bookSettingsOf('{"inferenceTerms":[1]}')).toEqual(unreadable)
    expect(withInferenceTerms('{"inferenceTerms":{"pachinko":1}}', "pachislot", { rentedPerThousand: 46, exchangedPerHundred: 5.1 })).toEqual(unreadable)
  })

  test("keep what is noted of each parlor in a field of its own, a blank note taking its field away", () => {
    const first = withParlorNote('{"order":3}', "ルパン横浜店", "0123\n半年\n")
    expect(first).toEqual({ ok: true, value: '{\n  "order": 3,\n  "parlor-note:ルパン横浜店": "0123\\n半年"\n}\n' })
    const second = first.ok ? withParlorNote(first.value, "バキ渋谷店", "500玉まで") : first
    expect(second.ok && bookSettingsOf(second.value)).toEqual({ ok: true, value: { inferenceTerms: {}, parlorNotes: { ルパン横浜店: "0123\n半年", バキ渋谷店: "500玉まで" } } })
    expect(second.ok && withParlorNote(second.value, "ルパン横浜店", " \n")).toEqual({ ok: true, value: '{\n  "order": 3,\n  "parlor-note:バキ渋谷店": "500玉まで"\n}\n' })
    expect(withParlorNote(undefined, "ルパン横浜店", "")).toEqual({ ok: true, value: "{}\n" })
    expect(bookSettingsOf('{"parlor-note:ルパン横浜店":1}')).toEqual(unreadable)
    expect(withParlorNote('{"parlor-note:ルパン横浜店":1}', "ルパン横浜店", "x")).toEqual(unreadable)
    expect(withParlorNote("{{", "ルパン横浜店", "x")).toEqual(unreadable)
  })
})
