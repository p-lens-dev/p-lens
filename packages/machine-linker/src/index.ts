import { candidatesAmong, type CatalogMachine } from "./candidates"
import { likeliest } from "./likeness"
import { LEARNT } from "./weights"

export type { CatalogMachine } from "./candidates"

/** The machine of a catalog a name is likeliest to be, by its id, among a game's where the game is known; none where nothing in the catalog is like it. */
export type LinkMachine = (name: string, gameKind: string | undefined) => string | undefined

/**
 * A linker of names to the machines of a catalog: the one a name another app wrote is likeliest to
 * be, compared without what only says its sort. Of those that come to the same — one machine
 * in two specs, called by a name that says neither — it is the first as
 * the catalog gives them.
 */
export const machineLinker = (machines: readonly CatalogMachine[]): LinkMachine => {
  const candidates = candidatesAmong(machines)
  return (name, gameKind) => likeliest(LEARNT, candidates(name, gameKind))
}
