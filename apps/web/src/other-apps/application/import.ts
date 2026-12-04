import { machineLinker, type LinkMachine } from "@p-lens/machine-linker"
import { parlorLinker, readerFrom, UNREAD, type Linked, type LinkParlor, type Read } from "@p-lens/parlor-linker"

import type { Catalog } from "../../catalog/port/catalog"
import type { BookId } from "../../core/book/book"
import type { IsoDate } from "../../core/calendar/calendar"
import { bookNameOf, type MachineSummary } from "../../core/catalog/catalog"
import { machineKeyOf } from "../../core/catalog/description"
import { withAccountsFor } from "../../application/record-tally"
import { importedIdsOf, importedTallyEntry, type ImportedTally, type MatchedMachine, type SourceTally } from "../core/source-tally"
import { withTallyEntriesRewritten } from "../../core/tally/in-journal"
import { TALLY_TAGS, type InferredWorth } from "../../core/tally/tally"
import { renderEntry } from "../../core/journal/entry"
import { appendEntry, BOOK_FILES } from "../../core/journal/layout"
import { withEntriesFiled, yearFileOf } from "../../core/journal/filing"
import type { PlayGameKind, PlayId } from "../../core/play/play"
import { Err, Ok, andThen, mapOk, type Result } from "../../core/result/result"
import { accountsRequest, tallyHeadsRequest } from "../../hledger/query/requests"
import { listedIdIn } from "../../core/parlor/kept"
import { listedParlorIn, parlorDeclaration } from "../../core/parlor/opening"
import { identityKey, parlorsFromDeclarations, type Parlor, type ParlorId } from "../../core/parlor/parlor"
import type { Merged, SharedParlor, SharedParlorId } from "../../core/parlor/shared"
import type { ParlorDirectory } from "../../parlors/port/parlor-directory"
import type { EntryHead } from "../../hledger/protocol/wire"
import { toPlainString } from "../../core/decimal/decimal"
import * as Pachinko from "../../core/pachinko"
import { TRIALS_BY_HAND, TRIALS_ON_IMPORT, type Verdict } from "../../core/pachinko/inference"
import type * as PachinkoEngine from "../../pachinko-engine/client/client"
import type { Preferences } from "../../preferences/port/preferences"
import type { BookSession, ProposedChange } from "../../application/book-session"
import type { ApplicationError, Outcome } from "../../application/errors"
import { fromCatalog, fromHledger } from "../../application/lift"
import { loadMachine } from "../../application/pachinko/formulas"
import { takesCash, verdictOn, weighableOf, type Weighable } from "../../application/pachinko/inference"

/** Everything taking tallies in from another app reaches: the book, the catalog their machines are looked up in, the list their parlors are, and the bytes of the model a parlor's name is read by, where they can be had. */
export interface ImportPorts {
  readonly session: BookSession
  readonly catalog: Catalog
  readonly parlors: Pick<ParlorDirectory, "list">
  readonly readingModel: () => Promise<Uint8Array | undefined>
}

/** What looking at a file before it is taken in reaches. */
export type LookPorts = Pick<ImportPorts, "catalog" | "parlors" | "readingModel">

/**
 * Why taking a file in came to nothing, whichever app's it is: it does not
 * read as UTF-8; the book already has every tally it holds, so many; or
 * none of its tallies says a game, so many, and the person took in only
 * those that do.
 */
export type TakingProblem = { readonly type: "not-utf8" } | { readonly type: "nothing-new"; readonly count: number } | { readonly type: "no-game-said"; readonly count: number }

/**
 * Everything taking a file of an app's in can fail with: what any use case
 * fails with, why taking it in came to nothing, and why the app's reading
 * of it does not read, as that app says (`P`).
 */
export type ImportError<P> = ApplicationError | { readonly type: "import"; readonly problem: TakingProblem } | { readonly type: "unread"; readonly problem: P }

/**
 * How far taking a file in has got, where its tallies are weighed: the
 * tallies written — those new to the book, before any is weighed — and
 * those of the book already; so many of those that can be weighed done,
 * and whether the one now being weighed is being played out again, many
 * more times, the usual trials not having been enough; and so many of
 * them written with what each was worth.
 */
