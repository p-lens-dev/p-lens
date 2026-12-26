import { describe, expect, test } from "bun:test"

import type { NormalizedSpecDto } from "@p-lens/contracts/pachislot"

import { readAtReadingForm } from "../../../src/ui/features/pachislot/live/at-reading-form"
import { atResultLine, awaitsAtResult, EMPTY_AT_RESULT, endingOfValue, endingValueOf, readAtResultForm } from "../../../src/ui/features/pachislot/live/at-result-form"
import { readReadingForm } from "../../../src/ui/features/pachislot/live/reading-form"
import { atCeilingName, missedName, sinceAtName, triggerWordsOf, typedSinceName } from "../../../src/ui/wording/pachislot/trigger"
import { readSeat, seatLineOf } from "../../../src/ui/features/pachislot/start/seat-form"

/** An AT machine won outright, with nothing short of the AT starting its counter again. */
const AT_MACHINE: NormalizedSpecDto = { schemaVersion: 0, bet: 3, tables: [], atRules: { base: 40, at: "at", modes: [{ id: "at" }] } }

/** An AT machine a CZ brings, whose bonus that misses the AT starts play again, with an AT間天井 counted across those bonuses. */
const RESTARTING: NormalizedSpecDto = { ...AT_MACHINE, atRules: { base: 40, at: "at", trigger: "cz", modes: [{ id: "cz" }], bonusMiss: "restarts", ceilingAcrossBonuses: 1600 } }

/** An AT machine a bonus brings at a share, the bonus counted as a miss where it does not. */
const BONUS_TRIGGERED: NormalizedSpecDto = { ...AT_MACHINE, atRules: { base: 40, at: "at", trigger: "bonus", modes: [{ id: "bonus" }], triggerIsBonus: true } }

describe("a bonus that missed the AT", () => {
  const paid = { ...AT_MACHINE, atRules: { base: 40, at: "at", trigger: "bonus", modes: [{ id: "bonus" }], triggerPayout: { medals: 113 } } }

  test("is counted as missed where the bonus is the trigger, and starts play again where the machine says so", () => {
    expect(triggerWordsOf(paid)).toEqual({ name: "ボーナス", missed: "ATなしボーナス", bonusMissed: undefined })
    expect(triggerWordsOf({ ...paid, atRules: { ...paid.atRules, bonusMiss: "restarts" } })).toEqual({ name: "ボーナス", missed: undefined, bonusMissed: "ATなしボーナス" })
  })

  test("goes by its name in a log that kept it as a trigger missed", () => {
    const restarting = triggerWordsOf({ ...paid, atRules: { ...paid.atRules, bonusMiss: "restarts" } })
    expect(missedName("cz-missed", restarting)).toBe("ATなしボーナス")
    expect(missedName("cz-missed", undefined)).toBe("CZ失敗")
  })

  test("names the field the games are typed in by what they are counted from", () => {
    expect([typedSinceName(true), typedSinceName(false)]).toEqual(["ボ・AT間", "AT間"])
  })
})

describe("what the games since the last AT are called", () => {
  test("since the AT, where no bonus starts them again", () => {
    expect(sinceAtName(AT_MACHINE)).toBe("AT間")
    expect(sinceAtName(BONUS_TRIGGERED)).toBe("AT間")
  })

  test("since the bonus or the AT, where a bonus that misses the AT starts them again", () => {
    expect(sinceAtName(RESTARTING)).toBe("ボーナス・AT間")
  })

  test("its ceiling goes by the same name, except one counted from the AT across those bonuses", () => {
    expect(atCeilingName(AT_MACHINE)).toBe("AT間天井")
    expect(atCeilingName({ ...AT_MACHINE, atRules: { base: 40, at: "at", trigger: "cz", modes: [{ id: "cz", atCeiling: 999 }], bonusMiss: "restarts" } })).toBe("ボーナス・AT間天井")
    expect(atCeilingName(RESTARTING)).toBe("AT間天井")
  })
})

