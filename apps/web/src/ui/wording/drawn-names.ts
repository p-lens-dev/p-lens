import { HUDDLE_NAME_LENGTH } from "../../core/huddle/huddle"

/** Names drawn for whoever plays together, so nobody has to think one up. Each fits `HUDDLE_NAME_LENGTH`. */

/** How often a draw is one of the jokes. */
export const HUDDLE_JOKE_SHARE = 0.075

/** The first half of a plain name: a mood, never an insult. A long one goes only with a short animal or beast, so no pair is longer than a name may be. */
export const HUDDLE_NAME_MOODS: readonly string[] = [
  "のんびり",
  "ねむい",
  "まじめな",
  "おしゃれな",
  "はらぺこ",
  "ごきげん",
  "にこにこ",
  "わくわく",
  "ぽかぽか",
  "ふわふわ",
  "もふもふ",
  "きらきら",
  "げんきな",
  "かしこい",
  "やさしい",
  "すばやい",
  "ちいさな",
  "おおきな",
  "あまえんぼ",
  "がんばる",
  "まったり",
  "うっかり",
  "おっとり",
  "せっかちな",
  "ものしり",
  "ゆかいな",
  "ほっこり",
  "ころころ",
  "ぴかぴか",
  "しずかな",
  "ねぼすけ",
  "わんぱく",
  "くいしんぼ",
  "すなおな",
  "かわいい",
  "りりしい",
  "ゆうがな",
  "とろける",
  "まんまる",
  "ちびっこ",
  "きまぐれ",
  "おしゃべり",
  "ひとみしり",
  "ねおきの",
]

/** The second half of a plain name. */
export const HUDDLE_NAME_ANIMALS: readonly string[] = [
  "パンダ",
  "カピバラ",
  "ペンギン",
  "ハリネズミ",
  "フラミンゴ",
  "コアラ",
  "ラッコ",
  "アルパカ",
  "キリン",
  "ゾウ",
  "サイ",
  "カバ",
  "スイギュウ",
  "ガゼル",
  "ライオン",
  "トラ",
  "ジャガー",
  "オオカミ",
  "クマ",
  "シロクマ",
  "ウサギ",
  "リス",
  "ネズミ",
  "イタチ",
  "ビーバー",
  "タヌキ",
  "キツネ",
  "ヤマネコ",
  "イヌ",
  "ハムスター",
  "モモンガ",
  "カワウソ",
  "アザラシ",
  "セイウチ",
  "イルカ",
  "クジラ",
  "シャチ",
  "ペリカン",
  "フクロウ",
  "インコ",
  "ヒヨコ",
  "アヒル",
  "カエル",
  "イグアナ",
  "ヤギ",
  "ヒツジ",
  "ポニー",
  "カンガルー",
  "ナマケモノ",
  "クラゲ",
  "タコ",
  "マンボウ",
  "ゴリラ",
  "おサル",
  "チーター",
]

/** The second half of a plain name now and then: an animal nobody has met. */
export const HUDDLE_NAME_BEASTS: readonly string[] = [
  "ドラゴン",
  "ユニコーン",
  "ペガサス",
  "グリフォン",
  "フェニックス",
  "キメラ",
  "ケルベロス",
  "バハムート",
  "クラーケン",
  "ワイバーン",
  "サラマンダー",
  "フェンリル",
  "コカトリス",
  "カーバンクル",
]

/** How often a draw is a mood and one of the beasts; what neither share takes, seven in ten, is a mood and one of the animals. */
export const HUDDLE_BEAST_SHARE = 0.225

/** Whether a mood and an animal or beast make a name a huddle has room for. */
const fits = (mood: string, kind: string): boolean => [...`${mood}${kind}`].length <= HUDDLE_NAME_LENGTH

/** One of `from` at a fraction `drawn` in [0, 1) of the way along it. */
const at = (from: readonly string[], drawn: number): string => from[Math.floor(drawn * from.length)] ?? from[0] ?? ""

/** A name from `random` — one of the `jokes`, a mood and a beast, or a mood and an animal, by their shares, the second half always one that fits beside the mood. */
export const drawnName = (jokes: readonly string[], random: () => number): string => {
  const drawn = random()
  if (drawn < HUDDLE_JOKE_SHARE) return at(jokes, random())
  const kinds = drawn < HUDDLE_JOKE_SHARE + HUDDLE_BEAST_SHARE ? HUDDLE_NAME_BEASTS : HUDDLE_NAME_ANIMALS
  const mood = at(HUDDLE_NAME_MOODS, random())
  return `${mood}${at(kinds.filter((kind) => fits(mood, kind)), random())}`
}
