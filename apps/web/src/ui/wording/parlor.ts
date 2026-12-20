import type { SharedParlor } from "../../core/parlor/shared"
import type { Parlor } from "../../core/parlor/parlor"
import type { ReportMoved, TermMoved } from "../../core/parlor/last-terms"
import { statedExchangeOf, tierOf, type PlayTerms } from "../../core/parlor/terms"
import { formatMoment } from "./dates"
import type { PlayGameKind } from "../../core/play/play"
import { seal, veil, type Secret } from "../../mummer"
import type { LocateError } from "../../location/port/locator"

/** A parlor's name, sealed where it comes to the words: where a person plays is the first thing 配信モード veils. */
export type ParlorName = Secret<"parlor", string>

/** What stands for a parlor's name while it is veiled: one shape, whatever the name, so that its length tells nothing. */
const VEILED_NAME = "••••店"

/** What stands for where a parlor is — its prefecture, how far it is — while its name is veiled. */
const VEILED_WHERE = "--"

/** A parlor's name as a screen shows it. */
export const parlorNameText = (name: ParlorName): string => veil.text(name, (shown) => shown, VEILED_NAME)

/**
 * A parlor's name in a list to choose one from: veiled as many characters
 * long as it is, so that the one a person stands in, nearest first, can
 * still be told from those beside it.
 */
export const parlorChoiceText = (name: ParlorName): string => veil.text(name, (shown) => shown, "•".repeat(veil.length(name, (shown) => [...shown].length, [...VEILED_NAME].length)))

/** What a field a parlor is chosen in holds once one is chosen, to tell a choice from a name typed and choosing nothing: its label in the list, veiled as the list veils it. */
export const chosenParlorText = (name: string | undefined): string | undefined => (name === undefined ? undefined : parlorChoiceText(seal.parlor(name)))

/** Said beside a parlor's name on the list where a book keeps it under another, the one it had when its savings were begun. */
export const bookNameText = (name: ParlorName): string => `帳簿では${parlorNameText(name)}`

/** A play's parlor by name, or the words for having none. */
export const parlorText = (parlor: Parlor | undefined): string => (parlor === undefined ? "店舗名なし" : parlorNameText(seal.parlor(parlor.name)))

const TOKENS: Readonly<Record<PlayGameKind, string>> = { pachinko: "玉", pachislot: "枚" }

/** A corner's terms in a line: what ¥1,000 rents, the exchange as the game states it, and what a replay pays out and takes. */
const termsText = (gameKind: PlayGameKind, terms: PlayTerms): string =>
  `貸${TOKENS[gameKind]} ${String(terms.rental.tokens)}・交換 ${statedExchangeOf(gameKind, terms.exchange)}・再プレイ ${String(terms.replay.paidOut)}/${String(terms.replay.deducted)}`

/** Said where players report a corner otherwise than when it was last used: the exchange alone by its counts, a rental by its name. */
export const reportMovedText = (gameKind: PlayGameKind, moved: ReportMoved): string => {
  const token = TOKENS[gameKind]
  const text = ({ from, to }: TermMoved): string => `${String(from)}${token} → ${String(to)}${token}`
  const [rental, exchange] = [moved.rentedPerThousand, moved.exchangedPerHundred]
  const parts = [...(rental === undefined ? [] : [`貸${token} ${text(rental)}`]), ...(exchange === undefined ? [] : [rental === undefined ? text(exchange) : `交換 ${text(exchange)}`])]
  return `報告レートが変わりました（${parts.join("・")}）`
}

/** The rate a play was on, as one fact of it: the corner's advertised rate, then its terms. */
export const rateText = (gameKind: PlayGameKind, terms: PlayTerms): string => `${tierOf(gameKind, terms)}（${termsText(gameKind, terms)}）`

/**
 * Where a play is, as the line above its live counts says it, in two
 * parts: its corner's rate with the mark after it, which is never cut
 * short, then its parlor, which may be — `4円・` and
 * `マレハン東京皇国第8支店` — or that it has no rate.
 */
export const venueParts = (gameKind: PlayGameKind, terms: PlayTerms | undefined, parlor: Parlor | undefined): { readonly rateText: string; readonly parlorText: string } => ({
  rateText: `${terms === undefined ? "レート指定なし" : tierOf(gameKind, terms)}・`,
  parlorText: parlorText(parlor),
})

/** A distance as a person reads it: metres up close, kilometres beyond. */
export const distanceText = (metres: number): string =>
  metres < 1000 ? `${String(Math.round(metres / 10) * 10)}m` : metres < 10_000 ? `${(metres / 1000).toFixed(1)}km` : `${String(Math.round(metres / 1000))}km`

/** The least a guessed distance is said in, in metres: a nearer one would say more than is known. */
const GUESSED_STEP = 100

/** A distance to about where a parlor's address is, marked as a guess and rounded to what it can bear. */
const guessedDistanceText = (metres: number): string => `推測${distanceText(Math.max(1, Math.round(metres / GUESSED_STEP)) * GUESSED_STEP)}`

