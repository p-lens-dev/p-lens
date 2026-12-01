import { TALLY_FIGURES_HEADING } from "./tally-figures"
import { NOTES_HEADING } from "./user-tags"

/** Saving a tally's screen as an image: the button, and the bubble it opens. */
export const SAVE_AS_IMAGE = "画像で保存"

/** The heading a tally's log stands under. */
export const LOG_HEADING = "計測履歴"

/** What each part of a tally's screen goes by where it is chosen for an image. */
export const IMAGE_PART_NAMES = { amounts: "収支", log: LOG_HEADING, figures: TALLY_FIGURES_HEADING, notes: NOTES_HEADING } as const

export const IMAGE_UNSAVED = "画像を保存できませんでした"

export const IMAGE_UNDRAWABLE = "この端末では画像を作れません。ブラウザを最新にしてください。"
