import { MACHINE_BONUSES } from "@p-lens/contracts"
import type { AllotmentDto, EarlyEndDto, NextDto, ConditionsDto, OtherRoundsDto, SpecDto, ProbabilityDto, ReliefDriveDto } from "@p-lens/contracts/pachinko"

import type { Figures } from "../../../../core/pachinko/figures"
import { assembleWorld, modesOf, regularOf, type ModeKind, type ModeView } from "../../../../core/pachinko/world"
import { Err, Ok, type Result } from "../../../../core/result/result"
import { tidyTyped } from "../../../../core/text/tidy"
import { oneInText } from "./spec-text"

/**
 * A field that could not be read, named as the form names it.
 *
 * - `too-fine`: a number written to more places than a spec is kept in, two.
 * - `too-fine-chance`: a chance's 1/x written to more places than it is kept in, four.
 * - `not-whole`: a count that is not a whole number.
 * - `no-attacker`: an attacker named for a 0R, which opens none.
 * - `queued-at-heso`: spins said both to be queued already and to be shot at the heso.
 * - `trigger-on-part`: a lucky trigger on a mode whose combo is counted as part of another's.
 */
export interface FormProblem {
  readonly field: string
  readonly reason: "required" | "not-a-number" | "too-fine" | "too-fine-chance" | "not-whole" | "out-of-range" | "no-attacker" | "queued-at-heso" | "trigger-on-part"
}

type Read<T> = Result<T, FormProblem>

const DECIMAL = /^(\d+)(?:\.(\d+))?$/

/** A typed number as its digits before and after the point; a number, or it says why not. */
const digitsOf = (text: string, field: string): Read<{ readonly whole: string; readonly fraction: string }> => {
  const plain = tidyTyped(text).replaceAll(",", "")
  if (plain === "") return Err({ field, reason: "required" })
  const match = DECIMAL.exec(plain)
  if (match === null) return Err({ field, reason: "not-a-number" })
  const [, whole = "0", fraction = ""] = match
  return Ok({ whole, fraction })
}

/** A typed number as exact hundredths: `319.7` is `31970`. Never through a float, and no finer than a spec is kept. */
const hundredthsOf = (text: string, field: string): Read<number> => {
  const digits = digitsOf(text, field)
  if (!digits.ok) return digits
  return digits.value.fraction.length > 2 ? Err({ field, reason: "too-fine" }) : Ok(Number(digits.value.whole) * 100 + Number(digits.value.fraction.padEnd(2, "0")))
}

/** A percentage as basis points, at most 100%. */
const percentOf = (text: string, field: string): Read<number> => {
  const read = hundredthsOf(text, field)
  return read.ok && read.value > 10_000 ? Err({ field, reason: "out-of-range" }) : read
}

/** Signed balls a spin to two places as hundredths, at most ten either way: `-0.3` is `-30`. Empty is none. */
const supportDriftOf = (text: string, field: string): Read<number> => {
  const plain = tidyTyped(text).replace(/^[−－]/, "-").replace(/^＋/, "+")
  if (plain === "") return Ok(0)
  const negative = plain.startsWith("-")
  const read = hundredthsOf(plain.replace(/^[+-]/, ""), field)
  if (!read.ok) return read
  const hundredths = negative ? -read.value : read.value
  return hundredths < -1000 || hundredths > 1000 ? Err({ field, reason: "out-of-range" }) : Ok(hundredths)
}

/** A whole number, none included: a 0R's rounds. */
const wholeOf = (text: string, field: string): Read<number> => {
  const read = hundredthsOf(text, field)
  return read.ok && read.value % 100 !== 0 ? Err({ field, reason: "not-whole" }) : read.ok ? Ok(read.value / 100) : read
}

const countOf = (text: string, field: string): Read<number> => {
  const read = wholeOf(text, field)
  return read.ok && read.value === 0 ? Err({ field, reason: "out-of-range" }) : read
}