describe("the seat's data counter as typed", () => {
  test("empty is a fresh cabinet: no games, no bonuses", () => {
    expect(readSeat({ total: "", bonuses: {}, sinceBonus: "", sinceCz: "", misses: "", held: "", atToBonus: "", mode: "" }, ["big", "reg"], undefined)).toEqual({
      ok: true,
      value: { total: 0, sinceBonus: 0, sinceCz: undefined, misses: 0, held: undefined, atToBonus: undefined, mode: undefined, bonuses: { big: 0, reg: 0 } },
    })
  })

  test("reads the day's games and each bonus, commas and wide digits and all", () => {
    expect(readSeat({ total: "２,４００", bonuses: { big: "9", reg: "7" }, sinceBonus: "120", sinceCz: "", misses: "", held: "", atToBonus: "", mode: "" }, ["big", "reg"], undefined)).toEqual({
      ok: true,
      value: { total: 2400, sinceBonus: 120, sinceCz: undefined, misses: 0, held: undefined, atToBonus: undefined, mode: undefined, bonuses: { big: 9, reg: 7 } },
    })
  })

  test("a bonus left empty on a counter that has played games is asked for, and a count that is not one is refused", () => {
    expect(readSeat({ total: "2400", bonuses: { big: "9" }, sinceBonus: "x", sinceCz: "", misses: "", held: "", atToBonus: "", mode: "" }, ["big", "reg"], undefined)).toEqual({
      ok: false,
      error: [
        { field: "sinceBonus", reason: "not-a-count" },
        { field: { bonus: "reg" }, reason: "required" },
      ],
    })
  })

  test("on an AT machine a CZ brings, the games since the CZ are none when empty, and the misses a count", () => {
    expect(readSeat({ total: "", bonuses: {}, sinceBonus: "300", sinceCz: "４０", misses: "2", held: "", atToBonus: "", mode: "" }, [], undefined)).toEqual({
      ok: true,
      value: { total: 0, sinceBonus: 300, sinceCz: 40, misses: 2, held: undefined, atToBonus: undefined, mode: undefined, bonuses: {} },
    })
    expect(readSeat({ total: "", bonuses: {}, sinceBonus: "300", sinceCz: "x", misses: "-1", held: "", atToBonus: "", mode: "" }, [], undefined)).toEqual({
      ok: false,
      error: [
        { field: "sinceCz", reason: "not-a-count" },
        { field: "misses", reason: "not-a-count" },
      ],
    })
  })

  test("the mode play is in is none when unknown, and written on the seat's line where said", () => {
    const read = readSeat({ total: "", bonuses: {}, sinceBonus: "250", sinceCz: "", misses: "", held: "", atToBonus: "", mode: "mode-299" }, [], undefined)
    expect(read.ok && read.value.mode).toBe("mode-299")
    expect(read.ok ? seatLineOf(AT_MACHINE, read.value, "unknown", "2026-10-18T12:00:00.000Z").counter : undefined).toEqual({ spins: 250, mode: "mode-299" })
    const unknown = readSeat({ total: "", bonuses: {}, sinceBonus: "250", sinceCz: "", misses: "", held: "", atToBonus: "", mode: "" }, [], undefined)
    expect(unknown.ok && unknown.value.mode).toBeUndefined()
  })

  test("where a bonus that misses the AT starts play again, the games from the AT to it count only across bonuses, and are none when empty", () => {
    const read = readSeat({ total: "", bonuses: {}, sinceBonus: "120", sinceCz: "", misses: "", held: "", atToBonus: "９３０", mode: "" }, [], RESTARTING)
    expect(read).toEqual({ ok: true, value: { total: 0, sinceBonus: 120, sinceCz: undefined, misses: 0, held: undefined, atToBonus: 930, mode: undefined, bonuses: {} } })
    expect(read.ok ? seatLineOf(RESTARTING, read.value, "unknown", "2026-10-05T12:00:00.000Z").counter : undefined).toEqual({ spins: 120, sinceAtAcrossBonuses: 1050 })
    const none = readSeat({ total: "", bonuses: {}, sinceBonus: "120", sinceCz: "", misses: "", held: "", atToBonus: "", mode: "" }, [], RESTARTING)
    expect(none.ok ? seatLineOf(RESTARTING, none.value, "unknown", "2026-10-05T12:00:00.000Z").counter : undefined).toEqual({ spins: 120 })
    expect(readSeat({ total: "", bonuses: {}, sinceBonus: "120", sinceCz: "", misses: "", held: "", atToBonus: "x", mode: "" }, [], RESTARTING)).toEqual({
      ok: false,
      error: [{ field: "atToBonus", reason: "not-a-count" }],
    })
  })

  test("where the bonus that brings the AT may miss it, the counter is the games since it, and those from the AT to it add to the games since the AT", () => {
    const read = readSeat({ total: "", bonuses: {}, sinceBonus: "200", sinceCz: "", misses: "1", held: "", atToBonus: "300", mode: "" }, [], BONUS_TRIGGERED)
    expect(read.ok ? seatLineOf(BONUS_TRIGGERED, read.value, "unknown", "2026-12-17T12:00:00.000Z").counter : undefined).toEqual({ spins: 500, sinceCz: 200, misses: 1 })
    const none = readSeat({ total: "", bonuses: {}, sinceBonus: "200", sinceCz: "", misses: "", held: "", atToBonus: "", mode: "" }, [], BONUS_TRIGGERED)
    expect(none.ok ? seatLineOf(BONUS_TRIGGERED, none.value, "unknown", "2026-12-17T12:00:00.000Z").counter : undefined).toEqual({ spins: 200 })
    expect(readSeat({ total: "", bonuses: {}, sinceBonus: "200", sinceCz: "", misses: "", held: "", atToBonus: "300", mode: "" }, [], BONUS_TRIGGERED)).toEqual({
      ok: false,
      error: [{ field: "atToBonus", reason: "no-misses" }],
    })
  })
})

