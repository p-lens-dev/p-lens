import { createEffect, createResource, createSignal, on, type Accessor } from "solid-js"

import type { RecordedValue } from "../../../application/pachislot/recorded-value"
import { toPlainString } from "../../../core/decimal/decimal"
import { tidyTyped } from "../../../core/text/tidy"
import { theoreticalDecimalOf } from "../../../core/theoretical/theoretical"
import { createDebounced } from "../../primitives/debounce"

/** What a recorded play is worth, for its revising form: what its log comes to as what was spent is set right. */
export interface RevisedWorth {
  /** Told of each field the person typed into. */
  readonly typedByPerson: (field: string) => void
  /** Works the value out at once for the form as it stands, for a press that saves it before the pause has passed. */
  readonly settled: () => Promise<void>
  /** Whether the value stands on an outlay nobody has said, told from the play's games. */
  readonly outlayLikely: Accessor<boolean>
}

const COUNT = /^\d+$/

const countIn = (typed: string): number | undefined => ((plain) => (COUNT.test(plain) ? Number(plain) : undefined))(tidyTyped(typed).replaceAll(",", ""))

/**
 * The theoretical value of a recorded play worked out again as its cash or
 * its savings drawn are set right, and written into the form's field; a
 * field left as it opened, or emptied, changes nothing of what its log says.
 * Nothing is written where the value is not the app's to change
 * (`loadRecordedValue`), nor once the person types the value themselves.
 */
export const createRevisedWorth = (given: {
  readonly recorded: () => Promise<RecordedValue | undefined>
  /** The cash as the form holds it, and what it opened on. */
  readonly outlay: Accessor<string>
  readonly replay: Accessor<string>
  /** What the cash typed is in cash, where the form's outlay holds more than that. */
  readonly cashOf: (outlay: number) => number
  readonly fill: (typed: string) => void
}): RevisedWorth => {
  const opened = { outlay: given.outlay(), replay: given.replay() }
  const [recorded] = createResource(given.recorded)
  const [byPerson, setByPerson] = createSignal(false)
  const [touched, setTouched] = createSignal(false)
  const cash = (): number | undefined => (given.outlay() === opened.outlay ? undefined : ((outlay) => (outlay === undefined ? undefined : given.cashOf(outlay)))(countIn(given.outlay())))
  const drawn = (): number | undefined => (given.replay() === opened.replay ? undefined : countIn(given.replay()))
  const spent = (): Parameters<RecordedValue["valueAt"]>[0] =>
    ((outlay, replay) => ({ ...(outlay === undefined ? {} : { outlay }), ...(replay === undefined ? {} : { replay }) }))(cash(), drawn())
  const followed = (): boolean => touched() && !byPerson()
  const filled = (value: number | undefined): void => {
    if (followed() && value !== undefined) given.fill(toPlainString(theoreticalDecimalOf(value)))
  }
  const asked = createDebounced(() => (followed() ? { recorded: recorded(), spent: spent() } : undefined))
  const [worked] = createResource(asked, (question) => question.recorded?.valueAt(question.spent) ?? Promise.resolve(undefined))
  createEffect(on(worked, filled, { defer: true }))
  const settled = async (): Promise<void> => {
    if (!followed()) return
    const value = await given.recorded()
    filled(await value?.valueAt(spent()))
  }
  const typedByPerson = (field: string): void => {
    if (field === "theoreticalValue") setByPerson(true)
    if (field === "outlay" || field === "replayPaidOut") setTouched(true)
  }
  return { typedByPerson, settled, outlayLikely: () => recorded()?.outlayLikely === true && !byPerson() && cash() === undefined }
}
