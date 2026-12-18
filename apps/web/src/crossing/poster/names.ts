import { machineLinker } from "@p-lens/machine-linker"
import { parlorLinker, UNREAD } from "@p-lens/parlor-linker"

import { bookNameOf } from "../../core/catalog/catalog"
import { tidyTyped } from "../../core/text/tidy"
import type { PlayGameKind } from "../../core/play/play"
import type { PostedParlor } from "../core/posting"

/** A machine as the catalog's list of names has it: what it is called, and nothing of how it plays. */
export interface NamedMachine {
  readonly name: string
  readonly gameKind: PlayGameKind
  readonly modelName: string | undefined
  readonly otherModelNames: readonly string[]
  readonly keywords: readonly string[]
}

/** A parlor as the parlor list has it, as far as a name is told by. */
export interface NamedParlor {
  readonly id: string
  readonly name: string
  readonly reading: string
  readonly keywords: readonly string[]
  readonly address: string
}

/** What a name said comes to: the one it is, or the nearest there are, likeliest first. */
export type Found<T> = { readonly type: "settled"; readonly is: T } | { readonly type: "unsettled"; readonly candidates: readonly T[] }

/** How many candidates are given at most: what a person can be asked to choose among aloud. */
const CANDIDATES = 5

type Fields = Readonly<Record<string, unknown>>

const isRecord = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)

const texts = (value: unknown): readonly string[] => (Array.isArray(value) ? value.filter((each): each is string => typeof each === "string") : [])

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const machineOf = (value: unknown): readonly NamedMachine[] => {
  if (!isRecord(value) || typeof value["name"] !== "string") return []
  const gameKind = value["gameKind"]
  if (gameKind !== "pachinko" && gameKind !== "pachislot") return []
  return [{ name: value["name"], gameKind, modelName: typeof value["modelName"] === "string" ? value["modelName"] : undefined, otherModelNames: texts(value["otherModelNames"]), keywords: texts(value["keywords"]) }]
}

/** The machines a file of names holds, or none where the file is not one. */
export const readMachineNames = (text: string): readonly NamedMachine[] | undefined => {
  const file = parsed(text)
  return isRecord(file) && Array.isArray(file["machines"]) ? file["machines"].flatMap(machineOf) : undefined
}

const parlorOf = (line: string): readonly NamedParlor[] => {
  const value = parsed(line)
  if (!isRecord(value) || typeof value["id"] !== "string" || typeof value["name"] !== "string") return []
  const [prefecture, address] = [value["prefecture"], value["address"]].map((part) => (typeof part === "string" ? part : ""))
  return [{ id: value["id"], name: value["name"], reading: typeof value["reading"] === "string" ? value["reading"] : "", keywords: texts(value["keywords"]), address: `${prefecture ?? ""}${address ?? ""}` }]
}

/** The parlors the list holds, its files one after another, or none where they are no list. */
export const readParlorNames = (text: string): readonly NamedParlor[] | undefined => {
  const parlors = text.split("\n").flatMap(parlorOf)
  return parlors.length === 0 ? undefined : parlors
}

const foundAmong = <T>(exact: readonly T[], nearest: readonly T[]): Found<T> => {
  const [only, another] = exact
  if (only !== undefined && another === undefined) return { type: "settled", is: only }
  return { type: "unsettled", candidates: (exact.length > 0 ? exact : nearest).slice(0, CANDIDATES) }
}

/** The machine a name said is: settled only by the very name the catalog has, or the one a book writes it under. A name merely like one is a candidate, however like it is. */
export const machineSaid = (machines: readonly NamedMachine[], said: string, gameKind: PlayGameKind | undefined): Found<NamedMachine> => {
  const among = gameKind === undefined ? machines : machines.filter((machine) => machine.gameKind === gameKind)
  const typed = tidyTyped(said)
  const exact = among.filter((machine) => [machine.name, bookNameOf(machine)].some((name) => tidyTyped(name) === typed))
  const link = machineLinker(among.map((machine, at) => ({ ...machine, id: String(at) })))
  return foundAmong(
    exact,
    exact.length > 0 ? [] : link(typed, gameKind).nearest.flatMap((at) => among[Number(at)] ?? []),
  )
}

/** The parlor a name said is: settled by its id, or by the very name one parlor alone has. */
export const parlorSaid = (parlors: readonly NamedParlor[], said: string): Found<NamedParlor> => {
  const typed = tidyTyped(said)
  const exact = parlors.filter((parlor) => parlor.id === typed || tidyTyped(parlor.name) === typed)
  return foundAmong(
    exact,
    exact.length > 0 ? [] : parlorLinker(parlors, UNREAD)(typed).nearest.flatMap((id) => parlors.find((parlor) => parlor.id === id) ?? []),
  )
}

export const postedParlorOf = (parlor: NamedParlor): PostedParlor => ({ id: parlor.id, name: parlor.name })
