import { createEffect, createMemo, createResource, createSignal, untrack, type Accessor } from "solid-js"

import type { RecordedValue } from "../../../application/pachislot/recorded-value"
import type { ApplicationError, Outcome } from "../../../application/errors"
import type { TermsUsed } from "../../../application/inference-terms"
import { recalledTermsAt, rememberTallyTerms } from "../../../application/last-terms"
import { loadSavingsLeftOn, type SavingsDay } from "../../../application/record-tally"
import type { BookId } from "../../../core/book/book"
import { parseIsoDate } from "../../../core/calendar/calendar"
import type { Decimal } from "../../../core/decimal/decimal"
import { reportedTermsAt, reportMoved, type LastTermsByGame, type ReportMoved } from "../../../core/parlor/last-terms"
import { identityKey, type Parlor } from "../../../core/parlor/parlor"
import { tokenKindOf } from "../../../core/play/play"
import { findMachines } from "../../../application/catalog"
import type { Weighing, WeighingAsked } from "../../../application/pachinko/inference"
import { loadInferable, type Inferable, type SettingInference } from "../../../application/pachislot/setting-inference"
import { bookNameOf, type MachineSummary } from "../../../core/catalog/catalog"
import type { MachineId } from "../../../core/machine/machine"
import * as Pachinko from "../../../core/pachinko"
import * as Pachislot from "../../../core/pachislot"
import type { ReportedRates } from "../../../core/parlor/reported-rates"
import type { ParlorList, SharedParlorId } from "../../../core/parlor/shared"
import { renderEntry } from "../../../core/journal/entry"
import { composeYenTallyEntry } from "../../../core/tally/compose"
import { inferredStanding, withInferred, type UninferredTally } from "../../../core/tally/inferred"
import { withSavingsPoolKept } from "../../../core/tally/savings"
import type { IsoDate } from "../../../core/calendar/calendar"
import type { InferredWorth, TallyAside, TallyError, YenTally } from "../../../core/tally/tally"
import type { PlayGameKind, PlayId } from "../../../core/play/play"
import type { Entry } from "../../../core/journal/entry"
import { mapOk, type Result } from "../../../core/result/result"
import { withAside } from "../../../core/tally/aside"
import { useApp } from "../../context"
import { createNudge, type Nudge } from "../../primitives/nudge"
import { holdsTypedOnly } from "../../primitives/combobox"
import { toast } from "../../primitives/toast"
import { settleTyping } from "../../primitives/text-field"
import { describeTallyError } from "../../wording/errors"
import { FIELD_PROBLEM_TEXT } from "../../wording/fields"
import { formatSignedYen, toneOf, UNSEEN_ACTUAL } from "../../wording/numbers"
import type { Submission as KeptSubmission } from "../../../parlors/port/submission-store"
import { locateAddress, subjectAddress, submitAddress, type LeftFrom } from "../live/submission-return"
import * as PachinkoViews from "../pachinko"
import * as PachislotViews from "../pachislot"
import { offeredIdentity, offersByKey, parlorOffers, type ParlorOffer } from "../parlor-offers/parlor-offers"
import type { FieldProblem, FormField } from "./form"
import { atToldOf, cameOfNothing, savingsLeftOver, medalTermsFormOf, pachislotToldOf, readMedalTerms, readWeighingTerms, readYenTallyForm, resultOfYenTally, termsAsOpened, termsTypedOf, termsTypedOver, toldFiguresOf, weighingTermsFormOf, withDayParlor, withLastTerms, withReportedRates, withReportMoved, type TermsHeld, type YenTallyForm } from "./yen-tally-form"
import { seal } from "../../../mummer"
import { chosenParlorText } from "../../wording/parlor"
import type { LocateError } from "../../../location/port/locator"
import { leaveFor } from "../../primitives/leaving"
import { locateRequest, SURVEY_OFFLINE } from "../../wording/parlor"
import { createRevisedWorth } from "./revised-worth"

/** Where a submission is: being typed, pressed and waiting for the parlors the book keeps, being written, or refused with why. */
type Submission =
  | { readonly type: "editing" }
  | { readonly type: "awaiting-parlors" }
  | { readonly type: "saving" }
  | { readonly type: "failed"; readonly error: ApplicationError }

