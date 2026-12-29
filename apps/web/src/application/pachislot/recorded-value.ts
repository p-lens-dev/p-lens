import type { Catalog } from "../../catalog/port/catalog"
import type { BookId } from "../../core/book/book"
import { bookNameOf } from "../../core/catalog/catalog"
import { toPlainString, type Decimal } from "../../core/decimal/decimal"
import type { SettingDistributionId } from "../../core/pachislot/formula"
import { distributionMeasure } from "../../core/pachislot/measure"
import { selectPrior, type ChosenPrior } from "../../core/pachislot/prior"
import { snapshotOf } from "../../core/pachislot/snapshot"
import type { Weighing } from "../../core/pachislot/weighing"
import { parsePlayLog, playLogPath, type Checkpoint } from "../../core/play-log/checkpoint"
import { withSpent, type Spent } from "../../core/play-log/finish"
import { termsInHead, weighedInHead, type HeadWeighed } from "../../core/play-log/head"
import { outlayToldOf } from "../../core/play-log/outlay-told"
import { inPlayOrder } from "../../core/play-log/performance"
import type { PlayId } from "../../core/play/play"
import { Ok } from "../../core/result/result"
import { theoreticalDecimalOf } from "../../core/theoretical/theoretical"
import type { EngineClient } from "../../pachislot-engine/client/client"
import type { BookSession } from "../book-session"
import { findMachines } from "../catalog"
import { loadFormula } from "./formulas"
import { weighTheoreticalValue } from "./weighing"

/** A recorded tally whose theoretical value its log can be asked for again: its play, that value, and what it says was spent. */
export interface ValuedTally {
  readonly id: PlayId
  readonly theoreticalValue: Decimal | undefined
  readonly spent: Spent
}

/** The theoretical value of a recorded play, as its log comes to it. */
export interface RecordedValue {
  /** Whether nobody has said the outlay, so that the value is told from the play's games. */
  readonly outlayLikely: boolean
  /** What the play is worth with this spent in place of what was. */
  readonly valueAt: (spent: Spent) => Promise<number | undefined>
}

/** The prior a log's head names, as one chosen by hand. */
const chosenIn = ({ prior }: HeadWeighed): ChosenPrior => (prior.type === "distribution" ? { type: "distribution", id: prior.id as SettingDistributionId } : prior)

/** What a recorded play was weighed by, as its log's head names it and the catalog still has it: none where either lacks it. */
const weighingIn = async (catalog: Catalog, head: HeadWeighed): Promise<Weighing | undefined> => {
  const machines = await findMachines(catalog, "", "pachislot")
  const machine = machines.ok && machines.value.type === "found" ? machines.value.machines.find((each) => bookNameOf(each) === head.machine) : undefined
  const found = machine === undefined ? undefined : await loadFormula(catalog, machine.id, head.formulaId)
  if (found?.ok !== true) return undefined
  return {
    formula: snapshotOf(found.value.listing.formula),
    prior: selectPrior(found.value.distributions, distributionMeasure, chosenIn(head), new Set()).prior,
    ...(head.diagnosedSettingLevel === undefined ? {} : { diagnosedSettingLevel: head.diagnosedSettingLevel }),
  }
}

/**
 * The theoretical value a pachislot play was recorded with, to be worked
 * out again as what was spent is set right: only where the value its tally
 * keeps is the one its log comes to today — as the log stands, or with what
 * the tally says was spent, set right since it was recorded. Any other is
 * the person's own, or was worked out in a way the app no longer has, and is
 * not the app's to change: then there is none, as where the play has no
 * log, or was weighed by what the catalog no longer has.
 */
export const loadRecordedValue = async (session: BookSession, catalog: Catalog, engine: EngineClient, bookId: BookId, tally: ValuedTally): Promise<RecordedValue | undefined> => {
  if (tally.theoreticalValue === undefined) return undefined
  const kept = toPlainString(tally.theoreticalValue)
  const files = await session.read(bookId, async (_journal, stored) => Ok(stored.files))
  const text = files.ok ? files.value[playLogPath("pachislot", tally.id)] : undefined
  const head = text === undefined ? undefined : weighedInHead(text)
  const terms = text === undefined ? undefined : termsInHead(text)
  const parsed = text === undefined ? undefined : parsePlayLog(text)
  if (head === undefined || terms?.type !== "stated" || parsed?.ok !== true) return undefined
  const weighing = await weighingIn(catalog, head)
  if (weighing === undefined) return undefined
  const valueOf = async (log: readonly Checkpoint[]): Promise<number | undefined> => ((value) => (value.ok ? value.value : undefined))(await weighTheoreticalValue(engine, weighing, log, terms.terms))
  const standsFor = async (log: readonly Checkpoint[]): Promise<boolean> => ((value) => value !== undefined && toPlainString(theoreticalDecimalOf(value)) === kept)(await valueOf(log))
  const logged = inPlayOrder(parsed.value)
  const corrected = withSpent(logged, tally.spent)
  const log = (await standsFor(logged)) ? logged : (await standsFor(corrected)) ? corrected : undefined
  return log === undefined ? undefined : { outlayLikely: outlayToldOf(log) === undefined, valueAt: (spent) => valueOf(withSpent(log, spent)) }
}
