import { MOST_RATES, type Problem } from "../core/bench"

export const LAB_TITLE = "スペックラボ"

export const LAB_LEAD = "この機種を元に、継続率や抽選確率を変えたスペックを作ります。納得のいく値になったら、新しい算出条件として登録できます。元の算出条件は変わりません。"

export const NO_BASIS = { title: "スペックラボは使えません", detail: "手入力の算出条件には、動かすスペックがありません。" } as const

/** What stands where a figure cannot be told. */
export const UNTOLD = "--"

export const RESULT_COLUMNS = { formula: "算出条件", moved: "変更後" } as const

export const EVEN_BORDER = "等価ボーダー（回転/千円）"
export const ROUND_CHANCE = "1Rトータル確率"
export const cashBorderLabel = (ballValue: number): string => `現金ボーダー（${ballValue}円/玉）`

export const RATES = {
  title: "継続率",
  note: "公表されている継続率を入れると、そうなる抽選確率を逆算します。残保留での引き戻しも含めた継続率です。",
} as const

export const CHANCES = {
  title: "抽選確率",
  note: "確率を直接変えます。同じ確率の場面は、まとめて変わります。",
} as const

export const ENTRY_COLUMNS = { field: "入れる値", moved: "変更後" } as const

export const RESET = "元に戻す"
export const MAKE_FORMULA = "この値で算出条件を作る"

export const WORK_BACK = {
  open: "継続率から逆算",
  rate: "公表の継続率",
  note: "残保留での引き戻しも含めた継続率を入れると、そうなる大当り確率を逆算します。",
  chance: "大当り確率",
  take: "この確率を入れる",
  first: (problem: string): string => `先に入れてください：${problem}`,
  alike: (labels: readonly string[]): string => `${labels.map((label) => `「${label}」`).join("")}も同じ確率で抽選する`,
} as const

export const borderFigure = (border: number): string => border.toFixed(2)
export const rateFigure = (rate: number): string => (100 * rate).toFixed(1)
export const oneInFigure = (oneIn: number): string => oneIn.toFixed(2)

export const spanText = (span: { readonly low: number; readonly high: number } | undefined): string =>
  `継続率の四捨五入による等価ボーダーの幅 ${span === undefined ? UNTOLD : `${borderFigure(span.low)}〜${borderFigure(span.high)}`}`

export const describeProblem = (problem: Problem): string => {
  switch (problem.type) {
    case "no-rate":
      return "継続率は0より大きく100より小さい数で入れてください。"
    case "no-chance":
      return "確率は1以上の数で入れてください。"
    case "told-twice":
      return `「${problem.name}」の確率が2通りに決まってしまいます。どちらか片方だけ入れてください。`
    case "too-many-rates":
      return `継続率は一度に${MOST_RATES}つまで入れられます。`
  }
}

export const UNREACHABLE = "この継続率になる抽選確率はありません。残保留だけでこれより高いか、ほかの確率と合いません。"