/** What a press that reads a play needs of the form and has not got, field by field: 推定期待値を算出する for pachinko, the setting level's for pachislot. */
export type Lacking = Readonly<Record<"hours" | "machine" | "outlay" | "theoretical" | "counter" | "terms", boolean>>

/** The parlor of the day's last tally typed in by hand, by its key, and whether the parlor list has been read: with it and the book's own parlors read, one not offered yet will not be. */
export interface DayParlor {
  readonly key: string
  readonly listRead: Accessor<boolean>
}

/** What a tally typed in by its totals is given by the screen it is typed in on: what it starts filled with, where the survey brings the person back to, and what recording means. */
export interface YenTallyEditingGiven {
  /** The parlors the book keeps, none until hledger has said: the form is typed in meanwhile, and a press to record waits for them. */
  readonly bookParlors: Accessor<Outcome<readonly Parlor[]> | undefined>
  /** The book the tally is typed into, whose tallies of the same day are asked what they left in savings. */
  readonly bookId: BookId
  /** The parlor list and this device's submissions: with the book's own parlors, all a tally may be said to be at. */
  readonly list: Accessor<ParlorList>
  readonly submissions: Accessor<readonly KeptSubmission[]>
  readonly initial: YenTallyForm
  /** The tally being set right, as its entry has it; none for one being added. */
  readonly recorded: YenTally | undefined
  /** The parlor the form is to be at once it is among those offered, where the person has not come to the field first. */
  readonly dayParlor?: DayParlor
  /** The id of the tally, given the day its play is said to have been played. */
  readonly playIdOn: (date: IsoDate) => PlayId
  /** What is written beside the tally that the form does not ask. */
  readonly aside: () => TallyAside
  readonly leftFrom: (game: PlayGameKind) => LeftFrom
  /** Record the tally, with the terms of its game as the form says them where they read, for the book to keep. */
  readonly submit: (tally: YenTally, used: TermsUsed | undefined) => Promise<Outcome<unknown>>
  /** Told the tally once it is recorded, with the catalog's id of its machine where it names one of the catalog's. */
  readonly onRecorded: (tally: YenTally, machineId: MachineId | undefined) => void
  /** The theoretical value of a recorded play as its log comes to it, where a tally is set right and it is the app's to work out again, and what the outlay typed is in cash. */
  readonly recordedWorth?: { readonly recorded: () => Promise<RecordedValue | undefined>; readonly cashOf: (outlay: number) => number }
  /** Told each game the person switches the tally to, for a form that remembers it. */
  readonly onGameSwitched?: (gameKind: PlayGameKind) => void
  /** Told each parlor the person chooses, by its key — none, the empty key — for a form that remembers it. */
  readonly onParlorChosen?: (key: string) => void
}

