import type { SampleProblem } from "../application/make-sample-book"
import type { Area, TravelRegion } from "../core/parlors"
import type { PlayGameKind } from "../../core/play/play"
import { rankOf, type Stance } from "../core/stance"
import { describeTitleProblem } from "../../ui/wording/book"
import { formatCount } from "../../ui/wording/numbers"

/** Lines of one kind, and how often a line of that kind is said against the others. */
export interface SaidSometimes {
  readonly weight: number
  readonly lines: readonly string[]
}

export const SAMPLE_LABEL = "サンプル"

/** The rail's two lines for making a sample book. */
export const SAMPLE_LINES = ["サン", "プル"] as const

export const SAMPLE_HEADING = "サンプル帳簿を作る"

export const SAMPLE_ABOUT = "近くのホールで新台を打った3年分の収支を、この端末で作ります。"

/** The stances a sample book may be made in, by name. */
const STANCE_NAMES: Readonly<Record<Stance, string>> = {
  pro: "プロ打ち",
  "semi-pro": "セミプロ打ち",
  border: "ボーダー打ち",
  enjoy: "エンジョイ打ち",
  fodder: "養分打ち",
}

/** A stance by name and rank, as the menu offers it and このアプリの仕様 lists it: プロ打ち(S). */
export const stanceLabelOf = (stance: Stance): string => `${STANCE_NAMES[stance]}(${rankOf(stance)})`

const WHOLE_DAYS = "10時から18〜21時まで、1日8〜11時間打ちます"

const SAVINGS_KEPT = "貯玉を使い、ときどき交換払出します"

/** How a stance plays, as a person is told before making a book in it: the hours, the machines of each game it sits at, how it judges them, what it does with savings, and honestly how the made-up result leans. */
interface StanceTerms {
  readonly hours: string
  readonly pachinko: string
  readonly pachislot: string
  readonly judging: string
  readonly savings: string
  readonly leaning: string
}

const STANCE_TERMS: Readonly<Record<Stance, StanceTerms>> = {
  pro: {
    hours: WHOLE_DAYS,
    pachinko: "パチンコは、ボーダー18回の台なら主に21〜24回まわる台に座ります",
    pachislot: "スロットは主に設定5〜6の台に座ります",
    judging: "前もって調べ、朝の抽選で取れた台を打ち切ります。思ったより悪い台だけ、5,000円〜1万円打ってから見切ります",
    savings: SAVINGS_KEPT,
    leaning: "抽選で作った架空の収支で、実際より勝ちやすい条件です",
  },
  "semi-pro": {
    hours: WHOLE_DAYS,
    pachinko: "パチンコは、ボーダー18回の台なら主に19〜22回まわる台に座ります",
    pachislot: "スロットは主に設定4、ときどき設定5・6の台に座ります",
    judging: "週に3日ほど打ち、座った台は打ち切ります。期待値がかなり低い台だけ、5,000円〜1万円打ってから見切ります",
    savings: SAVINGS_KEPT,
    leaning: "抽選で作った架空の収支で、理論上勝ちやすい条件です",
  },
  border: {
    hours: WHOLE_DAYS,
    pachinko: "パチンコは、ボーダー18回の台なら16〜19回まわる台に座ります",
    pachislot: "スロットは主に設定4、ときどき設定1〜3の台に座ります",
    judging: "回転率や設定を気にせず打ちます",
    savings: SAVINGS_KEPT,
    leaning: "抽選で作った架空の収支で、勝ち負けは運しだいです",
  },
  enjoy: {
    hours: "週に1〜2日、平日は仕事帰りに2〜4時間、土日は昼から夕方まで打ちます",
    pachinko: "パチンコは、ボーダー18回の台なら13〜17回まわる台に座ります",
    pachislot: "スロットは主に設定1〜3の台に座ります",
    judging: "1万〜3万円使っても当たらなければ帰り、3,000発（スロットは600枚）を超えて当たったらすぐ帰ります",
    savings: "貯玉はせず、出玉はその日のうちに交換払出します",
    leaning: "抽選で作った架空の収支で、理論上負けやすい条件です",
  },
  fodder: {
    hours: "平日は仕事帰りに2〜5時間、土日は10時から18〜21時まで打ちます",
    pachinko: "パチンコは、ボーダー18回の台なら主に12〜16回まわる台に座ります",
    pachislot: "スロットは主に設定1〜2の台に座ります",
    judging: "回転率や設定を気にせず、7と8のつく日と給料日のあとはよく打ちます",
    savings: SAVINGS_KEPT,
    leaning: "抽選で作った架空の収支で、理論上負けやすい条件です",
  },
}