export type ImportReport =
  | { readonly type: "written"; readonly written: number; readonly alreadyHere: number }
  | { readonly type: "weighing"; readonly done: number; readonly of: number; readonly beyond: boolean }
  | { readonly type: "kept"; readonly inferred: number }

/**
 * Weighing the tallies taken in for what each was worth, where a person
 * asked for it: the engine their machines are played out by, whoever is
 * told how far it has got, and the person stopping it — by a press, or by
 * leaving the screen — which ends the tally being weighed at once and
 * keeps those weighed before it; and where the device keeps the tallies
 * weighed and not written with what they were worth, which the same file
 * taken in again leaves as they are: weighed again from the same seed they
 * would come to the same.
 */
export interface Weighing {
  readonly engine: PachinkoEngine.EngineClient
  readonly onReport: (report: ImportReport) => void
  readonly stopped: AbortSignal
  readonly weighedBefore: Pick<Preferences, "weighedUnwritten" | "addWeighedUnwritten">
}

/**
 * What taking a file in came to: the tallies written, those of them given
 * an inferred theoretical value, those that were weighed and could not be
 * read, those weighed whose entry no longer read as the file gives it and
 * so was left as it is, those the book already had from an earlier taking
 * in of the same file, those left unweighed because the person stopped
 * the weighing — which the same file taken in again weighs — and those the
 * file held of something other than play, which were not taken in.
 */
export interface Imported {
  readonly written: number
  readonly inferred: number
  readonly unread: number
  readonly changed: number
  readonly alreadyHere: number
  readonly left: number
  readonly otherThanPlay: number
}

const GAME_KINDS: readonly PlayGameKind[] = ["pachinko", "pachislot"]

/** The catalog's machines of both games, and each by every writing it alone goes by: among both games, and among its own game's. */
export interface Catalogue {
  readonly machines: readonly MachineSummary[]
  readonly byKey: ReadonlyMap<string, MachineSummary>
  readonly byGame: Readonly<Record<PlayGameKind, ReadonlyMap<string, MachineSummary>>>
}

/** What a machine goes by, as a search compares text: its name, its model name — another app may keep either — and the words it is searched by — widths, case, kana, spaces and stars aside. */
const keysOf = (machine: MachineSummary): readonly string[] => [...new Set([machine.name, machine.modelName ?? "", ...machine.otherModelNames, ...machine.keywords].map(machineKeyOf))].filter((key) => key !== "")

/** How many times each of some values comes, in the order each first came. */
const countsOf = (values: readonly string[]): ReadonlyMap<string, number> => values.reduce((counted, value) => counted.set(value, (counted.get(value) ?? 0) + 1), new Map<string, number>())

/** Some machines, each by what it alone of them goes by: what two of them both go by names neither. */
const soleKeysOf = (machines: readonly MachineSummary[]): ReadonlyMap<string, MachineSummary> => {
  const claims = machines.flatMap((machine) => keysOf(machine).map((key) => [key, machine] as const))
  const counts = countsOf(claims.map(([key]) => key))
  return new Map(claims.filter(([key]) => counts.get(key) === 1))
}

const NO_CATALOGUE: Catalogue = { machines: [], byKey: new Map(), byGame: { pachinko: new Map(), pachislot: new Map() } }

/**
 * The catalog's machines, each by what it goes by — its name and its
 * search words, as a search compares them, so one app's `e 東京喰種` is
 * the catalog's `e東京喰種` and a word a machine is searched by names it
 * as its name does. What two machines both go by says nothing of which
 * was played, and names neither: among both games, two of either; among
 * one game's, two of that game.
 */
const catalogueOf = async (catalog: Catalog): Promise<Outcome<Catalogue>> => {
  const [pachinko, pachislot] = await Promise.all(GAME_KINDS.map((gameKind) => catalog.search("", gameKind)))
  if (pachinko === undefined || pachislot === undefined) return Ok(NO_CATALOGUE)
  return andThen(fromCatalog(pachinko), (balls) =>
    mapOk(fromCatalog(pachislot), (medals) => ({ machines: [...balls, ...medals], byKey: soleKeysOf([...balls, ...medals]), byGame: { pachinko: soleKeysOf(balls), pachislot: soleKeysOf(medals) } })),
  )
}