/** A figure above zero, to as many places as it was typed: a figure worked out elsewhere, 1/9.3016, is kept as it came. */
const positiveNumber = (text: string, field: string): Read<number> => {
  const digits = digitsOf(text, field)
  if (!digits.ok) return digits
  const value = Number(`${digits.value.whole}.${digits.value.fraction === "" ? "0" : digits.value.fraction}`)
  return value > 0 ? Ok(value) : Err({ field, reason: "out-of-range" })
}

const optionalPositive = (text: string, field: string): Read<number | undefined> => (tidyTyped(text) === "" ? Ok(undefined) : positiveNumber(text, field))

const problemsOf = (reads: readonly Read<unknown>[]): readonly FormProblem[] => reads.flatMap((read) => (read.ok ? [] : [read.error]))

/** The figures typed in by hand, as text. */
export interface ManualForm {
  readonly roundChanceOneIn: string
  readonly payoutPerRound: string
  readonly totalChanceOneIn: string
  readonly spinsPerHour: string
}

export const EMPTY_MANUAL_FORM: ManualForm = { roundChanceOneIn: "", payoutPerRound: "", totalChanceOneIn: "", spinsPerHour: "" }

export const manualFormOf = (figures: Figures): ManualForm => ({
  roundChanceOneIn: String(Math.round(figures.roundChanceOneIn * 10_000) / 10_000),
  payoutPerRound: String(Math.round(figures.payoutPerRound * 10_000) / 10_000),
  totalChanceOneIn: figures.totalChanceOneIn === undefined ? "" : String(Math.round(figures.totalChanceOneIn * 10_000) / 10_000),
  spinsPerHour: figures.spinsPerHour === undefined ? "" : String(figures.spinsPerHour),
})

/** Figures typed in by hand: the 1R トータル確率 and 1R 平均出玉 are all a theoretical value needs. */
export const readManualForm = (form: ManualForm): Result<Figures, readonly FormProblem[]> => {
  const round = positiveNumber(form.roundChanceOneIn, "1Rトータル確率")
  const payout = positiveNumber(form.payoutPerRound, "1R平均出玉")
  const total = optionalPositive(form.totalChanceOneIn, "トータル確率")
  const speed = optionalPositive(form.spinsPerHour, "1時間の回転数")
  if (!round.ok || !payout.ok || !total.ok || !speed.ok) return Err(problemsOf([round, payout, total, speed]))
  return Ok({ roundChanceOneIn: round.value, payoutPerRound: payout.value, totalChanceOneIn: total.value, spinsPerHour: speed.value })
}

export const REGULAR = "regular"

/**
 * Rounds of a jackpot through one attacker, as text. `prize` and `count`
 * are that attacker's, where they are not the machine's; empty, they are.
 */
export interface RoundsRow {
  readonly rounds: string
  readonly prize: string
  readonly count: string
}

/** Rounds not filled in yet, paying as the machine does. */
export const EMPTY_ROUNDS: RoundsRow = { rounds: "", prize: "", count: "" }

/**
 * One share of an allotment, as text. `next` is `regular` or a mode's key.
 * Its own `rounds`, `prize` and `count` are the first attacker its jackpot
 * opens; `others` are the rounds of the same jackpot through another.
 * `jackpots` is how many jackpots its rounds are won over; empty, one.
 */
export interface AllotmentRow extends RoundsRow {
  readonly share: string
  readonly next: string
  readonly others: readonly RoundsRow[]
  readonly jackpots: string
}

/** A row not filled in yet, leading back to the regular game. */
export const EMPTY_ROW: AllotmentRow = { share: "", next: REGULAR, ...EMPTY_ROUNDS, others: [], jackpots: "" }

export type ModeKindName = ModeKind["type"]

