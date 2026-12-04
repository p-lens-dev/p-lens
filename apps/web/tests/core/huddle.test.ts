import { describe, expect, test } from "bun:test"

import type { BookId } from "../../src/core/book/book"
import type { IsoDate } from "../../src/core/calendar/calendar"
import { huddleInOn, huddleNameOf, huddleOn, huddleText, readHuddle, type PushReach, type Huddle } from "../../src/core/huddle/huddle"
import { givenUp, huddleArrivalOf, huddlePushOf, huddleDepartureOf, othersPushReaches, latestEntries, othersHere, huddleEntryText, huddlePostOf, huddleWithdrawalOf, listedFor, othersPlays, readHuddleEntry, type HuddlePost } from "../../src/core/huddle/post"
import { huddleStandingOf, huddleTurnOf, jackpotStreakOf, louderTurn, winsOf, wonNow } from "../../src/core/huddle/standing"
import type { PachinkoDraft } from "../../src/core/live-play/draft"
import type { FormulaSnapshot } from "../../src/core/pachislot/snapshot"
import type { PlayTerms } from "../../src/core/parlor/terms"
import type { PlayId } from "../../src/core/play/play"
import { MALEHAN } from "../support/values"

const SECRET = "a".repeat(43)
const DAY = "2026-10-20" as IsoDate
const MEMBER = "e".repeat(64)
const HUDDLE: Huddle = { secret: SECRET, businessDay: DAY, relay: "wss://relay.example.com/3f", seed: "s".repeat(43), member: MEMBER, name: "ルパン", dismissed: [] }

const TERMS: PlayTerms = { rental: { yen: 1000, tokens: 250 }, exchange: { yen: 1000, tokens: 280 }, replay: { paidOut: 250, deducted: 250 } }

const DRAFT: PachinkoDraft = {
  id: "p-1" as PlayId,
  bookId: "b-1" as BookId,
  date: DAY,
  venue: { type: "parlor", parlor: MALEHAN, terms: TERMS },
  gameKind: "pachinko",
  machine: "made-up",
  pachinko: undefined,
  cabinetNumber: "123",
  startedAt: "2026-10-20T01:00:00.000Z",
  log: '{"spins":0,"outlay":0}\n{"spins":30,"outlay":1000}\n',
  history: [{ at: "2026-10-20T01:10:00.000Z", removed: [], added: ['{"spins":30,"outlay":1000}'] }],
  recorded: { at: "2026-10-20T03:00:10.000Z", finish: { at: "2026-10-20T03:00:00.000Z", counter: 300 } },
}

/** A play shown, begun when it was first shown unless said otherwise: what the list is put in order by. */
const post = (member: string, postedAt: string, machine = "made-up", playId = "p-1", startedAt = postedAt): HuddlePost => ({ member, name: member, postedAt, play: { ...huddlePostOf(DRAFT, HUDDLE, postedAt).play, id: playId as PlayId, machine, startedAt } })

const withLog = (log: string, gameKind: "pachinko" | "pachislot" = "pachinko"): HuddlePost["play"] => ({ ...huddlePostOf(DRAFT, HUDDLE, DAY).play, log, gameKind }) as HuddlePost["play"]

const BONUS_MACHINE = {
  figures: [{ settingLevel: 1, payoutRate: 0.97, bonuses: [{ id: "big", label: "BIG", oneIn: 273 }, { id: "reg", label: "REG", oneIn: 439 }], combinedOneIn: 168 }],
  normalized: { schemaVersion: 1, bet: 3, tables: [{ settingLevel: 1, events: [{ id: "big", kind: { type: "bonus", payout: 252 }, chance: 1 / 273 }, { id: "reg", kind: { type: "bonus", payout: 96 }, chance: 1 / 439 }] }] },
} as unknown as FormulaSnapshot

const AT_MACHINE = { figures: [{ settingLevel: 1, payoutRate: 0.98, bonuses: [], combinedOneIn: 300 }], normalized: { schemaVersion: 1, bet: 3, tables: [], atRules: { base: 32, at: "at", modes: [] } } } as unknown as FormulaSnapshot

