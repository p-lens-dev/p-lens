import type { JSX } from "solid-js"

import { bookNameOf, type PachislotMachineDetail } from "../../../../core/catalog/catalog"
import type { Formula } from "../../../../core/pachislot/formula"
import { useMoves } from "../../../navigation/moves"
import { Button } from "../../../primitives/button"
import { useStartForm } from "../../live/start-form"
import { remadeIn } from "./remaking"

/** The way from a formula to the one made anew of it, by figures published since. */
export function Renew(props: { readonly found: PachislotMachineDetail; readonly of: Formula }): JSX.Element {
  const moves = useMoves()
  const start = useStartForm()
  return (
    <Button
      variant="outline"
      size="small"
      onClick={() => {
        start.updatePachislot({ machine: { type: "catalog", machineId: props.found.machine.id, name: bookNameOf(props.found.machine) }, remakeFrom: props.of.id })
        moves.go({ kind: "pachislot-formula-new", tab: remadeIn(props.of) })
      }}
    >
      更新する
    </Button>
  )
}
