import type { IsoDate } from "../../core/calendar/calendar"
import type { Decimal } from "../../core/decimal/decimal"
import { nearestFirst } from "../../core/parlor/distance"
import type { Parlor, ParlorId, SavingsPool } from "../../core/parlor/parlor"
import { searchKeyOf } from "../../core/text/search-key"
import { isWritableParlorName, type Coordinates, type Prefecture, type SharedParlor } from "../../core/parlor/shared"
import { exchangeRateOf, poolOf, type PlayTerms } from "../../core/parlor/terms"
import type { PlayGameKind } from "../../core/play/play"
import { chance, shuffled, weighted, wholeBetween, type Draws, type Drawn } from "./draws"
import { daysFrom } from "./schedule"

/** One corner of a sample parlor: its pool, its terms, how much cash one press rents, how many tokens a day may be replayed, and its exchange rates from the day each was set. */
export interface Corner {
  readonly gameKind: PlayGameKind
  readonly pool: SavingsPool
  readonly terms: PlayTerms
  /** Yen one press of the rental button takes. */
  readonly cashStep: number
  /** Tokens a day may be drawn out of savings to play (再プレイ上限). */
  readonly replayCap: number
  readonly rates: readonly { readonly from: IsoDate; readonly rate: Decimal }[]
}

/** A parlor a sample book plays at: a real one from the parlor list, its two corners, and how often it is gone to against the others. */
export interface SampleParlor {
  readonly parlor: Parlor
  readonly corners: Readonly<Record<PlayGameKind, Corner>>
  readonly pull: number
}

/** How many parlors a sample book goes to: eight or nine, of a prefecture. */
const FEWEST_PARLORS = 8

const MOST_PARLORS = 9

/** How often the nearest parlors are gone to against the rest: three a person goes to most. */
const PULLS = [5, 3, 2] as const

/**
 * Balls ¥100 exchanges for at a parlor, as boards state it: 25 (等価) to
 * 33. A parlor's pachislot corner exchanges at the same step, a fifth as
 * many medals: 5.0枚 to 6.6枚.
 */
type ExchangeStep = 25 | 27.5 | 28 | 30 | 33

/** The eight regions of the country, each with its prefectures. */
const REGIONS = {
  北海道東北: ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"],
  関東: ["茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県"],
  中部: ["新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県"],
  近畿: ["三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県"],
  中国: ["鳥取県", "島根県", "岡山県", "広島県", "山口県"],
  四国: ["徳島県", "香川県", "愛媛県", "高知県"],
  九州沖縄: ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"],
} as const satisfies Readonly<Record<string, readonly Prefecture[]>>

type Region = keyof typeof REGIONS

type Mix = readonly (readonly [ExchangeStep, number])[]

/**
 * How many parlors in twenty exchange at each step in a region: its
 * prefectures' mainstream exchanges blended, as one who plays goes to
 * the prefectures beside theirs too (imakati.jp's table of 2023-01), and
 * 30 and 33 seldom anywhere.
 */
const REGION_MIXES: Readonly<Record<Region, Mix>> = {
  北海道東北: [[28, 14], [25, 3], [27.5, 1], [30, 1], [33, 1]],
  関東: [[25, 8], [28, 7], [27.5, 3], [30, 1], [33, 1]],
  中部: [[27.5, 9], [28, 6], [25, 3], [30, 1], [33, 1]],
  近畿: [[28, 13], [25, 3], [27.5, 2], [30, 1], [33, 1]],
  中国: [[25, 9], [28, 5], [27.5, 4], [30, 1], [33, 1]],
  四国: [[28, 9], [27.5, 6], [25, 3], [30, 1], [33, 1]],
  九州沖縄: [[27.5, 12], [25, 3], [28, 3], [30, 1], [33, 1]],
}

/** The mix where the prefecture is not known: 28 the most, 等価 next, then 27.5, and 30 and 33 seldom. */
const NATIONWIDE_MIX: Mix = [[28, 9], [25, 5], [27.5, 4], [30, 1], [33, 1]]

