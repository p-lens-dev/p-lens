import { isUuidV7 } from "@p-lens/uuidv7"

import type { PlayId } from "../../core/play/play"
import { Err, Ok, type Result } from "../../core/result/result"
import { isRecord, readSaid, termsFaults, unknownFieldsIn, writtenJson, type Fields, type PostingFault, type Said } from "./posting"

/**
 * A tally posted before, set right by the program that posted it (PROTOCOL.md
 * §13.3): which, and the fields that are other than was said. A field not
 * said stays as the book has it, so a person's own hand since is kept.
 */
export interface Correction extends Said {
  /** The correction's own id: posted twice under one, it is made once. */
  readonly correctionId: string
  /** The `playId` the tally was posted under, which only whoever posted it knows. */
  readonly corrects: PlayId
}

/** What is wrong with a correction's field, beside what may be wrong with a posting's. */
export type CorrectionFault =
  | PostingFault
  | { readonly field: "correctionId" | "corrects"; readonly reason: "not-a-uuid" }
  | { readonly field: "gameKind"; readonly reason: "without-machine" }
  | { readonly field: "form"; readonly reason: "nothing-changed" }

const CHANGED = ["date", "gameKind", "outlay", "takings", "machine", "parlor", "cabinetNumber", "minutes", "rental", "exchange", "exchangeFee", "savingsDrawn", "savingsDeposited", "savingsRedeemed", "memo"] as const

const readId = <F extends "correctionId" | "corrects">(fields: Fields, field: F): Result<string, CorrectionFault> => {
  const value = fields[field]
  return typeof value === "string" && isUuidV7(value) ? Ok(value) : Err({ field, reason: "not-a-uuid" })
}

/** What is wrong with the fields of a correction taken together: a game goes with its machine and never alone, and something must be changed. */
const togetherFaults = (fields: Fields): readonly CorrectionFault[] => {
  if (!CHANGED.some((field) => fields[field] !== undefined)) return [{ field: "form", reason: "nothing-changed" }]
  if (fields["machine"] === undefined && fields["gameKind"] !== undefined) return [{ field: "gameKind", reason: "without-machine" }]
  if (fields["machine"] !== undefined && fields["gameKind"] === undefined) return [{ field: "gameKind", reason: "missing" }]
  return termsFaults(fields)
}

/** A correction read, or everything wrong with it: by the program posting and the device recording alike, as a posting is. */
export const readCorrection = (value: unknown): Result<Correction, readonly CorrectionFault[]> => {
  const fields: Fields = isRecord(value) ? value : {}
  const correctionId = readId(fields, "correctionId")
  const corrects = readId(fields, "corrects")
  const said = readSaid(fields)
  const faults = [...(correctionId.ok ? [] : [correctionId.error]), ...(corrects.ok ? [] : [corrects.error]), ...(said.ok ? [] : said.error), ...togetherFaults(fields), ...unknownFieldsIn(fields, ["correctionId", "corrects", ...CHANGED])]
  return faults.length > 0 || !correctionId.ok || !corrects.ok || !said.ok ? Err(faults) : Ok({ correctionId: correctionId.value, corrects: corrects.value as PlayId, ...said.value })
}

/** A correction as it is written (PROTOCOL.md §13.3): its ids and the fields it changes. */
export const correctionJson = (correction: Correction): Fields => writtenJson(correction)