const matchedOf = (machine: MachineSummary): MatchedMachine => ({ name: bookNameOf(machine), gameKind: machine.gameKind === "pachinko" ? "pachinko" : "pachislot" })

/** What a person said a source's names are, by the name as the source wrote it: each a machine of the catalog, or a parlor of the list, by its id. */
export interface Named {
  readonly machines: ReadonlyMap<string, string>
  readonly parlors: ReadonlyMap<string, SharedParlorId>
}

export const NOTHING_NAMED: Named = { machines: new Map(), parlors: new Map() }

/** What a file's names are looked up in, and what links one that is nothing's name to what it is likeliest to be. */
interface Look {
  readonly catalogue: Catalogue
  readonly parlors: readonly SharedParlor[]
  readonly merged: readonly Merged[]
  readonly linkMachine: LinkMachine
  readonly linkParlor: LinkParlor
}

/** The reader of parlors' names, where its model can be had: names are compared as they are written where it cannot. */
const readerOf = async (ports: LookPorts): Promise<Read> => {
  const bytes = await ports.readingModel()
  const reader = bytes === undefined ? undefined : readerFrom(bytes)
  return reader?.ok === true ? reader.value : UNREAD
}

/** The parlor list, and what links a name to one of it: an empty list where it could not be read, or no name is to be linked. */
const parlorsLooked = async (ports: LookPorts, sources: readonly SourceTally[]): Promise<Pick<Look, "parlors" | "merged" | "linkParlor">> => {
  const list = sources.some((source) => source.parlor.name !== "" || source.parlorId !== undefined) ? await ports.parlors.list() : undefined
  const parlors = list?.ok === true ? list.value.parlors : []
  return { parlors, merged: list?.ok === true ? list.value.merged : [], linkParlor: parlors.length === 0 ? () => ({ likeliest: undefined, nearest: [] }) : parlorLinker(parlors.map((parlor) => ({ ...parlor, address: `${parlor.prefecture}${parlor.address}` })), await readerOf(ports)) }
}

const lookedAt = async (ports: LookPorts, sources: readonly SourceTally[]): Promise<Outcome<Look>> =>
  ((catalogue, parlors) => mapOk(catalogue, (found) => ({ catalogue: found, linkMachine: machineLinker(found.machines), ...parlors })))(...(await Promise.all([catalogueOf(ports.catalog), parlorsLooked(ports, sources)])))

/** The first day whose tallies are tied to a machine: one of 2018 or before is of a machine older than the catalog's, whatever its name is like. */
const FIRST_TIED_DAY = "2019-01-01" as IsoDate

/** Whether a source's tally is of a day a machine is tied on. */
const isOfTiedDay = (source: Pick<SourceTally, "date">): boolean => source.date >= FIRST_TIED_DAY

/** The catalog's machine a source's name is: the one a person said it is, or else the one that alone goes by it — among the game's machines, where the source said which game; none for a tally of a day before any is tied. */
const machineFor = (catalogue: Catalogue, named: Named, source: Pick<SourceTally, "date" | "machine" | "gameKind">): MachineSummary | undefined =>
  !isOfTiedDay(source)
    ? undefined
    : ((chosen) => (chosen === undefined ? (source.gameKind === undefined ? catalogue.byKey : catalogue.byGame[source.gameKind]).get(machineKeyOf(source.machine.name)) : catalogue.machines.find((machine) => machine.id === chosen)))(named.machines.get(source.machine.name))

/** A tally that can be weighed: a pachinko tally of a machine the catalog has, whose hours the source said and whose theoretical value it did not, that took cash. */
interface Candidate {
  readonly tally: ImportedTally
  readonly machineId: string
  readonly told: Pachinko.Told
}

