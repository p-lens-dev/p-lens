import { HYPOTHESIS_NAME, isHypothesisName } from "@p-lens/contracts"

import { Err, Ok, type Result } from "../result/result"
import type { FormulaId } from "./formula"

/**
 * What makes a formula a 仮説条件: the formula of its machine it is a
 * hypothesis of, and the name its maker gave it — 「…説」, none where they
 * gave none. It is whole and unchanging like any formula; what it guesses
 * otherwise is read by setting the two against each other, and never kept
 * apart. It hangs one deep: a hypothesis is never of a hypothesis.
 */
export interface Hypothesis {
  readonly of: FormulaId
  readonly name: string | undefined
}

/** What a hypothesis's name typed is wrong with. Indecent words are the catalog's to refuse. */
export type HypothesisNameProblem = { readonly type: "too-long"; readonly longest: number } | { readonly type: "unreadable" } | { readonly type: "link" }

const { ending, length } = HYPOTHESIS_NAME

/** A hypothesis's name as it goes into the field it is typed in, which draws 説 after it. */
export const typedHypothesisName = (name: string | undefined): string => (name === undefined ? "" : name.endsWith(ending) ? typedHypothesisName(name.slice(0, -ending.length).trimEnd()) : name)

/** A hypothesis's name as typed, 説 put at its end once however it was typed; none typed is none. */
export const readHypothesisName = (typed: string): Result<string | undefined, HypothesisNameProblem> => {
  const before = typedHypothesisName(typed.trim())
  if (before === "") return Ok(undefined)
  const name = `${before}${ending}`
  if ([...name].length > length) return Err({ type: "too-long", longest: length - ending.length })
  if (/https?:|www\./i.test(name)) return Err({ type: "link" })
  return isHypothesisName(name) ? Ok(name) : Err({ type: "unreadable" })
}
