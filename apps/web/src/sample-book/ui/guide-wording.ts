import { mostSittingsFor, type Stance } from "../core/stance"
import { stanceLabelOf } from "./wording"

/** What このアプリの仕様 says of every sample book alike, beside what its dialog says. */
export const GUIDE_LINES = {
  whole:
    "サンプル帳簿は、近くのホール8〜9軒で、その日に出ている新しい機種を打った3年分の収支を、抽選で作ります。作るのはパチンコかスロットのどちらか1つだけで、同じ機種には1日1回まで座ります。パチンコは、等価でのボーダーが16回に届かない機種（ハネモノなど）には座りません。打ち方は、作るときに右上で選びます。",
  reckoning:
    "パチンコの回転率は、ボーダー18回の台に直した回数で書いていますが、ボーダーに対する割合で引くので、ボーダーの違う台でも1,000円あたりの期待値は同じ範囲になります。期待値は、ライブ計測と同じく、現金で借りた玉やメダルは貸し値、持ち玉と貯玉は交換の値段で数えます。見切りに使う時給は、座った時点の持ち玉とその日まだ使える貯玉で、1時間に打つ分のどれだけを借りずに済むかを見込んで計算するので、持ち玉が多いほど実質ボーダーが下がり、見切りは甘くなります。1時間に打つ分は、パチンコは算出条件の1時間の回転数（なければ200回転）、スロットは700ゲームです。見切りは、当たっていても使った額で決めます。",
  savings: "エンジョイ打ちのほかは、貯玉を1日の再プレイ上限まで使い、ときどき交換払出します。エンジョイ打ちは、出玉をいったん貯玉に入れて、その日のうちに全部交換払出します。帳簿は、記帳した帳簿と同じ形で書かれます。",
} as const

/** What one stance's sample book is made of, as このアプリの仕様 tells it apart from the others': its days, its hours, the machines it sits at, and how it leaves them. */
export interface GuideStance {
  readonly name: string
  readonly items: readonly { readonly label: string; readonly text: string }[]
}

const WORKING_DAYS = "3〜5日打って2〜4日休むのを繰り返します（曜日は関係ありません）"

const WHOLE_DAYS = "10時から18〜21時まで"

const PRO_DAYS = "3〜5日続けて店に行き、1〜3日休むのを繰り返します（曜日は関係ありません）。行った日の1割ほどは、期待値のある台がなく、打たずに帰ります（帳簿には残りません）"

const guideOf = (stance: Stance, days: string, hours: string, machines: string, leaving: string): GuideStance => ({
  name: stanceLabelOf(stance),
  items: [
    { label: "打つ日", text: days },
    { label: "時間", text: hours },
    { label: "台数", text: `1日に${String(mostSittingsFor(stance))}台まで` },
    { label: "座る台", text: machines },
    { label: "やめ方", text: leaving },
  ],
})

/** Each stance's sample book, one after another, as このアプリの仕様 lists them. */
export const GUIDE_STANCES: readonly GuideStance[] = [
  guideOf(
    "pro",
    PRO_DAYS,
    WHOLE_DAYS,
    "前もって調べて見つけた台に座ります。パチンコは8割がボーダー＋3〜＋6回、2割が読みの外れた−2〜＋3回。スロットは設定5と6が40%ずつ、読みの外れた設定1〜4が5%ずつ",
    "実質ボーダー以下の台は5,000円、設定1の台は1,000〜3,000円でやめ、期待値が時給1,500円に届かない台は5,000円〜1万円で見切ります。期待値のある台は、当たらないまま8万円使うまで打ちます",
  ),
  guideOf(
    "semi-pro",
    WORKING_DAYS,
    WHOLE_DAYS,
    "パチンコはボーダー−3〜＋4回、スロットは設定1〜6",
    "期待値が時給300円に届かない台は5,000円（設定1の台は1,000〜3,000円）でやめ、時給1,500円に届かない台からは、連チャンが終わるたびに半々で移ります。見切りが5台続いた日は、そこで帰ります。当たらないまま4万〜8万円使った台はやめます",
  ),
  guideOf("border", WORKING_DAYS, WHOLE_DAYS, "パチンコはボーダー−2〜＋1回、スロットは設定2〜5", "見切りません。当たらないまま1万5,000〜4万円使った台はやめます"),
  guideOf(
    "enjoy",
    "平日は12%、土日は45%の確率で打ちに行きます（週に1〜2日ほど）。祝日は平日として扱います",
    "平日は17時以降に2〜4時間、土日は12〜14時から17〜19時まで",
    "パチンコはボーダー−5〜−1回。スロットは設定1が35%、2が40%、3が23%、4が2%",
    "見切りません。1回の当たりで3,000発（スロットは600枚）以上出たら、すぐ帰ります。それより少ない当たりは、出た玉でその台を打ち、飲まれたら、移る・帰る・そのまま打つを同じ確率で選びます。当たらないまま1万〜3万円使ったら帰ります",
  ),
  guideOf(
    "fodder",
    "平日は20%、土日は70%の確率で打ちに行きます。7と8のつく日（7・8・17・18・27・28日）は3倍、給料日のあとの25〜27日は1.5倍、その前の18〜24日は半分になります。祝日は平日として扱います",
    "平日は17時以降に2〜5時間、土日は10時から18〜21時まで",
    "パチンコはほとんどボーダー−6〜−2回で、10回に1回ほど−1〜＋1回。スロットは設定1と2が45%ずつ、3が7%、4が3%",
    "見切りません。当たらないまま3万〜6万円使った台はやめますが、土日と7と8のつく日、ほかの日も10回に1回ほどは3万〜15万円まで追いかけます",
  ),
]