/** How a sample book of a stance is made, as a person is told before making one: honestly, that its plays are made up, and which way they lean. */
export const sampleTermsOf = (stance: Stance): readonly string[] => {
  const terms = STANCE_TERMS[stance]
  return ["その日に出ている新しい機種を中心に打ちます", terms.hours, terms.pachinko, terms.pachislot, terms.judging, terms.savings, terms.leaning]
}

/** The buttons a sample book is made by, one a game: pachinko on the left, as in ライブ計測. */
export const MAKE_LABELS: Readonly<Record<PlayGameKind, string>> = {
  pachinko: "パチンコで作成",
  pachislot: "スロットで作成",
}

export const STOP = "中止"

export const OPEN = "開く"

export const CLOSE = "閉じる"

export const WAITING_LINE = "しばらくお待ちください…"

/** What is said, one after another, while the device finds where it is and the parlors near it are read: a wait a phone can make long. */
export const LOCATING_LINES = ["現在地を確かめています…", "地図を広げています…", "通いやすいホールを探しています…"] as const

export const UNLOCATED_LINE = "位置情報が取れないため、全国からランダムにホールを選びます…"

/** A region as it is said: 北海道 and 沖縄 as they are, the rest as a 地方. */
const regionText = (region: TravelRegion): string => (region === "北海道" || region === "沖縄" ? region : `${region}地方`)

const areaText = (area: Area): string => {
  switch (area.type) {
    case "prefecture":
      return area.prefecture ?? "全国"
    case "region":
      return area.region === undefined ? "全国" : regionText(area.region)
    case "nearby":
      return "近く"
  }
}

export const placedLine = (area: Area, parlors: number): string => `${areaText(area)}のホールを${formatCount(parlors)}軒選びました`

/**
 * What is said while a sample book gets ready, between what it is really
 * doing: nothing of it need be so. A player's day as one who keeps an eye
 * on the figures spends it — getting there, reading the machines, counting,
 * a second look, a breath — said as plainly as a polite word would, the
 * likely and the knowing often, the paperwork and the second looks less,
 * a breath seldom.
 */
