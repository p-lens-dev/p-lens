import type { JSX } from "solid-js"

import type { PachinkoDraft } from "../../../../core/live-play/draft"
import { consumptionOf, heldAsToldOf, measuredSpinPerformance, playTheoreticalValue } from "../../../../core/pachinko"
import { BallsInHandIcon } from "../../../primitives/icons"
import type { PlayedSoFar } from "../../live/finish-tally-reading"
import type { GameLook } from "../../live/game-look"
import { playedByLog } from "../../live/played-by-log"
import { PlayFinishing, type Opened } from "../../live/PlayFinishing"

const LOOK: GameLook = {
  game: "パチンコ",
  counter: "終了時回転数",
  savingsDrawn: "貯玉引出",
  carriedIn: "開始時の持ち玉",
  handed: "玉の受渡し",
  left: "持ち玉",
  boxIcon: () => <BallsInHandIcon />,
}

/** The spin performance and the border are as the live screen last showed them. */
const playedOf = (draft: PachinkoDraft): PlayedSoFar =>
  playedByLog(draft.log, (ordered) => {
    const terms = draft.venue.terms
    return {
      outlayLikely: false,
      held: heldAsToldOf(ordered),
      heldLikely: false,
      spinPerformance: terms === undefined ? undefined : measuredSpinPerformance(ordered, terms),
      realBorder: terms === undefined || draft.pachinko === undefined ? undefined : playTheoreticalValue(draft.pachinko.figures, terms, consumptionOf(ordered, terms, draft.pachinko), draft.overEntry)?.border,
    }
  })

/** Recording a pachinko play followed live: its balls in hand, and the spin performance and the border it measured written beside the tally. */
export function FinishPlay(props: { readonly opened: Opened<PachinkoDraft> }): JSX.Element {
  return <PlayFinishing opened={props.opened} played={playedOf(props.opened.draft)} look={LOOK} reading={() => undefined} />
}
