import type { Candidate, Model } from "./model"
import { changed, changesOf } from "./sounds"
import { hiraganaOf, ITERATION_MARK, SCRIPT, scriptOf, type Script } from "./script"

/**
 * One way to read part of a text: a character as it is read (`literalReading`),
 * a kanji as one of its candidates changed by a mask, or a word of the
 * lexicon read whole. It covers the characters from `start` up to `end`.
 */
export type Node =
  | { readonly kind: "literal"; readonly start: number; readonly end: number; readonly reading: string }
  | { readonly kind: "kanji"; readonly start: number; readonly end: number; readonly reading: string; readonly candidate: Candidate; readonly mask: number }
  | { readonly kind: "word"; readonly start: number; readonly end: number; readonly reading: string; readonly kept: boolean }

/** Where a kanji stands in the run of kanji it is part of, as a number hashed into its features. */
export const RUN = { first: 0, middle: 1, last: 2, alone: 3 } as const

/**
 * A text as the reader looks at it: its code points, the kind of each, and
 * for each kanji how long its run of kanji is and where in the run it stands.
 */
export interface Text {
  readonly codes: readonly number[]
  readonly scripts: readonly Script[]
  readonly runLength: readonly number[]
  readonly runPlace: readonly number[]
}

/** The runs of kanji in a text, as where each starts and how long it is. */
const runsOf = (scripts: readonly Script[]): readonly { readonly start: number; readonly length: number }[] =>
  scripts.reduce<{ readonly start: number; readonly length: number }[]>((runs, script, at) => {
    if (script !== SCRIPT.kanji) return runs
    const last = runs[runs.length - 1]
    return last !== undefined && last.start + last.length === at ? [...runs.slice(0, -1), { start: last.start, length: last.length + 1 }] : [...runs, { start: at, length: 1 }]
  }, [])

export const textOf = (codes: readonly number[]): Text => {
  const scripts = codes.map(scriptOf)
  const runs = runsOf(scripts)
  const runAt = (at: number) => runs.find((run) => at >= run.start && at < run.start + run.length)
  const placeIn = (at: number, run: { readonly start: number; readonly length: number }): number =>
    run.length === 1 ? RUN.alone : at === run.start ? RUN.first : at === run.start + run.length - 1 ? RUN.last : RUN.middle
  return {
    codes,
    scripts,
    runLength: codes.map((_, at) => runAt(at)?.length ?? 0),
    runPlace: codes.map((_, at) => ((run) => (run === undefined ? 0 : placeIn(at, run)))(runAt(at))),
  }
}

/** The kind of character at a place, the edges of the text being its start and end. */
export const scriptAt = (text: Text, at: number): Script => (at < 0 ? SCRIPT.start : at >= text.codes.length ? SCRIPT.end : (text.scripts[at] ?? SCRIPT.other))

/** The kanji a place is read as: 々 is the kanji before it. */
const kanjiAt = (text: Text, at: number): number | undefined => {
  const code = text.codes[at]
  return code === ITERATION_MARK ? (at > 0 ? kanjiAt(text, at - 1) : undefined) : code
}

/** Each Latin letter by its name, as an initialism is read: ABC as えーびーしー. */
const LETTERS: Readonly<Record<string, string>> = {
  A: "えー", B: "びー", C: "しー", D: "でぃー", E: "いー", F: "えふ", G: "じー", H: "えいち", I: "あい",
  J: "じぇー", K: "けー", L: "える", M: "えむ", N: "えぬ", O: "おー", P: "ぴー", Q: "きゅー", R: "あーる",
  S: "えす", T: "てぃー", U: "ゆー", V: "ぶい", W: "だぶりゅー", X: "えっくす", Y: "わい", Z: "ぜっと",
}