/** One mode, as text. `key` is its stable id within the form. */
export interface ModeForm {
  readonly key: string
  readonly label: string
  readonly kind: ModeKindName
  readonly spins: string
  readonly chance: string
  readonly draws: string
  readonly continuationRate: string
  readonly allotment: readonly AllotmentRow[]
  readonly onMiss: string
  /** The combo at which the lucky trigger moves play on, counting the jackpot that entered the mode. */
  readonly triggerCombo: string
  readonly triggerTo: string
  /** Whether the mode is played without the 電サポ, a 潜確 at the heso: the support drift leaves its spins alone. */
  readonly withoutSupport: boolean
  /** The early end, a c時短, of a mode whose spins run out, undefined where it is said to have none; one it has is to be typed whole. */
  readonly earlyEnd: EarlyEndForm | undefined
  /** Whether an ST's or a 時短's spins are queued already, drawn off the 電サポ at no cost as a leftover queue's are. */
  readonly queued: boolean
  /** The key of the mode its combo is counted as part of; empty, its own. */
  readonly comboOf: string
}

/** The kinds whose spins run out, which alone may end early, be queued, or count toward the 遊タイム. */
export const runsOut = (kind: ModeKindName): boolean => kind === "special-time" || kind === "rapid" || kind === "leftover-queue"

/** The kinds that may be said to be queued: a leftover queue is so by kind. */
export const mayBeQueued = (kind: ModeKindName): boolean => kind === "special-time" || kind === "rapid"

/** Whether a kind's spins count toward the 遊タイム unless said otherwise: a 時短's and a leftover queue's do, an ST's do not. */
const countsByKind = (kind: ModeKindName): boolean => kind === "rapid" || kind === "leftover-queue"

/**
 * Which spins count toward the 遊タイム, as a spec sheet says it once of a
 * machine: the regular game's alone, a 時短's and a leftover queue's too, as
 * they do unless said otherwise, or an ST's as well.
 */
export type ReliefCounting = "regular-alone" | "by-kind" | "all"

const RELIEF_COUNTINGS: readonly ReliefCounting[] = ["by-kind", "all", "regular-alone"]

/** Whether the spins of a kind that runs out count toward a 遊タイム counted so. */
export const countsToward = (counting: ReliefCounting, kind: ModeKindName): boolean => {
  switch (counting) {
    case "regular-alone":
      return false
    case "by-kind":
      return countsByKind(kind)
    case "all":
      return true
  }
}

/** One share of where a 時短 ended early goes, as text: its share in percent and where. */
export interface EarlyEndRow {
  readonly share: string
  readonly next: string
}

/** An early end, a c時短, as typed: its chance on each spin that is no jackpot as 1/x, and where play goes then. */
export interface EarlyEndForm {
  readonly chance: string
  readonly to: readonly EarlyEndRow[]
}

/** An early end said to be there, with its chance not typed yet: all of it back to the regular game until said otherwise. */
export const NEW_EARLY_END: EarlyEndForm = { chance: "", to: [{ share: "100", next: REGULAR }] }

/**
 * The 遊タイム as typed: its count in spins, the key of the mode it leads to,
 * and which spins are counted — undefined where a basis read back counts one
 * ST and not another, which is to be chosen again rather than taken for one
 * of them.
 */
export interface ReliefDriveForm {
  readonly gauge: string
  readonly to: string
  readonly counting: ReliefCounting | undefined
}

/** A 遊タイム said to be there, with nothing of it typed yet: its spins counted as they mostly are. */
export const NEW_RELIEF_DRIVE: ReliefDriveForm = { gauge: "", to: "", counting: "by-kind" }

/** A 期待値基礎値 being entered: the spec, and what a round really yields. */
export interface BasisForm {
  readonly regularOneIn: string
  readonly firstHit: readonly AllotmentRow[]
  readonly modes: readonly ModeForm[]
  /** The 遊タイム, undefined where the machine is said to have none; one it has is to be typed whole. */
  readonly reliefDrive: ReliefDriveForm | undefined
  /** The setting level the formula's figures were read at, said by its toggle and kept through a remaking. Undefined where none is said. */
  readonly assumedSettingLevel: number | undefined
  /** The regular game's c時短, undefined where it is said to have none; one it has is to be typed whole. */
  readonly regularEarlyEnd: EarlyEndForm | undefined
  readonly prizeBalls: string
  readonly count: string
  readonly measuredPayout: string
  /** 電サポ中の増減 in balls a spin, `-0.3` for 0.3 of a ball lost; empty, there is none. */
  readonly supportDrift: string
  readonly spinsPerHour: string
}