/** A tally being typed in by its totals: the form, what it reads as, what it is weighed to be worth, and its recording — everything the fields of either screen it is typed in on show or change. */
export interface YenTallyEditing {
  readonly form: Accessor<YenTallyForm>
  readonly setForm: (change: (current: YenTallyForm) => YenTallyForm) => void
  readonly set: <K extends keyof YenTallyForm>(key: K) => (value: YenTallyForm[K]) => void
  /** Whether the theoretical value of the play set right stands on an outlay nobody has said, told from its games. */
  readonly outlayLikely: Accessor<boolean>
  /** Choose the parlor by its key: each game's terms become those it was last on there, else what players reported of a listed one's corners, once, to be typed over. */
  readonly chooseParlor: (key: string) => void
  /** What players report otherwise of the parlor chosen than when the form's game was last on the terms recalled there, while those stand untouched; none until the reports are read. */
  readonly reportMoved: Accessor<ReportMoved | undefined>
  /** Put what moved into the terms, to be typed over. */
  readonly applyReportMoved: () => void
  readonly offers: Accessor<readonly ParlorOffer[]>
  readonly offerOf: Accessor<ReadonlyMap<string, ParlorOffer>>
  readonly setParlorTyped: (typed: string) => void
  /** The parlor field was come to: which parlor it is is the person's to say from then on. */
  readonly parlorFocused: () => void
  /** Whether the parlor field holds a name that was typed and chose no parlor. */
  readonly typedOnly: () => boolean
  readonly locating: () => string | undefined
  /** What is asked where `locating` leads, of the parlor chosen. */
  readonly locateRequest: () => string | undefined
  /** Why the parlors are not offered nearest first, where the device would not or could not say where it is. */
  readonly locateFailure: () => LocateError | undefined
  /** Where to look up the chosen parlor at the survey, where it is a listed one, no name is typed over it and there is a survey: the button that submits one the list lacks leads there instead. */
  readonly lookingUp: () => string | undefined
  /** Off to the survey to submit a parlor the list lacks, with the name typed where one chose no parlor. */
  readonly submitParlor: () => void
  readonly switchGame: (gameKind: PlayGameKind) => void
  readonly problemAt: (field: FormField) => FieldProblem | undefined
  readonly problemOf: (field: FormField) => string | undefined
  readonly nudge: Nudge
  readonly nudged: (field: FormField) => boolean
  readonly weighNudge: Nudge
  readonly lacked: (field: keyof Lacking) => boolean
  readonly weighing: Accessor<Weighing>
  readonly weigh: () => void
  readonly jackpotsAsked: Accessor<boolean>
  /** Whether the tally's play was weighed without its jackpots, which would have read it closer. */
  readonly jackpotsWouldSharpen: Accessor<boolean>
  readonly weighingSet: () => boolean
  /** The formula a pachislot tally's machine reads its setting level by, where one is chosen: none, an AT machine, or one to read. */
  readonly inferable: Accessor<Inferable | undefined>
  readonly settingInference: Accessor<SettingInference>
  readonly atMachine: () => boolean
  /** Whether an AT machine's history was read with an AT whose CZ misses were not counted, which would have read it closer. */
  readonly missesWouldSharpen: Accessor<boolean>
  /** The bonuses the data counter of a pachislot machine chosen shows, as its formula names them. */
  readonly counterBonuses: () => readonly Pachislot.Countable[]
  /** Whether anything is set of what a pachislot setting level is read from beside the form's own fields: the counter, or terms other than the usual. */
  readonly counterSet: () => boolean
  /** What the day's other tallies left in savings that this one has not taken back, in tokens: none where there is none. */
  readonly savingsLeftOver: () => Decimal | undefined
  /** Whether the tally says something came back of nothing. */
  readonly cameOfNothing: () => boolean
  /** Whether the tally is at a parlor, whose savings the day's tallies moved; at none they moved savings the book does not keep. */
  readonly atParlor: () => boolean
  readonly resultText: () => string
  readonly resultTone: () => ReturnType<typeof toneOf> | undefined
  readonly previewText: () => string | undefined
  readonly previewProblem: () => string | undefined
  readonly failure: () => ApplicationError | undefined
  readonly saving: () => boolean
  readonly submit: (event: SubmitEvent) => Promise<void>
}

/**
 * A tally added by its totals, wherever it is added from. Its parlor is
 * chosen as a play started live chooses one — from the parlor list, the
 * book's own parlors and this device's submissions — and never typed: a
 * name that chose none stays, in red, and nothing is recorded on it. Its
 * machine is one of the catalog's, of the game chosen, or none; a machine
 * the catalog lacks is registered there first, with a formula, like any
 * other.
 */
