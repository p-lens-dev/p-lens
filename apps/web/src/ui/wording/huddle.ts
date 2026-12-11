import type { HuddleStanding, HuddleWin } from "../../core/huddle/standing"
import type { PlayGameKind } from "../../core/play/play"
import type { HuddleProblem, Refusal } from "../../crossing"
import { NO_CONNECTION } from "./connection"
import { formatMoment } from "./dates"

/** What a huddle is called on screen. */
export const HUDDLE_HEADING = "ノリ打ち"

/** What a jackpot is said as, by the game: on a pachislot machine the jackpot a play stands in is an AT. */
const IN_JACKPOT: Readonly<Record<PlayGameKind, string>> = { pachinko: "大当り中", pachislot: "AT中" }

/** What a jackpot won is said as, by the game. */
const JACKPOT_WON: Readonly<Record<PlayGameKind, string>> = { pachinko: "大当り", pachislot: "AT" }

/** What a push tells the others of a win: who won what, or, to a device shown to an audience, only that someone in the huddle won. */
export const huddleWinPush = (name: string, win: HuddleWin, veiled: boolean): { readonly title: string; readonly body: string } =>
  veiled ? { title: HUDDLE_HEADING, body: "ノリ打ちで当たり" } : { title: HUDDLE_HEADING, body: `${name} ${win.standing.type === "jackpot" ? JACKPOT_WON[win.gameKind] : win.standing.bonus}` }

/** The words of a huddle's pushes: the way to be told of the others' wins, the way to stop, and why it cannot be. */
export const PUSH_ON = "当たりを通知で受け取る"
export const PUSH_INVITED = "画面を消していても、仲間の当たりがスマホに届きます。"
export const PUSH_OFF = "止める"
export const PUSH_RINGING = "ほかの人の当たりを通知します"
export const PUSH_NOT_INSTALLED = "ホーム画面に追加すると、当たりを通知で受け取れます。"
export const PUSH_DENIED = "通知が許可されていません。端末の設定で許可してください。"
export const PUSH_FAILED = "通知を受け取れるようにできませんでした。"

/** What a mark beside one of the others' plays in the day's list says of where it stands, where it says anything: a 遊タイム reached by its name, a bonus just won by its label, as a jackpot's line says AT当選. */
export const huddleStandingText = (standing: Exclude<HuddleStanding, { readonly type: "playing" }>, gameKind: PlayGameKind): string => {
  switch (standing.type) {
    case "finished":
      return "終了"
    case "jackpot":
      return IN_JACKPOT[gameKind]
    case "rapid":
      return "時短中"
    case "relief":
      return "遊タイム"
    case "bonus":
      return `${standing.bonus}当選`
  }
}

/** What the room on the rail calls those in a jackpot: by their game, or by both where both are among them. */
const inJackpotText = (games: readonly PlayGameKind[]): string => (games.includes("pachinko") && games.includes("pachislot") ? "大当り・AT中" : IN_JACKPOT[games[0] ?? "pachinko"])

/** The room on the rail, with how many of the others are in a jackpot where any are, given the game of each. */
export const huddleRoomLabel = (inJackpot: readonly PlayGameKind[]): string => (inJackpot.length === 0 ? HUDDLE_HEADING : `${HUDDLE_HEADING}（${inJackpotText(inJackpot)} ${inJackpot.length} 人）`)

/** The room's words: who one is among its members, the total of their plays, the way to narrow them, to one's own alone, and the dialog to change one's name, leave or show the invitation QR code. */
export const HUDDLE_OWN = "自分"
export const HUDDLE_TOTAL = "メンバー合算"
export const HUDDLE_NARROW = "メンバーで絞り込む"
export const HUDDLE_OWN_ONLY = "自分のみ"
export const HUDDLE_MEMBERSHIP = "参加・招待"
export const HUDDLE_SETTLE = "精算目安を表示"
export const HUDDLE_SETTLEMENT = "精算目安"

/** Settling up to the yen rather than in thousands: what its switch says. */
export const HUDDLE_SETTLE_EXACT = "厳密計算"

/** A member as the room's filter offers them: one's own name said as one's own. */
export const roomMemberText = (name: string, own: boolean): string => (own ? `${HUDDLE_OWN}（${name}）` : name)

/** The mark of one of the others' plays they have left for another machine. */
export const HUDDLE_MOVED = "移動済"

/** The mark of the play one of the others is on where they have said nothing for long: nothing typed in, not that they left. */
export const HUDDLE_IDLE = "動きなし"

/** The mark of the play one of the others was on as they left the huddle. */
export const HUDDLE_DEPARTED = "離脱"

/** Letting one of the others' plays go from this device's list: what its cross is called, what is asked, and what is said of it. */

/** What giving up one's own play says in a huddle: the others let it go too. */
export const HUDDLE_GIVEN_UP = "ノリ打ちの仲間の画面からも消えます。"

/** When a play was last shown to the huddle. */
export const huddleShownAt = (moment: string): string => `${moment} 時点`

export const START_HUDDLE = "ノリ打ちを始める"
export const JOIN_HUDDLE = "QRコードで入る"
export const LEAVE_HUDDLE = "ノリ打ちを抜ける"
export const JOIN_BY_IMAGE = "画像から読み取る"
export const JOIN_INVITED = "ノリ打ちに入る"

/** The field a person says what they are called in a huddle with. */
export const HUDDLE_NAME = "表示名"

