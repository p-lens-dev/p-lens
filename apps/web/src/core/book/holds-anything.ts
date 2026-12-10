import { holdsEntries } from "../journal/filing"
import type { BookFiles } from "../journal/layout"
import { walkAwayNotesOf, walkAwaysOf, walkAwayMoodsOf } from "../walk-away/walk-away"

/**
 * Whether a book holds anything a person put in it: an entry, a day they
 * said they walked away on, their mood on a day, or a note of one. A book holding none is one a person has only tried, and is
 * no book a backup is urged for; a book of these alone, kept by someone who
 * does not play, is.
 */
export const holdsAnything = (files: BookFiles): boolean => holdsEntries(files) || walkAwaysOf(files).size > 0 || walkAwayMoodsOf(files).size > 0 || walkAwayNotesOf(files).size > 0