export const createYenTallyEditing = (given: YenTallyEditingGiven): YenTallyEditing => {
  const app = useApp()
  const [form, setForm] = createSignal<YenTallyForm>(given.initial)
  const [submission, setSubmission] = createSignal<Submission>({ type: "editing" })
  const worth = createRevisedWorth({
    recorded: given.recordedWorth?.recorded ?? (() => Promise.resolve(undefined)),
    outlay: () => form().outlay,
    replay: () => "",
    cashOf: given.recordedWorth?.cashOf ?? ((outlay) => outlay),
    fill: (theoreticalValue) => setForm((current) => ({ ...current, theoreticalValue })),
  })
  const set =
    <K extends keyof YenTallyForm>(key: K) =>
    (value: YenTallyForm[K]): void => {
      worth.typedByPerson(key)
      setForm((current) => ({ ...current, [key]: value }))
    }

  /** Where the device is, asked once: the parlors are offered nearest first where it says, and by prefecture where it does not. */
  const [here] = createResource(() => app.services.locate())
  const offers = createMemo(() => {
    const found = here()
    const kept = given.bookParlors()
    return parlorOffers(kept?.ok === true ? kept.value : [], given.list(), given.submissions(), found?.ok === true ? found.value : undefined)
  })
  const offerOf = createMemo(() => offersByKey(offers()))
  /** What the parlor field holds, chosen or only typed: a name typed that chose no parlor stops the tally being recorded. */
  const [parlorTyped, setParlorTyped] = createSignal("")
  const chosenName = (): string | undefined => offerOf().get(form().parlorKey)?.name
  /** Where to report the chosen parlor's position, where the list has it without one and there is a survey to report it at. */
  const locating = (): string | undefined => {
    const unplaced = offerOf().get(form().parlorKey)?.unplaced
    return unplaced === undefined || app.services.surveyUrl === undefined ? undefined : locateAddress(app.services.surveyUrl, window.location.origin, given.leftFrom(form().gameKind), unplaced)
  }
  const typedOnly = (): boolean => holdsTypedOnly(parlorTyped(), chosenParlorText(chosenName()))
  const [ratesWanted, setRatesWanted] = createSignal(given.initial.parlorKey !== "")
  const [rates] = createResource(ratesWanted, async () => ((read) => (read.ok ? read.value : undefined))(await app.services.rateReports.rates(app.services.businessDay())))
  /** Both games' terms as the app last put them in: the form's are others once a person types over them. */
  const [putIn, setPutIn] = createSignal<TermsHeld>(given.initial)
  /** Put terms into the form that nobody typed. */
  const fillTerms = (change: (current: YenTallyForm) => YenTallyForm): void => {
    const before = form()
    const filled = change(before)
    setForm(filled)
    setPutIn((was) => ({
      weighingTerms: filled.weighingTerms === before.weighingTerms ? was.weighingTerms : filled.weighingTerms,
      medalTerms: filled.medalTerms === before.medalTerms ? was.medalTerms : filled.medalTerms,
    }))
  }
  /** The key of the listed parlor just chosen, whose reported rates go into the terms once they are read, with the last terms recalled there. */
  const [filling, setFilling] = createSignal<{ readonly key: string; readonly parlor: SharedParlorId; readonly last: LastTermsByGame } | undefined>()
  createEffect(() => {
    const chosen = filling()
    if (chosen === undefined || rates.loading) return
    const read = rates()
    setFilling(undefined)
    if (read !== undefined && form().parlorKey === chosen.key) fillTerms((current) => withReportedRates(current, read, chosen.parlor, chosen.last, putIn()))
  })
  /** The last terms recalled as the parlor was chosen; none of a parlor the form opened at. */
  const [recalledHere, setRecalledHere] = createSignal<LastTermsByGame>({})
  const ratesRead = (): ReportedRates | undefined => (rates.loading ? undefined : rates())
  const moved = createMemo((): ReportMoved | undefined => {
    const { gameKind, parlorKey } = form()
    const [offer, read, last] = [offerOf().get(parlorKey), ratesRead(), recalledHere()[gameKind]]
    return offer === undefined || read === undefined || last === undefined || termsTypedOver(form(), putIn()) ? undefined : reportMoved(last, reportedTermsAt(read, offeredIdentity(offer), gameKind, last.terms))
  })
  const applyReportMoved = (): void => {
    const found = moved()
    if (found !== undefined) setForm((current) => withReportMoved(current, found))
  }
  /** The form as it begins, and begins again when the game is switched: at the day's parlor once it was put there. */
  const [begun, setBegun] = createSignal<YenTallyForm>(given.initial)
  /** The key of the day's parlor while the form waits for it to be offered. */
  const [awaited, setAwaited] = createSignal(given.dayParlor?.key)
  createEffect(() => {
    const key = awaited()
    if (key === undefined) return
    const offer = offerOf().get(key)
    if (offer === undefined) {
      if (given.dayParlor?.listRead() === true && given.bookParlors() !== undefined) setAwaited(undefined)
      return
    }
    const last = recalledTermsAt(app.services.preferences, offeredIdentity(offer))
    untrack(() => {
      setBegun((current) => withDayParlor(current, key, last, current))
      fillTerms((current) => withDayParlor(current, key, last, putIn()))
      setRatesWanted(true)
      setAwaited(undefined)
    })
  })
  const chooseParlor = (key: string): void => {
    if (key === "" && awaited() !== undefined) return
    setAwaited(undefined)
    set("parlorKey")(key)
    given.onParlorChosen?.(key)
    const offer = offerOf().get(key)
    const last = offer === undefined ? {} : recalledTermsAt(app.services.preferences, offeredIdentity(offer))
    setRecalledHere(last)
    setPutIn(form())
    fillTerms((current) => withLastTerms(current, last))
    if (offer?.listedId === undefined) return
    setRatesWanted(true)
    setFilling({ key, parlor: offer.listedId, last })
  }
  /** Off to survey.p-lens.jp to submit a parlor the list lacks; a build that names no survey says so instead of going nowhere. */
  const submitParlor = (): void => {
    if (app.services.surveyUrl === undefined) {
      toast({ title: "店舗の申請はまだ準備中です", description: "一覧にない店舗は、店舗を指定せずに記録できます。" })
      return
    }
    leaveFor(submitAddress(app.services.surveyUrl, window.location.origin, given.leftFrom(form().gameKind), typedOnly() ? parlorTyped() : ""), SURVEY_OFFLINE)
  }
  const lookingUp = (): string | undefined => {
    const offer = offerOf().get(form().parlorKey)
    return offer?.listedId === undefined || typedOnly() || app.services.surveyUrl === undefined ? undefined : subjectAddress(app.services.surveyUrl, window.location.origin, given.leftFrom(form().gameKind), { id: offer.listedId, name: offer.name })
  }
  /** The catalog's machines of the game chosen: all a tally added by its totals may name. */
  const [catalogued] = createResource(
    () => form().gameKind,
    (gameKind) => findMachines(app.services.catalog, "", gameKind),
  )
  const machines = (): readonly MachineSummary[] => {
    const found = catalogued()
    return found?.ok === true && found.value.type === "found" ? found.value.machines : []
  }
  /** Makes the tally one of the other game: the form as it began where a machine had been chosen — nothing of a tally of the one game is sure of the other — and the game alone where none had. */
  const switchGame = (gameKind: PlayGameKind): void => {
    const begunAgain = form().machine !== ""
    setForm((current) => (begunAgain ? { ...begun(), gameKind, machine: "" } : { ...current, gameKind }))
    if (begunAgain) {
      setPutIn(begun())
      setRecalledHere({})
    }
    given.onGameSwitched?.(gameKind)
  }
  const offeredParlors = createMemo(() => offers().map((offer) => offer.parlor))
  const read = createMemo(() => mapOk(readYenTallyForm(form(), offeredParlors(), given.playIdOn), (tally) => withAside(tally, given.aside())))
  /** The day, kind and parlor whose savings the day's other tallies are asked about, the tally being typed left out: none while the day or the parlor does not read or the day's parlor is awaited, and asked again only when one of them changes. */
  const savingsDay = createMemo(
    (): SavingsDay | undefined => {
      if (awaited() !== undefined) return undefined
      const date = parseIsoDate(form().date)
      const key = form().parlorKey
      const parlor = key === "" ? undefined : offeredParlors().find((offered) => identityKey(offered.identity) === key)
      return !date.ok || (key !== "" && parlor === undefined) ? undefined : { date: date.value, kind: tokenKindOf(form().gameKind), parlorName: parlor?.name, excluding: given.playIdOn(date.value) }
    },
    undefined,
    { equals: (before, after) => before?.date === after?.date && before?.kind === after?.kind && before?.parlorName === after?.parlorName && before?.excluding === after?.excluding },
  )
  const [savingsLeft] = createResource(savingsDay, async (day) => ((left) => (left.ok ? left.value : undefined))(await loadSavingsLeftOn(app.services.session, given.bookId, day)))
  const problemAt = (field: FormField): FieldProblem | undefined => {
    const found = read()
    return found.ok ? undefined : found.error.find((candidate) => candidate.field === field)
  }
  const problemOf = (field: FormField): string | undefined => {
    const problem = problemAt(field)
    return problem === undefined || problem.reason === "required" ? undefined : FIELD_PROBLEM_TEXT[problem.reason]
  }
  /** The catalog's id of the machine chosen, as a value of its own. */
  const machineId = createMemo((): MachineId | undefined => machines().find((machine) => bookNameOf(machine) === form().machine)?.id)
  /** The play to weigh for what it was worth: a pachinko tally's, of a catalog's machine, whose hours are said and whose theoretical value is not — one typed in is the tally's, and nothing is inferred beside it. */
  const asked = createMemo((): WeighingAsked | undefined => {
    const tally = read()
    const chosen = machineId()
    if (!tally.ok || tally.value.gameKind !== "pachinko" || tally.value.theoreticalValue !== undefined || chosen === undefined) return undefined
    const told = toldFiguresOf(tally.value)
    const terms = readWeighingTerms(form().weighingTerms)
    return told === undefined || terms === undefined ? undefined : { machineId: chosen, playId: tally.value.id, told, terms }
  })
  const weigher = PachinkoViews.createWeighing(asked)
  const weighing = weigher.weighing
  /** The formula a pachislot machine chosen reads its setting level by. */
  const [inferableFound] = createResource(
    () => (form().gameKind === "pachislot" ? machineId() : undefined),
    (chosen) => loadInferable(app.services.catalog, chosen),
  )
  const inferable = (): Inferable | undefined => ((found) => (found?.ok === true ? found.value : undefined))(inferableFound())
  const counterBonuses = (): readonly Pachislot.Countable[] => ((found) => (found?.type === "inferable" ? Pachislot.counterBonusesOf(found.formula) : []))(inferable())
  const counterBonusIds = (): readonly string[] => counterBonuses().map((bonus) => bonus.id)
  /** Whether the pachislot machine chosen is an AT machine, read by its history rather than its counter. */
  const atMachine = (): boolean => ((found) => found?.type === "inferable" && found.formula.normalized.atRules !== undefined)(inferable())
  /** What a pachislot tally tells its setting level by, where it tells enough: an AT machine's history, or a bonus machine's counter with its hours. */
  const settingTold = (): Pachislot.SettingTold | undefined => {
    if (atMachine()) return ((told) => (told === undefined ? undefined : { type: "history" as const, told }))(atToldOf(form()))
    return ((told) => (told === undefined ? undefined : { type: "counter" as const, told }))(pachislotToldOf(form(), counterBonusIds()))
  }
  /** The play to read the setting level of: a pachislot tally's, of a machine of the catalog, that tells enough and whose theoretical value is not typed in. */
  const settingAsked = createMemo((): PachislotViews.SettingAsked | undefined => {
    const tally = read()
    const found = inferable()
    const terms = readMedalTerms(form().medalTerms)
    const told = settingTold()
    if (!tally.ok || tally.value.gameKind !== "pachislot" || tally.value.theoreticalValue !== undefined || found?.type !== "inferable" || terms === undefined || told === undefined) return undefined
    return { formula: found.formula, told, terms }
  })
  const settingInferer = PachislotViews.createSettingInference(settingAsked)
  const settingInference = settingInferer.inference
  /** What a press of 推定期待値を算出する needs of the form and has not got: the play's hours, its machine, the cash it took — and no theoretical value typed in, which is the tally's own and leaves nothing to infer. */
  const lacking = (): Lacking =>
    form().gameKind === "pachislot"
      ? {
          hours: !atMachine() && form().hours === "",
          machine: inferable()?.type !== "inferable",
          outlay: false,
          theoretical: form().theoreticalValue.trim() !== "",
          counter: atMachine() ? atToldOf(form()) === undefined : pachislotToldOf({ ...form(), hours: "1" }, counterBonusIds()) === undefined,
          terms: readMedalTerms(form().medalTerms) === undefined,
        }
      : {
          hours: form().hours === "",
          machine: machineId() === undefined,
          outlay: problemAt("outlay") !== undefined || form().outlay.trim() === "",
          theoretical: form().theoreticalValue.trim() !== "",
          counter: false,
          terms: readWeighingTerms(form().weighingTerms) === undefined,
        }
  const weighNudge = createNudge()
  const nudge = createNudge()
  /** Red for a while after a press of 推定期待値を算出する that this stopped. */
  const lacked = (field: keyof Lacking): boolean => weighNudge.red() && lacking()[field]
  /** Begin the weighing; where the form has not got what it needs, that is shown in red and nothing is begun — and where what stops it is anything else of the form, that is shown as a press to record shows it. */
  const weigh = (): void => {
    settleTyping()
    if (form().gameKind === "pachislot" && settingAsked() !== undefined) return settingInferer.infer()
    if (form().gameKind === "pachinko" && asked() !== undefined) return weigher.weigh()
    if (Object.values(lacking()).some((lacks) => lacks)) return weighNudge.nudge()
    nudge.nudge()
  }
  /** What the recorded tally was inferred to be worth, while it still stands for the tally typed. */
  const inferredBefore = (tally: UninferredTally): InferredWorth | undefined =>
    given.recorded === undefined || !termsAsOpened(form(), given.initial) ? undefined : inferredStanding(given.recorded, tally)
  /** What a pachinko play typed is inferred to be worth: what it was just weighed to be, and what it was before while no weighing has answered. */
  const weighedWorth = (tally: UninferredTally): InferredWorth | undefined => {
    const now = weighing()
    const terms = readWeighingTerms(form().weighingTerms)
    switch (now.type) {
      case "weighed":
        return terms === undefined ? undefined : Pachinko.inferredWorthOf(now.weighed, now.formulaId, terms)
      case "resting":
      case "weighing":
      case "failed":
        return inferredBefore(tally)
      case "unweighable":
      case "anomalous":
      case "vague":
        return undefined
    }
  }
  /** What a pachislot play typed is inferred to be worth, the same way. */
  const settingWorth = (tally: UninferredTally): InferredWorth | undefined => {
    const now = settingInference()
    const terms = readMedalTerms(form().medalTerms)
    switch (now.type) {
      case "inferred":
        return terms === undefined ? undefined : Pachislot.inferredWorthOf(now.inferred.formulaId, now.inferred.theoreticalValue, terms)
      case "resting":
      case "inferring":
      case "failed":
        return inferredBefore(tally)
    }
  }
  /** The tally as it is written: what the form reads, with what its play is inferred to be worth. */
  const weighedRead = createMemo(() => mapOk(read(), (tally) => withInferred(tally, tally.gameKind === "pachinko" ? weighedWorth(tally) : settingWorth(tally))))
  const preview = createMemo((): Result<Entry, TallyError> | undefined => {
    const tally = weighedRead()
    return tally.ok ? composeYenTallyEntry(withSavingsPoolKept(tally.value)) : undefined
  })
  /** Whether the weighing has just asked for the jackpots: it read too little from a play told without them. */
  const jackpotsAsked = createMemo((): boolean => ((now) => now.type === "vague" && !now.jackpotsTold)(weighing()))
  const jackpotsWouldSharpen = createMemo((): boolean => weighing().type === "weighed" && form().jackpots.trim() === "")
  /** Whether an AT machine's history was read with an AT whose misses were not counted, where its machine has a trigger they would have read it closer by. */
  const missesWouldSharpen = createMemo(
    (): boolean =>
      settingInference().type === "inferred" &&
      ((found) => found?.type === "inferable" && found.formula.normalized.atRules?.trigger !== undefined)(inferable()) &&
      form().atHistory.ats.some((at) => at.games.trim() !== "" && at.misses.trim() === ""),
  )
  const counterSet = (): boolean =>
    form().atHistory.sinceAt.trim() !== "" ||
    form().atHistory.settingChange !== "unknown" ||
    form().atHistory.ats.length > 0 ||
    form().atHistory.since.trim() !== "" ||
    form().counterGames.trim() !== "" ||
    Object.values(form().counterBonuses).some((count) => count.trim() !== "") ||
    form().medalTerms.rentedPerThousand !== medalTermsFormOf(Pachislot.MEDAL_TERMS_BY_DEFAULT).rentedPerThousand ||
    form().medalTerms.exchangedPerHundred !== medalTermsFormOf(Pachislot.MEDAL_TERMS_BY_DEFAULT).exchangedPerHundred
  /** Whether anything is set of what a weighing may be told beside the form's own fields: the jackpots, or terms other than the usual. */
  const weighingSet = (): boolean =>
    form().jackpots.trim() !== "" ||
    form().weighingTerms.rentedPerThousand !== weighingTermsFormOf(Pachinko.TERMS_BY_DEFAULT).rentedPerThousand ||
    form().weighingTerms.exchangedPerHundred !== weighingTermsFormOf(Pachinko.TERMS_BY_DEFAULT).exchangedPerHundred
  const previewText = (): string | undefined => {
    const entry = preview()
    return entry?.ok === true ? renderEntry(entry.value) : undefined
  }
  const previewProblem = (): string | undefined => {
    const entry = preview()
    return entry?.ok === false ? describeTallyError(entry.error) : undefined
  }
  /** The result the two sides come to, or dashes in its shape while they do not read. */
  const resultText = (): string => ((result) => (result === undefined ? UNSEEN_ACTUAL : formatSignedYen(seal.tally(result))))(resultOfYenTally(form()))
  /** Which way the result went, or no way while the two sides do not read. */
  const resultTone = (): ReturnType<typeof toneOf> | undefined => ((result) => (result === undefined ? undefined : toneOf(seal.tally(result))))(resultOfYenTally(form()))
  /** Red for a while after a press that a problem here stopped. */
  const nudged = (field: FormField): boolean => nudge.red() && problemAt(field) !== undefined
  const failure = (): ApplicationError | undefined => {
    const current = submission()
    const kept = given.bookParlors()
    return current.type === "failed" ? current.error : kept?.ok === false ? kept.error : undefined
  }

  /** Keep the terms typed, or recalled there and left as they were, as the last of the parlor the tally is at, with what players report of them now; any others the app put in itself are nobody's word, and are not kept. */
  const rememberTermsTyped = (tally: YenTally): void => {
    const offer = offerOf().get(form().parlorKey)
    const terms = termsTypedOf(form())
    if (offer === undefined || terms === undefined || (!termsTypedOver(form(), putIn()) && recalledHere()[tally.gameKind] === undefined)) return
    rememberTallyTerms(app.services.preferences, ratesRead(), app.services.businessDay(), { parlor: offeredIdentity(offer), gameKind: tally.gameKind, date: tally.date, terms })
  }

  const saving = (): boolean => submission().type === "saving" || submission().type === "awaiting-parlors"
  /** Record the form as it stands, the parlors the book keeps being known. */
  const record = async (): Promise<void> => {
    setSubmission({ type: "saving" })
    await worth.settled()
    const tally = weighedRead()
    if (!tally.ok || preview()?.ok !== true || typedOnly()) {
      setSubmission({ type: "editing" })
      nudge.nudge()
      return
    }
    const recorded = await given.submit(tally.value, ((terms) => (terms === undefined ? undefined : { game: tally.value.gameKind, terms }))(termsTypedOf(form())))
    if (!recorded.ok) {
      setSubmission({ type: "failed", error: recorded.error })
      return
    }
    rememberTermsTyped(tally.value)
    given.onRecorded(tally.value, machineId())
  }
  createEffect(() => {
    const kept = given.bookParlors()
    if (submission().type !== "awaiting-parlors" || kept === undefined) return
    if (kept.ok) untrack(() => void record())
    else setSubmission({ type: "failed", error: kept.error })
  })

  const submit = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    settleTyping()
    const tally = weighedRead()
    if (saving() || weighing().type === "weighing" || settingInference().type === "inferring") return
    if (!tally.ok || preview()?.ok !== true || typedOnly()) {
      nudge.nudge()
      return
    }
    setAwaited(undefined)
    if (given.bookParlors()?.ok === true) return record()
    setSubmission({ type: "awaiting-parlors" })
  }

  return {
    form,
    setForm,
    set,
    outlayLikely: worth.outlayLikely,
    chooseParlor,
    reportMoved: moved,
    applyReportMoved,
    offers,
    offerOf,
    setParlorTyped,
    parlorFocused: () => {
      setAwaited(undefined)
      nudge.settle()
    },
    typedOnly,
    locating,
    locateRequest: () => ((unplaced) => (unplaced === undefined ? undefined : locateRequest(unplaced)))(offerOf().get(form().parlorKey)?.unplaced),
    locateFailure: () => ((found) => (found?.ok === false ? found.error : undefined))(here()),
    lookingUp,
    submitParlor,
    switchGame,
    problemAt,
    problemOf,
    nudge,
    nudged,
    weighNudge,
    lacked,
    weighing,
    weigh,
    jackpotsAsked,
    jackpotsWouldSharpen,
    weighingSet,
    inferable,
    settingInference,
    counterBonuses,
    atMachine,
    missesWouldSharpen,
    counterSet,
    savingsLeftOver: () => ((left) => (left === undefined ? undefined : savingsLeftOver(form(), left, savingsDay()?.parlorName !== undefined)))(savingsLeft()),
    cameOfNothing: () => cameOfNothing(form()),
    atParlor: () => form().parlorKey !== "",
    resultText,
    resultTone,
    previewText,
    previewProblem,
    failure,
    saving,
    submit,
  }
}
