import { createMemo, createResource, type Accessor } from "solid-js"

import { loadMachine } from "../../../../application/pachislot/formulas"
import type { PachislotMachineDetail } from "../../../../core/catalog/catalog"
import { atToBonusOf, counterIsSinceTrigger, type AtToBonus } from "../../../../core/pachislot/at-counter"
import { distributionMeasure } from "../../../../core/pachislot/measure"
import { atModesOf, type AtMode } from "../../../../core/pachislot/at-modes"
import { selectPrior, type PriorSelection } from "../../../../core/pachislot/prior"
import { playable, selectFormula, type Choice } from "../../../../core/pachislot/selecting"
import { snapshotOf } from "../../../../core/pachislot/snapshot"
import { counterBonusesOf, type Countable, type Weighing } from "../../../../core/pachislot/weighing"
import type { Checkpoint } from "../../../../core/play-log/checkpoint"
import type { Result } from "../../../../core/result/result"
import { useApp } from "../../../context"
import { useBookFavorites } from "../../live/book-favorites"
import { useStartForm } from "../../live/start-form"
import { useMiddle } from "../use-middle"
import { readSeat, seatLineOf, type Seat, type SeatForm, type SeatProblem } from "./seat-form"

/** What the pachislot start form has come to for a machine from the catalog: what it is weighed by, and the seat's counter as read. */
export interface SeatState {
  readonly detail: Accessor<PachislotMachineDetail | undefined>
  readonly formulaSelection: Accessor<Choice | undefined>
  /** Whether the machine's formula waits on which of its hypotheses is the middle one. */
  readonly finding: Accessor<boolean>
  readonly priorSelection: Accessor<PriorSelection | undefined>
  readonly weighing: Accessor<Weighing | undefined>
  readonly counterBonuses: Accessor<readonly Countable[]>
  readonly seat: Accessor<Result<Seat, readonly SeatProblem[]>>
  /** Whether the formula chosen is of an AT machine, read from the games since its last AT. */
  readonly atMachine: Accessor<boolean>
  /** How the games from the last AT to the last bonus bear on the formula chosen, where a bonus that misses the AT starts its counter again; none where none does. */
  readonly atToBonus: Accessor<AtToBonus | undefined>
  /** Whether the counter itself is the games since the last trigger, which is then not asked apart. */
  readonly counterIsSinceTrigger: Accessor<boolean>
  /** The formula's modes the seat may say play is in, where it has more than one. */
  readonly modes: Accessor<readonly AtMode[]>
  /** The play's first line, from the seat as read, at a moment; none while the seat does not read. */
  readonly firstLine: (at: string) => Checkpoint | undefined
}

const sameJson = <T>(left: T, right: T): boolean => JSON.stringify(left) === JSON.stringify(right)

/**
 * The pachislot start form's machine from the catalog, loaded, with its formula
 * and prior chosen — by hand, or for you — and the seat's counter read. Each
 * value depends on the few fields it reads, so typing elsewhere asks nothing
 * of the catalog or the engine again.
 */
export const useSeat = (): SeatState => {
  const app = useApp()
  const start = useStartForm()
  const machineId = createMemo(() => {
    const machine = start.form().pachislot.machine
    return machine.type === "catalog" ? machine.machineId : undefined
  })
  const [loaded] = createResource(
    () => {
      const id = machineId()
      return id === undefined ? undefined : { machineId: id, revision: app.revision() }
    },
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  const detail = (): PachislotMachineDetail | undefined => {
    const found = loaded()
    return found?.ok === true && found.value.machine.id === machineId() ? found.value : undefined
  }
  const favorites = useBookFavorites()
  const chosenFormula = createMemo(() => start.form().pachislot.formulaId)
  const chosenPrior = createMemo(() => start.form().pachislot.prior)
  const middle = useMiddle(detail)
  const formulaSelection = createMemo((): Choice | undefined => {
    const found = detail()
    const chosen = chosenFormula()
    const kept = found === undefined ? undefined : favorites.keptAmong(playable(found).map((listing) => listing.formula.id))
    if (found === undefined || kept === undefined) return undefined
    const between = middle()
    const selected = selectFormula(found, chosen, kept, between.type === "found" ? between.id : undefined)
    return selected?.by === "ranking" && between.type === "finding" ? undefined : selected
  })
  const finding = (): boolean => middle().type === "finding" && formulaSelection() === undefined
  const priorSelection = createMemo((): PriorSelection | undefined => {
    const found = detail()
    const kept = found === undefined ? undefined : favorites.keptAmong(found.distributions.map((listing) => listing.formula.id))
    return found === undefined || kept === undefined ? undefined : selectPrior(found.distributions, distributionMeasure, chosenPrior(), kept)
  })
  const weighing = createMemo((): Weighing | undefined => {
    const formula = formulaSelection()?.listing.formula
    const prior = priorSelection()?.prior
    return formula === undefined || prior === undefined ? undefined : { formula: snapshotOf(formula), prior }
  })
  const atMachine = createMemo((): boolean => weighing()?.formula.normalized.atRules !== undefined)
  const atToBonus = createMemo((): AtToBonus | undefined => ((found) => (found === undefined ? undefined : atToBonusOf(found.formula.normalized)))(weighing()))
  const sinceTrigger = createMemo((): boolean => ((found) => found !== undefined && counterIsSinceTrigger(found.formula.normalized))(weighing()))
  const counterBonuses = createMemo((): readonly Countable[] => {
    const found = weighing()
    return found === undefined || atMachine() ? [] : counterBonusesOf(found.formula)
  })
  /** The machine's modes the seat may say play is in, where it has more than one. */
  const modes = createMemo((): readonly AtMode[] => ((found) => (found === undefined ? [] : atModesOf(found.formula.normalized, found.formula.labels)))(weighing()))
  const seatForm = createMemo(
    (): SeatForm => ({
      total: start.form().pachislot.seatTotal,
      bonuses: start.form().pachislot.seatBonuses,
      sinceBonus: start.form().startCounter,
      sinceCz: sinceTrigger() ? "" : start.form().pachislot.seatSinceCz,
      misses: start.form().pachislot.seatMisses,
      held: start.form().pachislot.seatHeld,
      atToBonus: atToBonus() === undefined ? "" : start.form().pachislot.seatAtToBonus,
      mode: modes().some((mode) => mode.id === start.form().pachislot.seatMode) ? start.form().pachislot.seatMode : "",
    }),
    undefined,
    { equals: sameJson },
  )
  const seat = createMemo(() => readSeat(seatForm(), counterBonuses().map((bonus) => bonus.id), weighing()?.formula.normalized))
  const firstLine = (at: string): Checkpoint | undefined => {
    const read = seat()
    return read.ok ? seatLineOf(weighing()?.formula.normalized, read.value, start.form().pachislot.seatSettingChange, at) : undefined
  }
  return { detail, formulaSelection, finding, priorSelection, weighing, counterBonuses, seat, atMachine, atToBonus, counterIsSinceTrigger: sinceTrigger, modes, firstLine }
}
