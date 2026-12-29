import { describe, expect, test } from "bun:test"

import type { IsoDate } from "../../src/core/calendar/calendar"
import type { ReportedRates } from "../../src/core/parlor/reported-rates"
import type { SharedParlorId } from "../../src/core/parlor/shared"
import type { PlayId } from "../../src/core/play/play"
import * as Pachinko from "../../src/core/pachinko"
import * as Pachislot from "../../src/core/pachislot"
import { inferredStanding, withInferred } from "../../src/core/tally/inferred"
import type { YenTally } from "../../src/core/tally/tally"
import { atToldOf, emptyYenTallyForm, medalTermsFormOf, pachislotToldOf, readMedalTerms, readWeighingTerms, termsAsOpened, termsTypedOf, termsTypedOver, withDayParlor, withLastTerms, withReportedRates, yenTallyFormOf, HOUR_CHOICES, hoursOfMinutes, MINUTE_CHOICES, minutesToldIn, readYenTallyForm, resultOfYenTally, savingsLeftOver, cameOfNothing } from "../../src/ui/features/record-tally/yen-tally-form"
import { MALEHAN, dec } from "../support/values"

const ID = "new" as PlayId

describe("the tally form", () => {
  test("reads what went in, what came back and a theoretical value, with no parlor named", () => {
    const form = { ...emptyYenTallyForm("2026-10-04", {}), machine: "e風の剣豪", outlay: "12,000", takings: "３０００", theoreticalValue: "8000" }
    expect(readYenTallyForm(form, [MALEHAN], () => ID)).toEqual({
      ok: true,
      value: {
        id: ID,
        date: "2026-10-04" as never,
        parlor: undefined,
        gameKind: "pachinko",
        machine: "e風の剣豪",
        cabinetNumber: undefined,
        outlay: dec("12000"),
        takings: dec("3000"),
        settlement: { type: "cash-and-prizes" },
        theoreticalValue: dec("8000"), told: undefined,
      },
    })
  })

  test("reads a tally typed by hand as settled in cash and prizes, and one set right as it was settled", () => {
    const typed = { ...emptyYenTallyForm("2026-10-04", {}), parlorKey: "listed:malehan-tokyokoukoku", outlay: "1500" }
    const kept = { ...typed, parlorKey: "", settlement: { type: "off-book-savings" as const, cash: dec("1000") } }
    const settled = (form: typeof typed): unknown => ((read) => (read.ok ? read.value.settlement : undefined))(readYenTallyForm(form, [MALEHAN], () => ID))
    expect(settled(typed)).toEqual({ type: "cash-and-prizes" })
    expect(settled(kept)).toEqual({ type: "off-book-savings", cash: dec("1000") })
  })

  test("leaves the theoretical value out when empty, takes nothing back where no takings are typed, and names the parlor chosen", () => {
    const form = { ...emptyYenTallyForm("2026-10-04", {}), parlorKey: "listed:malehan-tokyokoukoku", machine: "流星", outlay: "0" }
    const read = readYenTallyForm(form, [MALEHAN], () => ID)
    expect(read.ok && [read.value.parlor, read.value.outlay, read.value.takings, read.value.theoreticalValue]).toEqual([MALEHAN, dec("0"), dec("0"), undefined])
  })

  test("comes to the takings less the outlay, and to nothing said while either does not read", () => {
    const empty = emptyYenTallyForm("2026-10-04", {})
    expect(resultOfYenTally({ ...empty, outlay: "12,000", takings: "3000" })).toEqual(dec("-9000"))
    expect(resultOfYenTally({ ...empty, outlay: "5000", takings: "" })).toEqual(dec("-5000"))
    expect(resultOfYenTally({ ...empty, outlay: "", takings: "3000" })).toBeUndefined()
    expect(resultOfYenTally({ ...empty, outlay: "5000", takings: "x" })).toBeUndefined()
  })

  test("counts the savings typed beside the two sides at the exchange the terms say, and nothing while they do not read", () => {
    const empty = { ...emptyYenTallyForm("2026-10-04", {}), weighingTerms: { rentedPerThousand: "250", exchangedPerHundred: "28" } }
    expect(resultOfYenTally({ ...empty, outlay: "10000", takings: "3000", savingsDrawn: "500", savingsChange: "1,200" })).toEqual(dec("-4499.9997"))
    expect(resultOfYenTally({ ...empty, outlay: "10000", takings: "3000", savingsDrawn: "", savingsChange: undefined })).toEqual(dec("-7000"))
    expect(resultOfYenTally({ ...empty, outlay: "10000", takings: "8000", savingsDrawn: "500", savingsChange: "-1000" })).toEqual(dec("-7357.1435"))
    expect(resultOfYenTally({ ...empty, outlay: "10000", savingsDrawn: "1.5" })).toBeUndefined()
    expect(resultOfYenTally({ ...empty, outlay: "10000", savingsDrawn: "500", weighingTerms: { rentedPerThousand: "250", exchangedPerHundred: "" } })).toBeUndefined()
  })

  test("tells of savings the day's other tallies left that the tally typed has not taken back, and of something come back of nothing", () => {
    const empty = { ...emptyYenTallyForm("2026-10-04", {}), weighingTerms: { rentedPerThousand: "250", exchangedPerHundred: "28" } }
    expect(savingsLeftOver(empty, dec("3400"), true)).toEqual(dec("3400"))
    expect(savingsLeftOver({ ...empty, savingsChange: "-1000" }, dec("3400"), true)).toEqual(dec("3400"))
    expect(savingsLeftOver({ ...empty, savingsChange: "-3400" }, dec("3400"), true)).toBeUndefined()
    expect(savingsLeftOver({ ...empty, savingsDrawn: "3400" }, dec("3400"), true)).toBeUndefined()
    expect(savingsLeftOver(empty, dec("0"), true)).toBeUndefined()
    expect(savingsLeftOver(empty, dec("10000.0012"), false)).toEqual(dec("2800"))
    expect(savingsLeftOver({ ...empty, savingsChange: "-2800" }, dec("10000.0012"), false)).toBeUndefined()
    expect(savingsLeftOver({ ...empty, weighingTerms: { rentedPerThousand: "250", exchangedPerHundred: "" } }, dec("10000"), false)).toBeUndefined()
    expect(cameOfNothing({ ...empty, outlay: "0", takings: "15000" })).toBe(true)
    expect(cameOfNothing({ ...empty, outlay: "0", takings: "15000", savingsChange: "-3000" })).toBe(false)
    expect(cameOfNothing({ ...empty, outlay: "0", takings: "15000", savingsDrawn: "3000" })).toBe(false)
    expect(cameOfNothing({ ...empty, outlay: "1000", takings: "15000" })).toBe(false)
    expect(cameOfNothing({ ...empty, outlay: "", takings: "15000" })).toBe(false)
  })

  test("reads savings at a parlor as its pool on the terms typed, and at no parlor as none of a parlor's", () => {
    const form = { ...emptyYenTallyForm("2026-10-04", {}), machine: "流星", outlay: "10000", weighingTerms: { rentedPerThousand: "250", exchangedPerHundred: "28" }, savingsDrawn: "500", savingsChange: undefined }
    const at = readYenTallyForm({ ...form, parlorKey: "listed:malehan-tokyokoukoku" }, [MALEHAN], () => ID)
    expect(at.ok && at.value.savings).toEqual({ drawn: dec("500"), deposited: dec("0"), redeemed: dec("0"), tokenRental: dec("4"), tokenExchange: dec("28"), pool: { kind: "ball", tier: "4円" } })
    const none = readYenTallyForm(form, [MALEHAN], () => ID)
    expect(none.ok && none.value.savings?.pool).toBeUndefined()
    const redeemed = readYenTallyForm({ ...form, parlorKey: "listed:malehan-tokyokoukoku", savingsChange: "-1,000" }, [MALEHAN], () => ID)
    expect(redeemed.ok && redeemed.value.savings).toMatchObject({ drawn: dec("500"), deposited: dec("0"), redeemed: dec("1000") })
    const signAlone = readYenTallyForm({ ...form, savingsDrawn: "", savingsChange: "-" }, [MALEHAN], () => ID)
    expect(signAlone.ok && signAlone.value.savings).toBeUndefined()
    expect(readYenTallyForm({ ...form, savingsChange: "-x" }, [MALEHAN], () => ID)).toEqual({ ok: false, error: [{ field: "savings-deposited", reason: "not-a-number" }] })
    const nothing = readYenTallyForm({ ...form, savingsDrawn: "0", savingsChange: "" }, [MALEHAN], () => ID)
    expect(nothing.ok && nothing.value.savings).toBeUndefined()
    expect(readYenTallyForm({ ...form, savingsDrawn: "x" }, [MALEHAN], () => ID)).toEqual({ ok: false, error: [{ field: "savings-drawn", reason: "not-a-number" }] })
  })

  test("needs an outlay, and reports every field it could not read", () => {
    const form = { ...emptyYenTallyForm("2026-13-01", {}), parlorKey: "listed:gone", takings: "x", theoreticalValue: "x" }
    expect(readYenTallyForm(form, [MALEHAN], () => ID)).toEqual({
      ok: false,
      error: [
        { field: "date", reason: "not-a-date" },
        { field: "parlor", reason: "required" },
        { field: "outlay", reason: "required" },
        { field: "takings", reason: "not-a-number" },
        { field: "theoretical-value", reason: "not-a-number" },
      ],
    })
  })

  test("names the tally for the day its play was played, once that day is read", () => {
    const form = { ...emptyYenTallyForm("2026-09-30", {}), outlay: "1000" }
    const read = readYenTallyForm(form, [MALEHAN], (date) => `play-on-${date}` as never)
    expect(read.ok && read.value.id).toBe("play-on-2026-09-30" as never)
  })

  test("holds a play's hours to the hundredth, as the hours and the minutes chosen five at a time come to, and reads them back as chosen", () => {
    expect([145, 5, 55, 60, 1440].map(hoursOfMinutes)).toEqual(["2.42", "0.08", "0.92", "1", "24"])
    expect([0, -5].map(hoursOfMinutes)).toEqual(["", ""])
    expect(["2.42", "0.08", "0.92", "1", "24", "4.25"].map((hours) => minutesToldIn({ hours }))).toEqual([145, 5, 55, 60, 1440, 255])
    expect(minutesToldIn({ hours: "" })).toBeUndefined()
    expect(HOUR_CHOICES.every((hours) => MINUTE_CHOICES.every((minutes) => (minutesToldIn({ hours: hoursOfMinutes(hours * 60 + minutes) }) ?? 0) === hours * 60 + minutes))).toBe(true)
    expect([HOUR_CHOICES.at(0), HOUR_CHOICES.at(-1), MINUTE_CHOICES.at(1), MINUTE_CHOICES.at(-1)]).toEqual([0, 24, 5, 55])
  })

  test("tells a pachislot play's setting level what its data counter showed, its hours and its cash, and only once the games, the hours and every bonus read", () => {
    const form = { ...emptyYenTallyForm("2026-10-04", {}), gameKind: "pachislot" as const, hours: "3.5", outlay: "20,000", counterGames: "4,200", counterBonuses: { big: "１５", reg: "" } }
    expect(pachislotToldOf(form, ["big", "reg"])).toEqual({ games: 4200, bonuses: { big: 15, reg: 0 }, hours: 3.5, outlay: 20000 })
    expect(pachislotToldOf({ ...form, counterGames: "" }, ["big", "reg"])).toBeUndefined()
    expect(pachislotToldOf({ ...form, hours: "" }, ["big", "reg"])).toBeUndefined()
    expect(pachislotToldOf({ ...form, counterBonuses: { big: "1.5" } }, ["big", "reg"])).toBeUndefined()
    expect(form.medalTerms).toEqual({ rentedPerThousand: "46", exchangedPerHundred: "5.6" })
    expect(readMedalTerms(form.medalTerms)).toEqual({ rentedPerThousand: 46, exchangedPerHundred: 5.6 })
    expect(readMedalTerms({ rentedPerThousand: "46.5", exchangedPerHundred: "5.2" })).toBeUndefined()
  })

  test("tells an AT machine's setting level its history: every AT typed, its CZs missed where counted, and the games since sitting and since the last AT", () => {
    const form = { ...emptyYenTallyForm("2026-10-04", {}), gameKind: "pachislot" as const, outlay: "15,000" }
    const history = (atHistory: typeof form.atHistory) => atToldOf({ ...form, atHistory })
    expect(history({ sinceAt: "120", settingChange: "unknown", ats: [{ games: "300", misses: "" }, { games: "", misses: "" }, { games: "88", misses: "２" }], since: "40" })).toEqual({
      sinceAt: 120,
      afterReset: false,
      ats: [{ games: 300, misses: undefined }, { games: 88, misses: 2 }],
      since: 40,
      outlay: 15000,
    })
    expect(history({ sinceAt: "", settingChange: "changed", ats: [], since: "" })).toBeUndefined()
    expect(history({ sinceAt: "", settingChange: "changed", ats: [{ games: "0", misses: "" }], since: "" })).toBeUndefined()
    expect(history({ sinceAt: "", settingChange: "changed", ats: [{ games: "300", misses: "x" }], since: "" })).toBeUndefined()
    expect(history({ sinceAt: "", settingChange: "changed", ats: [], since: "250" })?.since).toBe(250)
    const afterReset = (["unknown", "none", "changed"] as const).map((settingChange) => history({ sinceAt: "", settingChange, ats: [], since: "250" })?.afterReset)
    expect(afterReset).toEqual([false, false, true])
  })
  test("reads a pachinko play's terms as typed: whole balls rented, an exchange to six places, each more than none", () => {
    expect(readWeighingTerms({ rentedPerThousand: "250", exchangedPerHundred: "28" })).toEqual({ rentedPerThousand: 250, exchangedPerHundred: 28 })
    expect(readWeighingTerms({ rentedPerThousand: "１,０００", exchangedPerHundred: "27.5" })).toEqual({ rentedPerThousand: 1000, exchangedPerHundred: 27.5 })
    expect(readWeighingTerms({ rentedPerThousand: "240", exchangedPerHundred: "27.75" })).toEqual({ rentedPerThousand: 240, exchangedPerHundred: 27.75 })
    expect(readWeighingTerms({ rentedPerThousand: "250.5", exchangedPerHundred: "28" })).toBeUndefined()
    expect(readWeighingTerms({ rentedPerThousand: "0", exchangedPerHundred: "28" })).toBeUndefined()
    expect(readWeighingTerms({ rentedPerThousand: "250", exchangedPerHundred: "0" })).toBeUndefined()
    expect(readWeighingTerms({ rentedPerThousand: "250", exchangedPerHundred: "28.57143" })).toEqual({ rentedPerThousand: 250, exchangedPerHundred: 28.57143 })
    expect(readWeighingTerms({ rentedPerThousand: "250", exchangedPerHundred: "28.5714286" })).toBeUndefined()
    expect(readWeighingTerms({ rentedPerThousand: "", exchangedPerHundred: "28" })).toBeUndefined()
    expect(readWeighingTerms({ rentedPerThousand: "250", exchangedPerHundred: "-28" })).toBeUndefined()
  })

  test("opens on the terms the book keeps for each game, else the usual ones, and says those of its own game", () => {
    const usual = emptyYenTallyForm("2026-10-04", {})
    expect([usual.weighingTerms, usual.medalTerms]).toEqual([{ rentedPerThousand: "250", exchangedPerHundred: "28" }, { rentedPerThousand: "46", exchangedPerHundred: "5.6" }])
    const kept = emptyYenTallyForm("2026-10-04", { pachinko: { rentedPerThousand: 240, exchangedPerHundred: 27.5 }, pachislot: { rentedPerThousand: 47, exchangedPerHundred: 5.6 } })
    expect([kept.weighingTerms, kept.medalTerms]).toEqual([{ rentedPerThousand: "240", exchangedPerHundred: "27.5" }, { rentedPerThousand: "47", exchangedPerHundred: "5.6" }])
    expect(termsTypedOf(kept)).toEqual({ rentedPerThousand: 240, exchangedPerHundred: 27.5 })
    expect(termsTypedOf({ ...kept, gameKind: "pachislot" })).toEqual({ rentedPerThousand: 47, exchangedPerHundred: 5.6 })
    expect(termsTypedOf({ ...kept, weighingTerms: { rentedPerThousand: "x", exchangedPerHundred: "28" } })).toBeUndefined()
  })

  test("at a parlor, has its last terms ahead of those reported, and those typed over ahead of both", () => {
    const usual = emptyYenTallyForm("2026-10-04", {})
    const parlor = "here" as SharedParlorId
    const corner = (rentalTokens: number) => ({ rentalTokens, exchange: undefined, replay: undefined })
    const reported: ReportedRates = new Map([[parlor, { pachinko: new Map([["4円", corner(240)]]), pachislot: new Map([["20円", corner(47)]]) }]])
    const last = { pachinko: { on: "2026-10-03" as IsoDate, terms: { rentedPerThousand: 1000, exchangedPerHundred: 114.285714 }, replay: undefined, reported: undefined } }
    const recalled = withLastTerms(usual, last)
    expect(recalled.weighingTerms).toEqual({ rentedPerThousand: "1000", exchangedPerHundred: "114.285714" })
    expect(recalled.medalTerms).toBe(usual.medalTerms)
    expect(withReportedRates(recalled, reported, parlor, last, recalled).weighingTerms).toBe(recalled.weighingTerms)
    expect(withReportedRates(recalled, reported, parlor, last, recalled).medalTerms).toEqual({ rentedPerThousand: "47", exchangedPerHundred: "5.6" })
    const typed = { ...recalled, gameKind: "pachislot" as const, medalTerms: { rentedPerThousand: "200", exchangedPerHundred: "25" } }
    expect(withReportedRates(typed, reported, parlor, last, recalled).medalTerms).toBe(typed.medalTerms)
    expect([termsTypedOver(recalled, recalled), termsTypedOver(typed, recalled)]).toEqual([false, true])
  })

  test("is put at the day's parlor on its last terms, with what was typed before the parlor came left standing", () => {
    const opened = emptyYenTallyForm("2026-10-04", {})
    const last = { pachinko: { on: "2026-10-03" as IsoDate, terms: { rentedPerThousand: 1000, exchangedPerHundred: 112 }, replay: undefined, reported: undefined }, pachislot: { on: "2026-10-03" as IsoDate, terms: { rentedPerThousand: 200, exchangedPerHundred: 25 }, replay: undefined, reported: undefined } }
    const typed = { ...opened, outlay: "12000", medalTerms: { rentedPerThousand: "47", exchangedPerHundred: "5.6" } }
    const put = withDayParlor(typed, "listed:a", last, opened)
    expect(put).toEqual({ ...typed, parlorKey: "listed:a", weighingTerms: { rentedPerThousand: "1000", exchangedPerHundred: "112" } })
    expect(put.medalTerms).toBe(typed.medalTerms)
  })

  test("set right, opens on the terms a tally was weighed on, else those the book keeps", () => {
    const tally: YenTally = { id: "p" as PlayId, date: "2026-10-04" as IsoDate, parlor: undefined, gameKind: "pachinko", machine: "流星", cabinetNumber: undefined, outlay: dec("10000"), takings: dec("0"), settlement: undefined, theoreticalValue: undefined, told: { hours: dec("3"), netJackpots: undefined, inferred: undefined } }
    const kept = { pachinko: { rentedPerThousand: 1000, exchangedPerHundred: 112 } }
    expect(yenTallyFormOf(tally, kept).weighingTerms).toEqual({ rentedPerThousand: "1000", exchangedPerHundred: "112" })
    const weighed = withInferred(tally, Pachinko.inferredWorthOf({ spinPerformance: 16, ownShare: 0, border: 20, theoreticalValue: -1000 }, "f", { rentedPerThousand: 240, exchangedPerHundred: 27.5 }))
    expect(yenTallyFormOf(weighed, kept).weighingTerms).toEqual({ rentedPerThousand: "240", exchangedPerHundred: "27.5" })
    const pachislot = withInferred({ ...tally, gameKind: "pachislot" }, Pachislot.inferredWorthOf("f", -1000, { rentedPerThousand: 47, exchangedPerHundred: 5.6 }))
    expect(yenTallyFormOf(pachislot, kept).medalTerms).toEqual({ rentedPerThousand: "47", exchangedPerHundred: "5.6" })
    expect(yenTallyFormOf({ ...tally, gameKind: "pachislot" }, {}).medalTerms).toEqual({ rentedPerThousand: "46", exchangedPerHundred: "5.6" })
    expect(medalTermsFormOf({ rentedPerThousand: 46, exchangedPerHundred: 5.15 })).toEqual({ rentedPerThousand: "46", exchangedPerHundred: "5.15" })
  })

  test("set right, leaves what its play was inferred to be worth standing until what that was weighed from is changed", () => {
    const inferred = { value: dec("4321"), formulaId: "f", tokenRental: dec("4"), tokenExchange: dec("28"), spinPerformance: undefined }
    const tally: YenTally = { id: ID, date: "2026-12-28" as IsoDate, parlor: undefined, gameKind: "pachinko", machine: "流星", cabinetNumber: "7", outlay: dec("15000"), takings: dec("3000"), settlement: { type: "cash-and-prizes" }, theoreticalValue: undefined, told: { hours: dec("3"), netJackpots: 5, inferred } }
    const opened = yenTallyFormOf(tally, {})
    const standing = (changed: Partial<typeof opened>) => ((read) => (read.ok ? inferredStanding(tally, read.value) : "unread"))(readYenTallyForm({ ...opened, ...changed }, [MALEHAN], () => ID))
    for (const changed of [{}, { cabinetNumber: "8" }, { userMemo: "角台" }, { date: "2026-12-27" }, { outlay: "15,000" }]) expect(standing(changed)).toEqual(inferred)
    for (const changed of [{ machine: "剣豪" }, { outlay: "16000" }, { takings: "0" }, { hours: "4" }, { jackpots: "6" }, { theoreticalValue: "100" }]) expect(standing(changed)).toBeUndefined()
    expect(termsAsOpened(opened, opened)).toBe(true)
    expect(termsAsOpened({ ...opened, weighingTerms: { ...opened.weighingTerms, exchangedPerHundred: "27.5" } }, opened)).toBe(false)
    expect(termsAsOpened({ ...opened, medalTerms: { ...opened.medalTerms, exchangedPerHundred: "6" } }, opened)).toBe(true)
  })
})
