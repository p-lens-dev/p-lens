/**
 * How a kanji's reading changes beside its neighbours, as bits of a mask: a
 * candidate is its reading and the changes applied to it.
 *
 * - `VOICED` (連濁): the first mora voiced, か to が, は to ば.
 * - `HALF_VOICED` (半濁): the first mora's h to p, は to ぱ, only after ん or っ.
 * - `GEMINATE` (促音): the last mora つ, ち, く or き to っ, only before k, s, t or p.
 */
export const VOICED = 1
export const HALF_VOICED = 2
export const GEMINATE = 4

/** How many masks there are: one score is kept for each. */
export const CHANGES = 8

const VOICING: Readonly<Record<string, string>> = {
  か: "が", き: "ぎ", く: "ぐ", け: "げ", こ: "ご",
  さ: "ざ", し: "じ", す: "ず", せ: "ぜ", そ: "ぞ",
  た: "だ", ち: "ぢ", つ: "づ", て: "で", と: "ど",
  は: "ば", ひ: "び", ふ: "ぶ", へ: "べ", ほ: "ぼ",
}

const HALF_VOICING: Readonly<Record<string, string>> = { は: "ぱ", ひ: "ぴ", ふ: "ぷ", へ: "ぺ", ほ: "ぽ" }

const GEMINABLE: ReadonlySet<string> = new Set(["つ", "ち", "く", "き"])

/** The morae a っ may come before: the voiceless k, s, t and p rows, h being p after it. */
const AFTER_GEMINATE: ReadonlySet<string> = new Set([..."かきくけこさしすせそたちつてとぱぴぷぺぽはひふへほ"])

/**
 * The masks a reading may take where it stands: its first mora may change
 * only after another character of a word, its last only before a kanji.
 */
export const changesOf = (reading: string, first: boolean, last: boolean): readonly number[] => {
  const head = reading[0] ?? ""
  const tail = reading[reading.length - 1] ?? ""
  const starts = [0, ...(first && VOICING[head] !== undefined ? [VOICED] : []), ...(first && HALF_VOICING[head] !== undefined ? [HALF_VOICED] : [])]
  const ends = [0, ...(last && reading.length >= 2 && GEMINABLE.has(tail) ? [GEMINATE] : [])]
  return starts.flatMap((start) => ends.map((end) => start | end))
}

/** A reading with the changes of a mask applied. */
export const changed = (reading: string, mask: number): string => {
  const head = reading[0] ?? ""
  const voiced = mask & VOICED ? (VOICING[head] ?? head) + reading.slice(1) : mask & HALF_VOICED ? (HALF_VOICING[head] ?? head) + reading.slice(1) : reading
  return mask & GEMINATE ? `${voiced.slice(0, -1)}っ` : voiced
}

/** Whether one reading may follow another as they changed: a っ before a mora that takes one, a ぱ after ん or っ. */
export const mayFollow = (before: string, beforeMask: number, after: string, afterMask: number): boolean =>
  (!(beforeMask & GEMINATE) || AFTER_GEMINATE.has(after[0] ?? "")) && (!(afterMask & HALF_VOICED) || before.endsWith("ん") || before.endsWith("っ"))