export const newMode = (key: string, label: string): ModeForm => ({
  key,
  label,
  kind: "rushing",
  spins: "",
  chance: "",
  draws: "",
  continuationRate: "",
  allotment: [{ ...EMPTY_ROW, share: "100", rounds: "10", next: key }],
  onMiss: REGULAR,
  triggerCombo: "",
  triggerTo: "",
  withoutSupport: false,
  earlyEnd: undefined,
  queued: false,
  comboOf: "",
})

/** A starting point most specs are a few edits away from: a first jackpot, half into a RUSH. */
export const STARTING_BASIS: BasisForm = {
  regularOneIn: "319.7",
  firstHit: [
    { ...EMPTY_ROW, share: "50", rounds: "3" },
    { ...EMPTY_ROW, share: "50", rounds: "3", next: "m1" },
  ],
  modes: [{ ...newMode("m1", "RUSH"), continuationRate: "80" }],
  reliefDrive: undefined,
  assumedSettingLevel: undefined,
  regularEarlyEnd: undefined,
  prizeBalls: "15",
  count: "10",
  measuredPayout: "",
  supportDrift: "",
  spinsPerHour: "",
}

/** A key no mode of the form has yet. */
export const freshModeKey = (modes: readonly ModeForm[]): string =>
  `m${Math.max(0, ...modes.map((mode) => Number(mode.key.slice(1)) || 0)) + 1}`

const nextOf = (next: string): NextDto => (next === REGULAR ? { type: "regular" } : { type: "mode", mode: next })

/** A typed 1/x as exact ten-thousandths of x: `1.583` is `15830`. Never through a float. */
const tenThousandthsOf = (text: string, field: string): Read<number> => {
  const digits = digitsOf(text, field)
  if (!digits.ok) return digits
  return digits.value.fraction.length > 4 ? Err({ field, reason: "too-fine-chance" }) : Ok(Number(digits.value.whole) * 10_000 + Number(digits.value.fraction.padEnd(4, "0")))
}

/**
 * A typed 1/x as a ratio, x to four places: to two it is 1 in x as ever, a third place is written as
 * 10 in ten times x (`1.583` is 10 in 15.83) and a fourth as 100 in a hundred times x, so that what
 * was written to two is unchanged.
 */
const ratioOf = (text: string, field: string): Read<ProbabilityDto> => {
  const read = tenThousandthsOf(text, field)
  if (!read.ok) return read
  const x = read.value
  if (x === 0) return Err({ field, reason: "out-of-range" })
  return Ok(x % 100 === 0 ? { type: "ratio", numerator: 1, denominatorHundredths: x / 100 } : x % 10 === 0 ? { type: "ratio", numerator: 10, denominatorHundredths: x / 10 } : { type: "ratio", numerator: 100, denominatorHundredths: x })
}

const rateOf = (text: string, field: string): Read<ProbabilityDto> => {
  const read = percentOf(text, field)
  return read.ok ? Ok({ type: "percent", basisPoints: read.value }) : read
}

/** A count that may be left empty: then it is the machine's. */
const ownCountOf = (text: string, field: string): Read<number | undefined> => (tidyTyped(text) === "" ? Ok(undefined) : countOf(text, field))

const roundsOf = (row: RoundsRow, at: string, roundsRead: (text: string, field: string) => Read<number>): Result<OtherRoundsDto, readonly FormProblem[]> => {
  const rounds = roundsRead(row.rounds, `${at}のR数`)
  const prize = ownCountOf(row.prize, `${at}の賞球`)
  const count = ownCountOf(row.count, `${at}のカウント`)
  return rounds.ok && prize.ok && count.ok
    ? Ok({ rounds: rounds.value, ...(prize.value === undefined ? {} : { prizeBalls: prize.value }), ...(count.value === undefined ? {} : { count: count.value }) })
    : Err(problemsOf([rounds, prize, count]))
}