const regionOf = (prefecture: Prefecture | undefined): Region | undefined =>
  (Object.keys(REGIONS) as Region[]).find((region) => (REGIONS[region] as readonly (Prefecture | undefined)[]).includes(prefecture))

const mixOf = (prefecture: Prefecture | undefined): Mix => {
  const region = regionOf(prefecture)
  return region === undefined ? NATIONWIDE_MIX : REGION_MIXES[region]
}

const drawStep = (draws: Draws, mix: Mix): Drawn<ExchangeStep> => {
  const [drawn, after] = weighted(draws, mix, ([, weight]) => weight)
  return [drawn?.[0] ?? 28, after]
}

/** Tokens a step exchanges for at a corner, as its terms state them: balls for ¥1,000, medals for ¥10,000. */
const exchangeTokensOf = (gameKind: PlayGameKind, step: ExchangeStep): number => (gameKind === "pachinko" ? step * 10 : step * 20)

/** Medals ¥1,000 rents at a pachislot corner. */
const MEDAL_RENTALS = [50, 47, 46] as const

/** Tokens a day may be replayed: 2,000 balls, and the medals the same yen rents. */
const REPLAY_CAPS: Readonly<Record<PlayGameKind, number>> = {
  pachinko: 2000,
  pachislot: 400,
}

const CASH_STEPS: Readonly<Record<PlayGameKind, number>> = {
  pachinko: 500,
  pachislot: 1000,
}

/** How likely a parlor is to change its exchange once in the three years, and how long after the first day and before the last it may. */
const RATE_CHANGING = 0.3

const RATE_CHANGE_MARGIN_DAYS = 180

const pick = <T>(draws: Draws, choices: readonly T[]): Drawn<T | undefined> => weighted(draws, choices, () => 1)

const termsOf = (gameKind: PlayGameKind, rentalTokens: number, exchangeTokens: number): PlayTerms => ({
  rental: { yen: 1000, tokens: rentalTokens },
  exchange: gameKind === "pachinko" ? { tokens: exchangeTokens, yen: 1000 } : { tokens: exchangeTokens, yen: 10000 },
  replay: { paidOut: 1, deducted: 1 },
})

/** The steps a parlor exchanges at over the three years, from the day each was set: one from the first day, and now and then another of the same mix set later. */
const stepsOf = (mix: Mix, days: readonly IsoDate[], draws: Draws): Drawn<readonly { readonly from: IsoDate; readonly step: ExchangeStep }[]> => {
  const [step, afterStep] = drawStep(draws, mix)
  const first = { from: days[0] ?? ("" as IsoDate), step }
  const [changes, afterChanging] = chance(afterStep, RATE_CHANGING)
  if (!changes || days.length <= 2 * RATE_CHANGE_MARGIN_DAYS) return [[first], afterChanging]
  const [at, afterAt] = wholeBetween(afterChanging, RATE_CHANGE_MARGIN_DAYS, days.length - RATE_CHANGE_MARGIN_DAYS)
  const [next, afterNext] = drawStep(
    afterAt,
    mix.filter(([other]) => other !== step),
  )
  const day = days[at]
  return day === undefined ? [[first], afterNext] : [[first, { from: day, step: next }], afterNext]
}

const cornerOf = (gameKind: PlayGameKind, steps: readonly { readonly from: IsoDate; readonly step: ExchangeStep }[], draws: Draws): Drawn<Corner> => {
  const [rental, afterRental] = gameKind === "pachinko" ? [250, draws] : pick(draws, MEDAL_RENTALS)
  const termsAt = (step: ExchangeStep): PlayTerms => termsOf(gameKind, rental ?? 50, exchangeTokensOf(gameKind, step))
  const terms = termsAt(steps[0]?.step ?? 28)
  return [
    {
      gameKind,
      pool: poolOf(gameKind, terms),
      terms,
      cashStep: CASH_STEPS[gameKind],
      replayCap: REPLAY_CAPS[gameKind],
      rates: steps.map(({ from, step }) => ({ from, rate: exchangeRateOf(termsAt(step)) })),
    },
    afterRental,
  ]
}