/**
 * What a list to choose from says of a parlor beside its name: how far it
 * is once the device says where it is — a guess, where only its address
 * says where it is — and its prefecture until then, placed on the map or
 * not: every parlor has at least an address it is guessed near.
 */
export const parlorNote = (parlor: Pick<SharedParlor, "prefecture" | "location">, metres: number | undefined): string => parlorPlaceText(placeOf(parlor, metres))

/** Where a parlor is — its address, its prefecture, how far it is — as a screen shows it: veiled with its name. */
export const parlorPlaceText = (place: string): string => veil.text(seal.parlor(place), (shown) => shown, VEILED_WHERE)

const placeOf = (parlor: Pick<SharedParlor, "prefecture" | "location">, metres: number | undefined): string => {
  if (metres !== undefined) return parlor.location === undefined ? guessedDistanceText(metres) : distanceText(metres)
  return parlor.prefecture
}

/**
 * What a person is asked under a parlor the list has not placed, leading to
 * where its position is reported: one about whose address something is known
 * is offered near already, and only its exact position is wanted.
 */
export const locateRequest = (parlor: Pick<SharedParlor, "approximate">): string =>
  parlor.approximate === undefined ? "座標を登録すると、次から店名を打たずに選べます →" : "正確な位置情報がわかっていません。情報提供をお願いします →"

/** What a person is asked under the terms where the chosen parlor's 4-yen or 20-yen corner has its rates not wholly reported, leading to where they are reported. */
export const RATE_REQUEST = "レートを知らせると、次からこの店を選ぶだけで入ります →"

/** What is said under the parlor field once it is left holding a name that was typed and chose no parlor: nothing is done on one. */
export const TYPED_PARLOR_REFUSED = "手入力の店舗名は入力できません。店舗名が選択フォームにない場合は、プラスボタンから店舗登録にご協力ください。"

/**
 * Said quietly over a form offering the device's copy of the parlor list,
 * where that copy is old: as of when it is, or that it is the copy kept,
 * where the moment was never kept. The catalog of machines is said with it,
 * as the one button beside it looks at both; the moment is the parlor
 * list's.
 */
export const catalogAsOfText = (readAt: string | undefined): string =>
  readAt === undefined ? "店舗・機種カタログは、この端末に保存してあるものです。" : `店舗・機種カタログは ${formatMoment(readAt)} 時点のものです。`

/** The small button beside it, which looks at the published parlor list and the shared catalog now. */
export const REFRESH_CATALOG = "更新"

/** What that button is read out as. */
export const REFRESH_CATALOG_READ = "店舗・機種カタログを更新"

/** What a press of it on a device offline is told: what it has is still there to use. */
export const CATALOG_OFFLINE = { title: "オフラインです", description: "この端末にあるカタログのまま、そのまま使えます。" } as const

/** What one not answered in time is told, with the button that tries again for longer; what is said while it does, and the button that stops it. */
export const CATALOG_TIMED_OUT = { title: "接続タイムアウトしました", description: "この端末にあるカタログのまま使えます。" } as const

export const RETRY_CATALOG = "再試行"

export const retryingCatalogText = (seconds: number): string => `最大${String(seconds)}秒まで取得時間を延長して再試行しています`

export const STOP_RETRYING = "中止"

const NOT_REFRESHED: Readonly<Record<"parlors" | "machines" | "both", string>> = { parlors: "店舗一覧", machines: "機種カタログ", both: "店舗・機種カタログ" }

/** What a press of it that failed is titled, by which could not be looked at. */
export const catalogNotRefreshedText = (what: "parlors" | "machines" | "both"): string => `${NOT_REFRESHED[what]}を更新できませんでした`

/** Said after why the parlor list could not be read, where a form goes on without it. */
export const PARLORLESS_STILL = "一覧にない店舗は選べませんが、店舗なしでなら記録できます。"

/** Said as the survey is pressed for while the device is known offline: the app stays, with what was typed. */
export const SURVEY_OFFLINE = "電波がないため、申請の画面を開けません。入力した内容はそのままなので、電波のある所でもう一度押してください。"

/** Said as a listed parlor is looked up while the device is known offline: the app stays, with what was typed. */
export const PARLOR_DETAIL_OFFLINE = "電波がないため、店舗の情報を開けません。入力した内容はそのままなので、電波のある所でもう一度押してください。"

/** The button beside a parlor field while it holds no listed parlor: off to the survey to submit one. */
export const SUBMIT_PARLOR = "一覧にない店舗を申請する"

/** The button beside a parlor field while it holds a listed parlor: off to the survey's detail of it. */
export const SHOW_LISTED_PARLOR = "店舗の情報を見る"

/** Why the parlors are not listed nearest first, said quietly under the field: the device would not say where it is, or could not. */
export const locateFailedText = (error: LocateError): string => {
  switch (error.type) {
    case "denied":
      return "位置情報が許可されていないため、店舗を都道府県順に並べています。"
    case "timed-out":
    case "unavailable":
      return "現在地がわからなかったため、店舗を都道府県順に並べています。"
    case "unsupported":
      return "この端末では現在地を使えないため、店舗を都道府県順に並べています。"
  }
}
