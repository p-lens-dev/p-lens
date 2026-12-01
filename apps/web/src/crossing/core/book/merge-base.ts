import type { BookFiles } from "../../../core/journal/layout"
import { Ok, type Result } from "../../../core/result/result"
import type { ChangeId } from "./change"
import { ancestryOf, headsOf } from "./graph"
import { mergeStates } from "./merge"
import type { Held } from "./state"

/** A state and everything it descends from: a change's, or what several changes merge to. */
interface Stand {
  readonly files: BookFiles
  readonly ancestry: ReadonlySet<ChangeId>
}

/** Several states brought together where nobody is asked: a file that will not merge is as it stood before either changed it, so that what each changed is met again by those merging from it. */
const together = (base: BookFiles, first: BookFiles, second: BookFiles): BookFiles => {
  const made = mergeStates(base, first, second)
  if (made.ok) return made.value
  const unmerged = made.error.files.flatMap(({ path }) => ((text) => (text === undefined ? [] : [[path, text] as const]))(base[path]))
  return { ...made.error.merged, ...Object.fromEntries(unmerged) }
}

/**
 * The state two heads are merged from (PROTOCOL.md §5.3): their merge base's,
 * or, where they have several, what those merge to, lowest id first, each
 * pair from its own merge base found the same way. Merged from one of
 * several alone, what both heads had of another would be taken as added by
 * each, and kept twice. None where the two share nothing held.
 */
export const mergeBaseStateOf = <E>(held: Held, stateAt: (id: ChangeId) => Result<BookFiles, E>, first: ChangeId, second: ChangeId): Result<BookFiles | undefined, E> => {
  const found = new Map<string, Result<BookFiles | undefined, E>>()

  const standOf = (id: ChangeId): Result<Stand, E> => {
    const files = stateAt(id)
    return files.ok ? Ok({ files: files.value, ancestry: ancestryOf(held, id) }) : files
  }

  const baseOf = (one: ReadonlySet<ChangeId>, other: ReadonlySet<ChangeId>): Result<BookFiles | undefined, E> => {
    const bases = headsOf(held, new Set([...one].filter((id) => other.has(id) && held.has(id))))
    const was = found.get(bases.join())
    if (was !== undefined) return was
    const state = broughtTogether(bases)
    found.set(bases.join(), state)
    return state
  }

  const broughtTogether = ([lowest, ...rest]: readonly ChangeId[]): Result<BookFiles | undefined, E> => {
    if (lowest === undefined) return Ok(undefined)
    const begun = standOf(lowest)
    const whole = rest.reduce<Result<Stand, E>>((so, id) => {
      const next = so.ok ? standOf(id) : so
      if (!so.ok || !next.ok) return next
      const from = baseOf(so.value.ancestry, next.value.ancestry)
      return from.ok ? Ok({ files: together(from.value ?? {}, so.value.files, next.value.files), ancestry: new Set([...so.value.ancestry, ...next.value.ancestry]) }) : from
    }, begun)
    return whole.ok ? Ok(whole.value.files) : whole
  }

  return baseOf(ancestryOf(held, first), ancestryOf(held, second))
}