/** The jackpots a share's rounds are won over, where any are typed: no more than the catalog takes a bonus to be won over. */
const jackpotsOf = (text: string, field: string): Read<number | undefined> => {
  const read = ownCountOf(text, field)
  return read.ok && read.value !== undefined && read.value > MACHINE_BONUSES.jackpots ? Err({ field, reason: "out-of-range" }) : read
}

/** What a 0R is given that only an attacker could take: a prize, a count, or rounds through another. */
const unopenedProblems = (first: OtherRoundsDto, others: readonly unknown[], at: string): readonly FormProblem[] =>
  first.rounds > 0
    ? []
    : [
        ...(first.prizeBalls === undefined ? [] : [{ field: `${at}の賞球`, reason: "no-attacker" } as const]),
        ...(first.count === undefined ? [] : [{ field: `${at}のカウント`, reason: "no-attacker" } as const]),
        ...(others.length === 0 ? [] : [{ field: `${at}の別アタッカー`, reason: "no-attacker" } as const]),
      ]

const shareOf = (row: AllotmentRow, at: string): Result<AllotmentDto, readonly FormProblem[]> => {
  const share = percentOf(row.share, `${at}の振分`)
  const first = roundsOf(row, at, wholeOf)
  const others = row.others.map((other, index) => roundsOf(other, `${at}の別アタッカー${index + 1}`, countOf))
  const jackpots = jackpotsOf(row.jackpots, `${at}の大当り回数`)
  const problems = [
    ...problemsOf([share, jackpots]),
    ...(first.ok ? unopenedProblems(first.value, row.others, at) : first.error),
    ...others.flatMap((other) => (other.ok ? [] : other.error)),
  ]
  return share.ok && first.ok && jackpots.ok && problems.length === 0
    ? Ok({
        shareBasisPoints: share.value,
        ...first.value,
        next: nextOf(row.next),
        ...(others.length === 0 ? {} : { otherRounds: others.flatMap((other) => (other.ok ? [other.value] : [])) }),
        ...(jackpots.value === undefined || jackpots.value === 1 ? {} : { jackpots: jackpots.value }),
      })
    : Err(problems)
}

const allotmentOf = (rows: readonly AllotmentRow[], at: string): Result<readonly AllotmentDto[], readonly FormProblem[]> => {
  const reads = rows.map((row, index) => shareOf(row, `${at} ${index + 1}行目`))
  const problems = reads.flatMap((read) => (read.ok ? [] : read.error))
  return problems.length > 0 ? Err(problems) : Ok(reads.flatMap((read) => (read.ok ? [read.value] : [])))
}

const kindOf = (mode: ModeForm): Read<ModeKind> => {
  switch (mode.kind) {
    case "special-time": {
      const spins = countOf(mode.spins, `${mode.label}の回転数`)
      const chance = ratioOf(mode.chance, `${mode.label}の確率`)
      if (!spins.ok) return spins
      return chance.ok ? Ok({ type: "special-time", spins: spins.value, chance: chance.value }) : chance
    }
    case "rapid": {
      const spins = countOf(mode.spins, `${mode.label}の回転数`)
      if (!spins.ok) return spins
      if (mode.chance.trim() === "") return Ok({ type: "rapid", spins: spins.value, chance: undefined })
      const chance = ratioOf(mode.chance, `${mode.label}の確率`)
      return chance.ok ? Ok({ type: "rapid", spins: spins.value, chance: chance.value }) : chance
    }
    case "leftover-queue": {
      const draws = countOf(mode.draws, `${mode.label}の残保留の数`)
      return draws.ok ? Ok({ type: "leftover-queue", draws: draws.value }) : draws
    }
    case "rushing": {
      const rate = rateOf(mode.continuationRate, `${mode.label}の継続率`)
      const spins = ownCountOf(mode.spins, `${mode.label}の電サポ回数`)
      if (!rate.ok) return rate
      return spins.ok ? Ok({ type: "rushing", continuationRate: rate.value, spins: spins.value }) : spins
    }
    case "until-hit": {
      if (tidyTyped(mode.chance) === "") return Ok({ type: "until-hit", chance: undefined })
      const chance = ratioOf(mode.chance, `${mode.label}の確率`)
      return chance.ok ? Ok({ type: "until-hit", chance: chance.value }) : chance
    }
  }
}