const onMachine = (log: string, formula: FormulaSnapshot): HuddlePost["play"] => ({ ...withLog(log, "pachislot"), pachislot: { formula, prior: { type: "uniform" } } }) as unknown as HuddlePost["play"]

const RELIEF = '{"spins":0,"outlay":0}\n{"spins":500,"outlay":10000,"event":{"kind":"rapid-began"}}\n'

const SEAT = '{"spins":0,"outlay":0,"counter":{"spins":0,"total":800,"bonuses":{"big":2,"reg":1}}}\n'
const BIG_WON = `${SEAT}{"spins":150,"outlay":3000,"counter":{"total":950,"bonuses":{"big":3,"reg":1}}}\n`
const REG_WON = `${SEAT}{"spins":150,"outlay":3000,"counter":{"total":950,"bonuses":{"big":2,"reg":2}}}\n`
const NOTHING_WON = `${BIG_WON}{"spins":300,"outlay":5000,"counter":{"total":1100,"bonuses":{"big":3,"reg":1}}}\n`
const BIG_AGAIN = `${BIG_WON}{"spins":330,"outlay":5000,"counter":{"total":1130,"bonuses":{"big":4,"reg":1}}}\n`

describe("a name in a huddle", () => {
  test("is what was typed, its spaces let go and no longer than a card has room for", () => {
    expect(huddleNameOf("  ルパン ")).toBe("ルパン")
    expect(huddleNameOf("あいうえおかきくけこさしすせそ")).toBe("あいうえおかきくけこさし")
    expect(huddleNameOf("   ")).toBeUndefined()
  })
})

describe("the huddle a device is in", () => {
  test("is read back as it was kept, and is none once its business day has turned", () => {
    expect(readHuddle(huddleText(HUDDLE))).toEqual(HUDDLE)
    expect(huddleOn(readHuddle(huddleText(HUDDLE)), DAY)).toEqual(HUDDLE)
    expect(huddleOn(HUDDLE, "2026-10-21" as IsoDate)).toBeUndefined()
  })

  test("is none once it has left, though it keeps the huddle that day, as left", () => {
    const left: Huddle = { ...HUDDLE, left: true }
    expect(readHuddle(huddleText(left))).toEqual(left)
    expect(huddleOn(left, DAY)).toEqual(left)
    expect(huddleInOn(left, DAY)).toBeUndefined()
    expect(huddleInOn(HUDDLE, DAY)).toEqual(HUDDLE)
    expect(readHuddle(JSON.stringify({ ...HUDDLE, left: false }))).toBeUndefined()
  })

  test("keeps the others' plays it let go of, and has let go of none where it kept no list", () => {
    const letGo = { ...HUDDLE, dismissed: ["b p-1"] }
    expect(readHuddle(huddleText(letGo))).toEqual(letGo)
    const { dismissed: _none, ...before } = HUDDLE
    expect(readHuddle(JSON.stringify(before))).toEqual(HUDDLE)
    expect(readHuddle(JSON.stringify({ ...HUDDLE, dismissed: [1] }))).toBeUndefined()
  })

  test("is none where what was kept is not one", () => {
    expect(readHuddle(undefined)).toBeUndefined()
    expect(readHuddle("{")).toBeUndefined()
    expect(readHuddle(JSON.stringify({ ...HUDDLE, secret: "short" }))).toBeUndefined()
    expect(readHuddle(JSON.stringify({ ...HUDDLE, businessDay: "someday" }))).toBeUndefined()
    expect(readHuddle(JSON.stringify({ ...HUDDLE, relay: "https://relay.example.com" }))).toBeUndefined()
    expect(readHuddle(JSON.stringify({ ...HUDDLE, member: "not-a-key" }))).toBeUndefined()
    const { relay: _relay, seed: _seed, ...before } = HUDDLE
    expect(readHuddle(JSON.stringify(before))).toBeUndefined()
  })
})