/** What the dialog says of the name the device is in a huddle as. */
export const huddleJoinedAs = (name: string): string => `${name} として参加中`

/** Going by another name in a huddle: the way to it, and the two ways out of it. */
export const RENAME_IN_HUDDLE = "表示名を変更する"
export const RENAME_IN_HUDDLE_DONE = "変更する"
export const RENAME_IN_HUDDLE_LEFT_ALONE = "やめる"

/** Why a huddle cannot be begun or joined yet: no name. */
export const HUDDLE_NAME_NEEDED = "表示名を入れてください。"

/** What the dialog says of a huddle before one is joined. */
export const HUDDLE_ABOUT = "同じ店で打つ仲間どうしで、いまの稼働を見せ合います。帳簿には何も書きません。その営業日が終わると閉じます。"

/** Said where a huddle's QR code, read by a phone's own camera, opened the app. */
export const HUDDLE_INVITED = "仲間のノリ打ちに誘われています。表示名を決めて入ってください。"

/** What the dialog says below a huddle's QR code. */
export const HUDDLE_SHOW_CODE = "仲間に読み取ってもらってください。スクリーンショットでも読み取れます。"

/** What is said while the camera looks for a QR code. */
export const HUDDLE_SCANNING = "仲間の画面のQRコードを写してください。"

/** Why the camera could not be used to read a code. */
export const HUDDLE_NO_CAMERA = "カメラを使えませんでした。QRコードのスクリーンショットを「画像から読み取る」で選んでください。"

/** Why an image chosen to join by gave no huddle. */
export const HUDDLE_NOT_IN_IMAGE = "画像からQRコードを読み取れませんでした。QRコード全体が写った画像を選んでください。"

/** What the button to a huddle says while the device is in none: it opens the dialog a huddle is started or joined in. */
export const HUDDLE_OPEN = "ノリ打ち開始"

/** What the button to a huddle says while the device is in one, before the name it is in it as, which is shown in brackets after. */
export const HUDDLE_JOINED = "ノリ打ち中"

/** Why the relay would not keep what this device showed a huddle, in a huddle's terms. */
const describeHuddleRefusal = (refusal: Refusal): string => {
  switch (refusal.type) {
    case "restricted":
      return refusal.reason === "full"
        ? "このノリ打ちは満員です。これ以上は入れません。"
        : refusal.reason === "pass-required"
          ? "このノリ打ちは、サーバを使える期間が終わっています。始めた人に確かめてください。"
          : "サーバに受け付けてもらえませんでした。"
    case "rate-limited":
      return "送る間隔が短すぎました。少し待つと、自動で送り直します。"
    case "invalid":
    case "blocked":
    case "have-newer":
    case "other":
      return "サーバに受け付けてもらえませんでした。"
  }
}

/**
 * Why something of a huddle could not be done, as a person is told: in a
 * huddle's own terms — a huddle is no book, has no code to get wrong but
 * its QR code, and what crowds it is the others' plays.
 */
export const describeHuddleProblem = (problem: HuddleProblem): string => {
  switch (problem.type) {
    case "no-relay":
      return "この版のPレンズでは、ノリ打ちを使えません。"
    case "not-a-huddle-code":
      return "ノリ打ちのQRコードではありません。仲間の画面のQRコードを読み取ってください。"
    case "huddle-over":
      return "このQRコードは、今日の営業日のノリ打ちではありません。仲間に新しく始めてもらってください。"
    case "unreachable":
      return NO_CONNECTION
    case "refused":
      return describeHuddleRefusal(problem.refusal)
    case "too-large":
      return "この稼働は記録が多すぎて、仲間に見せられません。"
  }
}

/** Whether a problem is only the device being offline, which goes by itself. */
const isOffline = (problem: HuddleProblem): boolean => problem.type === "unreachable"

/** Said quietly in the room while the others' plays cannot be read: as of when they are, and that they are read again by themselves. */
export const huddleUnheardText = (since: string | undefined, problem: HuddleProblem): string => {
  const asOf = since === undefined ? "仲間の稼働をまだ読めていません。" : `仲間の稼働は ${formatMoment(since)} 時点のままです。`
  return isOffline(problem) ? `つながらないため、${asOf}電波が戻ると自動で読み直します。` : `${asOf}${describeHuddleProblem(problem)}`
}

/** Said quietly in the room while this device's own plays cannot be shown to the others: they are sent again by themselves. */
export const huddleUntoldText = (problem: HuddleProblem): string =>
  isOffline(problem) ? "つながらないため、この端末の稼働を仲間に届けられていません。電波が戻ると自動で送ります。" : `この端末の稼働を仲間に届けられていません。${describeHuddleProblem(problem)}`

/** The room on the rail while the line cannot be read, and why in a word: who is in a jackpot is not known, so none is counted. */
export const huddleRoomUnheardLabel = (problem: HuddleProblem): string => `${HUDDLE_HEADING}（${isOffline(problem) ? "つながっていません" : "読めていません"}）`

/** Said where leaving a huddle could not be told to the others: the device has left all the same, with nothing to press again, and the others see it gone quiet in a while. */
export const huddleLeftUntoldText = (problem: HuddleProblem): string =>
  `このノリ打ちからは抜けました。ただ、${isOffline(problem) ? "つながらないため、" : ""}仲間には抜けたことを伝えられていません。仲間の画面では、しばらくすると「${HUDDLE_IDLE}」になります。`
