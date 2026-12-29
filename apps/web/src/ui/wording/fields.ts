import { USER_MEMO_MOST } from "../../core/tally/user-memo"

/** What a field typed wrong says under it, by why it cannot be taken. A field left empty says nothing: it is only nudged, when a press needed it. */
export const FIELD_PROBLEM_TEXT = {
  "not-a-count": "整数で入力してください。",
  "not-a-number": "数字で入力してください。",
  "not-a-date": "日付を入力してください。",
  "too-long": `メモは${USER_MEMO_MOST}文字までです。`,
} as const

/** What a field says where it holds what a book's line cannot: a comma, a semicolon or a line break. */
export const UNWRITABLE_TEXT = "「,」「;」や改行は使えません。"

/** What stands by a theoretical value worked out with no outlay said, on the cash the play's games likely took. */
export const OUTLAY_LIKELY = "期待値はG数からの見積もりです。投資額を入れると計算し直します。"

/** What stands under an outlay nobody has said, of a play whose theoretical value is told from its games. */
export const VALUE_FROM_GAMES = "期待値はG数からの見積もり"

/** What a tally's 玉の受渡し says behind its i: tokens shared with other players, kept out of the result and set against equity. */
export const HANDED_TALLY_NOTE = "主に超ノリ打ち時の出玉共有で、他の人と受け渡した玉・メダルです。収支には含めず、純資産の「玉の受け渡し」「メダルの受け渡し」に記帳します。"
