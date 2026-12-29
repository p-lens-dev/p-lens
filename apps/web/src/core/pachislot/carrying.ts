import type { ComponentsDto, ConditionsDto, GateDto, SpecDto } from "@p-lens/contracts/pachislot"

/** What the engine is given of a formula: its world, and how its 機械割 is come to. */
export interface World {
  readonly spec: SpecDto
  readonly conditions: ConditionsDto
}

/**
 * One place a world says something in: an entity it has, what one of its
 * components says of an entity, one zone by the entity that draws at it and
 * its game, a resource, or how its 機械割 is come to. Two worlds are set
 * against each other place by place.
 */
export type Spot =
  | { readonly type: "entity"; readonly entity: string }
  | { readonly type: "component"; readonly component: string; readonly entity: string }
  | { readonly type: "zone"; readonly entity: string; readonly game: number }
  | { readonly type: "resource"; readonly resource: string }
  | { readonly type: "conditions" }

/** What a world says in one of its places. */
interface Said {
  readonly spot: Spot
  readonly value: unknown
}

/** A place the new formula and the hypothesis both say otherwise than the formula it hangs under, and not alike: what each says, none where it says nothing there. */
export interface Clash {
  readonly spot: Spot
  readonly analysed: unknown
  readonly guessed: unknown
}

/**
 * What becomes of a hypothesis set over a new formula of its machine: it
 * fits, whole, on it; it clashes, with what it comes to once the new
 * formula is right wherever they do, unless nothing of it would be left; or
 * the new formula says already all that it guessed.
 */
export type Carrying =
  | { readonly type: "fits"; readonly world: World }
  | { readonly type: "clashes"; readonly clashes: readonly Clash[]; readonly settled: World | undefined }
  | { readonly type: "said-already" }

type Table = Readonly<Record<string, unknown>>

const ZONES = "gates"

const zonesOf = (value: unknown): readonly GateDto[] => value as readonly GateDto[]

const componentSaid = (component: string, value: unknown): readonly Said[] => {
  if (Array.isArray(value)) return value.map((entity: string) => ({ spot: { type: "component", component, entity }, value: true }))
  const table = Object.entries(value as Table)
  if (component !== ZONES) return table.map(([entity, said]) => ({ spot: { type: "component", component, entity }, value: said }))
  return table.flatMap(([entity, zones]) => zonesOf(zones).map((zone): Said => ({ spot: { type: "zone", entity, game: zone.game }, value: zone })))
}

const saidIn = (world: World): ReadonlyMap<string, Said> => {
  const said: readonly Said[] = [
    ...world.spec.entities.map((entity): Said => ({ spot: { type: "entity", entity }, value: true })),
    ...Object.entries(world.spec.components).flatMap(([component, value]) => componentSaid(component, value)),
    ...Object.entries(world.spec.resources).map(([resource, value]): Said => ({ spot: { type: "resource", resource }, value })),
    { spot: { type: "conditions" }, value: world.conditions },
  ]
  return new Map(said.map((each) => [JSON.stringify(each.spot), each]))
}

const alike = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right)

const without = (table: Table, key: string): Table => Object.fromEntries(Object.entries(table).filter(([each]) => each !== key))

const withKey = (table: Table, key: string, value: unknown): Table => (value === undefined ? without(table, key) : { ...table, [key]: value })

const isEmpty = (value: unknown): boolean => (Array.isArray(value) ? value.length === 0 : Object.keys(value as Table).length === 0)

const withListed = (list: readonly string[], entity: string, listed: boolean): readonly string[] => (listed ? [...list.filter((each) => each !== entity), entity] : list.filter((each) => each !== entity))

const withComponent = (world: World, component: string, change: (before: unknown) => unknown): World => {
  const components = world.spec.components as Table
  const after = change(components[component])
  return { ...world, spec: { ...world.spec, components: withKey(components, component, after === undefined || isEmpty(after) ? undefined : after) as ComponentsDto } }
}

const withZone = (zones: readonly GateDto[], game: number, zone: unknown): readonly GateDto[] =>
  [...zones.filter((each) => each.game !== game), ...(zone === undefined ? [] : [zone as GateDto])].toSorted((left, right) => left.game - right.game)

/** A world saying something else in one place, or nothing there. */
const saying = (world: World, spot: Spot, value: unknown): World => {
  switch (spot.type) {
    case "entity":
      return { ...world, spec: { ...world.spec, entities: withListed(world.spec.entities, spot.entity, value !== undefined) } }
    case "component":
      return withComponent(world, spot.component, (before) =>
        value === true || Array.isArray(before) ? withListed((before ?? []) as readonly string[], spot.entity, value !== undefined) : withKey((before ?? {}) as Table, spot.entity, value),
      )
    case "zone":
      return withComponent(world, ZONES, (before) => {
        const table = (before ?? {}) as Table
        const zones = withZone(zonesOf(table[spot.entity] ?? []), spot.game, value)
        return withKey(table, spot.entity, zones.length === 0 ? undefined : zones)
      })
    case "resource":
      return { ...world, spec: { ...world.spec, resources: withKey(world.spec.resources, spot.resource, value) as unknown as SpecDto["resources"] } }
    case "conditions":
      return { ...world, conditions: value as ConditionsDto }
  }
}

/** The places two worlds do not say the same in. */
const otherwiseIn = (left: World, right: World): readonly Spot[] => {
  const [ours, theirs] = [saidIn(left), saidIn(right)]
  return [...new Map([...ours, ...theirs]).entries()].filter(([key]) => !alike(ours.get(key)?.value, theirs.get(key)?.value)).map(([, said]) => said.spot)
}

/**
 * A hypothesis taken from the formula it hangs under and set over a new
 * one: what it guesses otherwise than its own formula, and nothing else,
 * goes over what the new one says. Where the new one changed the same
 * place to something else the two clash, and the analysis is the one known.
 */
export const carriedOver = (hypothesis: World, base: World, next: World): Carrying => {
  const [guessed, known, analysed] = [saidIn(hypothesis), saidIn(base), saidIn(next)]
  const guesses = otherwiseIn(hypothesis, base).map((spot): Clash & { readonly before: unknown } => {
    const key = JSON.stringify(spot)
    return { spot, guessed: guessed.get(key)?.value, before: known.get(key)?.value, analysed: analysed.get(key)?.value }
  })
  const left = guesses.filter((guess) => !alike(guess.guessed, guess.analysed))
  const clashes = left.filter((guess) => !alike(guess.before, guess.analysed))
  const fitting = left.filter((guess) => alike(guess.before, guess.analysed))
  const world = fitting.reduce((made, guess) => saying(made, guess.spot, guess.guessed), next)
  if (clashes.length > 0) return { type: "clashes", clashes: clashes.map(({ spot, analysed: known, guessed: thought }) => ({ spot, analysed: known, guessed: thought })), settled: fitting.length === 0 ? undefined : world }
  return left.length === 0 ? { type: "said-already" } : { type: "fits", world }
}

/** How many games ahead of a zone its worth is told from. */
const AHEAD = 10

/** The game a hypothesis's worth is told at beside the formula it hangs under: a little ahead of the first zone it sets otherwise, or the start where it sets none. */
export const toldAt = (hypothesis: World, base: World): number => {
  const zones = otherwiseIn(hypothesis, base).flatMap((spot) => (spot.type === "zone" ? [spot.game] : []))
  return zones.length === 0 ? 0 : Math.max(0, Math.min(...zones) - AHEAD)
}
