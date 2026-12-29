import type {
  HuntDto,
  PlayDto,
  PlayedDto,
  SegmentDto,
  PathDto,
  TheoreticalValueDto,
  WeightDto,
} from "@p-lens/contracts/pachislot"

import { likelyNeededOf } from "../../core/pachislot/hand"
import { countedSegmentsOf, mirroredCountsOf, segmentsOf } from "../../core/pachislot/observation"
import { pathOf, standingOf } from "../../core/pachislot/path"
import { priorFor } from "../../core/pachislot/prior"
import type { FormulaId } from "../../core/pachislot/formula"
import { counterBonusOf, diagnosedWeightsOf, GAMES_PER_HOUR, huntPlayOf, playOf, readableBy, settingLevelsOf, type Weighing } from "../../core/pachislot/weighing"
import type { PlayTerms } from "../../core/parlor/terms"
import type { Checkpoint } from "../../core/play-log/checkpoint"
import { outlayToldOf } from "../../core/play-log/outlay-told"
import { Err, Ok, mapOk } from "../../core/result/result"
import type { EngineClient } from "../../pachislot-engine/client/client"
import type { Outcome } from "../errors"
import { fromPachislotEngine } from "../lift"

/**
 * What a cabinet looks like by what has been seen at it: how likely each
 * setting level is, the theoretical 機械割 and medals of a game under those
 * odds, and — with the play's terms — the yen an hour of play is worth and
 * the theoretical value of the games played so far.
 */
export interface PlayOutlook {
  /**
   * Whether the figures below rest on anything: something seen at the
   * cabinet, or a 設定配分 the player chose for it. With neither they are an
   * even spread's alone, which says nothing of this cabinet.
   */
  readonly grounded: boolean
  readonly settingLevels: readonly WeightDto[]
  /** The setting level the player diagnosed the cabinet at, which the figures below are worked out at in place of the odds above; none where none was said. */
  readonly diagnosedSettingLevel: number | undefined
  readonly payoutRate: number
  /** Theoretical medals a game; none on an AT machine before a game is played, its games being worth what their count makes them. */
  readonly netPerGame: number | undefined
  readonly theoreticalValuePerHour: number | undefined
  /** Whether the play has terms to put its theoretical value in yen. */
  readonly priced: boolean
  /** Whether the cash its value is worked out on is what its games likely took, nobody having said the outlay. */
  readonly outlayLikely: boolean
  /** What the games played so far are worth; none before a game is played, or without terms. */
  readonly theoreticalValue: number | undefined
  /**
   * On an AT machine, what playing on from where the play stands until the
   * next AT is over is worth — 天井狙い — under the same odds, its regular
   * games played from cash as `huntPlayOf` says: its yen only with terms.
   * None on a machine of bonuses.
   */
  readonly hunt: HuntDto | undefined
}

/**
 * Terms for a play that has none: a medal at a yen, nothing rented. The
 * engine takes only positive prices, and the yen it gives back for these is
 * never shown — only the 機械割 and medals, which no terms change.
 */
const UNPRICED: PlayDto = { medalValue: 1, rentalPrice: 1, cashShare: 0 }

/** What a play's log says was seen, as the engine takes it, and the games it is to weigh. */
interface Observed {
  readonly seen: boolean
  readonly segments: readonly SegmentDto[]
  readonly path: PathDto | undefined
  readonly played: PlayedDto
}

/**
 * What was seen: on an AT machine, the path its play went through, which is
 * also the games weighed, and what was counted in its regular games; on a
 * machine of bonuses, what the counter and the counting show, and the games
 * played — or an hour's, before any.
 */
const observedOf = (weighing: Weighing, ordered: readonly Checkpoint[], played: number): Outcome<Observed> => {
  if (weighing.formula.normalized.atRules !== undefined) {
    const path = pathOf(ordered) ?? { start: { sinceTrigger: 0, sinceAt: 0, misses: 0, afterReset: false }, legs: [] }
    const counted = countedSegmentsOf(ordered, mirroredCountsOf(weighing.formula.normalized, ordered))
    const walked = path.legs.length > 0 || Object.values(path.start).some((said) => said !== undefined && said !== 0 && said !== false)
    return Ok({ seen: walked || counted.length > 0, segments: counted, path, played: { type: "path", path } })
  }
  const segments = segmentsOf(ordered, counterBonusOf(weighing.formula.normalized))
  if (!segments.ok) return Err({ type: "pachislot-play", problem: segments.error })
  return Ok({ seen: segments.value.some((segment) => segment.games > 0), segments: segments.value, path: undefined, played: { type: "games", games: played > 0 ? played : GAMES_PER_HOUR } })
}