/** Each digit by its name, as a number in a name is read: 21 as にいち. */
const DIGITS: readonly string[] = ["ぜろ", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"]

/** The longest initialism read letter by letter: a longer run of capitals is taken for a word, and words are not read. */
const LONGEST_INITIALISM = 3

/** The run of Latin letters a place is part of. */
const latinRunAt = (text: Text, at: number): string => {
  const isLatin = (place: number): boolean => scriptAt(text, place) === SCRIPT.latin
  const start = Array.from({ length: at + 1 }, (_, back) => at - back).find((place) => !isLatin(place - 1)) ?? at
  const end = Array.from({ length: text.codes.length - at }, (_, forward) => at + forward).find((place) => !isLatin(place + 1)) ?? at
  return String.fromCodePoint(...text.codes.slice(start, end + 1))
}

/**
 * How a character that is not a kanji is read: kana as hiragana, a digit by
 * its name, a letter of an initialism by its name, and a space or a mark as
 * nothing. A letter of a word, or a letter of another alphabet, is left as
 * it is: the reader does not read words, and a reading with it is no
 * reading.
 */
const literalReading = (text: Text, at: number): string => {
  const code = text.codes[at] ?? 0
  const script = scriptAt(text, at)
  if (script === SCRIPT.digit) return DIGITS[code - 0x30] ?? String.fromCodePoint(code)
  if (script === SCRIPT.latin) {
    const run = latinRunAt(text, at)
    return run.length <= LONGEST_INITIALISM && run === run.toUpperCase() ? (LETTERS[String.fromCodePoint(code)] ?? String.fromCodePoint(code)) : String.fromCodePoint(code)
  }
  return script === SCRIPT.other && /[\p{P}\p{S}\p{Z}]/u.test(String.fromCodePoint(code)) ? "" : String.fromCodePoint(hiraganaOf(code))
}

/** ヶ and ケ between kanji, 茅ヶ崎 and 一ヶ月, are a particle or a counter, not the kana け. */
const isSmallKe = (text: Text, at: number): boolean =>
  (text.codes[at] === 0x30f6 || text.codes[at] === 0x30b1) && scriptAt(text, at - 1) === SCRIPT.kanji && scriptAt(text, at + 1) === SCRIPT.kanji

/** The ways one character may be read where it stands. */
const characterNodes = (model: Model, text: Text, at: number): readonly Node[] => {
  const code = text.codes[at] ?? 0
  const kanji = scriptAt(text, at) === SCRIPT.kanji ? kanjiAt(text, at) : undefined
  const candidates = kanji === undefined ? undefined : model.candidates.get(kanji)
  if (candidates === undefined) {
    const readings = isSmallKe(text, at) ? ["が", "け", "か"] : [literalReading(text, at)]
    return readings.map((reading) => ({ kind: "literal", start: at, end: at + 1, reading }))
  }
  const before = scriptAt(text, at - 1)
  const first = code === ITERATION_MARK || before === SCRIPT.kanji || before === SCRIPT.hiragana || before === SCRIPT.katakana
  const last = scriptAt(text, at + 1) === SCRIPT.kanji
  return candidates.flatMap((candidate) =>
    changesOf(candidate.reading, first, last).map((mask): Node => ({ kind: "kanji", start: at, end: at + 1, reading: changed(candidate.reading, mask), candidate, mask })),
  )
}

/** A word as the lexicon keeps it: Latin letters in lower case, a name being written as often SLOT as Slot. */
export const wordKey = (word: string): string => word.toLowerCase()

const isAlphanumeric = (script: Script): boolean => script === SCRIPT.latin || script === SCRIPT.digit

/** Whether a word stands whole in a text: one that begins or ends in a letter or a digit does not run on into another, 123 not being read inside 1234. */
const isWhole = (text: Text, start: number, end: number): boolean =>
  !(isAlphanumeric(scriptAt(text, start)) && isAlphanumeric(scriptAt(text, start - 1))) && !(isAlphanumeric(scriptAt(text, end - 1)) && isAlphanumeric(scriptAt(text, end)))

/** The words of the lexicon a text has from a place on, standing whole. */
const wordNodes = (model: Model, text: Text, at: number): readonly Node[] =>
  Array.from({ length: Math.max(0, Math.min(model.longestWord, text.codes.length - at) - 1) }, (_, index) => at + index + 2).flatMap((end) => {
    const word = isWhole(text, at, end) ? model.lexicon.get(wordKey(String.fromCodePoint(...text.codes.slice(at, end)))) : undefined
    return word === undefined ? [] : [{ kind: "word", start: at, end, reading: word.reading, kept: word.kept } as const]
  })

/** Every way to read each place of a text, by where it starts: each place has at least one. */
export const latticeOf = (model: Model, text: Text, words: "with-words" | "without-words"): readonly (readonly Node[])[] =>
  text.codes.map((_, at) => [...characterNodes(model, text, at), ...(words === "with-words" ? wordNodes(model, text, at) : [])])