const candidateOf = (tally: ImportedTally, machineId: string | undefined): readonly Candidate[] => {
  if (tally.machine?.gameKind !== "pachinko" || machineId === undefined || tally.source.hours === undefined || tally.source.theoreticalValue !== undefined) return []
  const told = { hours: Number(toPlainString(tally.source.hours)), outlay: Number(toPlainString(tally.source.outlay)), takings: Number(toPlainString(tally.source.takings)), jackpots: undefined }
  return takesCash(told) ? [{ tally, machineId, told }] : []
}

/** The formula each machine is weighed by, each machine looked up once: none where it has no formula made from a basis, or could not be read. */
const weighablesOf = async (catalog: Catalog, machineIds: readonly string[]): Promise<ReadonlyMap<string, Weighable>> => {
  const found = await Promise.all([...new Set(machineIds)].map(async (id) => [id, ((machine) => (machine.ok ? weighableOf(machine.value) : undefined))(await loadMachine(catalog, id))] as const))
  return new Map(found.flatMap(([id, weighable]) => (weighable === undefined ? [] : [[id, weighable] as const])))
}

type Ready = Candidate & { readonly weighable: Weighable }

/**
 * A tally's verdict at the trials a file's tallies are given — and, where too
 * few of those came near it to say, at as many as a tally typed in by hand
 * is given: a tally is not left unread for want of trials alone.
 */
const verdictAt = async (weighing: Weighing, candidate: Ready, onBeyond: () => void): Promise<Verdict | undefined> => {
  const on = (trials: number): Promise<Verdict | undefined> => verdictOn(weighing.engine, candidate.weighable, candidate.told, Pachinko.TERMS_BY_DEFAULT, candidate.tally.id, trials, weighing.stopped)
  const first = await on(TRIALS_ON_IMPORT)
  if (first?.type !== "vague" || first.why !== "few-near" || weighing.stopped.aborted) return first
  onBeyond()
  return on(TRIALS_BY_HAND)
}

/** What a batch of tallies weighed came to: what each that was read was worth, how many were weighed — the person may have stopped it before the last — how many of those could not be read, and those of them whose weighing came to a verdict that was not read, which weighing again would come to as well — not those the engine failed on. */
interface Batch {
  readonly worth: readonly (readonly [ImportedTally, InferredWorth])[]
  readonly done: number
  readonly unread: number
  readonly settled: readonly PlayId[]
}

/**
 * A batch of the tallies that can be weighed, one after another, each from
 * the seed its id gives, on the terms a tally is weighed on until a person
 * says otherwise. A tally that could not be read — out of the ordinary, or
 * telling too little — is counted, and stays as it was written. Stopped,
 * it ends where it is: the tally under way is not counted.
 */
const weighedBatch = async (weighing: Weighing, batch: readonly Ready[], before: number, of: number): Promise<Batch> => {
  const held: { worth: (readonly [ImportedTally, InferredWorth])[]; done: number; unread: number; settled: PlayId[] } = { worth: [], done: 0, unread: 0, settled: [] }
  for (const candidate of batch) {
    if (weighing.stopped.aborted) break
    const verdict = await verdictAt(weighing, candidate, () => weighing.onReport({ type: "weighing", done: before + held.done, of, beyond: true }))
    if (weighing.stopped.aborted) break
    held.done += 1
    if (verdict?.type === "weighed") held.worth.push([candidate.tally, Pachinko.inferredWorthOf(verdict.weighed, candidate.weighable.formula.id, Pachinko.TERMS_BY_DEFAULT)])
    else held.unread += 1
    if (verdict !== undefined && verdict.type !== "weighed") held.settled.push(candidate.tally.id)
    weighing.onReport({ type: "weighing", done: before + held.done, of, beyond: false })
  }
  return held
}

/**
 * Tallies taken in, written anew with what each was worth, as one commit:
 * each where it stands and only where it still reads as it was taken in —
 * one changed since is left as it is. The tallies so written; none, and
 * nothing written, where every one had changed.
 */
