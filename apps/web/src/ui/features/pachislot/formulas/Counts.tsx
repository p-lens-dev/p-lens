import { Show, type JSX } from "solid-js"

import { netAdoptions, netVerifications, type MyMarks, type Standing } from "../../../../core/formula/standing"
import { HandIcon, HeartIcon, ShieldIcon } from "../../../primitives/icons"
import { isMine, OWN_LINES, ownPaintOf } from "./vote-fill"

/** A count of what people did, or of marks set against each other, which may fall below nothing; checks set against each other are shown in the colour of whichever is ahead, and a filled count — the person's own mark among it — is drawn in the text's own colour, its icon painted in the mark's where it has one. */
function Count(props: { readonly icon: JSX.Element; readonly count: number; readonly label: string; readonly filled: boolean; readonly signed?: boolean }): JSX.Element {
  return (
    <span
      class="flex items-center gap-1 tabular-nums [&_svg]:size-4"
      classList={{
        [OWN_LINES]: props.filled,
        "text-positive": !props.filled && props.signed === true && props.count > 0,
        "text-negative": !props.filled && props.signed === true && props.count < 0,
        "text-text-muted": !props.filled && (props.signed !== true || props.count === 0),
      }}
      aria-label={`${props.label} ${props.count}`}
      title={props.label}
    >
      {props.icon}
      {props.count}
    </span>
  )
}

/** What people have done with a formula or a 設定配分, a count to an icon: its checks where it can be checked, its adoptions, and its favourites where there is room for them. */
export function Counts(props: {
  readonly standing: Standing
  readonly mine: MyMarks
  readonly favorite: boolean
  readonly verifiable: boolean
  readonly favoritesShown: boolean
}): JSX.Element {
  const checkPaint = () => ownPaintOf(["verification", "refutation"], props.mine)
  const adoptionPaint = () => ownPaintOf(["adoption", "rejection"], props.mine)
  const keeps = (): boolean => isMine("favorite", props.mine, props.favorite)
  return (
    <>
      <Show when={props.verifiable}>
        <Count icon={<ShieldIcon paint={checkPaint()} />} count={netVerifications(props.standing)} label="検証OK−検証NG" filled={checkPaint() !== undefined} signed />
      </Show>
      <Count icon={<HandIcon paint={adoptionPaint()} />} count={netAdoptions(props.standing)} label="イチオシ−非推奨" filled={adoptionPaint() !== undefined} />
      <Show when={props.favoritesShown}>
        <Count icon={<HeartIcon filled={keeps()} />} count={props.standing.favorites} label="お気に入り" filled={keeps()} />
      </Show>
    </>
  )
}
