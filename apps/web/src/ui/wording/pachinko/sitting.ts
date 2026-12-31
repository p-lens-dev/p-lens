import type { PlayedUntil } from "../../../core/pachinko/sitting"

/** Until when a cabinet with a 遊タイム is played, as it is chosen. */
export const PLAYED_UNTIL: Readonly<Record<PlayedUntil, string>> = { "relief-drive": "天井まで打つ", "first-win": "当たったら終わり" }

export const PLAYED_UNTIL_MEANING: Readonly<Record<PlayedUntil, string>> = {
  "relief-drive": "途中で当たっても続けて、遊タイムに入り、それが終わったらやめます。",
  "first-win": "大当りか遊タイムの、早く来た方が終わったらやめます。",
}
