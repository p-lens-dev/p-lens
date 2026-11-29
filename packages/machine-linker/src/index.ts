import { candidatesAmong, type CatalogMachine } from "./candidates"
import { linkedAmong, type Linked } from "./likeness"
import { LEARNT } from "./weights"

export type { CatalogMachine } from "./candidates"

/** The machines of a catalog a name may be, by their ids, among a game's where the game is known: the likeliest, none where nothing in the catalog is like it, and the nearest. */
export type LinkMachine = (name: string, gameKind: string | undefined) => Linked<string>

/**
 * A linker of names to the machines of a catalog: the one a name another app wrote is likeliest to
 * be, compared without what only says its sort. Of those that come to the same — one machine
 * in two specs, called by a name that says neither — it is the first as
 * the catalog gives them.
 */
export const machineLinker = (machines: readonly CatalogMachine[]): LinkMachine => {
  const candidates = candidatesAmong(machines)
  return (name, gameKind) => linkedAmong(LEARNT, candidates(name, gameKind))
}
