/** The five vowels of a row, in the order its kana are given. */
const VOWELS = ["a", "i", "u", "e", "o"] as const

const ROWS: Readonly<Record<string, string>> = { "": "あいうえお", k: "かきくけこ", s: "さしすせそ", t: "たちつてと", n: "なにぬねの", h: "はひふへほ", m: "まみむめも", r: "らりるれろ", l: "らりるれろ", g: "がぎぐげご", z: "ざじずぜぞ", d: "だぢづでど", b: "ばびぶべぼ", p: "ぱぴぷぺぽ" }

/** The kana a consonant makes a y-sound by, きゃ of ky. */
const BEFORE_Y: Readonly<Record<string, string>> = { k: "き", g: "ぎ", n: "に", h: "ひ", m: "み", r: "り", b: "び", p: "ぴ" }

const Y_SOUNDS: Readonly<Record<string, string>> = { ya: "ゃ", yu: "ゅ", yo: "ょ" }

const OTHERS: Readonly<Record<string, string>> = { ya: "や", yu: "ゆ", yo: "よ", wa: "わ", wo: "を", shi: "し", chi: "ち", tsu: "つ", fu: "ふ", ji: "じ", ja: "じゃ", ju: "じゅ", jo: "じょ", sha: "しゃ", shu: "しゅ", sho: "しょ", cha: "ちゃ", chu: "ちゅ", cho: "ちょ" }

/** Romaji's syllables as kana; what only English spells is none of them. */
const SYLLABLES: ReadonlyMap<string, string> = new Map([
  ...Object.entries(ROWS).flatMap(([consonant, row]) => VOWELS.map((vowel, at) => [`${consonant}${vowel}`, row[at] ?? ""] as const)),
  ...Object.entries(BEFORE_Y).flatMap(([consonant, kana]) => Object.entries(Y_SOUNDS).map(([y, small]) => [`${consonant}${y}`, `${kana}${small}`] as const)),
  ...Object.entries(OTHERS),
])

const LONGEST_SYLLABLE = 3

/** The kana a word begins with, and how many of its letters they take: a syllable, the longest there is, or else an ん or a っ; none where it begins with neither. */
const headOf = (word: string): { readonly kana: string; readonly letters: number } | undefined => {
  const letters = Array.from({ length: LONGEST_SYLLABLE }, (_, shorter) => LONGEST_SYLLABLE - shorter).find((length) => word.length >= length && SYLLABLES.has(word.slice(0, length)))
  if (letters !== undefined) return { kana: SYLLABLES.get(word.slice(0, letters)) ?? "", letters }
  if (word[0] === "n") return { kana: "ん", letters: 1 }
  return word.length > 1 && word[0] === word[1] ? { kana: "っ", letters: 1 } : undefined
}

/** A word of Latin letters as kana, where it is romaji all through; none where any of it is not. */
export const romajiRead = (word: string): string | undefined => {
  if (word === "") return ""
  const head = headOf(word)
  const rest = head === undefined ? undefined : romajiRead(word.slice(head.letters))
  return head === undefined || rest === undefined ? undefined : `${head.kana}${rest}`
}

/** A name and another it goes by. */
export interface Alias {
  readonly name: string
  readonly other: string
}

const LATIN = /^[A-Za-z][A-Za-z.'’-]+$/

const KANA = /^[ァ-ヶぁ-ゖー]{2,}$/

const spellingKey = (word: string): string => word.toLowerCase().replace(/[.'’-]/g, "")

/** How much of two texts' ends is one. */
const commonStart = (left: string, right: string): number => {
  const at = [...left].findIndex((character, index) => character !== right[index])
  return at === -1 ? left.length : at
}

const reversed = (text: string): string => [...text].reverse().join("")

/** What two names of one parlor differ in, what they share at either end set aside: TAMAYA and タマヤ of TAMAYA千歳店 and タマヤ千歳店. */
const difference = ({ name, other }: Alias): readonly [string, string] => {
  const [left, right] = [name, other].map((each) => each.normalize("NFKC").replace(/\s/g, "")) as [string, string]
  const end = commonStart(reversed(left), reversed(right))
  const [leftHead, rightHead] = [left.slice(0, left.length - end), right.slice(0, right.length - end)]
  const start = commonStart(leftHead, rightHead)
  return [leftHead.slice(start), rightHead.slice(start)]
}

/** How words of Latin letters are said, by the word: learnt from the names a parlor goes by, the one most of them say. */
export type Spellings = ReadonlyMap<string, string>

export const spellingsOf = (aliases: readonly Alias[]): Spellings => {
  const said = aliases.flatMap((alias): readonly (readonly [string, string])[] => {
    const [left, right] = difference(alias)
    if (LATIN.test(left) && KANA.test(right)) return [[spellingKey(left), right]]
    return LATIN.test(right) && KANA.test(left) ? [[spellingKey(right), left]] : []
  })
  const counts = said.reduce((counted, [word, kana]) => counted.set(word, new Map(counted.get(word)).set(kana, (counted.get(word)?.get(kana) ?? 0) + 1)), new Map<string, Map<string, number>>())
  return new Map([...counts].map(([word, kanas]) => [word, [...kanas].toSorted(([, left], [, right]) => right - left)[0]?.[0] ?? ""]))
}

/** How short a word of Latin letters is taken for an initialism rather than romaji. */
const SHORTEST_ROMAJI = 4

/** A text with its words of Latin letters as they are said: learnt, or else as romaji; what is neither left as it is. */
export const spelledOut = (spellings: Spellings, text: string): string =>
  text.normalize("NFKC").replace(/[A-Za-z][A-Za-z.'’-]*/g, (word) => spellings.get(spellingKey(word)) ?? (spellingKey(word).length < SHORTEST_ROMAJI ? undefined : romajiRead(spellingKey(word))) ?? word)