const keptWorth = async (ports: ImportPorts, bookId: BookId, from: string, worth: Batch["worth"]): Promise<Outcome<readonly PlayId[]>> => {
  const rewrites = new Map(worth.map(([tally, inferred]) => [tally.id, { was: renderEntry(importedTallyEntry(tally)), now: renderEntry(importedTallyEntry({ ...tally, inferred })) }] as const))
  const paths = [...new Set(worth.map(([tally]) => yearFileOf(tally.source.date)))]
  const counted: { rewritten: readonly PlayId[] } = { rewritten: [] }
  const kept = await ports.session.write(bookId, async (_journal, stored) => {
    const weighedEntries = worth.map(([tally, inferred]) => importedTallyEntry({ ...tally, inferred }))
    const rewritten = paths.reduce(
      (built, path) => ((done) => ({ files: { ...built.files, [path]: done.text }, ids: [...built.ids, ...done.rewritten] }))(withTallyEntriesRewritten(built.files[path] ?? "", rewrites)),
      { files: weighedEntries.reduce(withAccountsFor, stored.files), ids: [] as readonly PlayId[] },
    )
    counted.rewritten = rewritten.ids
    return rewritten.ids.length === 0 ? Err({ type: "tally-missing" }) : Ok({ files: rewritten.files, intent: { type: "imported-weighed", from, count: rewritten.ids.length } })
  })
  if (!kept.ok) return kept.error.type === "tally-missing" ? Ok([]) : kept
  return Ok(counted.rewritten)
}

/**
 * How many tallies a batch of weighing holds: each batch is one commit and
 * one trial of the whole book in hledger, a second or so in a large book,
 * against a tenth of a second to half a second a tally is weighed in — so
 * a batch is written every half a minute to a few minutes, for a few
 * hundredths of the time.
 */
const BATCH = 300

/** What weighing tallies already written came to: those written with their worth, those weighed and not read, those weighed whose entry had changed, and those the person stopped it before. */
interface Weighed {
  readonly inferred: number
  readonly unread: number
  readonly changed: number
  readonly left: number
}

/**
 * Weigh tallies already written, a batch at a time, each batch written as
 * soon as it is weighed: stopping loses nothing weighed, and the book is
 * whole after every batch — some of its tallies weighed and the rest as
 * they were taken in, which is what 出さずに取り込む writes. Those weighed
 * and not written with their worth, for a verdict not read or an entry
 * changed, are kept on the device with each batch.
 */
const weighedAfter = async (ports: ImportPorts, bookId: BookId, from: string, candidates: readonly Candidate[], weighing: Weighing): Promise<Outcome<Weighed>> => {
  const weighables = await weighablesOf(ports.catalog, candidates.map((candidate) => candidate.machineId))
  const ready = candidates.flatMap((candidate) => ((weighable) => (weighable === undefined ? [] : [{ ...candidate, weighable }]))(weighables.get(candidate.machineId)))
  weighing.onReport({ type: "weighing", done: 0, of: ready.length, beyond: false })
  const held: { inferred: number; unread: number; changed: number; done: number } = { inferred: 0, unread: 0, changed: 0, done: 0 }
  for (let start = 0; start < ready.length && !weighing.stopped.aborted; start += BATCH) {
    const batch = await weighedBatch(weighing, ready.slice(start, start + BATCH), start, ready.length)
    held.done += batch.done
    held.unread += batch.unread
    const kept = batch.worth.length === 0 ? Ok([]) : await keptWorth(ports, bookId, from, batch.worth)
    if (!kept.ok) return kept
    const changed = batch.worth.map(([tally]) => tally.id).filter((id) => !kept.value.includes(id))
    weighing.weighedBefore.addWeighedUnwritten(bookId, [...batch.settled, ...changed])
    held.inferred += kept.value.length
    held.changed += changed.length
    if (kept.value.length > 0) weighing.onReport({ type: "kept", inferred: held.inferred })
  }
  return Ok({ inferred: held.inferred, unread: held.unread, changed: held.changed, left: ready.length - held.done })
}

const oldestFirst = (tallies: readonly ImportedTally[]): readonly ImportedTally[] => tallies.toSorted((left, right) => left.source.date.localeCompare(right.source.date))

