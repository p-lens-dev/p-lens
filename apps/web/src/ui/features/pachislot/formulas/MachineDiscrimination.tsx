import type { JSX } from "solid-js"

import type { MachineSummary } from "../../../../core/catalog/catalog"
import { useApp } from "../../../context"
import { machineDiscriminationText } from "../../../wording/pachislot/formula"

/** A machine's 判別力 on its line, its grade set a little off the words before it. */
export function MachineDiscrimination(props: { readonly machine: MachineSummary }): JSX.Element {
  const app = useApp()
  const line = (): { readonly lead: string; readonly grade: string } => machineDiscriminationText(props.machine.discrimination, props.machine.formulaUpdatedAt, app.services.now())
  return (
    <span>
      {line().lead}
      <span class="ml-0.5">{line().grade}</span>
    </span>
  )
}
