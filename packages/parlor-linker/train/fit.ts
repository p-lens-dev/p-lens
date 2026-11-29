import { readFileSync, writeFileSync } from "node:fs"

import { learn, measured, type Lesson } from "./learn"
import { readerFrom } from "../src/reading"

import { candidatesAmong, FEATURES, plainOf, type ListedParlor } from "../src/candidates"
import { spellingsOf } from "../src/spelling"

/** A name asked of, whose it is, and what kind of miswriting it is. */
interface Asked {
  readonly name: string
  readonly parlor: ListedParlor
  readonly kind: "slip" | "kana" | "alias"
}

const listed: readonly ListedParlor[] = process.argv.slice(2).flatMap((path) =>
  readFileSync(path, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .map((row) => ({ id: row.id, name: row.name, reading: row.reading, keywords: row.keywords ?? [], address: `${row.prefecture}${row.address ?? ""}` })),
)

const held = { seed: 11 }

const drawn = (): number => {
  held.seed = (held.seed * 1103515245 + 12345) & 0x7fffffff
  return held.seed / 0x7fffffff
}

/** A name miswritten as a hand does: a character left out, another in its place, two turned about, 店 dropped, パチンコ put before. */
const slipped = (name: string): string => {
  const at = Math.floor(drawn() * name.length)
  const kind = drawn()
  if (kind < 0.35) return name.slice(0, at) + name.slice(at + 1)
  if (kind < 0.6) return `${name.slice(0, at)}々${name.slice(at + 1)}`
  if (kind < 0.75) return name.slice(0, at) + (name[at + 1] ?? "") + (name[at] ?? "") + name.slice(at + 2)
  return kind < 0.9 ? name.replace(/店$/, "") : `パチンコ${name}`
}

const katakana = (reading: string): string => reading.replace(/[ぁ-ゖ]/g, (character) => String.fromCodePoint((character.codePointAt(0) ?? 0) + 0x60))

/** Which third of the parlors one is of: the first teaches how chains are spelled, the second what likeness counts for, and the third measures both. */
const thirdOf = (parlor: ListedParlor): number => [...parlor.id].reduce((hash, character) => (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0, 0) % 3

const SHORTEST_ALIAS = 4

const read = readerFrom(new Uint8Array(readFileSync(new URL("../model.bin", import.meta.url))))
if (!read.ok) throw new Error(read.error)

const spellings = spellingsOf(listed.filter((parlor) => thirdOf(parlor) === 0).flatMap((parlor) => parlor.keywords.map((other) => ({ name: parlor.name, other }))))
const candidates = candidatesAmong(listed, read.value, spellings)
const startsNames = (alias: string): number => listed.filter((parlor) => plainOf(parlor.name).startsWith(plainOf(alias)) || parlor.keywords.some((keyword) => plainOf(keyword).startsWith(plainOf(alias)))).length

const asked = listed.flatMap((parlor): readonly Asked[] => [
  ...parlor.keywords.filter((keyword) => plainOf(keyword).length >= SHORTEST_ALIAS && plainOf(keyword) !== plainOf(parlor.name) && startsNames(keyword) <= 1).map((name) => ({ name, parlor, kind: "alias" as const })),
  ...(drawn() < 0.5 ? [{ name: slipped(parlor.name), parlor, kind: "slip" as const }] : []),
  ...(drawn() < 0.15 ? [{ name: katakana(parlor.reading), parlor, kind: "kana" as const }] : []),
])

const lessonOf = ({ name, parlor, kind }: Asked): Lesson => {
  const found = candidates(name, kind === "alias" ? (form) => form === plainOf(name) : undefined)
  const right = found.findIndex((candidate) => candidate.of === parlor.id)
  return { candidates: found.map((candidate) => candidate.features), right: right === -1 ? undefined : right }
}

const started = performance.now()
const lessons = asked.map((each) => ({ ...each, lesson: lessonOf(each) }))
console.log(`${lessons.length} names, ${((performance.now() - started) / lessons.length).toFixed(2)} ms each, ${spellings.size} spellings`)
const learnt = learn(lessons.filter(({ parlor }) => thirdOf(parlor) === 1).map(({ lesson }) => lesson), FEATURES)
const tested = lessons.filter(({ parlor }) => thirdOf(parlor) === 2)
const percent = (part: number, whole: number): string => `${((100 * part) / whole).toFixed(1)}%`
for (const kind of ["slip", "kana", "alias"] as const) {
  const of = tested.filter((each) => each.kind === kind).map(({ lesson }) => lesson)
  const came = measured(learnt, of)
  console.log(`${kind} ${of.length}: first ${percent(came.first, of.length)}, within three ${percent(came.third, of.length)}, first and put forward ${percent(came.put, of.length)}`)
}
for (const each of tested.filter(({ kind }) => kind === "alias").filter(({ lesson }) => measured(learnt, [lesson]).first === 0).slice(0, 14)) console.log(`missed: ${each.name} (${each.parlor.name})`)
writeFileSync(new URL("../src/weights.ts", import.meta.url), `import type { Weights } from "../src/likeness"\n\n/** What each feature of a candidate counts for, learnt by \`train/fit\`. */\nexport const LEARNT: Weights = {\n  weights: [${learnt.weights.join(", ")}],\n  least: ${learnt.least},\n}\n`)