/** The tallies a book holds, by id, each with whether it was given what it was worth: read off their heads, their tags alone. */
const heldOf = (heads: readonly EntryHead[]): ReadonlyMap<PlayId, boolean> =>
  new Map(heads.flatMap((head) => ((id) => (id === undefined || id === "" ? [] : [[id as PlayId, head.ttags.some(([tag]) => tag === TALLY_TAGS.inferredFormula)] as const]))(head.ttags.find(([tag]) => tag === TALLY_TAGS.playId)?.[1])))

/**
 * Write a source's tallies into a book as one commit, oldest first after
 * what the book holds, each under an id that the same tally always gets —
 * so a file taken in twice writes nothing the second time — and then, where
 * a person asked, weigh those that can be weighed, a batch a commit. A
 * tally of 2019 or after whose machine's name is one the catalog's machine
 * goes by, or one a person said is a machine of the catalog, is tied to it;
 * every other name is kept as the source wrote it, in tags of its own. A
 * tally whose file names a listed parlor by its id, or whose parlor's name
 * a person said is one of the list, is tied to it, and the book made to
 * know that parlor where it does not. A file taken in
 * before whose weighing was stopped writes nothing new, and its weighing
 * goes on from the tallies still unweighed — not those weighed before and
 * not written with their worth, which would come to the same again.
 */
export const importTallies = async (ports: ImportPorts, bookId: BookId, from: string, preview: Preview, named: Named, weighing: Weighing | undefined): Promise<Result<Imported, ImportError<never>>> => {
  const machineOf = (source: SourceTally): MachineSummary | undefined => machineFor(preview.look.catalogue, named, source)
  const ids = importedIdsOf(from, preview.sources)
  const untied = preview.sources.map((source, index): ImportedTally => ({ id: ids[index] as PlayId, from, source, machine: ((machine) => (machine === undefined ? undefined : matchedOf(machine)))(machineOf(source)), parlor: undefined, inferred: undefined }))
  const counted: { held: ReadonlyMap<PlayId, boolean>; tallies: readonly ImportedTally[] } = { held: new Map(), tallies: untied }
  const kept = await ports.session.write(bookId, async (journal, stored) => {
    const [accounts, heads] = await Promise.all([journal.ask(accountsRequest), journal.ask(tallyHeadsRequest(""))])
    return andThen(andThen(fromHledger(accounts), (declared) => mapOk(fromHledger(heads), (page) => [parlorsFromDeclarations(declared), page] as const)), ([parlors, page]): Outcome<ProposedChange> => {
      counted.held = heldOf(page.items)
      const parlorOf = tiedParlors(parlors, preview.look, named)
      counted.tallies = untied.map((tally) => ({ ...tally, parlor: parlorOf(tally.source) }))
      const fresh = oldestFirst(counted.tallies.filter((tally) => !counted.held.has(tally.id)))
      return fresh.length === 0
        ? Err({ type: "nothing-written" })
        : Ok({
            files: ((entries) => withEntriesFiled(withParlorsDeclared(entries.reduce(withAccountsFor, stored.files), parlors, fresh), entries.map((entry) => ({ date: entry.date, text: renderEntry(entry) }))))(fresh.map(importedTallyEntry)),
            intent: { type: "plays-imported", from, count: fresh.length },
          })
    })
  })
  const tallies = counted.tallies
  const alreadyHere = tallies.filter((tally) => counted.held.has(tally.id)).length
  const weighedBefore = weighing?.weighedBefore.weighedUnwritten(bookId) ?? new Set<PlayId>()
  const unweighed = weighing === undefined ? [] : tallies.filter((tally) => counted.held.get(tally.id) !== true && !weighedBefore.has(tally.id)).flatMap((tally) => candidateOf(tally, machineOf(tally.source)?.id))
  const resumed = !kept.ok && kept.error.type === "nothing-written" && unweighed.length > 0
  if (!kept.ok && !resumed) return kept.error.type === "nothing-written" ? Err({ type: "import", problem: { type: "nothing-new", count: tallies.length } }) : kept
  const written = tallies.length - alreadyHere
  if (weighing === undefined) return Ok({ written, inferred: 0, unread: 0, changed: 0, alreadyHere, left: 0, otherThanPlay: preview.otherThanPlay })
  weighing.onReport({ type: "written", written, alreadyHere })
  return mapOk(await weighedAfter(ports, bookId, from, unweighed, weighing), (weighed) => ({ written, alreadyHere, ...weighed, otherThanPlay: preview.otherThanPlay }))
}