/** An early end as typed: none where it is said there is none, and otherwise its chance and every share of where it goes. */
const earlyEndOf = (typed: EarlyEndForm | undefined, label: string): Result<EarlyEndDto | undefined, readonly FormProblem[]> => {
  if (typed === undefined) return Ok(undefined)
  const chance = ratioOf(typed.chance, `${label}のc時短の確率`)
  const shares = typed.to.map((row, index) => percentOf(row.share, `${label}のc時短 ${index + 1}行目の振分`))
  const problems = problemsOf([chance, ...shares])
  if (!chance.ok || problems.length > 0) return Err(problems)
  return Ok({ chance: chance.value, to: typed.to.flatMap((row, index) => ((share) => (share?.ok === true ? [{ shareBasisPoints: share.value, next: nextOf(row.next) }] : []))(shares[index])) })
}

/** Whether a mode's spins count toward the 遊タイム, said only where it is otherwise than its kind's do. */
const reliefCountedOf = (kind: ModeKindName, counting: ReliefCounting | undefined): boolean | undefined => {
  if (counting === undefined || !runsOut(kind)) return undefined
  const counted = countsToward(counting, kind)
  return counted === countsByKind(kind) ? undefined : counted
}

const modeOf = (mode: ModeForm, counting: ReliefCounting | undefined): Result<ModeView, readonly FormProblem[]> => {
  const kind = kindOf(mode)
  const earlyEnd = earlyEndOf(runsOut(mode.kind) ? mode.earlyEnd : undefined, mode.label)
  const allotment = allotmentOf(mode.allotment, mode.label)
  const triggerCombo = mode.triggerTo === "" ? Ok(undefined) : countOf(mode.triggerCombo, `${mode.label}のラッキートリガーの連数`)
  const label: Read<string> = mode.label.trim() === "" ? Err({ field: "モード名", reason: "required" }) : Ok(mode.label.trim())
  const queued = mayBeQueued(mode.kind) && mode.queued
  const queuedAtHeso: Read<undefined> = queued && mode.withoutSupport ? Err({ field: `${mode.label}の保留消化`, reason: "queued-at-heso" }) : Ok(undefined)
  const triggerOnPart: Read<undefined> = mode.comboOf !== "" && mode.triggerTo !== "" ? Err({ field: `${mode.label}のラッキートリガー`, reason: "trigger-on-part" }) : Ok(undefined)
  const problems = [...problemsOf([kind, triggerCombo, label, queuedAtHeso, triggerOnPart]), ...(allotment.ok ? [] : allotment.error), ...(earlyEnd.ok ? [] : earlyEnd.error)]
  if (!kind.ok || !allotment.ok || !triggerCombo.ok || !label.ok || !earlyEnd.ok || !queuedAtHeso.ok || !triggerOnPart.ok) return Err(problems)
  return Ok({
    id: mode.key,
    label: label.value,
    kind: kind.value,
    allotment: allotment.value,
    onMiss: nextOf(mode.onMiss),
    luckyTrigger: triggerCombo.value === undefined ? undefined : { atCombo: triggerCombo.value, to: mode.triggerTo },
    withoutSupport: mode.withoutSupport,
    earlyEnd: earlyEnd.value,
    reliefCounted: reliefCountedOf(mode.kind, counting),
    queued,
    comboOf: mode.comboOf === "" ? undefined : mode.comboOf,
  })
}

