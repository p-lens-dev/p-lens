import { createMemo, Show, type JSX } from "solid-js"

import type { PachislotDraft } from "../../../../core/live-play/draft"
import { likelyHeldOf } from "../../../../core/pachislot/hand"
import { parsePlayLog } from "../../../../core/play-log/checkpoint"
import { withFinish, type Finish } from "../../../../core/play-log/finish"
import { liveSummary } from "../../../../core/play-log/live"
import { outlayToldOf } from "../../../../core/play-log/outlay-told"
import { inPlayOrder } from "../../../../core/play-log/performance"
import { MedalsInHandIcon } from "../../../primitives/icons"
import type { PlayedSoFar } from "../../live/finish-tally-reading"
import type { GameLook } from "../../live/game-look"
import { playedByLog } from "../../live/played-by-log"
import { PlayFinishing, type Opened } from "../../live/PlayFinishing"
import { FittingHypotheses } from "../FittingHypotheses"

const LOOK: GameLook = {
  game: "スロット",
  counter: "終了時ゲーム数",
  savingsDrawn: "貯メダル引出",
  carriedIn: "開始時の持ちメダル",
  handed: "メダルの受渡し",
  left: "持ちメダル",
  boxIcon: () => <MedalsInHandIcon />,
}

/** The medals in hand are those counted at the last line, or else what the formula says they likely are by then, to be counted and typed over. */
const playedOf = (draft: PachislotDraft): PlayedSoFar =>
  playedByLog(draft.log, (ordered) => {
    const terms = draft.venue.terms
    const counted = ordered.at(-1)?.held
    const held = draft.pachislot === undefined ? counted : likelyHeldOf(ordered, draft.pachislot.formula, terms)
    return {
      outlayLikely: draft.pachislot !== undefined && terms !== undefined && liveSummary(ordered).spins > 0 && outlayToldOf(ordered) === undefined,
      held,
      heldLikely: held !== undefined && counted === undefined,
      spinPerformance: undefined,
      realBorder: undefined,
    }
  })

/** What the play says of its machine's hypotheses, finished as the form says; nothing for one no formula weighs. */
function Reading(props: { readonly draft: PachislotDraft; readonly finish: Finish }): JSX.Element {
  const ordered = createMemo(() => ((read) => (read.ok ? inPlayOrder(read.value) : undefined))(parsePlayLog(withFinish(props.draft.log, props.finish, "pachislot", undefined))))
  return (
    <Show when={props.draft.pachislot} keyed>
      {(weighing) => <Show when={ordered()}>{(log) => <FittingHypotheses weighing={weighing} ordered={log()} />}</Show>}
    </Show>
  )
}

/** Recording a pachislot play followed live: its medals in hand, likely ones where none were counted, and what it says of its machine's hypotheses read last. */
export function FinishPlay(props: { readonly opened: Opened<PachislotDraft> }): JSX.Element {
  return <PlayFinishing opened={props.opened} played={playedOf(props.opened.draft)} look={LOOK} reading={(finish) => <Reading draft={props.opened.draft} finish={finish()} />} />
}