describe("a play shown to a huddle", () => {
  test("is the play as the device has it, without its book, its marks or its history, under who showed it", () => {
    const shown = huddlePostOf(DRAFT, HUDDLE, "2026-10-20T02:00:00.000Z")
    expect(shown.member).toBe(MEMBER)
    expect(shown.name).toBe("ルパン")
    expect(Object.keys(shown.play).toSorted()).toEqual(["cabinetNumber", "date", "gameKind", "id", "log", "machine", "pachinko", "startedAt", "venue"])
    expect(readHuddleEntry(huddleEntryText(shown))).toEqual(shown)
  })

  test("taken back is its id alone, under who took it back", () => {
    const withdrawn = huddleWithdrawalOf("p-1" as PlayId, HUDDLE, "2026-10-20T02:00:00.000Z")
    expect(withdrawn).toEqual({ member: MEMBER, name: "ルパン", postedAt: "2026-10-20T02:00:00.000Z", withdrawn: "p-1" as PlayId })
    expect(readHuddleEntry(huddleEntryText(withdrawn))).toEqual(withdrawn)
    expect(readHuddleEntry(JSON.stringify({ format: 1, ...withdrawn, play: post("a", "t").play }))).toBeUndefined()
  })

  test("of a member leaving is who left, and nothing else", () => {
    const left = huddleDepartureOf(HUDDLE, "2026-10-20T03:00:00.000Z")
    expect(left).toEqual({ member: MEMBER, name: "ルパン", postedAt: "2026-10-20T03:00:00.000Z", left: true })
    expect(readHuddleEntry(huddleEntryText(left))).toEqual(left)
    expect(readHuddleEntry(JSON.stringify({ format: 1, ...left, left: false }))).toBeUndefined()
    expect(readHuddleEntry(JSON.stringify({ format: 1, ...left, withdrawn: "p-1" }))).toBeUndefined()
  })

  test("of a member coming in is who came, and nothing else", () => {
    const came = huddleArrivalOf(HUDDLE, "2026-10-20T00:30:00.000Z")
    expect(came).toEqual({ member: MEMBER, name: "ルパン", postedAt: "2026-10-20T00:30:00.000Z", here: true })
    expect(readHuddleEntry(huddleEntryText(came))).toEqual(came)
    expect(readHuddleEntry(JSON.stringify({ format: 1, ...came, here: false }))).toBeUndefined()
    expect(readHuddleEntry(JSON.stringify({ format: 1, ...came, left: true }))).toBeUndefined()
  })

  test("has the others come in and not left in the room, a play shown or none yet, under the name they last went by", () => {
    const came = (member: string, name: string, postedAt: string) => ({ member, name, postedAt, here: true as const })
    const entries = [
      came("b", "ジゲン", "2026-10-20T00:10:00.000Z"),
      post("b", "2026-10-20T00:20:00.000Z"),
      came("c", "ゴエモン", "2026-10-20T00:30:00.000Z"),
      came("d", "フジコ", "2026-10-20T00:40:00.000Z"),
      { member: "d", name: "フジコ", postedAt: "2026-10-20T00:50:00.000Z", left: true as const },
      came(MEMBER, "ルパン", "2026-10-20T00:00:00.000Z"),
    ]
    expect(othersHere(entries, MEMBER)).toEqual([
      { member: "b", name: "b" },
      { member: "c", name: "ゴエモン" },
    ])
    expect(othersHere([...entries, came("d", "フジコ", "2026-10-20T01:00:00.000Z")], MEMBER).map((other) => other.member)).toEqual(["b", "c", "d"])
  })

  test("is none where its text is not one this app reads", () => {
    expect(readHuddleEntry("not json")).toBeUndefined()
    expect(readHuddleEntry(JSON.stringify({ format: 2, ...post("a", "t") }))).toBeUndefined()
    expect(readHuddleEntry(JSON.stringify({ format: 1, ...post("a", "t"), more: 1 }))).toBeUndefined()
    expect(readHuddleEntry(JSON.stringify({ format: 1, ...post("a", "t"), play: { id: "p" } }))).toBeUndefined()
  })
})

