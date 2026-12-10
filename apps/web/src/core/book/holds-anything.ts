import { holdsEntries } from "../journal/filing"
import type { BookFiles } from "../journal/layout"
import { walkAwaysOf } from "../walk-away/walk-away"

/**
 * Whether a book holds anything a person put in it: an entry, or a day they
 * said they walked away on. A book holding neither is one a person has only
 * tried, and is no book a backup is urged for; a book of walk-aways alone,
 * kept by someone who does not play, is.
 */
export const holdsAnything = (files: BookFiles): boolean => holdsEntries(files) || walkAwaysOf(files).size > 0
