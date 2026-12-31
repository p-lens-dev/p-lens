import type { HyenaHuntRowDto, NormalizedSpecDto, OutcomeDto } from "@p-lens/contracts/pachinko"

import type { Figures } from "./figures"
import type { SheetCorner, SheetValue } from "./theoretical-value"

/** Until when a cabinet with a 遊タイム is played: through every jackpot until the 遊タイム has come, or until the first of a jackpot and the 遊タイム; its combo played out either way. */
export type PlayedUntil = "relief-drive" | "first-win"

/**
 * The share played with one's own balls that is gone by where none is typed.
 * Left at the first win, a cabinet is played on cash alone, there being no
 * ball in hand until it comes; played on through wins, the share measured
 * over a long play (`measured`) stands for it.
 */
export const untypedShareOf = <Measured extends number | undefined>(until: PlayedUntil, measured: Measured): Measured | 0 => (until === "first-win" ? 0 : measured)

/** What sitting down at a count comes to on average until it is left: the balls it wins, and the spins it pays for. */
export interface Sitting {
  readonly initialSpins: number
  readonly balls: number
  readonly spins: number
}

/** A sitting until the first win, and how likely it is the 遊タイム that ends it. */
interface FirstWin extends Sitting {
  readonly reach: number
}

/** The play a count is asked of the engine at: a ball worth one yen, so that what it answers in yen is balls once the spins' cost is taken back out. */
export const ASKED_AT = { spinPerformance: 20, ballValue: 1 } as const

const firstWinOf = ({ initialSpins, yen, spins, reliefDriveProbability }: HyenaHuntRowDto): FirstWin => ({ initialSpins, balls: yen + (spins * 1000) / ASKED_AT.spinPerformance, spins, reach: reliefDriveProbability })

/** Chances by what each is of. */
type Chances = ReadonlyMap<number, number>

const totalOf = (chances: Chances): number => [...chances.values()].reduce((sum, chance) => sum + chance, 0)

const gathered = (pairs: readonly (readonly [number, number])[]): Chances => pairs.reduce((sum, [of, chance]) => sum.set(of, (sum.get(of) ?? 0) + chance), new Map<number, number>())

/** A point of a combo: its state, the spins filled toward the 遊タイム since its last jackpot, and whether it has had one. */
interface Point {
  readonly state: number
  readonly filled: number
  readonly won: boolean
  readonly chance: number
}

type Landing = Point | { readonly state: undefined; readonly filled: number; readonly won: boolean; readonly chance: number }

const landingOf = (outcome: OutcomeDto, from: { readonly filled: number; readonly won: boolean; readonly chance: number }, fills: number): Landing => {
  const won = from.won || outcome.hits > 0
  const filled = outcome.hits > 0 ? 0 : from.filled + (outcome.fills ?? fills)
  const chance = from.chance * outcome.probability
  return outcome.next.type === "end" ? { state: undefined, filled, won, chance } : { state: outcome.next.index, filled, won, chance }
}

const pointKey = ({ state, filled, won }: Point): string => `${String(state)} ${String(filled)} ${String(won)}`

const merged = (points: readonly Point[]): readonly Point[] => [...points.reduce((all, point) => all.set(pointKey(point), { ...point, chance: point.chance + (all.get(pointKey(point))?.chance ?? 0) }), new Map<string, Point>()).values()]

/** What of a combo is still going on is let go of once it is less than this. */
const NEGLIGIBLE = 1e-10

/** The most jackpots and misses a combo is followed through. */
const LONGEST = 20_000

/** With what chance a combo that had a jackpot leaves the count at so many spins, followed to its end from where its outcomes lead. */
const leftAt = (spec: NormalizedSpecDto, gauge: number, outcomes: readonly OutcomeDto[], won: boolean): Chances => {
  const start = outcomes.map((outcome) => landingOf(outcome, { filled: 0, won, chance: 1 }, 0))
  const follow = (landings: readonly Landing[], ended: Chances, steps: number): Chances => {
    const over = landings.filter((landing) => landing.state === undefined && landing.won)
    const sofar = gathered([...ended, ...over.map((landing) => [Math.min(landing.filled, gauge), landing.chance] as const)])
    const going = merged(landings.filter((landing): landing is Point => landing.state !== undefined))
    if (steps === 0 || going.reduce((sum, { chance }) => sum + chance, 0) < NEGLIGIBLE) return sofar
    const next = going.flatMap((point) => ((state) => (state === undefined ? [] : state.outcomes.map((outcome) => landingOf(outcome, point, state.fillsGauge ?? 0))))(spec.states[point.state]))
    return follow(next, sofar, steps - 1)
  }
  return follow(start, new Map(), LONGEST)
}