/** A play read by a formula: its log as the formula names it, what was seen, and the setting levels that makes likely. */
interface Read {
  readonly ordered: readonly Checkpoint[]
  readonly played: number
  readonly observed: Observed
  readonly settingLevels: readonly WeightDto[]
  /** How likely what was seen was by the formula, for setting it against another's over the same play. */
  readonly logEvidence: number
}

/** The setting levels a play's log makes likely, under the play's prior. What the log counted under names the formula lacks is left out (`readableBy`). */
const readBy = async (engine: EngineClient, weighing: Weighing, log: readonly Checkpoint[]): Promise<Outcome<Read>> => {
  const ordered = readableBy(weighing.formula, log)
  const played = ordered.at(-1)?.spins ?? 0
  const observed = observedOf(weighing, ordered, played)
  if (!observed.ok) return observed
  const { segments, path } = observed.value
  const prior = priorFor(weighing.prior, settingLevelsOf(weighing.formula))
  if (!prior.ok) return Err({ type: "pachislot-play", problem: prior.error })
  const posterior = fromPachislotEngine(
    await engine.call("posterior", {
      source: { type: "normalized", normalized: weighing.formula.normalized },
      segments,
      ...(path === undefined ? {} : { path }),
      ...(prior.value === undefined ? {} : { prior: prior.value }),
    }),
  )
  return mapOk(posterior, (found) => ({ ordered, played, observed: observed.value, settingLevels: found.settingLevels, logEvidence: found.logEvidence }))
}

/** What playing on from where a play stands until the next AT is over is worth; none on a machine of bonuses. */
const huntedFrom = async (engine: EngineClient, weighing: Weighing, read: Read, terms: PlayTerms | undefined): Promise<Outcome<HuntDto | undefined>> => {
  const { normalized } = weighing.formula
  const { path } = read.observed
  if (path === undefined || normalized.atRules === undefined) return Ok(undefined)
  const hunts = await engine.call("hunt", {
    source: { type: "normalized", normalized },
    weights: diagnosedWeightsOf(weighing) ?? read.settingLevels,
    play: terms === undefined ? UNPRICED : huntPlayOf(terms, normalized.atRules, normalized.bet),
    seats: [standingOf(path, normalized)],
  })
  return mapOk(fromPachislotEngine(hunts), (rows) => rows[0])
}

/** One formula's word on a play set beside others': what playing on is worth by it. */
export interface HuntBeside {
  readonly id: FormulaId
  readonly hunt: HuntDto
}

/**
 * What playing on is worth by each of several formulas, all else of the
 * play the same: its log, its 設定配分, a diagnosis and its terms. One at a
 * time, for what the person typed since to be weighed between, and no
 * further once nobody waits (`wanted`). A formula that cannot read the play
 * — it has no such mode, no such bonus — has no word on it and is left out.
 */
export const huntBeside = async (
  engine: EngineClient,
  weighings: readonly Weighing[],
  log: readonly Checkpoint[],
  terms: PlayTerms | undefined,
  wanted: () => boolean,
): Promise<readonly HuntBeside[]> =>
  weighings.reduce<Promise<readonly HuntBeside[]>>(async (before, weighing) => {
    const told = await before
    if (!wanted()) return told
    const read = await readBy(engine, weighing, log)
    const hunt = read.ok ? await huntedFrom(engine, weighing, read.value, terms) : read
    return hunt.ok && hunt.value !== undefined ? [...told, { id: weighing.formula.id, hunt: hunt.value }] : told
  }, Promise.resolve([]))

/** How likely a play was by one formula, as a natural logarithm: minus infinity where it could not have gone so. */
export interface EvidenceBeside {
  readonly id: FormulaId
  readonly logEvidence: number
}

const couldNotHaveGoneSo = (read: Outcome<Read>): boolean => !read.ok && read.error.type === "pachislot-engine" && read.error.failure.type === "engine" && read.error.failure.error.type === "contradictory-evidence"

/**
 * How likely a play was by each of several formulas, the first the one the
 * rest are hypotheses of: what came and what did not, a play left with
 * nothing won telling as much as one that won. A formula that reads
 * something else of the play than the first does — it counts a small role
 * the first has not — is not set against it and is left out, as the
 * likelihoods of two different things say nothing of each other; and so is
 * one that cannot read it.
 */
