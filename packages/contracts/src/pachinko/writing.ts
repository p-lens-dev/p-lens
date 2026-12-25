import type { ProbabilityDto } from "../probability.ts"
import type { SpecDto } from "./engine.ts"

/** A probability written otherwise than every spec writes it: where it stands, and how it is to be written. */
export interface OtherwiseWritten {
  readonly component: "regularGame" | "specialTime" | "rapid" | "untilHitChance" | "earlyEnd" | "rushing"
  readonly entity: string
  readonly as: ProbabilityDto["type"]
}

type Written = OtherwiseWritten & { readonly probability: ProbabilityDto | undefined }

const written = <T>(
  component: OtherwiseWritten["component"],
  as: OtherwiseWritten["as"],
  entities: Readonly<Record<string, T>> | undefined,
  probabilityOf: (entity: T) => ProbabilityDto | undefined,
): readonly Written[] => Object.entries(entities ?? {}).map(([entity, value]) => ({ component, entity, as, probability: probabilityOf(value) }))

/**
 * The probabilities of a spec written otherwise than every other spec
 * writes them: a chance on a spin is a ratio, as 1/x is said, and a 継続率 a
 * percentage. The engine reads either anywhere, so that one way of writing
 * each is held here, where a formula is registered.
 */
export const otherwiseWritten = ({ components }: SpecDto): readonly OtherwiseWritten[] =>
  [
    ...written("regularGame", "ratio", components.regularGame, ({ chance }) => chance),
    ...written("specialTime", "ratio", components.specialTime, ({ chance }) => chance),
    ...written("rapid", "ratio", components.rapid, ({ chance }) => chance),
    ...written("untilHitChance", "ratio", components.untilHitChance, (chance) => chance),
    ...written("earlyEnd", "ratio", components.earlyEnd, ({ chance }) => chance),
    ...written("rushing", "percent", components.rushing, ({ continuationRate }) => continuationRate),
  ]
    .filter(({ probability, as }) => probability !== undefined && probability.type !== as)
    .map(({ component, entity, as }) => ({ component, entity, as }))
