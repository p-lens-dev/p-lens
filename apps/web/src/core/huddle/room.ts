import type { PlayDraft } from "../live-play/draft"
import type { Play } from "../live-play/draft-reading"
import { floored, toPlainString, type Decimal } from "../decimal/decimal"
import { boardExchangeOf, exchangeLessFee, tokenValueOf } from "../parlor/terms"
import { parsePlayLog, type Checkpoint } from "../play-log/checkpoint"
import { inPlayOrder } from "../play-log/performance"
import type { PlayGameKind } from "../play/play"
import { stagesLessFee, stagesOf, type Stage, type StageStep } from "../savings/odd-prize-reckoning"
import type { Huddle } from "./huddle"
import type { HuddleOther, HuddlePlay } from "./post"

/** One of the people in a huddle's room: who they are in it, the name they go by there, and whether they are this device. */
export interface RoomMember {
  readonly member: string
  readonly name: string
  readonly own: boolean
}

/**
 * The people in a huddle's room: this device first, then the others in the
 * order their plays are listed, each once, under the name they last went
 * by, and after them those come in who show no play yet (`othersHere`), so
 * that everyone in can be seen to be, at nothing spent and nothing won.
 */
export const roomMembersOf = (huddle: Huddle, others: readonly HuddlePlay[], here: readonly HuddleOther[]): readonly RoomMember[] => {
  const named = others.reduce((found, { post }) => (found.has(post.member) ? found : new Map(found).set(post.member, post.name)), new Map<string, string>())
  const waiting = here.filter((other) => other.member !== huddle.member && !named.has(other.member))
  return [{ member: huddle.member, name: huddle.name, own: true }, ...[...named].map(([member, name]) => ({ member, name, own: false })), ...waiting.map(({ member, name }) => ({ member, name, own: false }))]
}

/** A play in a huddle's room, under who plays it, and whether it is the one they are on — their latest — rather than one they moved from. */
export interface RoomPlay {
  readonly member: string
  readonly play: Play
  readonly latest: boolean
}

/** A play in the room with whether its player left the huddle, while it is put in its place. */
type Placed = RoomPlay & { readonly departed: boolean }

/** Plays the later begun first, then by who and which, so that two begun at once always stand the same way. */
const begunLaterFirst = (one: Placed, other: Placed): number =>
  other.play.startedAt.localeCompare(one.play.startedAt) || one.member.localeCompare(other.member) || one.play.id.localeCompare(other.play.id)

/**
 * The plays in a huddle's room, this device's own among everyone's: first
 * the play each is on — the one they began last — in the order they began
 * their first play of the day, then those of the others who left, then
 * those gone quiet (`idleMembers`), then every play left for another
 * machine, the one begun last first. Every place is by when a play began,
 * so the list stands still however often a play is shown again. Of this
 * device's own, those sent to it from someone else are theirs, and left
 * out; it is never gone quiet to itself.
 */
/**
 * Whether a play is of the business day a huddle lasts: one left
 * unrecorded from a day before is kept in the live space to be recorded,
 * and is no huddle's of this one — neither shown to the others nor counted
 * in the room's total or its settling up.
 */
export const ofHuddleDay = (huddle: Pick<Huddle, "businessDay">, play: Pick<Play, "date">): boolean => play.date === huddle.businessDay

export const roomPlaysOf = (huddle: Huddle, drafts: readonly PlayDraft[], others: readonly HuddlePlay[], idle: ReadonlySet<string>): readonly RoomPlay[] => {
  const own = drafts
    .filter((draft) => ofHuddleDay(huddle, draft))
    .toSorted((one, other) => other.startedAt.localeCompare(one.startedAt))
    .map((play, at): Placed => ({ member: huddle.member, play, latest: at === 0, departed: false }))
  const placed = [...own, ...others.filter(({ post }) => ofHuddleDay(huddle, post.play)).map(({ post, latest, departed }): Placed => ({ member: post.member, play: post.play, latest, departed }))].toSorted(begunLaterFirst)
  const firstBegun = (member: string): string => placed.findLast((each) => each.member === member)?.play.startedAt ?? ""
  const current = placed.filter((each) => each.latest).toSorted((one, other) => firstBegun(one.member).localeCompare(firstBegun(other.member)) || one.member.localeCompare(other.member))
  const quiet = (each: Placed): boolean => !each.departed && each.member !== huddle.member && idle.has(each.member)
  return [
    ...current.filter((each) => !each.departed && !quiet(each)),
    ...current.filter((each) => each.departed),
    ...current.filter(quiet),
    ...placed.filter((each) => !each.latest),
  ].map(({ member, play, latest }) => ({ member, play, latest }))
}