/**
 * With what chance the count stands at so many spins once a win that was
 * not the 遊タイム is over: the 時短 its combo ran out of already counted. A
 * machine whose regular game leads off to a c時短 may have won there, and
 * wins there as often from any count.
 */
export const carriesOf = (spec: NormalizedSpecDto, gauge: number): Chances => {
  const early = spec.regularEarlyEnd
  const direct = [...leftAt(spec, gauge, spec.entry, true)].map(([count, chance]) => [count, chance * spec.hitChance] as const)
  const ledOff = early === undefined ? [] : [...leftAt(spec, gauge, early.outcomes, false)].map(([count, chance]) => [count, chance * (1 - spec.hitChance) * early.chance] as const)
  const all = gathered([...direct, ...ledOff])
  const total = totalOf(all)
  return new Map([...all].map(([count, chance]) => [count, chance / total]))
}

/** The sittings from each count, by until when the cabinet is played. */
export type Sittings = Readonly<Record<PlayedUntil, readonly Sitting[]>>

/**
 * The sittings from each of these counts, out of the engine's answers
 * for them and for every count a win may leave. Played through to the
 * 遊タイム, a win that was not it is followed by another sitting from where
 * its combo left the count, and so on: on average, what one such sitting
 * comes to over how likely it is the last.
 */
export const sittingsOf = (counts: readonly number[], carries: Chances, answers: readonly HyenaHuntRowDto[]): Sittings => {
  const byCount = new Map(answers.map((row) => [row.initialSpins, firstWinOf(row)]))
  const again = [...carries].flatMap(([count, chance]) => ((from) => (from === undefined ? [] : [{ chance, from }]))(byCount.get(count)))
  const meanOf = (figure: (from: FirstWin) => number): number => again.reduce((sum, { chance, from }) => sum + chance * figure(from), 0)
  const last = meanOf(({ reach }) => reach)
  const [balls, spins] = [meanOf((from) => from.balls) / last, meanOf((from) => from.spins) / last]
  const first = counts.flatMap((count) => ((from) => (from === undefined ? [] : [from]))(byCount.get(count)))
  return {
    "first-win": first,
    "relief-drive": first.map((from) => ({ initialSpins: from.initialSpins, balls: from.balls + (1 - from.reach) * balls, spins: from.spins + (1 - from.reach) * spins })),
  }
}

/** A sitting as the figures its borders are worked out from: its balls won once over its spins. */
export const figuresOfSitting = ({ balls, spins }: Sitting): Figures => ({ roundChanceOneIn: spins, payoutPerRound: balls, totalChanceOneIn: undefined, spinsPerHour: undefined })

/**
 * What a sitting comes to at a corner and a spin rate, so much of it played
 * with one's own balls; no spin's worth, nor an hour's, for one that pays
 * for none, begun at the 遊タイム itself.
 */
export const sittingValueOf = ({ balls, spins }: Sitting, { rentedPerThousand, exchangedPerHundred, ownShare }: SheetCorner, play: { readonly spinPerformance: number; readonly spinsPerHour: number | undefined }): SheetValue => {
  const ballValue = 100 / exchangedPerHundred
  const costPerThousand = (1 - ownShare) * 1000 + ownShare * rentedPerThousand * ballValue
  const theoreticalValue = balls * ballValue - (spins * costPerThousand) / play.spinPerformance
  const yenPerSpin = spins === 0 ? undefined : theoreticalValue / spins
  return {
    theoreticalValue,
    yenPerSpin,
    ballsGained: balls - (spins * rentedPerThousand) / play.spinPerformance,
    yenPerHour: yenPerSpin === undefined || play.spinsPerHour === undefined ? undefined : yenPerSpin * play.spinsPerHour,
  }
}
