/**
 * スペックラボ across its own boundary. Mirrors
 * `crates/pachinko-lab-wasm/src/api.rs`, kept in a file of its own as the
 * feature is, so that it is taken out whole.
 */

import type { ConditionsDto, ProbabilityDto, SpecDto } from "./engine.ts"

/** A machine to lay out, under a formula's conditions. */
export interface LayOutRequest {
  readonly spec: SpecDto
  readonly conditions: ConditionsDto
}

/** A mode's 継続率 as published, from 0 to 1, with the least and the most its last digit leaves it; the mode by where it is among the bench's. */
export interface GoalDto {
  readonly mode: number
  readonly low: number
  readonly rate: number
  readonly high: number
}

/** A machine to move: each chance at one in so many, in the order the bench gave them, and the 継続率 to work back. */
export interface WorkBackRequest {
  readonly spec: SpecDto
  readonly conditions: ConditionsDto
  readonly oneIns: readonly number[]
  readonly goals: readonly GoalDto[]
}

/** Where a spec writes a chance: a component, and the entity that has it. */
export interface ChancePlaceDto {
  readonly component: "regularGame" | "specialTime" | "rapid" | "rushing" | "untilHitChance" | "earlyEnd"
  readonly entity: string
}

/** A chance as a formula is to write it: where, and as what. */
export interface WrittenDto {
  readonly place: ChancePlaceDto
  readonly chance: ProbabilityDto
}

/** A mode a 継続率 is said of, and the chance it turns on by where it is among the bench's: left out where no chance tells it. */
export interface ContinuedModeDto {
  readonly mode: string
  readonly chance?: number
}

/** The two figures a border is worked out from. */
export interface LabFiguresDto {
  readonly roundChanceOneIn: number
  readonly ballsPerRound: number
}

/** What a machine comes to: every chance and every 継続率, in the bench's order, and its figures. */
export interface LandingDto {
  readonly oneIns: readonly number[]
  readonly rates: readonly number[]
  readonly figures: LabFiguresDto
}

/** A machine laid out: each chance by every place it is written alike at, its modes, and what it comes to as it is. */
export interface BenchDto {
  readonly chances: readonly (readonly ChancePlaceDto[])[]
  readonly modes: readonly ContinuedModeDto[]
  readonly landing: LandingDto
}

/**
 * What moving a machine comes to, the chances that moved as a formula is to
 * write them, and its figures at every end the 継続率's
 * last digits leave open, left out where one of them cannot be reached; or
 * that no chance makes the 継続率 asked for.
 */
export type WorkBackDto = { readonly type: "reached"; readonly landing: LandingDto; readonly written: readonly WrittenDto[]; readonly ends?: readonly LabFiguresDto[] } | { readonly type: "unreachable" }
