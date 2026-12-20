import { NAME_MOST } from "../core/connection"
import { CABINET_NUMBER_MOST, MINUTES_MOST, MOST_YEN, RENTAL_MOST, TOKENS_MOST } from "../core/posting"
import { USER_MEMO_MOST } from "../../core/tally/user-memo"
import type { Ask, Fault } from "./form"

/** Where a file of a list is fetched from, and the name it is kept under beside the poster. */
export interface Source {
  readonly address: string
  readonly file: string
}

/** The files each list is published in: a list is there only where every one of its files is. */
export interface Sources {
  readonly machines: readonly Source[]
  readonly parlors: readonly Source[]
}

const fetching = (sources: readonly Source[]): string => `一覧のファイルが足りません。このスクリプトと同じ場所で ${sources.map(({ address, file }) => `curl -fsS -o ${file} '${address}'`).join(" && ")} を実行してください。`

/** How a program puts a fault right. */
export const faultText = (fault: Fault, sources: Sources): string => {
  switch (fault.reason) {
    case "missing":
      return "必須です。"
    case "not-a-uuid":
      return fault.field === "corrects" ? "直したい収支の playId を書いてください。{\"posted\": \"latest\"} か {\"posted\": \"YYYY-MM-DD\"} だけを渡すと、ここから届けた収支が返ります。" : `ready で返った ${fault.field} をそのまま入れてください。自分では作らず、最初は書かないでください。`
    case "not-a-date":
      return `YYYY-MM-DD、today、yesterday${fault.field === "posted" ? "、latest" : ""} のどれかで書いてください。`
    case "in-the-future":
      return "先の日付は書けません。日本の今日なら today、昨日なら yesterday と書けます。日付は午前5時に変わります。"
    case "not-a-game-kind":
      return "pachinko か pachislot と書いてください。"
    case "not-whole-yen":
      return "0以上の整数で、円で書いてください。2万円は 20000 です。文字列では書けません。"
    case "too-much":
      return `${MOST_YEN} 円までです。`
    case "not-a-name":
      return fault.field === "connect" ? `あなたの名前を、${NAME_MOST}文字までの一行の文字列で書いてください。本人が付けた名前があればその名前を、なければあなたのサービスの名前を書きます。接続するときに、本人の画面に出ます。` : "機種の名前を文字列で書いてください。"
    case "not-a-listed-parlor":
      return "店の名前か、候補の id を文字列で書いてください。"
    case "not-one-line":
      return "一行の文字列で書いてください。"
    case "too-long":
      return fault.field === "memo" ? `${USER_MEMO_MOST}文字までです。短くしてください。` : `${CABINET_NUMBER_MOST}文字までです。`
    case "not-whole-minutes":
      return `稼働時間を、1から${MINUTES_MOST}までの整数の分で書いてください。3時間は 180、1時間半は 90 です。文字列では書けません。`
    case "not-whole-tokens":
      return fault.field === "rental" ? `1000円で借りられる玉・メダルの数を、1から${RENTAL_MOST}までの整数で書いてください。4円パチンコは 250、1円パチンコは 1000、20円スロットは 50 です。` : `玉・メダルの数を、0から${TOKENS_MOST}までの整数で書いてください。円ではなく、玉や枚の数です。`
    case "not-an-exchange":
      return "100円分の景品に換えるのに要る玉・メダルの数を、0より大きい数で書いてください。小数は6桁までです。4円パチンコの等価は 25、28玉交換は 28、20円スロットの5.6枚交換は 5.6 です。本人が知らなければ、決めずに聞いてください。"
    case "not-a-fee":
      return "交換のときに引かれる手数料を、パーセントの数で書いてください。2% なら 2 です。手数料がなければ外してください。"
    case "needed-with-savings":
      return "貯玉・貯メダルを書くときは、rental と exchange も書いてください。その店のそのコーナーのものを本人に聞きます。分からないと言われたら、貯玉・貯メダルの項目は外し、本人にアプリで入れてもらってください。"
    case "without-savings":
      return "貯玉・貯メダルを書かないときは要りません。外してください。"
    case "nothing-changed":
      return "直すところがありません。違っていた項目だけを、正しい内容で書いてください。"
    case "without-machine":
      return "gameKind だけは直せません。machine と一緒に書いてください。機種が分からないなら、本人にアプリで直してもらってください。"
    case "posted-otherwise":
      return "この playId の収支は、もう別の内容で届けています。直すなら、playId ではなく corrects にこの playId を書き、違っていた項目だけを書いてください。別の収支なら playId を外してください。"
    case "unknown-field":
      return "この項目はありません。外してください。"
    case "list-not-there":
      return fetching(fault.field === "machine" ? sources.machines : sources.parlors)
    case "not-json":
      return "項目を書いたJSONのオブジェクトを、標準入力で一つ渡してください。"
  }
}

