import { Show, type JSX } from "solid-js"

import type { ApplicationError } from "../../../../application/errors"
import type { PachinkoMachineDetail } from "../../../../core/catalog/catalog"
import type { Selection } from "../../../../core/formula/standing"
import type { Formula } from "../../../../core/pachinko/formula"
import type { Result } from "../../../../core/result/result"
import { useMoves } from "../../../navigation/moves"
import type { createNudge } from "../../../primitives/nudge"
import { Loaded } from "../../../primitives/states"
import { useStartForm, type PachinkoMachineChoice } from "../../live/start-form"
import { registerNewMachine } from "../formulas/new-machine"
import { FormulaField } from "./FormulaField"
import { MachineField } from "./MachineField"

/** The machine and, beside it, the formula it is weighed by, each opening the page it is chosen on. A nudge is the machine's: it turns red where one is waited on. */
export function MachineAndFormula(props: {
  readonly machine: (PachinkoMachineChoice & { readonly type: "catalog" }) | undefined
  readonly detail: Result<PachinkoMachineDetail, ApplicationError> | undefined
  readonly selection: Selection<Formula> | undefined
  readonly ballValue: number | undefined
  readonly nudge: ReturnType<typeof createNudge>
}): JSX.Element {
  const moves = useMoves()
  const start = useStartForm()
  const openMachine = (machineId: string): void => moves.go({ kind: "pachinko-machine", machineId })
  return (
    <div class="grid grid-cols-1 items-start gap-5 @roomy:grid-cols-2 @roomy:gap-2">
      <MachineField
        machine={props.machine ?? { type: "none" }}
        invalid={props.nudge.red()}
        onOpen={() => moves.go({ kind: "pachinko-machine-search" })}
        onRegister={() => registerNewMachine(start, moves, "")}
        onFocus={props.nudge.settle}
      />
      <Show
        when={props.machine}
        fallback={<FormulaField detail={undefined} selection={undefined} ballValue={props.ballValue} onOpenMachine={openMachine} onWaitingOnMachine={props.nudge.nudge} />}
      >
        <Loaded outcome={props.detail}>
          {(detail) => <FormulaField detail={detail} selection={props.selection} ballValue={props.ballValue} onOpenMachine={openMachine} onWaitingOnMachine={props.nudge.nudge} />}
        </Loaded>
      </Show>
    </div>
  )
}