export const PASSING_LINES: readonly SaidSometimes[] = [
  /** What a player who keeps the figures would be doing, and the book with them. */
  {
    weight: 40,
    lines: [
      "行きつけのホールを決めています…",
      "交換率を確かめています…",
      "新台の入れ替え日を調べています…",
      "ボーダーを計算しています…",
      "設定配分を読んでいます…",
      "台のデータを見比べています…",
      "会員カードの残高を確かめています…",
      "閉店時間を調べています…",
      "イベント日のカレンダーを調べています…",
      "開店時間を確かめています…",
      "ホールのお知らせを読んでいます…",
      "新台の導入台数を数えています…",
      "再プレイの上限を確かめています…",
      "貯玉の残高を確かめています…",
      "前日のデータを読み返しています…",
      "電卓を高速で叩いています…",
      "3年分の手帳をめくっています…",
      "1日ずつ数え直しています…",
      "収支を帳簿に控えています…",
      "期待値をメモしています…",
      "稼働時間を記録しています…",
      "貯玉の通帳を確かめています…",
    ],
  },
  /** What a player who knows the machines would see to. */
  {
    weight: 40,
    lines: [
      "朝の抽選に並んでいます…",
      "整理券の番号を確かめています…",
      "入場の順番を待っています…",
      "島の並びを思い浮かべています…",
      "データランプの見方を覚えています…",
      "新台の初打ちに備えています…",
      "ハンドルの握り心地を確かめています…",
      "レバーの重さを確かめています…",
      "目押しの練習をしています…",
      "リールの絵柄を覚えています…",
      "台移動の合図を覚えています…",
      "釘の角度を眺めています…",
      "ヘソまわりの釘を確かめています…",
      "寄り釘の向きを見ています…",
      "風車の向きを見ています…",
      "ステージの癖を見ています…",
      "ワープの入り具合を見ています…",
      "千円あたりの回転数を数えています…",
      "持ち玉比率を計算しています…",
      "交換率からボーダーを引いています…",
      "保留の数を数えています…",
      "右打ちの準備をしています…",
      "電サポ中の玉の減りを見ています…",
      "ラウンド中の出玉を数えています…",
      "大当り履歴をさかのぼっています…",
      "データカウンターを見比べています…",
      "スランプグラフを眺めています…",
      "遊タイムまでの回転数を数えています…",
      "時短の残りを数えています…",
      "甘デジの島を見て回っています…",
      "各台計数の数字を確かめています…",
      "ぶどうの回数を数えています…",
      "チェリーの回数を数えています…",
      "BIGとREGの比率を見ています…",
      "合算確率を計算しています…",
      "設定判別の材料を集めています…",
      "据え置きかどうかを見ています…",
      "朝一のリセットを確かめています…",
      "前日の最終ゲーム数を確かめています…",
      "天井までのゲーム数を数えています…",
      "ゾーンを確かめています…",
      "有利区間の残りを数えています…",
      "差枚数を計算しています…",
      "機械割を計算しています…",
      "目押しの間合いを整えています…",
      "リールの停止音に耳を澄ませています…",
      "メダルを補給しています…",
      "メダルを計数しています…",
      "サイドランプの色を見ています…",
      "終了画面を確かめています…",
      "設定示唆のボイスを聞いています…",
      "見切りどきを考えています…",
    ],
  },
  /** Paperwork. */
  {
    weight: 12,
    lines: ["貯玉カードを作っています…", "財布の中身を数えています…", "景品カウンターの場所を覚えています…", "電卓を用意しています…", "帳簿の紙を揃えています…", "千円札を揃えています…"],
  },
  /** A second look. */
  {
    weight: 8,
    lines: [
      "もう一度数え直しています…",
      "計算をやり直しています…",
      "メモを書き直しています…",
      "台番号を見間違えていました…",
      "財布を取りに戻っています…",
      "別の島ものぞいています…",
      "さっきの台をもう一度見ています…",
      "電卓の打ち間違いを直しています…",
      "ボーダーを引き直しています…",
    ],
  },
  /** A breath. */
  {
    weight: 5,
    lines: [
      "缶コーヒーを買っています…",
      "駐車場の空きを探しています…",
      "傘立てに傘を置いています…",
      "おしぼりを受け取っています…",
      "上皿を拭いています…",
      "ホールのBGMに耳を傾けています…",
      "休憩所でひと息ついています…",
      "深呼吸しています…",
      "お茶を一口飲んでいます…",
      "ひと伸びしています…",
      "目薬をさしています…",
      "手を洗っています…",
      "肩を回しています…",
      "甘いものを少しつまんでいます…",
      "窓の外を眺めています…",
    ],
  },
]

/** What is said, one after another, while the days are about to be played: the long wait before the first. */
export const STARTING_LINES = ["3年分のカレンダーをめくっています…", "サイコロを3年分振る準備をしています…", "まもなく開店です…"] as const

/**
 * What is said while a sample book's years are written and hledger checks
 * each: what is being done to the figures and a computer at work, mostly;
 * paperwork less; a breath seldom; and something else entirely now and
 * then.
 */
