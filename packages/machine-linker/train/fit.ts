import { readFileSync, writeFileSync } from "node:fs"

import { learn, measured, type Lesson } from "./learn"

import { candidatesAmong, FEATURES, plainOf, SORT, type CatalogMachine } from "../src/candidates"

/** A name asked of, whose it is, and what kind of miswriting it is. */
interface Asked {
  readonly name: string
  readonly machine: CatalogMachine
  readonly kind: "slip" | "bare" | "cut" | "alias" | "model" | "modelSlip"
}

const catalog: readonly CatalogMachine[] = JSON.parse(readFileSync(process.argv[2] ?? "", "utf8")).machines.map((each: { readonly machine: CatalogMachine }) => each.machine)
const machines = catalog.map((machine) => ({ id: machine.id, gameKind: machine.gameKind, name: machine.name, modelName: machine.modelName ?? undefined, otherModelNames: machine.otherModelNames ?? [], keywords: machine.keywords ?? [] }))

const held = { seed: 11 }

const drawn = (): number => {
  held.seed = (held.seed * 1103515245 + 12345) & 0x7fffffff
  return held.seed / 0x7fffffff
}

const slipped = (name: string): string => {
  const at = Math.floor(drawn() * name.length)
  return drawn() < 0.5 ? name.slice(0, at) + name.slice(at + 1) : `${name.slice(0, at)}々${name.slice(at + 1)}`
}

const testedOn = (machine: CatalogMachine): boolean => [...machine.id].reduce((hash, character) => (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0, 0) % 2 === 0

const claims = machines.flatMap((machine) => [...new Set([machine.name, ...machine.keywords].map((name) => `${machine.gameKind} ${plainOf(name)}`))]).reduce((counted, key) => counted.set(key, (counted.get(key) ?? 0) + 1), new Map<string, number>())
const claimsOf = (machine: CatalogMachine, name: string): number => claims.get(`${machine.gameKind} ${plainOf(name)}`) ?? 0

const SHORTEST_ALIAS = 3

const asked = machines.flatMap((machine): readonly Asked[] => [
  ...machine.keywords.filter((name) => plainOf(name).length >= SHORTEST_ALIAS && claimsOf(machine, name) === 1 && plainOf(name) !== plainOf(machine.name)).map((name) => ({ name, machine, kind: "alias" as const })),
  { name: slipped(machine.name), machine, kind: "slip" as const },
  ...(machine.modelName === undefined || plainOf(machine.modelName) === plainOf(machine.name) ? [] : [{ name: machine.modelName, machine, kind: "model" as const }, { name: slipped(machine.modelName), machine, kind: "modelSlip" as const }]),
  ...(SORT.test(machine.name) ? [{ name: machine.name.replace(SORT, ""), machine, kind: "bare" as const }] : []),
  ...(machine.name.includes(" ") ? [{ name: machine.name.split(" ").slice(0, -1).join(" "), machine, kind: "cut" as const }] : []),
])

const candidates = candidatesAmong(machines)
const started = performance.now()
const lessons = asked.map((each) => {
  const found = candidates(each.name, each.machine.gameKind, each.kind === "alias" || each.kind === "model" ? (form) => form === plainOf(each.name) : undefined)
  const right = found.findIndex((candidate) => candidate.of === each.machine.id)
  const lesson: Lesson = { candidates: found.map((candidate) => candidate.features), right: right === -1 ? undefined : right }
  return { ...each, lesson }
})
console.log(`${lessons.length} names, ${((performance.now() - started) / lessons.length).toFixed(2)} ms each`)
const learnt = learn(lessons.filter(({ machine }) => !testedOn(machine)).map(({ lesson }) => lesson), FEATURES)
const percent = (part: number, whole: number): string => `${((100 * part) / whole).toFixed(1)}%`
for (const kind of ["slip", "bare", "cut", "alias", "model", "modelSlip"] as const) {
  const of = lessons.filter((each) => each.kind === kind && testedOn(each.machine)).map(({ lesson }) => lesson)
  const came = measured(learnt, of)
  console.log(`${kind} ${of.length}: first ${percent(came.first, of.length)}, within three ${percent(came.third, of.length)}, first and put forward ${percent(came.put, of.length)}`)
}
writeFileSync(new URL("../src/weights.ts", import.meta.url), `import type { Weights } from "../src/likeness"\n\n/** What each feature of a candidate counts for, learnt by \`train/fit\`. */\nexport const LEARNT: Weights = {\n  weights: [${learnt.weights.join(", ")}],\n  least: ${learnt.least},\n}\n`)
for (const each of lessons.filter((lesson) => testedOn(lesson.machine) && (lesson.kind === "bare" || lesson.kind === "alias") && measured(learnt, [lesson.lesson]).first === 0).filter((_, at) => at % 12 === 0).slice(0, 14)) console.log(`missed ${each.kind}: ${each.name} (${each.machine.name})`)