describe("the others' plays", () => {
  test("are each play's latest showing, the others in the order they began their first play, this device's own left out", () => {
    const posts = [post("b", "2026-10-20T01:00:00Z"), post(MEMBER, "2026-10-20T01:01:00Z"), post("c", "2026-10-20T01:02:00Z"), post("b", "2026-10-20T01:03:00Z", "same play later", "p-1", "2026-10-20T01:00:00Z")]
    expect(othersPlays(posts, MEMBER).map(({ post: shown, latest }) => [shown.member, shown.play.machine, latest])).toEqual([
      ["b", "same play later", true],
      ["c", "made-up", true],
    ])
  })

  test("put each one's latest first, in the order they began their first play, and the plays left for another machine after them all", () => {
    const posts = [post("b", "2026-10-20T01:00:00Z", "b left"), post("c", "2026-10-20T01:01:00Z", "c on"), post("b", "2026-10-20T02:00:00Z", "b on", "p-2")]
    expect(othersPlays(posts, MEMBER).map(({ post: shown, latest }) => [shown.play.machine, latest])).toEqual([
      ["b on", true],
      ["c on", true],
      ["b left", false],
    ])
  })

  test("keep a play left for another machine, the one moved to the latest and first", () => {
    const posts = [post("b", "2026-10-20T01:00:00Z", "left"), post("b", "2026-10-20T02:00:00Z", "moved to", "p-2")]
    expect(othersPlays(posts, MEMBER).map(({ post: shown, latest }) => [shown.play.machine, latest])).toEqual([
      ["moved to", true],
      ["left", false],
    ])
  })

  test("leave out a play taken back, and only that one", () => {
    const posts = [post("b", "2026-10-20T01:00:00Z", "wrong machine"), post("b", "2026-10-20T01:05:00Z", "right machine", "p-2"), { member: "b", name: "b", postedAt: "2026-10-20T01:06:00Z", withdrawn: "p-1" as PlayId }]
    expect(othersPlays(posts, MEMBER).map(({ post: shown, latest }) => [shown.play.machine, latest])).toEqual([["right machine", true]])
  })

  test("in this device's list leave out those it let go of, and only those, while every one is still there to be counted", () => {
    const posts = [post("b", "2026-10-20T01:00:00Z", "let go"), post("b", "2026-10-20T01:05:00Z", "kept", "p-2")]
    expect(listedFor(othersPlays(posts, MEMBER), { ...HUDDLE, dismissed: ["b p-1"] }).map(({ post: shown }) => shown.play.machine)).toEqual(["kept"])
    expect(othersPlays(posts, MEMBER)).toHaveLength(2)
  })

  test("mark the plays of one who left the huddle, and put the one they were on after those still in it", () => {
    const left = { member: "b", name: "b", postedAt: "2026-10-20T01:10:00Z", left: true as const }
    const posts = [post("b", "2026-10-20T01:00:00Z", "b moved from"), post("b", "2026-10-20T01:01:00Z", "b on", "p-2"), post("c", "2026-10-20T01:02:00Z", "c on"), left]
    expect(othersPlays(posts, MEMBER).map(({ post: shown, latest, departed }) => [shown.play.machine, latest, departed])).toEqual([
      ["c on", true, false],
      ["b on", true, true],
      ["b moved from", false, true],
    ])
  })

  test("no longer mark one who came back and showed anything since", () => {
    const left = { member: "b", name: "b", postedAt: "2026-10-20T01:10:00Z", left: true as const }
    const posts = [post("b", "2026-10-20T01:00:00Z"), left, post("b", "2026-10-20T01:20:00Z")]
    expect(othersPlays(posts, MEMBER).map(({ departed }) => departed)).toEqual([false])
  })

  test("keep the latest showing of each play alone, with every play taken back and member leaving in its place, and read the same from what is kept", () => {
    const left = { member: "b", name: "b", postedAt: "2026-10-20T01:10:00Z", left: true as const }
    const withdrawn = { member: "c", name: "c", postedAt: "2026-10-20T01:06:00Z", withdrawn: "p-1" as PlayId }
    const entries = [post("b", "2026-10-20T01:00:00Z", "first"), post("c", "2026-10-20T01:01:00Z"), post("b", "2026-10-20T01:05:00Z", "later"), withdrawn, left, post("b", "2026-10-20T01:04:00Z", "late to arrive")]
    expect(latestEntries(entries)).toEqual([post("c", "2026-10-20T01:01:00Z"), post("b", "2026-10-20T01:05:00Z", "later"), withdrawn, left])
    expect(othersPlays(latestEntries(entries), MEMBER)).toEqual(othersPlays(entries, MEMBER))
  })

  test("stand still however often each play is shown again, and however much of the line is kept", () => {
    const first = [post("b", "2026-10-20T01:00:00Z", "b on"), post("c", "2026-10-20T01:01:00Z", "c on"), post("d", "2026-10-20T01:02:00Z", "d moved from"), post("d", "2026-10-20T01:30:00Z", "d on", "p-2")]
    const again = [...first, post("c", "2026-10-20T02:00:00Z", "c on", "p-1", "2026-10-20T01:01:00Z"), post("d", "2026-10-20T02:01:00Z", "d moved from", "p-1", "2026-10-20T01:02:00Z"), post("b", "2026-10-20T02:02:00Z", "b on", "p-1", "2026-10-20T01:00:00Z")]
    const order = (entries: readonly HuddlePost[]) => othersPlays(latestEntries(entries), MEMBER).map(({ post: shown }) => shown.play.machine)
    expect(order(first)).toEqual(["b on", "c on", "d on", "d moved from"])
    expect(order(again)).toEqual(order(first))
  })

  test("keep the later of two showings of a play that arrived out of order", () => {
    expect(othersPlays([post("b", "2026-10-20T01:03:00Z", "later"), post("b", "2026-10-20T01:00:00Z")], MEMBER).map(({ post: shown }) => shown.play.machine)).toEqual(["later"])
  })
})