const POSTBOX_ASKS = {
  "not-an-address": "まだアプリと接続していません。{\"connect\": \"あなたの名前\"} で接続してから、もう一度実行してください。",
  closed: "アプリの側で接続が解除されたか、アプリが一か月以上開かれていません。本人にアプリを開いてもらい、もう一度実行してください。それでも同じなら、{\"connect\": \"あなたの名前\"} で接続し直してください。",
  full: "届けた収支がたまっています。本人にアプリを一度開いてもらってから、同じ内容でもう一度実行してください。",
} as const

const NONE_FITS = "会話から一つに決まるなら、聞かずにそれを書いてください。決まらなければ候補を見せて聞いてください。どれでもなければ"

/** What to ask the person, and what to write once they have said. */
export const askText = (ask: Ask): string => {
  switch (ask.about) {
    case "postbox":
      return POSTBOX_ASKS[ask.why]
    case "outlay":
      return "使ったお金(投資)がいくらか聞いてください。負けた額だけ分かっているときは outlay にその額、takings に 0 を書きます。"
    case "takings":
      return "戻ってきたお金(回収)がいくらか聞いてください。何も戻らなかったなら 0 です。"
    case "gameKind":
      return "パチンコかパチスロか聞いて、gameKind に pachinko か pachislot と書いてください。"
    case "machine":
      return `${NONE_FITS} machine を外して gameKind を書き、呼び名は memo に書いてください。`
    case "parlor":
      return `${NONE_FITS} parlor を外し、店の呼び名は memo に書いてください。決まったら、その id を parlor に書きます。`
    case "date":
      return `日本時間の0時から5時までは、日付はまだ前の日です。${ask.said === "today" ? "今日" : "昨日"}は ${ask.is} になります。本人に「${ask.said === "today" ? "今日" : "昨日"}というのは、${ask.is} のことですね？」と曜日も添えて一度だけ確かめてください。そうなら date に ${ask.is} と書き、別の日をはっきり言われたらその日を YYYY-MM-DD で書いて、もう一度実行してください。答えがどちらとも取れるときは、聞き直さずに date に ${ask.is} と書いてください。`
  }
}

export const NEXT = {
  link: "本人に、このリンクをアプリを使っているスマホで開いて、画面のとおりに進めるように伝えてください。リンクは省かず、そのまま見せてください。「接続する」を押したと言われたら、同じ内容でもう一度実行してください。",
  waiting: "まだ接続していません。本人に、リンクを開いて、画面のとおりに進めて「接続する」を押したか聞いてください。押していなければ、このリンクをもう一度見せてください。リンクはもう使えないと画面に出たなら、その古いリンクではなく、このリンクを見せてください。押したと言われたらもう一度実行してください。",
  connected: "接続できました。本人にそう伝えて、最初の収支を聞いてください。「昨日ジャグラーで2万円使って、回収0円」のように、話すだけでよいと添えてください。",
  disconnected: "接続を解除しました。本人がアプリを開いたときに解除され、それまでに届けた収支は帳簿に入ります。本人にそう伝えてください。また頼まれたら、connect から接続し直します。",
  notConnected: "接続していませんでした。解除するものはありません。",
  againConnecting: "アプリのサーバから返事がありませんでした。同じ内容でもう一度実行してください。三度続いたら、時間をおいてからにしようと本人に伝えてください。",
  ready: "まだ届けていません。同じ内容にこの playId を足して、もう一度実行すると届きます。練習ならここで終わりです。",
  written: "届きました。まだ帳簿には入っていません。本人が、接続したスマホで30日以内にアプリを開くと帳簿に入り、開かなければ入らずに消えます。接続してから初めて届けたときだけ、このことを必ず本人に伝えてください。間違いはあとから corrects で直せます。消すのは、アプリで本人がします。",
  readyToCorrect: "まだ届けていません。was が今までに届けた内容で、correction が直すところです。同じ内容にこの correctionId を足して、もう一度実行すると届きます。",
  corrected: "直す内容を届けました。本人が、接続したスマホで30日以内にアプリを開くと直ります。「直しました」とは言わず、「直す内容を届けました」と伝えてください。",
  posted: "ここから届けた収支です。新しいものが後ろです。本人がアプリで直したり消したりしたことは、ここには出ません。直すものが一つに決まらなければ、本人に聞いてください。決まったら、corrects にその playId と、違っていた項目だけを書いて実行してください。",
  nonePosted: "ここから届けた控えがありません。日付を変えるか、latest で見直してください。それでもなければここからは直せないので、本人にアプリで直してもらってください。",
  correct: "faults を直して、もう一度実行してください。本人に聞く必要はありません。",
  ask: "asks にあることを、まとめて一度だけ本人に聞いてください。答えを書き足して、もう一度実行してください。",
  again: "届いたか確かめられませんでした。同じ内容を、同じ playId か correctionId のままもう一度実行してください。二重に記帳されることはありません。三度続いたら、まだ届いていないと本人に伝えてください。",
} as const
