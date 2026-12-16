const V_ROW: Readonly<Record<string, string>> = { ゔぁ: "ば", ゔぃ: "び", ゔぇ: "べ", ゔぉ: "ぼ", ゔ: "ぶ" }

/**
 * ヴ as the バ row it is said and typed as: ヴァ is バ, ヴィ is ビ, ヴェ is ベ,
 * ヴォ is ボ, and a ヴ alone is ブ. A name is registered by whoever comes to it
 * first, in whichever spelling they knew, so the two are made one here rather
 * than by a word added to each machine.
 */
const withoutV = (hiragana: string): string => hiragana.replace(/ゔ[ぁぃぇぉ]?/g, (written) => V_ROW[written] ?? written)

/**
 * Text as a search compares it: widths and case aside, katakana as hiragana,
 * ヴ as the バ row, and no spaces or marks — so ジーステーション, ジー・ステーション
 * and ｼﾞｰ ｽﾃｰｼｮﾝ, メガコンドル and めがこんどる, ゲンキ and げんき, ヴヴヴ and ブブブ, are each
 * one thing.
 */
export const searchKeyOf = (text: string): string =>
  withoutV(
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s'’・.\-&!_]/g, "")
      .replace(/[ァ-ヶ]/g, (character) => String.fromCodePoint((character.codePointAt(0) ?? 0) - 0x60)),
  )

/** What was typed as the words a search looks for, parted by spaces of either width, each as `keyOf` has it. */
const searchWordsOf = (typed: string, keyOf: (text: string) => string): readonly string[] =>
  typed
    .normalize("NFKC")
    .split(/\s+/)
    .map(keyOf)
    .filter((word) => word !== "")

/**
 * Whether something said by these texts is found by what was typed: by
 * the whole of it held in one of them, or by every word of it, parted by
 * spaces, held in one or another, in any order — マルハン 長野 finds a
 * マルハン in 長野県. The whole comes first so that a name typed with its
 * own space in it is found as before. Nothing typed finds everything.
 */
export const foundBy = (texts: readonly string[], typed: string, keyOf: (text: string) => string = searchKeyOf): boolean => {
  const whole = keyOf(typed)
  if (whole === "") return true
  const keys = texts.map(keyOf)
  return keys.some((key) => key.includes(whole)) || searchWordsOf(typed, keyOf).every((word) => keys.some((key) => key.includes(word)))
}