describe("an AT machine's counter reading as typed", () => {
  test("needs the games since the last AT; an outlay left empty was not read", () => {
    expect(readAtReadingForm({ sinceAt: "１,２００", outlay: "", replay: "", held: "", heldCarried: false, handed: "", handing: "received" })).toEqual({ ok: true, value: { sinceAt: 1200, outlay: undefined, replay: undefined, held: undefined, handed: 0 } })
    expect(readAtReadingForm({ sinceAt: "", outlay: "3千", replay: "", held: "", heldCarried: false, handed: "", handing: "received" })).toEqual({
      ok: false,
      error: [
        { field: "sinceAt", reason: "required" },
        { field: "outlay", reason: "not-a-count" },
      ],
    })
  })
})

describe("a pachislot counter reading as typed", () => {
  test("needs the day's games; a bonus left empty is as the log knows it, an outlay left empty was not read", () => {
    expect(readReadingForm({ total: "2650", bonuses: { big: "10" }, outlay: "", replay: "", held: "", heldCarried: false, handed: "", handing: "received" }, { big: 9, reg: 7 }, ["big", "reg"])).toEqual({
      ok: true,
      value: { total: 2650, outlay: undefined, replay: undefined, held: undefined, handed: 0, bonuses: { big: 10, reg: 7 } },
    })
  })

  test("says every field it cannot read", () => {
    expect(readReadingForm({ total: "", bonuses: { reg: "1.5" }, outlay: "千円", replay: "", held: "", heldCarried: false, handed: "", handing: "received" }, {}, ["big", "reg"])).toEqual({
      ok: false,
      error: [
        { field: "total", reason: "required" },
        { field: "outlay", reason: "not-a-count" },
        { field: { bonus: "reg" }, reason: "not-a-count" },
      ],
    })
  })
})

describe("an AT's result as typed when it ends", () => {
  test("only what was said is kept, and a count that is not one is refused", () => {
    expect(readAtResultForm(EMPTY_AT_RESULT)).toEqual({ ok: true, value: { kind: "at-ended" } })
    expect(readAtResultForm({ completion: "short", sets: "４", medals: "1,200", ending: undefined })).toEqual({
      ok: true,
      value: { kind: "at-ended", completed: false, sets: 4, medals: 1200 },
    })
    expect(readAtResultForm({ completion: "completed", sets: "x", medals: "2400枚", ending: undefined })).toEqual({
      ok: false,
      error: [
        { field: "sets", reason: "not-a-count" },
        { field: "medals", reason: "not-a-count" },
      ],
    })
  })

  test("how it ended is kept by the ending's id where said, the toggle telling an ending from none", () => {
    expect(readAtResultForm({ ...EMPTY_AT_RESULT, ending: "through" })).toEqual({ ok: true, value: { kind: "at-ended", ending: "through" } })
    expect(endingOfValue(endingValueOf("through"))).toBe("through")
    expect(endingOfValue(endingValueOf(undefined))).toBeUndefined()
    expect(endingOfValue(endingValueOf("unsaid"))).toBe("unsaid")
  })

  test("is written on the games the AT was won on, and only after one", () => {
    const at = "2026-10-05T12:00:00.000Z"
    const won = [{ spins: 0 }, { spins: 120, event: { kind: "jackpot" as const } }]
    expect(awaitsAtResult(won)).toBe(true)
    expect(atResultLine(won, { kind: "at-ended", completed: true }, at)).toEqual({
      ok: true,
      value: [{ spins: 120, at, event: { kind: "at-ended", completed: true } }],
    })
    expect(awaitsAtResult([...won, { spins: 120, event: { kind: "at-ended" as const } }])).toBe(false)
    expect(atResultLine([{ spins: 0 }], { kind: "at-ended" }, at)).toEqual({ ok: false, error: "no-at" })
  })
})
