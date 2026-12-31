import { SPINS_MEASURED } from "../../../core/pachinko/own-share"
import { formatCount } from "../numbers"

/** What the share shown is where none is typed. */
export const OWN_SHARE_MEASURED = `持ち玉比率は、現金から${formatCount(SPINS_MEASURED)}回転打ったときの、機種ごとの平均です。入れると、その値で計算します。`

/** The same of a cabinet left at its first win, which is played on cash alone until then. */
export const OWN_SHARE_UNTIL_WIN = "持ち玉比率は、当たるまで現金で打つとして0%です。持ち玉や貯玉で打つなら、割合を入れてください。"