/**
 * The tokens in hand of one game across a room: how many, the special
 * prizes those whose corner is known exchange for, a smallest special
 * prize of the step apart, in yen — as the odd prizes' calculator counts
 * them out, and as the settling up takes them — and the odd tokens left
 * beside those, each member's own.
 */
export interface HeldTotal {
  readonly tokens: number
  readonly specialPrizes: number
  readonly oddTokens: number
}

/**
 * What a room's plays come to together: the cash spent on every one of
 * them, the savings drawn on every one, in yen at its exchange less the broker's fee, and
 * the tokens in hand of each game — on the play each person is
 * on alone, as last counted there, since what they had on a play they
 * moved from went with them to the next.
 */
export interface RoomTotal {
  readonly outlay: number
  readonly savings: number
  readonly held: Readonly<Record<PlayGameKind, HeldTotal>>
}

const lastOf = (ordered: readonly Checkpoint[], read: (checkpoint: Checkpoint) => number | undefined): number =>
  ordered.map(read).findLast((value): value is number => value !== undefined) ?? 0

const checkpointsOf = (play: Play): readonly Checkpoint[] => ((read) => (read.ok ? inPlayOrder(read.value) : []))(parsePlayLog(play.log))

/** The special prizes a room's tokens are counted out in, in yen: the huddle's own, whatever step the odd-prize calculator goes by. */
export const ROOM_PRIZE_STEP: StageStep = 500

/** The nearest count of a play's tokens that comes to special prizes alone, at the board's exchange, with a broker's fee taken off what they are paid for; none where its corner is not known. */
const stageOf = (play: Play, tokens: number, feePercent: Decimal): Stage | undefined =>
  play.venue.terms === undefined ? undefined : stagesLessFee(stagesOf(tokens, boardExchangeOf(play.gameKind, play.venue.terms.exchange, feePercent), ROOM_PRIZE_STEP), feePercent)[0]

const heldOf = (play: Play, feePercent: Decimal): HeldTotal => {
  const tokens = lastOf(checkpointsOf(play), (checkpoint) => checkpoint.held)
  const stage = stageOf(play, tokens, feePercent)
  return { tokens, specialPrizes: stage === undefined ? 0 : Number(toPlainString(floored(stage.specialPrizes, 0))), oddTokens: stage?.toPlay ?? 0 }
}

/** Yen a token of a play comes to at the board's exchange with a broker's fee taken off; none where its corner is not known. */
const tokenLessFee = (play: Play, feePercent: Decimal): number | undefined => {
  const terms = play.venue.terms
  if (terms === undefined) return undefined
  const board = boardExchangeOf(play.gameKind, terms.exchange, feePercent)
  return tokenValueOf({ ...terms, exchange: exchangeLessFee(board, feePercent) ?? board })
}

/** The savings a play drew on, in yen, at what they would have been exchanged for: none where its corner is not known. */
const savingsOf = (play: Play, feePercent: Decimal): number => Math.round(lastOf(checkpointsOf(play), (checkpoint) => checkpoint.replay) * (tokenLessFee(play, feePercent) ?? 0))

const NO_TOKENS: HeldTotal = { tokens: 0, specialPrizes: 0, oddTokens: 0 }

const together = (one: HeldTotal, other: HeldTotal): HeldTotal => ({ tokens: one.tokens + other.tokens, specialPrizes: one.specialPrizes + other.specialPrizes, oddTokens: one.oddTokens + other.oddTokens })

/** What a room's plays come to together, the tokens in hand counted out as special prizes of `ROOM_PRIZE_STEP`, and they and the savings drawn on at what they are paid for with a broker's fee taken off. */
export const roomTotalOf = (plays: readonly RoomPlay[], feePercent: Decimal): RoomTotal => ({
  outlay: plays.reduce((sum, { play }) => sum + lastOf(checkpointsOf(play), (checkpoint) => checkpoint.outlay), 0),
  savings: plays.reduce((sum, { play }) => sum + savingsOf(play, feePercent), 0),
  held: {
    pachinko: plays.filter(({ play, latest }) => latest && play.gameKind === "pachinko").map(({ play }) => heldOf(play, feePercent)).reduce(together, NO_TOKENS),
    pachislot: plays.filter(({ play, latest }) => latest && play.gameKind === "pachislot").map(({ play }) => heldOf(play, feePercent)).reduce(together, NO_TOKENS),
  },
})

/** The plays of those chosen out of a room: every one's where nothing is left out. */
export const playsOfChosen = (plays: readonly RoomPlay[], chosen: readonly string[] | undefined): readonly RoomPlay[] =>
  chosen === undefined ? plays : plays.filter(({ member }) => chosen.includes(member))