/**
 * The parlor each source's tally was at, as the book has it or is to have
 * it: the listed one its file names by its id, else the one a person said
 * its name is — never another app's code for one; a file's id the list does
 * not know, but the book does, is the book's. Each parlor is looked up once.
 */
const tiedParlors = (parlors: readonly Parlor[], list: Pick<Look, "parlors" | "merged">, named: Named): ((source: SourceTally) => Parlor | undefined) => {
  const byId = new Map(list.parlors.map((shared) => [shared.id as string, shared]))
  const listedId = listedIdIn(list)
  const sharedOf = (id: string): SharedParlor | undefined => ((now) => (now === undefined ? undefined : byId.get(now)))(listedId({ type: "listed", id: id as ParlorId }))
  const held = new Map<string, Parlor | undefined>()
  const inBook = (id: string): Parlor | undefined => ((shared) => (shared === undefined ? parlors.find((parlor) => parlor.identity.type === "listed" && parlor.identity.id === id) : listedParlorIn(parlors, shared, list.merged)))(sharedOf(id))
  return (source) => {
    const id = source.parlorId ?? named.parlors.get(source.parlor.name)
    if (id === undefined) return undefined
    if (!held.has(id)) held.set(id, inBook(id))
    return held.get(id)
  }
}

/** A book's files with each parlor some tallies were at declared, where the book keeps none of it: as one whose medals it keeps where every tally there was pachislot's, and its balls otherwise. */
const withParlorsDeclared = (files: ProposedChange["files"], kept: readonly Parlor[], tallies: readonly ImportedTally[]): ProposedChange["files"] => {
  const known = new Set(kept.map((parlor) => identityKey(parlor.identity)))
  const fresh = new Map(tallies.flatMap((tally) => (tally.parlor === undefined || known.has(identityKey(tally.parlor.identity)) ? [] : [[identityKey(tally.parlor.identity), tally.parlor] as const])))
  if (fresh.size === 0) return files
  const balls = new Set(tallies.filter((tally) => (tally.machine?.gameKind ?? tally.source.gameKind) !== "pachislot").flatMap((tally) => (tally.parlor === undefined ? [] : [identityKey(tally.parlor.identity)])))
  const declarations = [...fresh].map(([key, parlor]) => parlorDeclaration(parlor, balls.has(key) ? "ball" : "medal")).join("")
  return { ...files, [BOOK_FILES.accounts]: appendEntry(files[BOOK_FILES.accounts] ?? "", declarations) }
}

/** A machine's name as a source wrote it that no machine of the catalog alone goes by, how many of the file's tallies are of it, the game they all said it is, where they did, the machine it is likeliest to be, where any is like it, and those nearest, likeliest first. */
export interface Unnamed {
  readonly name: string
  readonly tallies: number
  readonly gameKind: PlayGameKind | undefined
  readonly likeliest: string | undefined
  readonly nearest: readonly string[]
}

/** A parlor's name as a source wrote it, how many of the file's tallies were there, the listed parlor it is likeliest to be, where any is like it, and those nearest, likeliest first. */
export interface Unplaced {
  readonly name: string
  readonly tallies: number
  readonly likeliest: SharedParlorId | undefined
  readonly nearest: readonly SharedParlorId[]
}

/** The parlors' names a file writes, in its order, each with its tallies; none where there is no list to say which they are, and none of a tally whose file names a listed parlor itself. */
const unplacedOf = (look: Look, sources: readonly SourceTally[]): readonly Unplaced[] => {
  if (look.parlors.length === 0) return []
  const listed = new Set<string>(look.parlors.map((parlor) => parlor.id))
  return [...countsOf(sources.filter((source) => source.parlor.name !== "" && (source.parlorId === undefined || !listed.has(source.parlorId))).map((source) => source.parlor.name))].map(([name, tallies]) => ({
    name,
    tallies,
    ...(look.linkParlor(name) as Linked<SharedParlorId>),
  }))
}

