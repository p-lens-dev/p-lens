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

/**
 * How far the person a sample book is made for goes to play: about a
 * region, its far parlors beside the near ones; only the nearest parlors,
 * wherever the prefecture's border runs; or the nearest of their own
 * prefecture.
 */
export type Reach = "region" | "nearby" | "prefecture"

/** How many parlors of a prefecture, or of the nearest, a sample book goes to. */
const PREFECTURE_PARLORS = { fewest: 8, most: 9 } as const

const NEARBY_PARLORS = { fewest: 5, most: 6 } as const

/** How many parlors near home and how many elsewhere in the region one who travels goes to. */
const REGION_PARLORS = { near: 4, far: 8 } as const

/** How often the nearest parlors are gone to against the rest: three a person goes to most, and every other once. */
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

/** The nine regions one who travels to play goes about, 北海道 and 沖縄 each alone. */
const TRAVEL_REGIONS = {
  北海道: ["北海道"],
  東北: ["青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"],
  関東: REGIONS.関東,
  中部: REGIONS.中部,
  近畿: REGIONS.近畿,
  中国: REGIONS.中国,
  四国: REGIONS.四国,
  九州: ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県"],
  沖縄: ["沖縄県"],
} as const satisfies Readonly<Record<string, readonly Prefecture[]>>

export type TravelRegion = keyof typeof TRAVEL_REGIONS

const travelRegionOf = (prefecture: Prefecture | undefined): TravelRegion | undefined =>
  (Object.keys(TRAVEL_REGIONS) as TravelRegion[]).find((region) => (TRAVEL_REGIONS[region] as readonly (Prefecture | undefined)[]).includes(prefecture))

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
 * The prefecture a sample book is played from: the nearest parlor's, where
 * the device knows where it is, and any with enough parlors where it does not.
 */
const prefectureOf = (parlors: readonly SharedParlor[], here: Coordinates | undefined, draws: Draws): Drawn<Prefecture | undefined> => {
  const nearest = here === undefined ? undefined : nearestFirst(parlors, here)[0]
  if (nearest?.metres !== undefined) return [nearest.parlor.prefecture, draws]
  const prefectures = [...new Set(parlors.map((parlor) => parlor.prefecture))]
  const roomy = prefectures.filter((prefecture) => parlors.filter((parlor) => parlor.prefecture === prefecture).length >= PREFECTURE_PARLORS.fewest)
  return pick(draws, roomy.length > 0 ? roomy : prefectures)
}

/** Where a sample book is played: a prefecture, a region about one, or only near where the device is. */
export type Area = { readonly type: "prefecture"; readonly prefecture: Prefecture | undefined } | { readonly type: "region"; readonly region: TravelRegion | undefined } | { readonly type: "nearby" }

/** Where a sample book is played, and the parlors it plays at. */
export interface Placing {
  readonly area: Area
  readonly parlors: readonly SampleParlor[]
}

/** Parlors nearest first, where the device knows where it is, and in any order where it does not. */
const orderedOf = (parlors: readonly SharedParlor[], here: Coordinates | undefined, draws: Draws): Drawn<readonly SharedParlor[]> =>
  here === undefined ? shuffled(draws, parlors) : [nearestFirst(parlors, here).map((near) => near.parlor), draws]

const firstOf = (parlors: readonly SharedParlor[], counts: { readonly fewest: number; readonly most: number }, draws: Draws): Drawn<readonly SharedParlor[]> => {
  const [count, next] = wholeBetween(draws, counts.fewest, counts.most)
  return [parlors.slice(0, count), next]
}

interface Chosen {
  readonly area: Area
  readonly parlors: readonly SharedParlor[]
}

const ofPrefecture = (parlors: readonly SharedParlor[], here: Coordinates | undefined, prefecture: Prefecture | undefined, counts: { readonly fewest: number; readonly most: number }, draws: Draws): Drawn<Chosen> => {
  const [ordered, afterOrder] = orderedOf(
    parlors.filter((parlor) => parlor.prefecture === prefecture),
    here,
    draws,
  )
  const [chosen, after] = firstOf(ordered, counts, afterOrder)
  return [{ area: { type: "prefecture", prefecture }, parlors: chosen }, after]
}

const nearby = (parlors: readonly SharedParlor[], here: Coordinates | undefined, prefecture: Prefecture | undefined, draws: Draws): Drawn<Chosen> => {
  if (here === undefined) return ofPrefecture(parlors, here, prefecture, NEARBY_PARLORS, draws)
  const [chosen, after] = firstOf(
    nearestFirst(parlors, here).map((near) => near.parlor),
    NEARBY_PARLORS,
    draws,
  )
  return [{ area: { type: "nearby" }, parlors: chosen }, after]
}

const aboutRegion = (parlors: readonly SharedParlor[], here: Coordinates | undefined, prefecture: Prefecture | undefined, draws: Draws): Drawn<Chosen> => {
  const region = travelRegionOf(prefecture)
  const [ordered, afterOrder] = orderedOf(
    parlors.filter((parlor) => parlor.prefecture === prefecture),
    here,
    draws,
  )
  const near = ordered.slice(0, REGION_PARLORS.near)
  const inRegion = region === undefined ? ordered : parlors.filter((parlor) => (TRAVEL_REGIONS[region] as readonly (Prefecture | undefined)[]).includes(parlor.prefecture))
  const [far, after] = shuffled(
    afterOrder,
    inRegion.filter((parlor) => !near.includes(parlor)),
  )
  return [{ area: { type: "region", region }, parlors: [...near, ...far.slice(0, REGION_PARLORS.far)] }, after]
}

const chosenOf = (reach: Reach, parlors: readonly SharedParlor[], here: Coordinates | undefined, prefecture: Prefecture | undefined, draws: Draws): Drawn<Chosen> => {
  switch (reach) {
    case "region":
      return aboutRegion(parlors, here, prefecture, draws)
    case "nearby":
      return nearby(parlors, here, prefecture, draws)
    case "prefecture":
      return ofPrefecture(parlors, here, prefecture, PREFECTURE_PARLORS, draws)
  }
}

/**
 * The parlors a sample book plays at, from the parlor list, as far as the
 * person goes: eight or nine of their prefecture; five or six of the
 * nearest; or four near home and eight more about the region — near where
 * the device is, and anywhere where it does not know — the first three
 * gone to most, each with its exchange drawn from its region's mix, since
 * the list says nothing of a parlor's rates.
 */
export const sampleParlorsOf = (listed: readonly SharedParlor[], here: Coordinates | undefined, reach: Reach, from: IsoDate, through: IsoDate, draws: Draws): Drawn<Placing> => {
  const parlors = writable(listed)
  const [prefecture, afterPrefecture] = prefectureOf(parlors, here, draws)
  const [{ area, parlors: chosen }, afterChoosing] = chosenOf(reach, parlors, here, prefecture, afterPrefecture)
  const days = daysFrom(from, through)
  const [made, after] = chosen.reduce<Drawn<readonly SampleParlor[]>>(
    ([sampled, run], shared, index) => {
      const [parlor, next] = sampleParlorOf(shared, PULLS[index] ?? 1, days, run)
      return [[...sampled, parlor], next]
    },
    [[], afterChoosing],
  )
  return [{ area, parlors: made }, after]
}

/** A corner's exchange rate on a day: the last set on or before it. */
export const cornerRateOn = (corner: Corner, day: IsoDate): Decimal => (corner.rates.findLast((rate) => rate.from <= day) ?? corner.rates[0])?.rate ?? exchangeRateOf(corner.terms)
