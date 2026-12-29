import { createEffect, createResource, createSignal, on, type Accessor } from "solid-js"

import { toPlainString } from "../../../core/decimal/decimal"
import type { Spent } from "../../../core/play-log/finish"
import { theoreticalDecimalOf } from "../../../core/theoretical/theoretical"
import { tidyTyped } from "../../../core/text/tidy"
import { createDebounced } from "../../primitives/debounce"

/** A theoretical value as the form's field takes it: to six places, as a tally keeps it. */
export const worthTyped = (value: number): string => toPlainString(theoreticalDecimalOf(value))

/** What a play is worth finished as the form says, for the tokens in hand and what was spent it says. */
export type WorthAt = (held: number | undefined, spent: Spent) => Promise<number | undefined>

/** A field of a finish form the theoretical value is followed through. */
type FollowedField = "theoreticalValue" | "outlay" | "replayPaidOut"

const isFollowed = (field: string): field is FollowedField => field === "theoreticalValue" || field === "outlay" || field === "replayPaidOut"

/** The theoretical value of a finish form being followed. */
interface FollowedWorth {
  /** Told of each field the person typed into. */
  readonly typedByPerson: (field: string) => void
  /** Works the value out at once for the form as it stands, for a press that records it before the pause has passed. */
  readonly settled: () => Promise<void>
  /** What was spent, as far as the person has said it in the form: a field left as it opened, or emptied, says nothing, and the play's log stands. */
  readonly spent: Accessor<Spent>
  /** Whether the value shown is the play's own and not one the person typed. */
  readonly byPlay: Accessor<boolean>
}

/**
 * The theoretical value a finish form shows, worked out again whenever
 * how the play finished — its counter above the form, the tokens in hand,
 * the cash and the savings drawn in it — has stood still a moment, and
 * written into the form's field. Once the person types the value themselves
 * it is theirs, and no longer written over.
 */
export const createFollowedWorth = (given: {
  readonly worthAt: Accessor<WorthAt>
  readonly held: Accessor<number | undefined>
  /** The cash and the savings drawn as the form holds them. */
  readonly outlay: Accessor<string>
  readonly replay: Accessor<string>
  readonly fill: (typed: string) => void
}): FollowedWorth => {
  const [typed, setTyped] = createSignal<ReadonlySet<FollowedField>>(new Set())
  const byPlay = (): boolean => !typed().has("theoreticalValue")
  const said = (field: FollowedField, text: string): number | undefined => (typed().has(field) ? heldTyped(tidyTyped(text).replaceAll(",", "")) : undefined)
  const spent = (): Spent => {
    const outlay = said("outlay", given.outlay())
    const replay = said("replayPaidOut", given.replay())
    return { ...(outlay === undefined ? {} : { outlay }), ...(replay === undefined ? {} : { replay }) }
  }
  const filled = (value: number | undefined): void => {
    if (byPlay() && value !== undefined) given.fill(worthTyped(value))
  }
  const asked = createDebounced(() => ({ worthAt: given.worthAt(), held: given.held(), spent: spent() }))
  const [worked] = createResource(asked, (question) => question.worthAt(question.held, question.spent))
  createEffect(on(worked, filled, { defer: true }))
  const settled = async (): Promise<void> => {
    if (byPlay()) filled(await given.worthAt()(given.held(), spent()))
  }
  const typedByPerson = (field: string): void => {
    if (isFollowed(field) && !typed().has(field)) setTyped((fields) => new Set([...fields, field]))
  }
  return { typedByPerson, settled, spent, byPlay }
}

/** Tokens in hand as typed into a form: a whole count, or none where it does not read as one. */
export const heldTyped = (typed: string): number | undefined => (/^\d+$/.test(typed.trim()) ? Number(typed.trim()) : undefined)
