import type { ConnectionProblem, PostboxProblem, Refusal } from "../../crossing"
import { NO_CONNECTION } from "./connection"

export const POSTBOX_HEADING = "AI連携"

/** What the list of programs a person let post says first: what they can and cannot do, and when what they post goes into the book. */
export const POSTBOX_INTRO = "ここにあるAIは、帳簿に収支を足すことと、自分が足した収支を直すことができます。帳簿を見ることも、収支を消すこともできません。AIが届けた収支は、このスマホでアプリを開くと帳簿に入ります。"
export const NO_PROGRAM_CONNECTED = "接続しているAIはありません。"

/** A program as the list calls it: by the name it gave itself, or as an AI where it gave none. */
export const programName = (program: string | undefined): string => program ?? "AI"

export const CLOSE_POSTBOX = "解除"
export const POSTBOX_CLOSED = "接続を解除しました"
export const POSTBOX_NOT_CLOSED = "接続を解除できませんでした"
export const NO_POSTBOX = "この版では、AIと接続できません。"

/** The words of cutting a program off: the question, what it is told will happen, and the buttons. */
export const closePostboxWording = (program: string, title: string): { readonly question: string; readonly body: string; readonly confirm: string; readonly decline: string } => ({
  question: `「${program}」との接続を解除しますか？`,
  body: `「${title}」に、収支が届かなくなります。帳簿に入った収支は残ります。まだ帳簿に入っていない収支は入りません。`,
  confirm: CLOSE_POSTBOX,
  decline: "解除しない",
})

/** Said as a program that asked to be cut off is. */
export const closedAsAskedText = (program: string): string => `「${program}」に頼まれて、接続を解除しました`

/** Said before the device is emptied, where a program is connected to it. */
export const CLEARED_WITH_POSTBOX = "AIとの接続も解除します。通信できないと解除できず、AIからはしばらく接続しているように見えます。"

/** The question a program's link asks: by the name it gave itself, which nobody vouches for. */
export const CONNECT_HEADING = "AI連携"
export const connectQuestion = (program: string): string => `「${program}」と名乗るAIが接続を試みています。接続しますか？`
export const CONNECT_CAN = "できること：帳簿に収支を足すことと、自分が足した収支を直すこと"
export const CONNECT_CANNOT = "できないこと：帳簿を見ること、収支を消すこと"
export const CONNECT_LATER = "あとから、設定の「AI連携」か、AIに頼んで解除できます。"
export const CONNECT_BOOK = "収支を足す帳簿"
export const CONNECT_BOOK_PLACEHOLDER = "帳簿を選ぶ"
export const CONNECT = "接続する"
export const CONNECTING = "接続しています…"
export const DECLINE_CONNECTING = "しない"
export const CONNECTED = "接続しました"
export const connectedText = (program: string): string => `「${program}」との会話に戻って、「接続したよ」と送ってください。`
export const BACK_TO_APP = "閉じる"
export const NOT_CONNECTED = "接続できませんでした"

/** Said where the link is opened somewhere that does not hold the person's books: a browser apart from the app on the home screen. */
export const CONNECT_ELSEWHERE = "ここでは接続できません"
export const connectElsewhereText = (app: string): string[] => [
  `この画面からは、${app}の記録が見えません。`,
  `${app}をホーム画面に追加してから、AIにもう一度接続を頼んでください。`,
  `ホーム画面の${app}をもう使っているなら、このリンクをChromeで開き直してください。`,
]

/** The same on an iPhone, where the link is to be pasted into the app on the home screen. */
export const connectOnIosText = (app: string): string[] => [`ホーム画面の${app}を開いて、設定の「端末の同期」にリンクを貼り付けてください。`]

export const CONNECT_UNREADABLE = "このリンクは読み取れませんでした。AIに、もう一度接続を頼んでください。"
export const CONNECT_NO_BOOK = "AIが収支を足せる帳簿がありません。自分の帳簿を作ってから、AIにもう一度接続を頼んでください。"

/** Said as what a program posted goes into its book. */
export const postedText = (count: number): string => `AIから届いた収支を${count}件、帳簿に記録しました`
export const POSTED_NOT_RECORDED = "AIから届いた収支を記録できませんでした"
export const correctedText = (count: number): string => `AIから届いた修正を${count}件、帳簿に反映しました`
export const CORRECTION_NOT_MADE = "AIから届いた修正を反映できませんでした"

/** What a tally a program posted says of where it came from, and under what. */
export const POSTED_BY = { label: "記帳", value: "AIから" } as const

const describePostboxRefusal = (refusal: Refusal): string => {
  switch (refusal.type) {
    case "rate-limited":
      return "続けて試しすぎました。少し待ってからもう一度試してください。"
    case "restricted":
    case "invalid":
    case "blocked":
    case "have-newer":
    case "other":
      return "サーバに受け付けてもらえませんでした。"
  }
}

/** Why a program could not be cut off. */
export const describePostboxProblem = (problem: PostboxProblem): string => {
  switch (problem.type) {
    case "unreachable":
      return NO_CONNECTION
    case "refused":
      return describePostboxRefusal(problem.refusal)
    case "not-kept":
      return "AIとの接続を、この端末に読み書きできませんでした。アプリを開き直してください。端末の空き容量が少ないときは、空けてからもう一度試してください。"
  }
}

/** Why a program could not be connected. */
export const describeConnectionProblem = (problem: ConnectionProblem): string => {
  switch (problem.type) {
    case "gone":
      return "このリンクは、もう使えません。AIに、もう一度接続を頼んでください。"
    case "elsewhere":
      return "このリンクは、このアプリのものではありません。"
    case "turned-away":
      return "サーバに受け付けてもらえませんでした。時間をおいてから、AIにもう一度接続を頼んでください。"
    case "unreachable":
    case "refused":
    case "not-kept":
      return describePostboxProblem(problem)
  }
}
