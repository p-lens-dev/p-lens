import type { JSX } from "solid-js"

import { CirclePlusIcon } from "../../../primitives/icons"

/** What the plus beside the machine says it does. */
const REGISTER_MACHINE = "一覧にない機種を登録する"

/** The plus beside the machine: off to register one the catalog does not have, by making its first formula. */
export function RegisterMachineButton(props: { readonly onRegister: () => void }): JSX.Element {
  return (
    <button
      type="button"
      aria-label={REGISTER_MACHINE}
      title={REGISTER_MACHINE}
      onClick={() => props.onRegister()}
      class="flex size-10 shrink-0 items-center justify-center rounded text-nerdpro-ink hover:bg-surface-3 hover:text-nerdpro-ink-hover [&_svg]:size-5"
    >
      <CirclePlusIcon />
    </button>
  )
}
