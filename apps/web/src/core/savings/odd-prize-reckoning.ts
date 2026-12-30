import { decimal, multiply, subtract, type Decimal } from "../decimal/decimal"
import { exchangeRateOf, type PlayTerms } from "../parlor/terms"
import { workedOut, type WrittenRate } from "../valuation/valuation"
import { specialTokensAt, wholeYenAt } from "./prize-exchange"

/** The special prizes the stages may step down by, in yen: a counter's smallest special prize is one of them. */
export const STAGE_STEPS = [100, 500, 1000] as const

export type StageStep = (typeof STAGE_STEPS)[number]

/** The step the stages start at, until another is chosen: a 500円 special prize is the smallest at many counters. */
const DEFAULT_STAGE_STEP: StageStep = 500

/** A step as kept, or the default where nothing, or nothing it could be, is kept. */
export const readStageStep = (kept: string | undefined): StageStep => STAGE_STEPS.find((step) => String(step) === kept) ?? DEFAULT_STAGE_STEP

/** How many stages are set out at most, the nearest first: enough to choose from, few enough to read. */
const MOST_STAGES = 20

/**
 * A count of tokens to stop at so that they exchange for a sum of special
 * prizes and no odd prizes: the tokens kept, the special prizes they come
 * to — the fewest whole tokens the counter counts out for them, so none
 * is left to be given as sweets — and the tokens to be played before them.
 */
export interface Stage {
  readonly kept: number
  readonly specialPrizes: Decimal
  readonly toPlay: number
}

const whole = (value: number | bigint): Decimal => decimal(BigInt(value), 0)

/** A sum of yen, or tokens for what they are paid for, with a broker's fee, a percentage, taken off: ¥1,000 less 2% is ¥980. */
const lessFee = (paid: Decimal, feePercent: Decimal): Decimal => multiply(paid, multiply(subtract(whole(100), feePercent), decimal(1n, 2)))

/** A step as it is paid for with a broker's fee taken off it. */
export const stepLessFee = (step: StageStep, feePercent: Decimal): Decimal => lessFee(whole(step), feePercent)

/** A corner's exchange as a book would write its rate, for the board it is of to be read back from. */
const writtenRateOf = (exchange: PlayTerms["exchange"]): WrittenRate => workedOut(exchangeRateOf({ exchange }))

/** The fewest whole tokens a sum of yen is exchanged from, as a prize exchange counts them: at 5.15枚 for ¥100, ¥9,500 is 489.25 medals, so 490; at 28.57143玉, ¥9,800 is 2,800 balls. */
const tokensFor = (yen: bigint, exchange: PlayTerms["exchange"]): bigint => specialTokensAt(writtenRateOf(exchange), whole(yen)).mantissa

/**
 * The counts below so many whole tokens to stop at, a special prize of the
 * step apart, the nearest first and none left last where that is among the
 * first twenty: for one who would rather play on than stop at the odd few.
 */
export const stagesOf = (tokens: number, exchange: PlayTerms["exchange"], step: StageStep): readonly Stage[] => {
  const most = wholeYenAt(writtenRateOf(exchange), whole(tokens)).mantissa / BigInt(step)
  return Array.from({ length: Math.min(Number(most) + 1, MOST_STAGES) }, (_, below) => (most - BigInt(below)) * BigInt(step)).map((yen) => {
    const kept = tokensFor(yen, exchange)
    return { kept: Number(kept), specialPrizes: whole(yen), toPlay: tokens - Number(kept) }
  })
}

/** Stages with a broker's fee taken off what their special prizes are paid for; the tokens are counted out by the board all the same, 280 balls where ¥1,000 becomes ¥980. */
export const stagesLessFee = (stages: readonly Stage[], feePercent: Decimal): readonly Stage[] => stages.map((stage) => ({ ...stage, specialPrizes: lessFee(stage.specialPrizes, feePercent) }))

/** What so many whole tokens are worth at a corner's exchange with a broker's fee taken off, the part of a yen cut off. */
export const exchangedWorthOf = (tokens: number, exchange: PlayTerms["exchange"], feePercent: Decimal): Decimal => wholeYenAt(writtenRateOf(exchange), lessFee(whole(tokens), feePercent))
