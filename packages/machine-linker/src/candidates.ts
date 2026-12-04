import { fieldOf, nearestPlaces, nearness, NO_OVERLAP, toHiragana, type Candidate, type Overlap } from "./likeness"

/** A machine as a catalog has it, with its model names — the 型式名 it is registered under, which an app may keep in its name's place, and the others the same machine was approved under — and the other names it goes by. */
export interface CatalogMachine {
  readonly id: string
  readonly gameKind: string
  readonly name: string
  readonly modelName: string | undefined
  readonly otherModelNames: readonly string[]
  readonly keywords: readonly string[]
}

/** What stands before a machine's name that says what sort it is rather than which: スマスロ, the letter of its 型式, デジハネ. */
export const SORT = /^(スマスロ|スマパチ|スマート(スロット|パチンコ|ぱちんこ)?|パチスロ|パチンコ|ぱちんこ|デジハネ|甘デジ|[eplsab](?=[^a-z]))\s*/i

/** A name without what says its sort, however many of them stand before it. */
const withoutSort = (name: string): string => {
  const bare = name.replace(SORT, "")
  return bare === name || bare === "" ? name : withoutSort(bare)
}

const ROMAN: Readonly<Record<string, string>> = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9" }

/** A name with a number written in Roman letters written as one: マイジャグラーV is マイジャグラー5. */
const numbered = (name: string): string => name.replace(/(?<![a-z])(viii|vii|vi|iv|ix|v|iii|ii)(?![a-z])/g, (written) => ROMAN[written] ?? written)

/** A name as it is compared: widths, case, kana, marks, stars, spaces and long sounds aside, without what says the machine's sort, and a Roman number as the number it is. */
export const plainOf = (name: string): string =>
  toHiragana(numbered(withoutSort(name.normalize("NFKC").trim()).toLowerCase())).replace(/[\s'’・.\-&!_ー〜~+/?☆★（）()【】「」\[\]]/g, "")

/** How many names nearest to one asked of are looked at. */
const LOOKED_AT = 20

const one = (held: boolean): number => (held ? 1 : 0)

/** How many features a candidate is told by. */
export const FEATURES = 9

const bestOf = (overlaps: readonly Overlap[]): Overlap => overlaps.reduce((best, each) => (each.both > best.both ? each : best), NO_OVERLAP)

const numbersOf = (name: string): string => (name.match(/[0-9]+/g) ?? []).join(" ")

/**
 * The machines of a catalog a name may be, each with what tells it from the
 * others: how much of the name it shares, by any name it goes by, its model name among them, how near
 * they are, whether they are one, whether they begin and end alike, whether
 * the numbers in them are the same, and whether the sort the name says is
 * the machine's own. Names `passed` are not compared: a lesson hides the
 * very name it asks of.
 */
export const candidatesAmong = (machines: readonly CatalogMachine[]): ((name: string, gameKind: string | undefined, passed?: (form: string) => boolean) => readonly Candidate<string>[]) => {
  const forms = machines.flatMap((machine, owner) => [...new Set([machine.name, machine.modelName ?? "", ...machine.otherModelNames, ...machine.keywords].map(plainOf))].filter((plain) => plain !== "").map((plain) => ({ owner, plain })))
  const field = fieldOf(forms.map((form) => form.plain))
  const formsOf = forms.reduce((held, form, at) => held.set(form.owner, [...(held.get(form.owner) ?? []), at]), new Map<number, readonly number[]>())
  return (name, gameKind, passed = () => false) => {
    const plain = plainOf(name)
    const found = new Map([...field(plain)].filter(([at]) => gameKind === undefined || machines[forms[at]?.owner ?? -1]?.gameKind === gameKind))
    const owners = [...new Set(nearestPlaces(found, LOOKED_AT).flatMap((at) => forms[at]?.owner ?? []))].toSorted((left, right) => left - right)
    return owners.flatMap((owner): readonly Candidate<string>[] => {
      const places = (formsOf.get(owner) ?? []).filter((at) => !passed(forms[at]?.plain ?? ""))
      const machine = machines[owner]
      if (machine === undefined || places.length === 0) return []
      const own = places.map((at) => forms[at]?.plain ?? "")
      const overlap = bestOf(places.map((at) => found.get(at) ?? NO_OVERLAP))
      return [
        {
          of: machine.id,
          features: [
            overlap.both,
            overlap.asked,
            overlap.held,
            Math.max(...own.map((form) => nearness(plain, form))),
            one(own.includes(plain)),
            one(own.some((form) => form[0] === plain[0])),
            one(own.some((form) => form.at(-1) === plain.at(-1))),
            one([machine.name, machine.modelName ?? machine.name].some((each) => numbersOf(plain) === numbersOf(plainOf(each)))),
            one(name.normalize("NFKC").trim()[0]?.toLowerCase() === machine.name.normalize("NFKC")[0]?.toLowerCase()),
          ],
        },
      ]
    })
  }
}
