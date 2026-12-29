import type { ByHand, Entry, LegByHand, Remark } from "./entry"

/**
 * What a hand wrote on an entry beside what the app wrote: the entry's text
 * less the entry the app would write of what it reads there. Whatever is
 * not the app's own is a hand's, known to the app or not, so nothing on an
 * entry has to be foreseen here to be kept.
 */

/** Where a comment begins in a line of a posting, past any `;` inside a quoted commodity: the line's length where it has none. */
const commentAt = (line: string): number => outsideQuotes(line, ";") ?? line.length

/** Where a character first stands outside double quotes, or none where it does not. */
const outsideQuotes = (text: string, sought: string): number | undefined => {
  const found = text.split("").reduce<{ readonly quoted: boolean; readonly at: number | undefined }>(
    (walked, character, at) => (walked.at !== undefined ? walked : character === '"' ? { ...walked, quoted: !walked.quoted } : character === sought && !walked.quoted ? { ...walked, at } : walked),
    { quoted: false, at: undefined },
  )
  return found.at
}

const TAGGED = /^(.*?)([^\s:]+):/

/** A comment's remarks, between its commas, but the tags the app writes; words standing before one of those are kept without it. */
const remarksIn = (comment: string, apps: ReadonlySet<string>): readonly Remark[] =>
  comment.split(",").flatMap((text): readonly Remark[] => {
    const [, words = "", tag] = TAGGED.exec(text) ?? []
    if (tag === undefined || !apps.has(tag)) return text.trim() === "" ? [] : [{ tag, text }]
    return words.trim() === "" ? [] : [{ tag: undefined, text: words }]
  })

/** A header's words after its day, read as hledger reads them: a mark, a code and a description, each only where the app did not write it as the description's own beginning. */
const headerWords = (words: string, isApps: (description: string) => boolean): Pick<ByHand, "mark" | "code"> & { readonly description: string } => {
  const marked = isApps(words) ? null : /^([*!])\s*(.*)$/.exec(words)
  const unmarked = marked?.[2] ?? words
  const coded = isApps(unmarked) ? null : /^\(([^)]*)\)\s*(.*)$/.exec(unmarked)
  return { mark: marked?.[1], code: coded?.[1], description: coded?.[2] ?? unmarked }
}

/** A posting's line as a hand may have written on it: its account, and beside its amount a mark, a balance asserted and a comment. */
const legIn = (line: string, apps: ReadonlySet<string>): Omit<LegByHand, "nth"> => {
  const comment = commentAt(line)
  const [, mark, account = "", amount = ""] = /^\s*(?:([*!])\s*)?(.*?)(?:(?: {2,}|\t)(.*))?$/.exec(line.slice(0, comment).trimEnd()) ?? []
  const asserted = outsideQuotes(amount, "=")
  return { account, mark, assertion: asserted === undefined ? undefined : amount.slice(asserted).trim(), remarks: remarksIn(line.slice(comment + 1), apps), under: [] }
}

const isComment = (line: string): boolean => line.trimStart().startsWith(";")

const isRemarked = (remarks: readonly Remark[]): boolean => remarks.length > 0

/**
 * What a hand wrote on an entry's text, `was` being the entry the app
 * writes of what it reads there. A description written before a payee was
 * set apart by a bar is the app's too.
 */
export const byHandIn = (text: string, was: Entry): ByHand => {
  const [header = "", ...body] = text.split(/\r?\n/).filter((line) => line.trim() !== "")
  const headerTags = new Set(was.tags.map(([name]) => name))
  const legTags = new Set(was.postings.flatMap((posting) => (posting.kind === "balancing" ? [] : (posting.tags ?? []))))
  const commented = header.indexOf(";")
  const [, second, words = ""] = /^\S+?(?:=(\S+))?(?:\s+(.*))?$/.exec((commented === -1 ? header : header.slice(0, commented)).trim()) ?? []
  const isApps = (description: string): boolean => description === was.description || description === was.description.replace(/\s*\|\s*/, " ").trim()
  const { mark, code, description } = headerWords(words, isApps)
  const read = body.reduce<{ readonly under: readonly (readonly Remark[])[]; readonly legs: readonly LegByHand[] }>(
    (walked, line) => {
      const last = walked.legs.at(-1)
      if (!isComment(line)) {
        const leg = legIn(line, legTags)
        return { ...walked, legs: [...walked.legs, { ...leg, nth: walked.legs.filter((each) => each.account === leg.account).length }] }
      }
      const remarks = remarksIn(line.trimStart().slice(1), last === undefined ? headerTags : legTags)
      if (!isRemarked(remarks)) return walked
      return last === undefined ? { ...walked, under: [...walked.under, remarks] } : { ...walked, legs: [...walked.legs.slice(0, -1), { ...last, under: [...last.under, remarks] }] }
    },
    { under: [], legs: [] },
  )
  const ending = read.legs.at(-1)?.under ?? []
  return {
    secondDate: second,
    mark,
    code,
    description: isApps(description) ? undefined : { text: description, over: was.description },
    remarks: commented === -1 ? [] : remarksIn(header.slice(commented + 1), headerTags),
    under: read.under,
    legs: read.legs.map((leg, index) => (index === read.legs.length - 1 ? { ...leg, under: [] } : leg)).filter((leg) => leg.mark !== undefined || leg.assertion !== undefined || isRemarked(leg.remarks) || leg.under.length > 0),
    ending,
  }
}

/** What a hand wrote on an entry, as it goes with it into another book: all but the balances it asserted, which were the other book's. */
export const byHandElsewhere = (byHand: ByHand): ByHand => ({ ...byHand, legs: byHand.legs.map((leg) => ({ ...leg, assertion: undefined })) })
