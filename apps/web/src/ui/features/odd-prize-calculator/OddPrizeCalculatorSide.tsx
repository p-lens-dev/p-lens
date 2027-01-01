import type { JSX } from "solid-js"
import { SidePanel } from "solid-gathering-shell"

import type { PlayGameKind } from "../../../core/play/play"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { BallsIcon, MedalsIcon } from "../../primitives/icons"
import { SideList } from "../shell/SideList"

const GAMES: readonly { readonly game: PlayGameKind; readonly label: string; readonly icon: () => JSX.Element }[] = [
  { game: "pachinko", label: "パチンコ端玉電卓", icon: BallsIcon },
  { game: "pachislot", label: "スロット端玉電卓", icon: MedalsIcon },
]

/** The odd-prize calculator's games, one calculator each. */
export function OddPrizeCalculatorSide(props: { readonly place: Place }): JSX.Element {
  const moves = useMoves()
  return (
    <SidePanel header={<span class="font-semibold text-text-primary">ツール</span>} resizeLabel="サイドパネルの幅を変える">
      <SideList
        heading="計算電卓"
        items={GAMES.map(({ game, label, icon }) => ({
          id: game,
          label,
          icon: icon(),
          selected: props.place.kind === "odd-prize-calculator-game" && props.place.game === game,
          onSelect: () => moves.go({ kind: "odd-prize-calculator-game", game }),
        }))}
      />
    </SidePanel>
  )
}
