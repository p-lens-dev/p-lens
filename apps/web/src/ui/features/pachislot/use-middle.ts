import { createMemo, createResource, type Accessor } from "solid-js"

import type { PachislotMachineDetail } from "../../../core/catalog/catalog"
import type { FormulaId } from "../../../core/pachislot/formula"
import { contendingIn } from "../../../core/pachislot/hanging"
import { useApp } from "../../context"

/** Which of a machine's hypotheses is the middle one: being worked out, or known, and none where the machine has none. */
export type Middle = { readonly type: "finding" } | { readonly type: "found"; readonly id: FormulaId | undefined }

/** The longest a screen waits on the middle, in milliseconds: past it the machine's formula stands for it, and it is there the next time it is asked. */
const WAITED_FOR = 8_000

const NONE: Middle = { type: "found", id: undefined }

const sameMiddle = (left: Middle, right: Middle): boolean => left.type === right.type && (left.type === "finding" || (right.type === "found" && left.id === right.id))

export const useMiddle = (detail: Accessor<PachislotMachineDetail | undefined>): Accessor<Middle> => {
  const app = useApp()
  const contended = createMemo(() => ((found) => (found === undefined || contendingIn(found).length === 0 ? undefined : found))(detail()))
  const [found] = createResource(contended, (machine) =>
    Promise.race([
      app.services.pachislotMiddle(machine).then((middle) => (middle.ok ? middle.value : undefined)),
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), WAITED_FOR)),
    ]),
  )
  return createMemo((): Middle => (contended() === undefined ? NONE : found.loading ? { type: "finding" } : { type: "found", id: found() }), NONE, { equals: sameMiddle })
}