/** The 遊タイム as typed: none where the machine is said to have none, and otherwise its count, a mode it leads to and which spins it counts, all required. */
const reliefDriveOf = (form: BasisForm): Result<ReliefDriveDto | undefined, readonly FormProblem[]> => {
  const typed = form.reliefDrive
  if (typed === undefined) return Ok(undefined)
  const spins = countOf(typed.gauge, "遊タイム発動までの回転数")
  const to = form.modes.some((mode) => mode.key === typed.to) ? Ok(typed.to) : Err<FormProblem>({ field: "遊タイムの移行先", reason: "required" })
  const counting: Read<ReliefCounting> = typed.counting === undefined ? Err({ field: "遊タイムまでに数える回転", reason: "required" }) : Ok(typed.counting)
  const problems = problemsOf([spins, to, counting])
  return spins.ok && to.ok && counting.ok ? Ok({ gauge: spins.value, to: to.value }) : Err(problems)
}

export interface ReadBasis {
  readonly spec: SpecDto
  readonly conditions: ConditionsDto
  readonly spinsPerHour: number | undefined
}

/**
 * The basis as a spec and conditions the engine can be handed, or every field
 * that could not be read. Whether the spec makes sense — shares summing to
 * 100%, a combo that ends — is the engine's to say.
 */
export const readBasisForm = (form: BasisForm): Result<ReadBasis, readonly FormProblem[]> => {
  const regular = ratioOf(form.regularOneIn, "通常時の大当り確率")
  const firstHit = allotmentOf(form.firstHit, "初当り")
  const modes = form.modes.map((mode) => modeOf(mode, form.reliefDrive?.counting))
  const prize = countOf(form.prizeBalls, "賞球")
  const count = countOf(form.count, "カウント")
  const measured = optionalPositive(form.measuredPayout, "実測の1R出玉")
  const drift = supportDriftOf(form.supportDrift, "電サポ中の増減")
  const speed = optionalPositive(form.spinsPerHour, "1時間の回転数")
  const reliefDrive = reliefDriveOf(form)
  const regularEarlyEnd = earlyEndOf(form.regularEarlyEnd, "通常時")
  const problems = [
    ...problemsOf([regular, prize, count, measured, drift, speed]),
    ...(firstHit.ok ? [] : firstHit.error),
    ...(reliefDrive.ok ? [] : reliefDrive.error),
    ...(regularEarlyEnd.ok ? [] : regularEarlyEnd.error),
    ...modes.flatMap((mode) => (mode.ok ? [] : mode.error)),
  ]
  if (problems.length > 0 || !regular.ok || !firstHit.ok || !prize.ok || !count.ok || !measured.ok || !drift.ok || !speed.ok || !reliefDrive.ok || !regularEarlyEnd.ok) return Err(problems)
  return Ok({
    spec: assembleWorld(
      { chance: regular.value, allotment: firstHit.value, reliefDrive: reliefDrive.value, assumedSettingLevel: form.assumedSettingLevel, earlyEnd: regularEarlyEnd.value },
      modes.flatMap((mode) => (mode.ok ? [mode.value] : [])),
      { prizeBalls: prize.value, count: count.value },
    ),
    conditions: {
      roundPayout: measured.value === undefined ? { type: "from-spec" } : { type: "measured", balls: measured.value },
      ...(drift.value === 0 ? {} : { supportDrift: { hundredthsPerSpin: drift.value } }),
    },
    spinsPerHour: speed.value,
  })
}

const hundredthsText = (hundredths: number): string => (hundredths / 100).toFixed(2).replace(/\.?0+$/, "")

/** A chance as it is typed in a field of 1/x: one stored as a percentage as the x it comes to, to the four places a field takes, and none that never comes. */
export const chanceTyped = (chance: ProbabilityDto): string => {
  if (chance.type === "ratio") return oneInText(chance.numerator, chance.denominatorHundredths)
  return chance.basisPoints === 0 ? "" : oneInText(chance.basisPoints, 1_000_000)
}

/** A rate as it is typed in a field of percent: one stored as a ratio as the percentage it comes to, to the two places a field takes. */
const rateTyped = (rate: ProbabilityDto): string =>
  hundredthsText(rate.type === "percent" ? rate.basisPoints : Math.round((rate.numerator * 1_000_000) / rate.denominatorHundredths))

