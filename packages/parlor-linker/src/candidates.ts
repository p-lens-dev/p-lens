import { fieldOf, nearestPlaces, nearness, NO_OVERLAP, toHiragana, type Candidate, type Overlap } from "./likeness"

import type { Read } from "./reading"
import { spelledOut, type Spellings } from "./spelling"

/** A parlor as a list has it, with the other names it goes by and where it is. */
export interface ListedParlor {
  readonly id: string
  readonly name: string
  readonly reading: string
  readonly keywords: readonly string[]
  readonly address: string
}

/** What a name has beside the name itself: that it is a parlor's, or a company's. */
const BESIDE = /株式会社|有限会社|ぱちんこ|すろっと|pachinko|slot|ほる/g

/** A name as it is compared: widths, case, kana, marks, spaces and long sounds aside, and without what any parlor's may have — 店 at its end, パチンコ, a place in brackets. */
export const plainOf = (name: string): string =>
  toHiragana(name.normalize("NFKC").replace(/[（(【].*?[)）】]/g, "").toLowerCase())
    .replace(/[\s'’・.\-&!_ー〜~+/]/g, "")
    .replace(/(支店|店舗|店)$/, "")
    .replace(BESIDE, "")

const soundOf = (said: string): string => plainOf(said).replace(/てん$/, "")

/** One name of a parlor, as it is written and as it is said. */
interface Form {
  readonly owner: number
  readonly written: string
  readonly said: string
}

const HAS_LATIN = /[A-Za-zＡ-Ｚａ-ｚ]{2}/

/** How many names nearest to one asked of are looked at, by how they are written and by how they are said. */
const LOOKED_AT = 15

const SHORTEST_PLACE = 2

/** What is left of a name once the longest part it shares with another is taken out. */
const leftBeside = (name: string, other: string): string => {
  const lengths = Array.from({ length: Math.max(0, Math.min(name.length, other.length) - 1) }, (_, shorter) => Math.min(name.length, other.length) - shorter)
  const shared = lengths.map((length) => Array.from({ length: other.length - length + 1 }, (_, at) => other.slice(at, at + length)).find((part) => name.includes(part))).find((part) => part !== undefined)
  return shared === undefined ? name : name.replace(shared, "")
}

const one = (held: boolean): number => (held ? 1 : 0)

/** How many features a candidate is told by. */
export const FEATURES = 13

/** The best of some overlaps, by how much of both texts is shared. */
const bestOf = (overlaps: readonly Overlap[]): Overlap => overlaps.reduce((best, each) => (each.both > best.both ? each : best), NO_OVERLAP)

/**
 * The parlors of a list a name may be, each with what tells it from the
 * others: how much of the name it shares as written and as said, how near
 * each is, whether they are one, whether they begin and end alike, and
 * whether what is left of the name is in the parlor's address. Names
 * `passed` are not compared: a lesson hides the very name it asks of.
 */
export const candidatesAmong = (listed: readonly ListedParlor[], read: Read, spellings: Spellings): ((name: string, passed?: (form: string) => boolean) => readonly Candidate<string>[]) => {
  const said = (text: string): string => soundOf(read(spelledOut(spellings, text)))
  const forms = listed.flatMap((parlor, owner): readonly Form[] => [
    { owner, written: plainOf(parlor.name), said: soundOf(parlor.reading) },
    ...(HAS_LATIN.test(parlor.name) ? [{ owner, written: plainOf(parlor.name), said: said(parlor.name) }] : []),
    ...parlor.keywords.map((keyword) => ({ owner, written: plainOf(keyword), said: soundOf(spelledOut(spellings, keyword)) })),
  ])
  const [writtenField, saidField] = [fieldOf(forms.map((form) => form.written)), fieldOf(forms.map((form) => form.said))]
  const formsOf = forms.reduce((held, form, at) => held.set(form.owner, [...(held.get(form.owner) ?? []), at]), new Map<number, readonly number[]>())
  const addresses = listed.map((parlor) => plainOf(parlor.address.replace(/[0-9０-９丁目番地号]/g, "").replace(/[都府県]/, "")))
  return (name, passed = () => false) => {
    const [written, sound] = [plainOf(name), said(name)]
    const [byWritten, bySaid] = [writtenField(written), saidField(sound)]
    const owners = [...new Set([...nearestPlaces(byWritten, LOOKED_AT), ...nearestPlaces(bySaid, LOOKED_AT)].flatMap((at) => forms[at]?.owner ?? []))]
    return owners.flatMap((owner): readonly Candidate<string>[] => {
      const places = (formsOf.get(owner) ?? []).filter((at) => !passed(forms[at]?.written ?? ""))
      const parlor = listed[owner]
      if (parlor === undefined || places.length === 0) return []
      const own = places.map((at) => forms[at] as Form)
      const [asWritten, asSaid] = [bestOf(places.map((at) => byWritten.get(at) ?? NO_OVERLAP)), bestOf(places.map((at) => bySaid.get(at) ?? NO_OVERLAP))]
      const beside = leftBeside(written, plainOf(parlor.name))
      return [
        {
          of: parlor.id,
          features: [
            asWritten.both,
            asWritten.asked,
            asWritten.held,
            asSaid.both,
            asSaid.asked,
            asSaid.held,
            Math.max(...own.map((form) => nearness(written, form.written))),
            Math.max(...own.map((form) => nearness(sound, form.said))),
            one(own.some((form) => form.written === written)),
            one(own.some((form) => form.said === sound)),
            one(own.some((form) => form.written[0] === written[0])),
            one(own.some((form) => form.written.at(-1) === written.at(-1))),
            one(beside.length >= SHORTEST_PLACE && (addresses[owner] ?? "").includes(beside)),
          ],
        },
      ]
    })
  }
}
