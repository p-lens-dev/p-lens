import { SAVINGS_TAG, type SavingsEntryKind } from "./balance"

/** An entry's lines: what its header says before its tags, its tags, and the lines under it. */
interface EntryLines {
  readonly heading: string
  readonly tags: readonly string[]
  readonly postings: readonly string[]
}

const isIndented = (line: string): boolean => /^[ \t]+\S/.test(line)

const entryLinesOf = ([header = "", ...postings]: readonly string[]): EntryLines => {
  const [heading = "", ...comment] = header.split(";")
  return { heading: heading.trimEnd(), tags: comment.join(";").split(",").map((tag) => tag.trim()), postings }
}

const linesOfEntry = (entry: string): EntryLines => entryLinesOf(entry.replace(/\n+$/, "").split("\n"))

/** Whether an entry's text is one about savings, of a kind, and nothing else: one header tagged as such, and the postings under it. */
export const isSavingsEntry = (entry: string, kind: SavingsEntryKind): boolean => {
  const { heading, tags, postings } = linesOfEntry(entry)
  return /^\d{4}-\d{2}-\d{2} /.test(heading) && tags.includes(`${SAVINGS_TAG}: ${kind}`) && postings.length > 0 && postings.every(isIndented)
}

/** Whether one entry is the other as it may stand since: every tag it was written with, and perhaps more, as a parlor's linking adds its id. */
const standsAs = (written: EntryLines, found: EntryLines): boolean =>
  found.heading === written.heading &&
  written.tags.every((tag) => found.tags.includes(tag)) &&
  found.postings.length === written.postings.length &&
  found.postings.every((posting, index) => posting === written.postings[index])

/**
 * A journal's text without an entry about savings, the last where several
 * read the same, and without the blank line that set it apart; undefined
 * where none stands in it as it was written.
 */
export const withoutSavingsEntry = (text: string, entry: string): string | undefined => {
  const written = linesOfEntry(entry)
  const lines = text.split("\n")
  const start = lines.findLastIndex((line, index) => {
    const end = index + 1 + written.postings.length
    return line.startsWith(written.heading) && !isIndented(lines[end] ?? "") && standsAs(written, entryLinesOf(lines.slice(index, end)))
  })
  if (start === -1) return undefined
  const end = start + 1 + written.postings.length
  return [...lines.slice(0, start), ...lines.slice(end + (lines[end] === "" ? 1 : 0))].join("\n")
}