const ownCountText = (count: number | undefined): string => (count === undefined ? "" : String(count))

const roundsRowOf = (rounds: OtherRoundsDto): RoundsRow => ({ rounds: String(rounds.rounds), prize: ownCountText(rounds.prizeBalls), count: ownCountText(rounds.count) })

const rowsOf = (allotment: readonly AllotmentDto[]): readonly AllotmentRow[] =>
  allotment.map((share) => ({
    share: hundredthsText(share.shareBasisPoints),
    next: share.next.type === "regular" ? REGULAR : share.next.mode,
    ...roundsRowOf(share),
    others: (share.otherRounds ?? []).map(roundsRowOf),
    jackpots: ownCountText(share.jackpots),
  }))

const earlyEndFormOf = (earlyEnd: EarlyEndDto | undefined): EarlyEndForm | undefined =>
  earlyEnd === undefined
    ? undefined
    : {
        chance: chanceTyped(earlyEnd.chance),
        to: earlyEnd.to.map((share) => ({ share: hundredthsText(share.shareBasisPoints), next: share.next.type === "regular" ? REGULAR : share.next.mode })),
      }

/** Which spins a stored basis counts toward its 遊タイム, where its modes all go by one of the ways a sheet says it. */
const reliefCountingOf = (modes: readonly ModeView[]): ReliefCounting | undefined =>
  RELIEF_COUNTINGS.find((counting) => modes.every((mode) => mode.reliefCounted === reliefCountedOf(mode.kind.type, counting)))

/** A stored basis back as a form, for remaking a formula from it: its world read through the queries. */
export const basisFormOf = (spec: SpecDto, conditions: ConditionsDto, spinsPerHour: number | undefined): BasisForm => {
  const regular = regularOf(spec)
  return {
    regularOneIn: regular === undefined ? "" : chanceTyped(regular.chance),
    firstHit: regular === undefined ? [] : rowsOf(regular.allotment),
    modes: modesOf(spec).map((mode) => ({
      key: mode.id,
      label: mode.label,
      kind: mode.kind.type,
      spins: ownCountText(mode.kind.type === "special-time" || mode.kind.type === "rapid" || mode.kind.type === "rushing" ? mode.kind.spins : undefined),
      chance: ((own) => (own === undefined ? "" : chanceTyped(own)))(mode.kind.type === "special-time" || mode.kind.type === "rapid" || mode.kind.type === "until-hit" ? mode.kind.chance : undefined),
      draws: mode.kind.type === "leftover-queue" ? String(mode.kind.draws) : "",
      continuationRate: mode.kind.type === "rushing" ? rateTyped(mode.kind.continuationRate) : "",
      allotment: rowsOf(mode.allotment),
      onMiss: mode.onMiss.type === "regular" ? REGULAR : mode.onMiss.mode,
      triggerCombo: mode.luckyTrigger === undefined ? "" : String(mode.luckyTrigger.atCombo),
      triggerTo: mode.luckyTrigger?.to ?? "",
      withoutSupport: mode.withoutSupport,
      earlyEnd: earlyEndFormOf(mode.earlyEnd),
      queued: mode.queued,
      comboOf: mode.comboOf ?? "",
    })),
    reliefDrive: regular?.reliefDrive === undefined ? undefined : { gauge: String(regular.reliefDrive.gauge), to: regular.reliefDrive.to, counting: reliefCountingOf(modesOf(spec)) },
    assumedSettingLevel: regular?.assumedSettingLevel,
    regularEarlyEnd: earlyEndFormOf(regular?.earlyEnd),
    prizeBalls: String(spec.resources.payout.prizeBalls),
    count: String(spec.resources.payout.count),
    measuredPayout: conditions.roundPayout.type === "measured" ? String(conditions.roundPayout.balls) : "",
    supportDrift: conditions.supportDrift === undefined ? "" : hundredthsText(conditions.supportDrift.hundredthsPerSpin),
    spinsPerHour: spinsPerHour === undefined ? "" : String(spinsPerHour),
  }
}