export const evidenceBeside = async (engine: EngineClient, weighings: readonly Weighing[], log: readonly Checkpoint[], wanted: () => boolean): Promise<readonly EvidenceBeside[]> => {
  const seenBy = (weighing: Weighing): string => {
    const ordered = readableBy(weighing.formula, log)
    const observed = observedOf(weighing, ordered, ordered.at(-1)?.spins ?? 0)
    return observed.ok && ordered.at(-1)?.spins !== ordered.at(0)?.spins ? JSON.stringify([observed.value.segments, observed.value.path]) : ""
  }
  const [first] = weighings
  const seen = first === undefined ? "" : seenBy(first)
  if (seen === "") return []
  return weighings.reduce<Promise<readonly EvidenceBeside[]>>(async (before, weighing) => {
    const told = await before
    if (!wanted() || seenBy(weighing) !== seen) return told
    const read = await readBy(engine, weighing, log)
    const logEvidence = read.ok ? read.value.logEvidence : couldNotHaveGoneSo(read) ? Number.NEGATIVE_INFINITY : undefined
    return logEvidence === undefined ? told : [...told, { id: weighing.formula.id, logEvidence }]
  }, Promise.resolve([]))
}

/** A play weighed as far as its value: how it was read, the terms it was played on, and what its games are worth under them. */
interface Valued {
  readonly read: Read
  readonly play: PlayDto | undefined
  readonly value: TheoreticalValueDto
}

/**
 * A play read, and the theoretical value of the games played under the odds
 * that makes — on a machine of bonuses, of an hour's play before any. The
 * outlay and the savings drawn the log last gives say how much of the play
 * was rented for cash and how much drawn from savings; an outlay nobody has
 * said is told from the games (`likelyNeededOf`).
 */
const valuedOf = async (engine: EngineClient, weighing: Weighing, log: readonly Checkpoint[], terms: PlayTerms | undefined): Promise<Outcome<Valued>> => {
  const read = await readBy(engine, weighing, log)
  if (!read.ok) return read
  const { ordered, played, observed, settingLevels } = read.value
  const source = { type: "normalized", normalized: weighing.formula.normalized } as const
  const weigh = async (play: PlayDto) =>
    fromPachislotEngine(
      await engine.call("theoreticalValue", { source, conditions: weighing.formula.conditions, weights: diagnosedWeightsOf(weighing) ?? settingLevels, play, played: observed.played }),
    )
  const unpriced = await weigh(UNPRICED)
  if (!unpriced.ok) return unpriced
  const play = playOf(terms, {
    bet: weighing.formula.normalized.bet,
    games: played,
    outlay: outlayToldOf(ordered),
    replay: ordered.findLast((checkpoint) => checkpoint.replay !== undefined)?.replay,
    likelyNeeded: likelyNeededOf(ordered, weighing.formula),
    payoutRate: unpriced.value.payoutRate,
  })
  const valued = play === undefined ? unpriced : await weigh(play)
  return mapOk(valued, (value) => ({ read: read.value, play, value }))
}

/**
 * What the games a pachislot play's log gives are worth, as `weighPlay`
 * says, and nothing more: none before a game is played, or without terms.
 * For recording a play, which wants its value alone, not what playing on
 * would be worth.
 */
export const weighTheoreticalValue = async (engine: EngineClient, weighing: Weighing, ordered: readonly Checkpoint[], terms: PlayTerms | undefined): Promise<Outcome<number | undefined>> =>
  mapOk(await valuedOf(engine, weighing, ordered, terms), (valued) => (valued.play === undefined || valued.read.played === 0 ? undefined : valued.value.yen))

/**
 * A pachislot play weighed by its log: its value as `valuedOf` says, and on
 * an AT machine what playing on from where it stands until the next AT is
 * over is worth.
 */
export const weighPlay = async (
  engine: EngineClient,
  weighing: Weighing,
  ordered: readonly Checkpoint[],
  terms: PlayTerms | undefined,
): Promise<Outcome<PlayOutlook>> => {
  const valued = await valuedOf(engine, weighing, ordered, terms)
  if (!valued.ok) return valued
  const { read, play, value } = valued.value
  const { observed, settingLevels, played } = read
  const rules = weighing.formula.normalized.atRules
  const hunted = await huntedFrom(engine, weighing, read, terms)
  if (!hunted.ok) return hunted
  return Ok({
    grounded: observed.seen || weighing.prior.type !== "even",
    settingLevels,
    diagnosedSettingLevel: diagnosedWeightsOf(weighing) === undefined ? undefined : weighing.diagnosedSettingLevel,
    payoutRate: value.payoutRate,
    netPerGame: rules !== undefined && played === 0 ? undefined : value.netPerGame,
    theoreticalValuePerHour: play === undefined ? undefined : value.yenPerHour,
    priced: play !== undefined,
    outlayLikely: play !== undefined && played > 0 && outlayToldOf(ordered) === undefined,
    theoreticalValue: play === undefined || played === 0 ? undefined : value.yen,
    hunt: hunted.value,
  })
}
