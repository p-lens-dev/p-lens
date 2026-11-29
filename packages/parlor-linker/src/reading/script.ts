/**
 * The kinds of character the reader tells apart, with the edges of a text,
 * as numbers: they are hashed into the features a candidate is scored by.
 */
export const SCRIPT = { start: 0, kanji: 1, hiragana: 2, katakana: 3, digit: 4, latin: 5, other: 6, end: 7 } as const

export type Script = (typeof SCRIPT)[keyof typeof SCRIPT]

/** 々, which repeats the kanji before it. */
export const ITERATION_MARK = 0x3005

/** Whether a code point is a kanji, 々 and 〆 among them. */
export const isKanji = (code: number): boolean =>
  (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf) || (code >= 0xf900 && code <= 0xfaff) || (code >= 0x20000 && code <= 0x3ffff) || code === ITERATION_MARK || code === 0x3006

const isHiragana = (code: number): boolean => (code >= 0x3041 && code <= 0x3096) || code === 0x309d || code === 0x309e

const isKatakana = (code: number): boolean => (code >= 0x30a1 && code <= 0x30fa) || code === 0x30fd || code === 0x30fe || code === 0x30fc

/** The kind of character a code point is. */
export const scriptOf = (code: number): Script =>
  isKanji(code)
    ? SCRIPT.kanji
    : isHiragana(code)
      ? SCRIPT.hiragana
      : isKatakana(code)
        ? SCRIPT.katakana
        : code >= 0x30 && code <= 0x39
          ? SCRIPT.digit
          : (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)
            ? SCRIPT.latin
            : SCRIPT.other

/** A katakana code point as hiragana; ヷ to ヺ and ー, which hiragana has not, stay as they are. */
export const hiraganaOf = (code: number): number => ((code >= 0x30a1 && code <= 0x30f6) || code === 0x30fd || code === 0x30fe ? code - 0x60 : code)
