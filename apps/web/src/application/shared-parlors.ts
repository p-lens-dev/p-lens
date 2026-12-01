import type { ParlorList } from "../core/parlor/shared"
import type { ParlorDirectory } from "../parlors/port/parlor-directory"
import type { Outcome } from "./errors"
import { fromDirectory } from "./lift"

export const listSharedParlors = async (directory: ParlorDirectory): Promise<Outcome<ParlorList>> => fromDirectory(await directory.list())

/** The published parlor list looked at now, because a person asked. */
export const refreshSharedParlors = async (directory: ParlorDirectory, until?: AbortSignal): Promise<Outcome<ParlorList>> => fromDirectory(await directory.refresh(until))

/** When the parlor list the device offers was last read from the published one, or found the same as it. */
export const parlorListReadAt = (directory: ParlorDirectory): Promise<string | undefined> => directory.readAt()