const sampleParlorOf = (shared: SharedParlor, pull: number, days: readonly IsoDate[], draws: Draws): Drawn<SampleParlor> => {
  const [steps, afterSteps] = stepsOf(mixOf(shared.prefecture), days, draws)
  const [pachinko, afterPachinko] = cornerOf("pachinko", steps, afterSteps)
  const [pachislot, afterPachislot] = cornerOf("pachislot", steps, afterPachinko)
  return [
    {
      parlor: {
        identity: { type: "listed", id: shared.id as string as ParlorId },
        name: shared.name,
        pools: [pachinko.pool, pachislot.pool],
      },
      corners: { pachinko, pachislot },
      pull,
    },
    afterPachislot,
  ]
}

/**
 * Parlors whose names a book can be written with, each name once — the
 * first going by it — each name's key worked out once: the list is every
 * parlor in the country, and setting each against every other held the
 * screen up for seconds.
 */
const writable = (parlors: readonly SharedParlor[]): readonly SharedParlor[] => {
  const named = parlors.filter((parlor) => isWritableParlorName(parlor.name)).map((parlor) => [searchKeyOf(parlor.name), parlor] as const)
  const first = new Map(named.toReversed())
  return named.filter(([key, parlor]) => first.get(key) === parlor).map(([, parlor]) => parlor)
}

/**
 * The prefecture a sample book is played in: the nearest parlor's, where
 * the device knows where it is, and any with enough parlors where it does not.
 */
const prefectureOf = (parlors: readonly SharedParlor[], here: Coordinates | undefined, draws: Draws): Drawn<Prefecture | undefined> => {
  const nearest = here === undefined ? undefined : nearestFirst(parlors, here)[0]
  if (nearest?.metres !== undefined) return [nearest.parlor.prefecture, draws]
  const prefectures = [...new Set(parlors.map((parlor) => parlor.prefecture))]
  const roomy = prefectures.filter((prefecture) => parlors.filter((parlor) => parlor.prefecture === prefecture).length >= FEWEST_PARLORS)
  return pick(draws, roomy.length > 0 ? roomy : prefectures)
}

/** Where a sample book is played: the prefecture, and the parlors of it. */
export interface Placing {
  readonly prefecture: Prefecture | undefined
  readonly parlors: readonly SampleParlor[]
}

/**
 * The parlors a sample book plays at, from the parlor list: eight or nine
 * of one prefecture — the nearest, where the device knows where it is, and
 * any where it does not — the first three gone to most, each with its
 * exchange drawn from its region's mix, since the list says nothing of a
 * parlor's rates.
 */
export const sampleParlorsOf = (listed: readonly SharedParlor[], here: Coordinates | undefined, from: IsoDate, through: IsoDate, draws: Draws): Drawn<Placing> => {
  const parlors = writable(listed)
  const [prefecture, afterPrefecture] = prefectureOf(parlors, here, draws)
  const inPrefecture = parlors.filter((parlor) => parlor.prefecture === prefecture)
  const [ordered, afterOrder] = here === undefined ? shuffled(afterPrefecture, inPrefecture) : [nearestFirst(inPrefecture, here).map((near) => near.parlor), afterPrefecture]
  const [count, afterCount] = wholeBetween(afterOrder, FEWEST_PARLORS, MOST_PARLORS)
  const days = daysFrom(from, through)
  const [chosen, after] = ordered.slice(0, count).reduce<Drawn<readonly SampleParlor[]>>(
    ([made, run], shared, index) => {
      const [parlor, next] = sampleParlorOf(shared, PULLS[index] ?? 1, days, run)
      return [[...made, parlor], next]
    },
    [[], afterCount],
  )
  return [{ prefecture, parlors: chosen }, after]
}

/** A corner's exchange rate on a day: the last set on or before it. */
export const cornerRateOn = (corner: Corner, day: IsoDate): Decimal => (corner.rates.findLast((rate) => rate.from <= day) ?? corner.rates[0])?.rate ?? exchangeRateOf(corner.terms)