describe("where one of the others' plays stands", () => {
  test("is a jackpot where its last reading won one, 時短 where a pachinko run last turned to it, and played once the run ended", () => {
    expect(huddleStandingOf(withLog('{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n'))).toEqual({ type: "jackpot" })
    expect(huddleStandingOf(withLog('{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n{"spins":120,"outlay":3000,"phase":"special","event":{"kind":"rapid-began"}}\n'))).toEqual({ type: "rapid" })
    expect(huddleStandingOf(withLog('{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n{"spins":220,"outlay":3000,"phase":"rapid"}\n'))).toEqual({ type: "playing" })
    expect(huddleStandingOf(withLog('{"spins":0,"outlay":0}\n{"spins":30,"outlay":1000}\n'))).toEqual({ type: "playing" })
  })

  test("is a bonus just won, by its label, where a bonus machine's last reading has more of one than the reading before, and played once the next has none more", () => {
    expect(huddleStandingOf(onMachine(BIG_WON, BONUS_MACHINE))).toEqual({ type: "bonus", bonus: "BIG", line: 2 })
    expect(huddleStandingOf(onMachine(REG_WON, BONUS_MACHINE))).toEqual({ type: "bonus", bonus: "REG", line: 2 })
    expect(huddleStandingOf(onMachine(NOTHING_WON, BONUS_MACHINE))).toEqual({ type: "playing" })
    expect(huddleStandingOf(onMachine(SEAT, BONUS_MACHINE))).toEqual({ type: "playing" })
  })

  test("is never a bonus on an AT machine, whose AT is told as an event", () => {
    expect(huddleStandingOf(onMachine(BIG_WON, AT_MACHINE))).toEqual({ type: "playing" })
  })

  test("is a 遊タイム where a pachinko cabinet turned to 時短 straight from regular games, and played once a reading in it follows", () => {
    expect(huddleStandingOf(withLog(RELIEF))).toEqual({ type: "relief" })
    expect(huddleStandingOf(withLog(`${RELIEF}{"spins":540,"outlay":10000,"phase":"rapid"}\n`))).toEqual({ type: "playing" })
  })

  test("is over once its log says so, whatever came before", () => {
    expect(huddleStandingOf(withLog('{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n{"spins":120,"outlay":3000,"event":{"kind":"finished"}}\n'))).toEqual({ type: "finished" })
  })

  test("says nothing of 確変 or 時短 a reading merely ran in", () => {
    expect(huddleStandingOf(withLog('{"spins":0,"outlay":0}\n{"spins":80,"outlay":1000,"phase":"special"}\n'))).toEqual({ type: "playing" })
    expect(huddleStandingOf(withLog('{"spins":0,"outlay":0}\n{"spins":80,"outlay":1000,"phase":"rapid"}\n', "pachislot"))).toEqual({ type: "playing" })
  })
})