export const WRITING_LINES: readonly SaidSometimes[] = [
  /** What is being done to the figures. */
  {
    weight: 40,
    lines: [
      "hledger が電卓を叩いています…",
      "足し算と引き算を確かめています…",
      "1円でも合わない数字がないか見ています…",
      "現金が増えていないか見張っています…",
      "貯玉を数え直しています…",
      "端玉景品等を数えています…",
      "交換率の表をめくっています…",
      "仕訳を清書しています…",
      "仕訳を1行ずつ読んでいます…",
      "桁をそろえています…",
      "小数点の位置を確かめています…",
      "日付の順に並べています…",
      "勘定科目を確かめています…",
      "店の名前を照らし合わせています…",
      "玉の単位をそろえています…",
      "メダルの単位をそろえています…",
      "交換率を当てはめています…",
      "期待値を書き込んでいます…",
      "稼働時間を秒に直しています…",
      "1年分を束ねています…",
      "検算の検算をしています…",
      "帳尻を合わせています…",
    ],
  },
  /** A computer at work. */
  {
    weight: 40,
    lines: [
      "ファイルを開いています…",
      "ファイルを閉じています…",
      "メモリを片付けています…",
      "キャッシュを温めています…",
      "ハッシュ値を計算しています…",
      "Haskell が考えごとをしています…",
      "WebAssembly がうなっています…",
      "CPU のファンが回っています…",
      "ビットを並べ替えています…",
      "0と1を数えています…",
      "括弧の数を数えています…",
      "改行を数えています…",
      "保存しています…",
      "念のためもう一度確かめています…",
      "データベースに話しかけています…",
      "ワーカーに仕事を頼んでいます…",
      "ワーカーが返事をしています…",
      "処理の順番を待っています…",
      "進み具合を測っています…",
      "コンピュータが本気を出しています…",
    ],
  },
  /** Paperwork. */
  {
    weight: 12,
    lines: [
      "そろばんを弾いています…",
      "インクが乾くのを待っています…",
      "指さし確認しています…",
      "ページをめくっています…",
      "しおりを挟んでいます…",
      "付箋を貼っています…",
      "ホチキスで留めています…",
      "クリップでまとめています…",
      "判子を押しています…",
      "書類を整えています…",
      "棚に並べています…",
      "引き出しを開けています…",
      "鉛筆を削っています…",
      "消しゴムをかけています…",
      "定規で線を引いています…",
      "電卓の電池を替えています…",
      "砂時計をひっくり返しています…",
    ],
  },
  /** A breath. */
  {
    weight: 5,
    lines: ["コンピュータがひと息ついています…", "お茶を淹れています…", "窓を開けて換気しています…"],
  },
  /** Something else entirely. */
  {
    weight: 2,
    lines: [
      "おサルと遊んでいます…",
      "お花に水をあげています…",
      "猫をなでています…",
      "金魚にえさをあげています…",
      "ハムスターが回し車を回しています…",
      "観葉植物の向きを変えています…",
      "ペンギンが行進しています…",
      "おにぎりを握っています…",
      "折り紙で鶴を折っています…",
      "月を眺めています…",
      "星を数えています…",
      "小鳥にあいさつしています…",
      "カメがゆっくり歩いています…",
      "雲の形を眺めています…",
      "てるてる坊主をつるしています…",
      "風鈴が鳴っています…",
      "けん玉をしています…",
      "コマを回しています…",
    ],
  },
]

export const gatheringText = (done: number, of: number): string => `機種を集めています… ${formatCount(done)}/${formatCount(of)}`

export const makingText = "日目を作成中…"

export const ofDaysText = (of: number): string => `/ ${formatCount(of)}日`

/** The machines of a day left unnamed as it goes by, by their count. */
export const moreMachinesText = (more: number): string => `ほか${formatCount(more)}台`

export const writingText = (done: number, of: number): string => `帳簿に書き込み中… ${formatCount(done + 1)}/${formatCount(of)}年`

export const madeText = (days: number, tallies: number): string => `${formatCount(days)}日・${formatCount(tallies)}件の収支を作成しました`

export const RESULT_LABEL = "収支"

export const THEORETICAL_LABEL = "期待値"

export const MADE_TOAST = "サンプル帳簿を作成しました"

export const STOPPING_TEXT = "中止しています…"

export const STOPPED_TEXT = "中止しました。帳簿は作っていません。"

export const describeSampleProblem = (problem: SampleProblem): string => {
  switch (problem.type) {
    case "no-parlors":
      return "ホールの一覧が届いていないため、作れません。"
    case "no-machines":
      return "機種の一覧が届いていないため、作れません。"
    case "title":
      return describeTitleProblem(problem.problem)
    case "unreachable":
      return "作成を始められませんでした。ページを読み込み直してください。"
  }
}
