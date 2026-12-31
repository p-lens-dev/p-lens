import { SPINS_MEASURED } from "../../../core/pachinko/own-share"
import { formatCount } from "../numbers"

/** What the share shown is where none is typed. */
export const OWN_SHARE_MEASURED = `持ち玉比率は、現金から${formatCount(SPINS_MEASURED)}回転打ったときの、機種ごとの平均です。入れると、その値で計算します。`