describe("who of the others has won", () => {
  const JACKPOT = '{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n'
  const AGAIN = '{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n{"spins":125,"outlay":3000,"event":{"kind":"jackpot"}}\n'
  const OVER = '{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n{"spins":220,"outlay":3000,"phase":"rapid"}\n'
  const shown = (member: string, log: string, latest = true, departed = false) => ({ post: { ...post(member, "2026-10-20T01:00:00Z"), play: log.includes('"counter"') ? onMachine(log, BONUS_MACHINE) : withLog(log) }, latest, departed })

  test("stays the same while a jackpot goes on, and changes as it ends or another wins one", () => {
    const first = wonNow([shown("b", JACKPOT)])
    expect(wonNow([shown("b", AGAIN)])).toBe(first)
    expect(wonNow([shown("b", OVER)])).not.toBe(first)
    expect(wonNow([shown("b", AGAIN), shown("c", JACKPOT)])).not.toBe(first)
  })

  test("counts one who reached a 遊タイム, and stays the same while it goes on", () => {
    expect(wonNow([shown("b", RELIEF)])).toBe("b p-1")
    expect(wonNow([shown("b", RELIEF), shown("c", JACKPOT)])).toBe("b p-1\nc p-1")
  })

  test("changes with each bonus won, though one followed another, and as the line after it reads none", () => {
    const first = wonNow([shown("b", BIG_WON)])
    expect(first).not.toBe("")
    expect(wonNow([shown("b", BIG_AGAIN)])).not.toBe(first)
    expect(wonNow([shown("b", NOTHING_WON)])).toBe("")
  })

  test("is nobody for a play left behind in one, one whose player left the huddle, or with nobody there", () => {
    expect(wonNow([shown("b", JACKPOT, false)])).toBe("")
    expect(wonNow([shown("b", JACKPOT, true, true)])).toBe("")
    expect(wonNow([])).toBe("")
  })
})

describe("the jackpots one of the others' plays won in a row", () => {
  test("are those since its last reading of regular games, readings in 時短 between them or not", () => {
    expect(jackpotStreakOf(withLog('{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n{"spins":150,"outlay":3000,"phase":"rapid"}\n{"spins":160,"outlay":3000,"event":{"kind":"jackpot"}}\n{"spins":170,"outlay":3000,"event":{"kind":"jackpot"}}\n'))).toBe(3)
  })

  test("count a bonus won over several jackpots as each of them", () => {
    expect(jackpotStreakOf(withLog('{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot","bonus":{"name":"20R","payout":3000,"spent":200,"jackpots":2}}}\n'))).toBe(2)
  })

  test("begin again at a reading of regular games, and are none before a jackpot", () => {
    expect(jackpotStreakOf(withLog('{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n{"spins":300,"outlay":6000}\n{"spins":350,"outlay":7000,"event":{"kind":"jackpot"}}\n'))).toBe(1)
    expect(jackpotStreakOf(withLog('{"spins":0,"outlay":0}\n{"spins":30,"outlay":1000}\n'))).toBe(0)
  })
})

describe("the plays this device gave up", () => {
  test("are those it showed, never took back and no longer keeps", () => {
    const entries = [post(MEMBER, "2026-10-20T01:00:00Z"), post(MEMBER, "2026-10-20T01:01:00Z", "made-up", "p-2"), post(MEMBER, "2026-10-20T01:02:00Z", "made-up", "p-3"), post("b", "2026-10-20T01:03:00Z", "made-up", "p-4"), { member: MEMBER, name: MEMBER, postedAt: "2026-10-20T01:04:00Z", withdrawn: "p-3" as PlayId }]
    expect(givenUp(entries, MEMBER, new Set(["p-2"]))).toEqual(["p-1" as PlayId])
  })
})