/** The one game some tallies all said, or none where any said none or two said different ones. */
const sameGameOf = (sources: readonly SourceTally[]): PlayGameKind | undefined => ((kinds) => (kinds.size === 1 ? [...kinds][0] : undefined))(new Set(sources.map((source) => source.gameKind)))

/** The machines' names the catalog does not know, in the file's order, each with its tallies: those of a day a machine is tied on, there being nothing to ask of the rest. */
const unnamedOf = ({ catalogue, linkMachine }: Look, sources: readonly SourceTally[]): readonly Unnamed[] =>
  [...countsOf(sources.filter((source) => isOfTiedDay(source) && source.machine.name !== "" && machineFor(catalogue, NOTHING_NAMED, source) === undefined).map((source) => source.machine.name))].map(([name, tallies]) => {
    const gameKind = sameGameOf(sources.filter((source) => isOfTiedDay(source) && source.machine.name === name))
    return { name, tallies, gameKind, ...linkMachine(name, gameKind) }
  })

/**
 * What a person is asked before a file is taken in: how many of its tallies
 * say how long they lasted, of a day a machine is tied on — those they may
 * ask to have weighed — how many say no game, which a source whose game is a tag a person may not have put
 * on takes in only where they say so, how many the file held of something
 * other than play, which are not among them, the parlors' names
 * it writes, and the machines' names the catalog does not know, in the
 * file's order, each for them to say which of the list's or the catalog's it
 * is; and the file as it was read and what it was looked up in, which the
 * taking in goes on.
 */
export interface Preview {
  readonly told: number
  readonly gameUnsaid: number
  readonly otherThanPlay: number
  readonly unnamed: readonly Unnamed[]
  readonly unplaced: readonly Unplaced[]
  readonly machines: readonly MachineSummary[]
  readonly sources: readonly SourceTally[]
  readonly look: Look
}

/** What a file's names are likeliest to be: what a person is first shown as said, to let stand or say otherwise. */
export const likeliestNames = (preview: Preview): Named => ({
  machines: new Map(preview.unnamed.flatMap(({ name, likeliest }) => (likeliest === undefined ? [] : [[name, likeliest] as const]))),
  parlors: new Map(preview.unplaced.flatMap(({ name, likeliest }) => (likeliest === undefined ? [] : [[name, likeliest] as const]))),
})

/**
 * A file looked at before it is taken in, as one app's reading of it gives
 * its tallies; why it is not taken in, where it does not read. Nothing of
 * a file is taken in while any row of it does not read: half a history is
 * worse than none, and the rows that do not read are said by their lines.
 */
export const previewOf = async <P>(ports: LookPorts, sources: Result<readonly SourceTally[], P>): Promise<Result<Preview, ImportError<P>>> => {
  if (!sources.ok) return Err({ type: "unread", problem: sources.error })
  return mapOk(await lookedAt(ports, sources.value), (look) => previewFrom(look, sources.value, 0))
}

/** Some tallies as a person is asked of them before they are taken in, against what they were looked up in. */
const previewFrom = (look: Look, sources: readonly SourceTally[], otherThanPlay: number): Preview => ({
  told: sources.filter((source) => isOfTiedDay(source) && source.hours !== undefined).length,
  gameUnsaid: sources.filter((source) => source.gameKind === undefined).length,
  otherThanPlay,
  unnamed: unnamedOf(look, sources),
  unplaced: unplacedOf(look, sources),
  machines: look.catalogue.machines,
  sources,
  look,
})

/**
 * A file looked at with its tallies that say no game left out, as a person
 * asks who takes in only those a game is said of; nothing to take in, where
 * none says one.
 */
export const gameSaidOnly = (preview: Preview): Result<Preview, ImportError<never>> =>
  ((said) => (said.length === 0 ? Err({ type: "import", problem: { type: "no-game-said", count: preview.sources.length } }) : Ok(previewFrom(preview.look, said, preview.otherThanPlay))))(preview.sources.filter((source) => source.gameKind !== undefined))