describe("how the huddle's game turned", () => {
  test("is a jackpot won where someone is in one who was not, from regular games or beside another's", () => {
    expect(huddleTurnOf("", "b p-1")).toBe("won")
    expect(huddleTurnOf("b p-1", "b p-1\nc p-2")).toBe("won")
    expect(huddleTurnOf("b p-1", "c p-2")).toBe("won")
  })

  test("is one ended where only those in one came out of it, and nothing where nobody moved", () => {
    expect(huddleTurnOf("b p-1\nc p-2", "c p-2")).toBe("ended")
    expect(huddleTurnOf("b p-1", "")).toBe("ended")
    expect(huddleTurnOf("b p-1", "b p-1")).toBeUndefined()
  })

  test("keeps a jackpot won the louder until it is looked at", () => {
    expect(louderTurn("won", "ended")).toBe("won")
    expect(louderTurn("ended", "won")).toBe("won")
    expect(louderTurn(undefined, "ended")).toBe("ended")
    expect(louderTurn("ended", undefined)).toBe("ended")
  })
})

const REACH: PushReach = { endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh: "BKey", auth: "auth", via: "https://relay.example.com/push", veiled: false }

describe("a huddle's pushes", () => {
  test("reach a device as kept with the huddle, and come back as they went: one that is no reach let go of", () => {
    const pushed = { ...HUDDLE, push: REACH }
    expect(readHuddle(huddleText(pushed))).toEqual(pushed)
    expect(readHuddle(huddleText({ ...HUDDLE, push: { ...REACH, via: "ftp://relay.example.com/push" } }))).toEqual(HUDDLE)
  })

  test("reach a device as carried on the line, and read back", () => {
    const entry = huddlePushOf(HUDDLE, REACH, "2026-10-20T01:00:00Z")
    expect(readHuddleEntry(huddleEntryText(entry))).toEqual(entry)
    expect(readHuddleEntry(huddleEntryText({ ...entry, push: { ...REACH, veiled: "no" } } as unknown as typeof entry))).toBeUndefined()
  })

  test("go to the others' latest reach, none of whoever left, never one's own", () => {
    const of = (member: string, postedAt: string, endpoint: string) => huddlePushOf({ ...HUDDLE, member }, { ...REACH, endpoint }, postedAt)
    const entries = [
      of("a", "2026-10-20T01:00:00Z", "https://fcm.googleapis.com/old"),
      of("a", "2026-10-20T02:00:00Z", "https://fcm.googleapis.com/new"),
      of("b", "2026-10-20T01:00:00Z", "https://fcm.googleapis.com/b"),
      huddleDepartureOf({ ...HUDDLE, member: "b" }, "2026-10-20T03:00:00Z"),
      of(MEMBER, "2026-10-20T01:00:00Z", "https://fcm.googleapis.com/me"),
    ]
    expect(othersPushReaches(entries, MEMBER).map((reach) => reach.endpoint)).toEqual(["https://fcm.googleapis.com/new"])
  })

  test("are sent for a jackpot or a bonus, once a run, and never for a 遊タイム", () => {
    const JACKPOT = '{"spins":0,"outlay":0}\n{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n'
    const AGAIN = `${JACKPOT}{"spins":120,"outlay":3000,"event":{"kind":"jackpot"}}\n`
    expect(winsOf([withLog(JACKPOT)]).map((win) => [win.key, win.standing.type])).toEqual([[DRAFT.id, "jackpot"]])
    expect(winsOf([withLog(AGAIN)]).map((win) => win.key)).toEqual(winsOf([withLog(JACKPOT)]).map((win) => win.key))
    expect(winsOf([onMachine(BIG_WON, BONUS_MACHINE)]).map((win) => [win.key, win.standing])).toEqual([[`${DRAFT.id} 2`, { type: "bonus", bonus: "BIG", line: 2 }]])
    expect(winsOf([withLog(RELIEF)])).toEqual([])
  })
})
